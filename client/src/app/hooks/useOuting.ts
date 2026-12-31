/* ------------------------------------------------------------------ */
/* Outing, driving, travel, wage, market, gym & photo check-in hook   */
/* extracted from App.tsx.                                            */
/* ------------------------------------------------------------------ */

import { GYM_STEPS, MARKET_STEPS, NAME, OUTINGS } from "../../scenes";
import { PLACE_ACTS } from "../../placeActs";
import { parkingOf } from "../../town/plan";
import type { PlaceId } from "../../sceneTypes";
import { pickLine } from "../homeConstants";
import { formatCount, followerCount, isInfluencer } from "../../xhs";
import type { Person, WornCombo } from "../../wardrobe";
import { destinationById, isDestination, rollVisit, type Destination } from "../../travel";
import { vehicleModel } from "../../vehicles";
import { yuesaoById } from "../../yuesao";
import {
  describeArrival, runMarketStep, runPhotoCheckin, runVehicleDepart,
  scheduleShopSequence, startDriveTrip, type UseOutingArgs,
} from "./outingHelpers";

export type { UseOutingArgs };

const FAN_PUBLIC: readonly PlaceId[] = [
  "market", "clothing", "jewelry", "babyshop", "pool", "gym", "travel", "play",
  "estate", "mountain", "onsen", "oldtown", "city", "farm", "island", "carshop",
];
const OUTING_PANEL_PLACES: ReadonlySet<PlaceId> = new Set([
  "estate", "hospital", "clothing", "jewelry", "tcm", "babyshop", "carshop", "garden", "upstairs",
]);

function makeTravelHandlers(
  a: UseOutingArgs,
  depart: (place: PlaceId, transport: "walk" | "vehicle" | "bus", dest?: Destination) => void,
  doThere: (place: PlaceId, step: number, keepTry?: boolean) => void,
) {
  const goTravel = (dest: Destination, transport: "walk" | "vehicle" | "bus") => {
    if (a.money < dest.fee) { a.say(`去${dest.label}旅費要 $${dest.fee}，錢包只剩 $${a.money}`); return; }
    a.setTravelVisit({ visit: rollVisit(dest) });
    depart(dest.id, transport, dest);
  };
  const travelAct = (dest: Destination, activityId: string) => {
    const activity = dest.activities.find((x) => x.id === activityId);
    if (!activity) return;
    const step = PLACE_ACTS[dest.id].findIndex((x) => x.step === activity.step);
    if (step >= 0) doThere(dest.id, step, true);
    a.bump({ mood: activity.mood, energy: activity.energy });
    a.say(pickLine(`travel-${dest.id}-${activity.id}`, activity.lines));
  };
  const buyTravelFood = (dest: Destination, foodId: string) => {
    const food = dest.foods.find((f) => f.id === foodId);
    if (!food || !a.spend(food.price, `${dest.place}${food.name}`, dest.place, "小團小鼠")) return;
    const step = PLACE_ACTS[dest.id].findIndex((x) => x.step === "stall");
    if (step >= 0) doThere(dest.id, step, true);
    a.bump({ hunger: 16, mood: 8 });
    a.say(pickLine("travel-food", [
      `${food.name}好好吃，${food.note}，兩個人分著吃`,
      `買了${food.name}，${food.note}，邊走邊吃`,
      `${food.name}到手，${food.note}，小鼠先吃第一口`,
    ]));
  };
  const buySouvenir = (dest: Destination, itemId: string) => {
    const item = dest.souvenirs.find((x) => x.id === itemId);
    if (!item) return;
    const special = a.travelVisit.visit?.specialId === itemId;
    const price = special ? Math.round(item.price * 0.7) : item.price;
    if (!a.spend(price, `紀念品：${item.name}`, dest.place, "小團小鼠")) return;
    a.setSouvenirs((all) => ({
      items: [{ id: `${Date.now()}`, name: item.name, from: dest.place, price, color: item.color, at: Date.now() }, ...all.items].slice(0, 60),
    }));
    const step = PLACE_ACTS[dest.id].findIndex((x) => x.step === "stall");
    if (step >= 0) doThere(dest.id, step, true);
    a.bump({ mood: 10 });
    a.say(pickLine("souvenir", [
      `${item.name}買好啦${special ? "，今日特價真划算" : ""}，帶回家放紀念品架，${item.note}`,
      `紀念品 ${item.name} 入手，${item.note}，回家擺出來`,
      `把${item.name}裝好帶回家，${item.note}，以後看見就想起這次旅行`,
    ]));
  };
  return { goTravel, travelAct, buyTravelFood, buySouvenir };
}

function makeHomeAndWage(a: UseOutingArgs, carSpotHere: () => [number, number]) {
  const claimWage = () => {
    if (!a.isWorkday) return a.say("週末休息，不用上班，沒有工資");
    if (a.wageClaimed) return a.say("今日工資已經到帳啦");
    let balance = a.money;
    if (a.tuanDaily > 0) {
      balance = Math.round((balance + a.tuanDaily) * 10) / 10;
      a.recordLedger(a.tuanDaily, "小團工資", "IT公司", "小團", balance);
    }
    if (a.shuDaily > 0) {
      balance = Math.round((balance + a.shuDaily) * 10) / 10;
      a.recordLedger(a.shuDaily, "小鼠工資", "診所", "小鼠", balance);
    }
    a.setMoney(balance);
    a.setWageDay(a.clock.dateKey);
    a.store("home-wage-day", a.clock.dateKey);
    a.say(`工資到帳 $${a.dailyWage}`);
  };
  const goHome = () => {
    a.closePanel();
    if (a.driving) { a.say("正在開車路上呢，到了再回家"); return; }
    const babyLine = a.pregnancy.stage === "born"
      ? (a.yuesaoHiredId
        ? `小小团在家裡，月嫂${yuesaoById(a.yuesaoHiredId)?.name ?? ""}照看著，在嬰兒床睡得香香的`
        : "小小团在客廳嬰兒床裡睡得香香的，一直都在家等你們")
      : "";
    const arriveHome = () => {
      if (a.workday) a.goActivity("sofa", "今天先回家，窩在沙發休息"); else a.begin(null);
      a.setArrival("walk");
      a.store("home-arrival", "walk");
      if (babyLine) window.setTimeout(() => a.say(`回到家啦，libie 在門口迎接。${babyLine}`), 7600);
    };
    if (a.arrival === "vehicle" && a.activeVehicle && a.out) {
      const model = vehicleModel(a.activeVehicle.modelId)!;
      startDriveTrip(a, model.shape, a.activeVehicle.color, model.kind, carSpotHere(), parkingOf("home"), arriveHome, "家");
      return;
    }
    if (a.arrival === "bus" && a.out) {
      startDriveTrip(a, "bus", "#7fb3b0", "bus", carSpotHere(), parkingOf("home"), arriveHome, "家");
      return;
    }
    arriveHome();
    a.say(babyLine ? `回家囉。${babyLine}` : "回家囉");
  };
  return { claimWage, goHome };
}

export function useOuting(a: UseOutingArgs) {
  const carSpotHere = () => parkingOf(a.out && a.doing?.kind === "outing" ? a.doing.place : "home");
  const { claimWage, goHome } = makeHomeAndWage(a, carSpotHere);
  const marketGo = (step: number) => runMarketStep(a, step);
  const gymUse = (step: number) => {
    a.closePanel(); a.begin({ kind: "outing", place: "gym", step });
    a.requestFollow(); a.say(GYM_STEPS[step]!.say); a.recordWorkout();
  };
  const goOut = (place: PlaceId, dest?: Destination) => {
    const destination = dest ?? destinationById(place);
    if (destination && a.money < destination.fee) {
      return a.say(`去${destination.label}旅費要 $${destination.fee}，錢包只剩 $${a.money}`);
    }
    a.begin({ kind: "outing", place, step: 0 });
    a.requestFollow(place === "clinic" ? "shu" : undefined);
    describeArrival(a, place, destination, claimWage);
    if (FAN_PUBLIC.includes(place)) {
      for (const who of ["tuan", "shu"] as const) {
        if (isInfluencer(who)) {
          a.say(`${NAME[who]}是網紅（粉絲 ${formatCount(followerCount(who))}），在外面可能被粉絲認出來打招呼`);
          break;
        }
      }
    }
    if (place === "market" || place === "gym") a.openPanel(place);
    else if (OUTING_PANEL_PLACES.has(place) || isDestination(place)) a.openPanel("outing");
    else a.closePanel();
  };
  const depart = (place: PlaceId, transport: "walk" | "vehicle" | "bus", dest?: Destination) => {
    a.setPendingDest(null); a.setTravelPicker(false);
    if (a.driving) { a.say("正在開車路上呢，到了再選下一個地方"); return; }
    const placeName = dest?.place ?? OUTINGS.find((o) => o.id === place)?.at ?? "外面";
    if (transport === "vehicle") return runVehicleDepart(a, place, placeName, dest, carSpotHere, goOut);
    if (transport === "bus") {
      if (!a.spend(6, `坐車去${placeName}車費`, "巴士站", "小團小鼠")) return;
      a.setArrival("bus"); a.store("home-arrival", "bus");
      startDriveTrip(a, "bus", "#7fb3b0", "bus", carSpotHere(), parkingOf(place), () => goOut(place, dest), placeName);
      return;
    }
    a.setArrival("walk"); a.store("home-arrival", "walk"); goOut(place, dest);
    a.say(pickLine("walk-out", [
      `手牽手走路去${placeName}，慢慢逛過去`, `走路去${placeName}，當散步運動啦`, `步行出發去${placeName}，路上聊聊天`,
    ]));
  };
  const doThere = (place: PlaceId, step: number, _keepTry = false, pendingTry?: Partial<Record<Person, WornCombo>>) => {
    const act = PLACE_ACTS[place][step];
    if (!act) return;
    if (place === "market") return marketGo(Math.max(0, MARKET_STEPS.findIndex((m) => m.label === act.step)));
    if (place === "gym" && GYM_STEPS.some((g) => g.label === act.step)) return gymUse(GYM_STEPS.findIndex((g) => g.label === act.step));
    if (act.step === "tcm") return void (a.closePanel(), a.goTcm(0));
    if (act.step === "tcmHerbs") return void (a.closePanel(), a.goTcm(2));
    a.begin({ kind: "outing", place, step });
    a.requestFollow(place === "clinic" && step === 0 ? "shu" : undefined);
    a.closePanel(); a.say(act.toast);
    scheduleShopSequence(a, place, act.step, (name) => {
      const i = PLACE_ACTS[place].findIndex((x) => x.step === name);
      if (i >= 0) doThere(place, i, true);
    }, pendingTry);
  };
  const { goTravel, travelAct, buyTravelFood, buySouvenir } = makeTravelHandlers(a, depart, doThere);
  return {
    depart, goTravel, travelAct, buyTravelFood, buySouvenir, claimWage,
    manualCheckin: () => runPhotoCheckin(a), goOut, doThere, goHome, marketGo, gymUse,
  };
}
