/* ------------------------------------------------------------------ */
/* Pure action runners for outings, driving, travel, market & photos. */
/* ------------------------------------------------------------------ */

import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { HomeViewControls } from "../../House3D";
import { MARKET_HOME, MARKET_STEPS, NAME, OUTINGS, type ActivityId, type Doing } from "../../scenes";
import { PLACE_ACTS } from "../../placeActs";
import { parkingOf } from "../../town/plan";
import type { PlaceId, Who } from "../../sceneTypes";
import { CHECKIN } from "../checkinSpots";
import { appendJournal, moodFromClock } from "../lifeJournal";
import { pickLine, type NoticeAct, type PanelId } from "../homeConstants";
import { playCluck, playDrive, playShutter, unlockAudio } from "../../sound";
import { savePhoto, type PhotoKind } from "../../photos";
import type { Person, WornCombo } from "../../wardrobe";
import { bedroomsOf, floorsOf, getSelectedListing } from "../../estate";
import type { PregnancyState } from "../../pregnancy";
import { rollVisit, type Destination, type Souvenir, type TravelVisit } from "../../travel";
import { energyLabel, tripEnergy, vehicleKind, vehicleModel, vehicleName, type Garage, type OwnedVehicle } from "../../vehicles";
import { plotStage, type Chickens, type Plot } from "../../garden";
import type { RentalState } from "../../rental";

type FridgeStock = { leftover: number; fruit: number; yogurt: number; drink: number; ingredient: number };
type StatBump = Partial<{ energy: number; hunger: number; clean: number; mood: number }>;

export interface UseOutingArgs {
  doing: Doing | null;
  out: boolean;
  workday: boolean;
  controlWho: Who;
  clock: { weekday: string; dateKey: string; hour: number; time: string };
  weatherRain: boolean;
  money: number;
  setMoney: Dispatch<SetStateAction<number>>;
  isWorkday: boolean;
  wageClaimed: boolean;
  tuanDaily: number;
  shuDaily: number;
  dailyWage: number;
  setWageDay: Dispatch<SetStateAction<string>>;
  driving: boolean;
  setDriving: Dispatch<SetStateAction<boolean>>;
  setDriveView: Dispatch<SetStateAction<"follow" | "inside">>;
  arrival: "walk" | "vehicle" | "bus";
  setArrival: Dispatch<SetStateAction<"walk" | "vehicle" | "bus">>;
  setPendingDest: Dispatch<SetStateAction<PlaceId | null>>;
  setTravelPicker: Dispatch<SetStateAction<boolean>>;
  setPhotoFlash: Dispatch<SetStateAction<boolean>>;
  activeVehicle: OwnedVehicle | null;
  setGarage: Dispatch<SetStateAction<Garage>>;
  pregnancy: PregnancyState;
  babyItemIds: readonly string[];
  travelVisit: { visit: TravelVisit | null };
  setTravelVisit: Dispatch<SetStateAction<{ visit: TravelVisit | null }>>;
  setSouvenirs: Dispatch<SetStateAction<{ items: Souvenir[] }>>;
  gardenPlots: readonly Plot[];
  chickens: Chickens;
  yuesaoHiredId: string | null;
  rentalRef: MutableRefObject<RentalState>;
  tryOn: Partial<Record<Person, WornCombo>>;
  setTryOn: Dispatch<SetStateAction<Partial<Record<Person, WornCombo>>>>;
  wornCombo: Record<Person, WornCombo>;
  setFridgeStock: Dispatch<SetStateAction<FridgeStock>>;
  onceRefs: { there: (() => void) | null; follow: (() => void) | null };
  viewRef: MutableRefObject<HomeViewControls | null>;
  begin: (next: Doing | null) => void;
  goActivity: (id: ActivityId, toast?: string) => void;
  requestFollow: (who?: Who) => void;
  openPanel: (id: PanelId) => void;
  closePanel: () => void;
  goTcm: (step: number) => void;
  bump: (patch: StatBump) => void;
  spend: (amount: number, label: string, place: string, who: string) => boolean;
  recordLedger: (delta: number, label: string, place: string, who: string, balance: number) => void;
  recordWorkout: () => void;
  say: (text: string, act?: NoticeAct) => void;
  showSpeech: (
    speaker: string, text: string, pitch: number, color: string,
    emotion?: "happy" | "calm" | "cry" | "affection", rate?: number,
  ) => void;
  store: (key: string, value: string) => void;
}

export function dispatchWin(name: string, detail?: unknown) {
  try { window.dispatchEvent(new CustomEvent(name, detail === undefined ? undefined : { detail })); } catch { /* ignore */ }
}

const STATIC_ARRIVALS: Partial<Record<PlaceId, string>> = {
  clinic: "一起去診所：小鼠照顧病人，小團幫忙（上班日小團在 IT 公司）",
  clothing: "到衣服店啦：今日新款上架，休閒T恤、牛仔、正裝、晚裝，買完存衣櫃",
  jewelry: "到首飾店啦：今日新款上架，項鏈、耳環、戒指、手錶，買完存衣櫃配衣服",
  babyshop: "到母嬰店啦：孕婦裝、嬰兒衣服、奶瓶奶粉、尿布、嬰兒車、嬰兒床、玩具，今日新款上架，買完帶回家",
  estate: "到地產商啦：看房源、預約進樣板房參觀，喜歡就簽約買房",
  tcm: "到中醫院啦：候診區等護士喊名字，陳醫師在診室把脈，抓藥部抓藥付錢",
};

export function describeArrival(a: UseOutingArgs, place: PlaceId, destination: Destination | undefined, claimWage: () => void) {
  if (STATIC_ARRIVALS[place]) { a.say(STATIC_ARRIVALS[place]!); return; }
  if (place === "it") {
    a.bump({ energy: -18, mood: 6 });
    if (a.wageClaimed || !a.isWorkday) a.say("上班啦：小團寫代碼，小鼠在旁邊一起看"); else claimWage();
  } else if (place === "hospital") {
    const p = a.pregnancy;
    a.say(p.stage === "born" ? "到醫院啦：去嬰兒房看寶寶，護士照顧得很好"
      : p.stage === "pregnant" ? `到醫院啦：小鼠懷孕 ${p.weeks} 週，產檢、B超、上課都可以`
        : "到醫院啦：婦產科掛號候診，旁邊好多懷孕的媽媽");
  } else if (place === "market") a.say(MARKET_STEPS[0]!.say);
  else if (place === "pool") { a.bump({ clean: 25, mood: 18, energy: -10 }); a.say("游泳池游水，清爽開心"); }
  else if (place === "gym") { a.bump({ energy: -14, mood: 12, hunger: -10 }); a.say("健身房：先跑步機熱身"); }
  else if (destination) {
    const visit = a.travelVisit.visit?.dest === destination.id ? a.travelVisit.visit : rollVisit(destination);
    if (a.travelVisit.visit?.dest !== destination.id) a.setTravelVisit({ visit });
    const bal = Math.max(0, a.money - destination.fee);
    a.setMoney(bal);
    a.recordLedger(-destination.fee, `去${destination.label}旅遊旅費`, destination.place, "小團小鼠", bal);
    a.bump({ mood: 30, energy: -8 });
    a.say(`${pickLine(`arrive-${destination.id}`, destination.arrive)}。今天天氣：${visit.weather}，還遇到了${visit.person}`);
    window.setTimeout(() => a.showSpeech(visit.person, visit.personLine, 1.02, "#7a6a4a", "happy", 0.98), 2400);
  } else if (place === "carshop") {
    const v = a.activeVehicle;
    a.say(v
      ? `到車行啦：${vehicleName(v)}車牌 ${v.plate}，${energyLabel(v)} ${Math.round(v.energy)}%，清潔 ${Math.round(v.clean)}%，可以加油充電洗車，也可以再看新車`
      : "到車行啦：轎車、SUV、掀背車、小電車、電瓶車都有，挑一輛買回家停家門口");
  } else if (place === "upstairs") {
    const occ = a.rentalRef.current.rooms.filter((r) => r.status === "occupied").length;
    const tail = occ > 0 ? `，${occ} 間已租出，租客在二樓生活` : "，還沒有租客，去發布出租吧";
    a.say(`上外樓梯到二樓出租層啦：五間房、兩間衛浴、客廳、廚房、洗衣區，獨立出入口${tail}`);
  } else if (place === "garden") {
    const ready = a.gardenPlots.filter((p) => plotStage(p) >= 5).length;
    const rTxt = ready > 0 ? `，有 ${ready} 畦成熟可以親手摘` : "";
    const cTxt = a.chickens.count > 0 ? `，${a.chickens.count} 隻雞在園子走動` : "";
    a.say(`到後花園啦：菜畦、花圃、雞舍${rTxt}${cTxt}，libie 在花邊玩`);
    if (a.chickens.count > 0) { unlockAudio(); playCluck(); }
  } else { a.bump({ mood: 24 }); a.say("去玩：公園電影院放鬆"); }
}

export function scheduleShopSequence(
  a: UseOutingArgs, place: PlaceId, stepName: string,
  goStep: (name: string) => void, pendingTry?: Partial<Record<Person, WornCombo>>,
) {
  const there = (run: () => void) => { a.onceRefs.there = run; };
  const then = (run: () => void) => { a.onceRefs.follow = run; };
  if (place === "clothing" && stepName === "fitting") {
    there(() => a.setTryOn((all) => pendingTry ? { ...all, ...pendingTry } : {
      tuan: { dress: "shop-suit-black", shoes: "tuan-leather" },
      shu: { dress: "shop-gown-red", shoes: "shop-heels-silver", jewelry: "jewel-necklace-gold" },
    }));
    then(() => goStep("mirror"));
  } else if (place === "clothing" && stepName === "shoes") {
    there(() => a.setTryOn((all) => pendingTry ? { ...all, ...pendingTry } : {
      tuan: { ...(a.tryOn.tuan ?? a.wornCombo.tuan), shoes: "shop-sneakers-color" },
      shu: { ...(a.tryOn.shu ?? a.wornCombo.shu), shoes: "shop-heels-silver" },
    }));
    then(() => goStep("shoeWalk"));
  } else if (place === "estate" && stepName === "tourLiving") then(() => goStep("tourKitchen"));
  else if (place === "estate" && stepName === "tourKitchen") then(() => goStep("tourDining"));
  else if (place === "estate" && stepName === "tourDining") {
    const l = getSelectedListing();
    then(() => goStep(floorsOf(l) >= 2 ? (bedroomsOf(l) > 2 ? "tourBed3" : "tourUp1") : "tourBed1"));
  } else if (place === "estate" && stepName.startsWith("tourBed")) {
    const l = getSelectedListing();
    const n = Number(stepName.slice("tourBed".length)) || 1;
    then(() => {
      if (floorsOf(l) >= 2) goStep(n === 3 && bedroomsOf(l) > 3 ? "tourBed4" : "tourUp1");
      else goStep(n < bedroomsOf(l) ? `tourBed${n + 1}` : "tourBath");
    });
  } else if (place === "estate" && stepName === "tourUp1") then(() => goStep("tourUp2"));
  else if (place === "estate" && stepName === "tourUp2") then(() => goStep("tourBath"));
  else if (place === "jewelry" && stepName === "try") {
    there(() => a.setTryOn((all) => pendingTry ? { ...all, ...pendingTry } : {
      tuan: { ...(a.tryOn.tuan ?? a.wornCombo.tuan), jewelry: "jewel-watch-leather" },
      shu: { ...(a.tryOn.shu ?? a.wornCombo.shu), jewelry: "jewel-necklace-gold" },
    }));
  }
}

export function startDriveTrip(
  a: UseOutingArgs, shape: string, color: string, kind: string,
  from: [number, number], to: [number, number], arrive: () => void, destName: string,
) {
  const baby = a.pregnancy.stage === "born";
  const bus = shape === "bus";
  a.setDriving(true);
  a.setDriveView("follow");
  dispatchWin("drive-view", "follow");
  unlockAudio();
  playDrive(kind as Parameters<typeof playDrive>[0]);
  a.closePanel();
  dispatchWin("drive-depart", { shape, color, baby, at: from });
  const boardMs = bus ? 4800 : 2600;
  a.say(bus
    ? `巴士來啦，停在路邊，車門打開，小團小鼠上車${baby ? "，小鼠抱著小小团" : ""}，坐好系安全帶`
    : pickLine("drive-board", [
      "走到車邊，小團開駕駛門，小鼠開副駕門，準備上車",
      "兩個人走到車邊，車門打開，上車坐穩",
    ]));
  window.setTimeout(() => a.say(bus
    ? "坐穩啦，巴士開動，靠窗看路上風景"
    : `上車啦，關門系安全帶${baby ? "，小小团坐後座兒童安全座椅，卡扣扣緊" : ""}，小團握方向盤出發去${destName}`), boardMs + 700);
  window.setTimeout(() => a.say(pickLine("drive-road", [
    "路上風景一排排過去：樹、路燈、房子，方向盤輕輕轉彎",
    "車開得穩穩的，路邊花草和房子往後退，快到了",
  ])), boardMs + 3200);
  const switchMs = bus ? 10900 : 8700;
  window.setTimeout(() => {
    arrive();
    dispatchWin("drive-arrive", { shape, color, baby, at: to });
    a.say(`到${destName}啦，停好車，車門打開，下車${baby ? "，抱小小团下車" : ""}`);
  }, switchMs);
  window.setTimeout(() => {
    a.setDriving(false);
    a.setDriveView("follow");
    dispatchWin("drive-view", "follow");
  }, switchMs + 7200);
}

export function runVehicleDepart(
  a: UseOutingArgs, place: PlaceId, placeName: string, dest: Destination | undefined,
  carSpotHere: () => [number, number], goOut: (p: PlaceId, d?: Destination) => void,
) {
  const v = a.activeVehicle;
  if (!v) { a.say("還沒有車哦，先去車行買車，或者選走路、坐車"); a.setPendingDest(place); return; }
  const model = vehicleModel(v.modelId)!;
  if (a.pregnancy.stage === "born" && model.kind !== "ebike" && !a.babyItemIds.includes("baby-carseat")) {
    a.say("車後座還沒有兒童安全座椅哦，先去母嬰店買一個裝好，小小团坐進去系好再開車", "babyshop");
    a.setPendingDest(place);
    return;
  }
  if (model.kind === "ebike" && a.pregnancy.stage === "born") {
    a.say("電瓶車不載寶寶哦，寶寶要坐汽車或小電車的兒童座椅，換個交通方式吧");
    a.setPendingDest(place);
    return;
  }
  if (v.energy < tripEnergy(v)) {
    const fuel = model.kind === "car" ? "加油" : "充電";
    a.say(`${model.name}${energyLabel(v)}只剩 ${Math.round(v.energy)}%，先去車行${fuel}再出發`);
    a.setPendingDest(place);
    return;
  }
  a.setGarage((g) => ({
    ...g,
    owned: g.owned.map((x) => x.uid === v.uid
      ? { ...x, energy: Math.max(0, x.energy - tripEnergy(v)), clean: Math.max(0, x.clean - 4) } : x),
  }));
  a.setArrival("vehicle");
  a.store("home-arrival", "vehicle");
  const drove = a.viewRef.current?.startStreetDrive?.({
    shape: model.shape, color: v.color, dest: place, onArrive: () => goOut(place, dest),
  });
  if (drove) { playDrive(model.kind); a.say(`開著${model.name}沿著小鎮大道前往${placeName}！`); return; }
  startDriveTrip(a, model.shape, v.color, model.kind, carSpotHere(), parkingOf(place), () => goOut(place, dest), placeName);
}

export function runMarketStep(a: UseOutingArgs, step: number) {
  a.closePanel();
  const at = a.doing?.kind === "outing" && a.doing.place === "market" ? a.doing.step : null;
  if (step > MARKET_HOME) return a.begin(null);
  a.begin({ kind: "outing", place: "market", step });
  a.requestFollow();
  if (step === MARKET_HOME - 1 && at !== step) {
    a.setMoney((m) => Math.max(0, m - 65));
    a.recordLedger(-65, "超市買菜結帳", "超市", "小團小鼠", Math.max(0, a.money - 65));
  }
  if (step === MARKET_HOME) a.setFridgeStock({ leftover: 2, fruit: 4, yogurt: 3, drink: 5, ingredient: 4 });
  const byCar = a.arrival === "vehicle" && a.activeVehicle && vehicleKind(a.activeVehicle) !== "ebike";
  if (step === MARKET_HOME - 1 && byCar) {
    a.say(pickLine("trunk-load", [
      "結帳完推購物車到車邊，打開後備箱，菜一袋袋放進車裡，關好後備箱",
      "推車到停車位，後備箱打開，蔬菜水果肉類一袋袋碼好",
      "買好的東西放進後備箱，推車還回去，上車回家",
    ]));
    window.setTimeout(() => dispatchWin("trunk-open", true), 600);
    window.setTimeout(() => dispatchWin("trunk-open", false), 4200);
  } else if (step === MARKET_HOME && byCar) {
    a.say(pickLine("trunk-home", [
      "開車到家，打開後備箱把菜拿出來，搬進廚房放冰箱和櫃子",
      "停好車開後備箱，一袋袋提進廚房，食材歸位冰箱補滿",
      "後備箱的菜搬進屋啦，冰箱櫃子都放好，今晚做大餐",
    ]));
    window.setTimeout(() => dispatchWin("trunk-open", true), 800);
    window.setTimeout(() => dispatchWin("trunk-open", false), 4600);
  } else if (step === MARKET_HOME && a.arrival !== "vehicle") {
    a.say(pickLine("carry-home", ["手提袋子走回家，食材放進冰箱補貨完成", "提著購物袋回家，菜放冰箱、乾貨放櫃子"]));
  } else {
    a.say(MARKET_STEPS[step]!.say);
  }
}

export function runPhotoCheckin(a: UseOutingArgs) {
  if (a.doing?.kind !== "outing") { a.say("先去一個地點，再點拍照打卡哦"); return; }
  const place = a.doing.place;
  const step = PLACE_ACTS[place][a.doing.step]?.step ?? "main";
  const placeLabel = OUTINGS.find((o) => o.id === place)?.label ?? "外面";
  const spot = CHECKIN[place]?.[step] ?? CHECKIN[place]?.main ?? {
    kind: "couple" as PhotoKind, label: `${placeLabel}打卡`, place: placeLabel,
  };
  unlockAudio();
  dispatchWin("photo-pose");
  a.say(`${NAME[a.controlWho]}舉起手機，兩個人擺好姿勢，茄子——`);
  window.setTimeout(() => {
    playShutter();
    a.setPhotoFlash(true);
    window.setTimeout(() => a.setPhotoFlash(false), 280);
    savePhoto(a.controlWho, spot.kind, spot.label, spot.place);
    appendJournal({
      place: spot.place, label: spot.label,
      caption: `${NAME[a.controlWho]}在${spot.place}拍下${spot.label}`,
      mood: moodFromClock(a.clock.hour, a.clock.time, a.weatherRain), who: NAME[a.controlWho],
    });
    a.say(`咔嚓！拍照打卡完成，照片已存入${NAME[a.controlWho]}手機相冊：${spot.place} · ${spot.label}`);
  }, 1500);
}
