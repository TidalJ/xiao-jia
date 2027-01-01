/* ------------------------------------------------------------------ */
/* Upstairs Rental Domain Hook: list rooms, interview, sign & collect.*/
/* ------------------------------------------------------------------ */

import { useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { pickLine } from "../homeConstants";
import { unlockAudio } from "../../sound";
import { moneyText } from "../../wallet";
import {
  RENTAL_ROOMS, RENT_PERIOD_MS, TENANT_QUESTIONS, rentDateText, setTenantEvent, tenantById,
  tenantChatLines, tenantDish, tenantInviteLines,
  type RentalState, type TenantCandidate,
} from "../../rental";
import { PLACE_ACTS } from "../../placeActs";
import type { PlaceId } from "../../sceneTypes";
import type { Once } from "../useOnce";

export interface RentalHookInput {
  rental: RentalState;
  rentalRef: MutableRefObject<RentalState>;
  setRental: Dispatch<SetStateAction<RentalState>>;
  moneyRef: MutableRefObject<number>;
  setMoney: Dispatch<SetStateAction<number>>;
  recordLedger: (amount: number, label: string, place: string, who: string, balanceAfter: number) => void;
  out: boolean;
  goHome: () => void;
  say: (text: string) => void;
  bump: (patch: { mood?: number; hunger?: number }) => void;
  atUpstairs: boolean;
  goOut: (place: PlaceId) => void;
  doThere: (place: PlaceId, step: number, keepTry?: boolean) => void;
  onceRefs: Once["refs"];
  showSpeech: (
    speaker: string, text: string, pitch: number, color: string,
    emotion?: "happy" | "calm" | "cry" | "affection", rate?: number,
  ) => void;
  shuSays: (text: string) => void;
  tuanSays: (text: string) => void;
}

function makeTenantSpeaker(ctx: RentalHookInput) {
  return (c: TenantCandidate, text: string) =>
    ctx.showSpeech(c.name, text, c.build === "shu" ? 1.18 : 0.88, "#41603b", "calm", 0.98);
}

function useLeaseActions(ctx: RentalHookInput) {
  const tenantSays = makeTenantSpeaker(ctx);
  const setRoom = (idx: number, patch: Partial<RentalState["rooms"][number]>) =>
    ctx.setRental((r) => ({ ...r, rooms: r.rooms.map((rm, i) => (i === idx ? { ...rm, ...patch } : rm)) }));

  const signLease = (idx: number, c: TenantCandidate) => {
    unlockAudio();
    const room = RENTAL_ROOMS[idx]!;
    const now = Date.now();
    const before = ctx.moneyRef.current;
    const balance = Math.round((before + room.rent * 2) * 10) / 10;
    ctx.moneyRef.current = balance;
    ctx.setMoney(balance);
    ctx.recordLedger(room.rent, `二樓${room.name}租金（首兩星期，租客${c.name}）`, "二樓出租層", "小團小鼠", Math.round((before + room.rent) * 10) / 10);
    ctx.recordLedger(room.rent, `二樓${room.name}押金（租客${c.name}，退租退還）`, "二樓出租層", "小團小鼠", balance);
    ctx.setRental((r) => ({
      interviewRoom: -1, interviewId: "",
      rooms: r.rooms.map((x, i) => (i === idx
        ? { ...x, status: "occupied" as const, tenantId: c.id, signedAt: now, nextRentAt: now + RENT_PERIOD_MS } : x)),
    }));
    ctx.say(
      `簽約啦！${c.name}搬進二樓${room.name}：首兩星期租金 $${room.rent} 加押金 $${room.rent} 進錢包，`
      + `餘額 ${moneyText(balance)}。下次收租 ${rentDateText(now + RENT_PERIOD_MS)}，每兩星期一次。${c.name}從外樓梯上樓，開始二樓生活啦`,
    );
    window.setTimeout(() => tenantSays(c, pickLine(`tenant-in-${c.id}`, [
      "謝謝小團小鼠！房間家具齊全，我今晚就搬進來，租金每兩星期準時轉。",
      "簽好啦！外樓梯進出好方便，我會把共用廚房浴室收拾乾淨的。",
    ])), 2800);
    ctx.bump({ mood: 10 });
  };

  const collectRent = (idx: number, auto = false): boolean => {
    const state = ctx.rentalRef.current.rooms[idx];
    const room = RENTAL_ROOMS[idx]!;
    const c = tenantById(state?.tenantId);
    if (!state || state.status !== "occupied" || !c) return false;
    if (Date.now() < state.nextRentAt) {
      if (!auto) ctx.say(`二樓${room.name}下次收租是 ${rentDateText(state.nextRentAt)}，每兩星期一次，還沒到哦`);
      return false;
    }
    let periods = 0;
    let next = state.nextRentAt;
    while (next <= Date.now() && periods < 6) { next += RENT_PERIOD_MS; periods += 1; }
    const amount = room.rent * periods;
    const balance = Math.round((ctx.moneyRef.current + amount) * 10) / 10;
    ctx.moneyRef.current = balance;
    ctx.setMoney(balance);
    ctx.recordLedger(amount, `二樓${room.name}租金（租客${c.name}，${periods} 期）`, "二樓出租層", "小團小鼠", balance);
    setRoom(idx, { nextRentAt: next });
    ctx.say(
      `收租啦：二樓${room.name}租客${c.name}交了 $${amount}（${periods} 期，每兩星期一期），`
      + `進錢包餘額 ${moneyText(balance)}。下次收租 ${rentDateText(next)}`,
    );
    window.setTimeout(() => tenantSays(c, pickLine(`tenant-rent-${c.id}`, c.lines)), 2400);
    return true;
  };

  const endLease = (idx: number) => {
    unlockAudio();
    const room = RENTAL_ROOMS[idx]!;
    const c = tenantById(ctx.rental.rooms[idx]?.tenantId);
    if (!c) return;
    const balance = Math.round((ctx.moneyRef.current - room.rent) * 10) / 10;
    ctx.moneyRef.current = balance;
    ctx.setMoney(balance);
    ctx.recordLedger(-room.rent, `二樓${room.name}退租退押金（租客${c.name}）`, "二樓出租層", "小團小鼠", balance);
    setRoom(idx, { status: "empty", tenantId: "", signedAt: 0, nextRentAt: 0 });
    ctx.say(`${c.name}退租啦，押金 $${room.rent} 退還，錢包餘額 ${moneyText(balance)}。二樓${room.name}空出來了，收拾乾淨隨時可以再發布出租`);
    window.setTimeout(() => tenantSays(c, "謝謝小團小鼠這段時間的照顧，二樓住得很舒服。我搬走啦，房間收拾乾淨了。"), 2400);
  };

  return { setRoom, signLease, collectRent, endLease };
}

export function useRental(ctx: RentalHookInput) {
  const [tenantAsked, setTenantAsked] = useState<Record<string, number[]>>({});
  const tenantSays = makeTenantSpeaker(ctx);
  const { setRoom, signLease, collectRent, endLease } = useLeaseActions(ctx);

  const listRoom = (idx: number) => {
    unlockAudio();
    const room = RENTAL_ROOMS[idx]!;
    ctx.setRental((r) => ({
      ...r,
      rooms: r.rooms.map((x, i) => (i === idx
        ? { ...x, status: "listed" as const, tenantId: "", listSeed: x.listSeed + 1 } : x)),
    }));
    ctx.say(`二樓${room.name}發布出租啦：${room.detail}。租金 $${room.rent}/兩星期，押金 $${room.rent}。外樓梯獨立出入口，家具齊全，申請人馬上就來`);
  };

  const unlistRoom = (idx: number) => {
    setRoom(idx, { status: "empty" });
    if (ctx.rental.interviewRoom === idx) ctx.setRental((r) => ({ ...r, interviewRoom: -1, interviewId: "" }));
    ctx.say(`二樓${RENTAL_ROOMS[idx]!.name}先不租了，空著隨時可以再發布`);
  };

  const startTenantInterview = (idx: number, c: TenantCandidate) => {
    unlockAudio();
    ctx.setRental((r) => ({ ...r, interviewRoom: idx, interviewId: c.id }));
    if (ctx.out) ctx.goHome();
    const room = RENTAL_ROOMS[idx]!;
    ctx.say(
      `${c.name}來家裡面試二樓${room.name}啦：${c.age} 歲，${c.job}，週收入 $${c.income}，`
      + `${c.personality}。${c.habits}。小團小鼠坐在客廳提問，聽完再決定簽不簽`,
    );
    window.setTimeout(
      () => tenantSays(c, `小團小鼠你們好，我是${c.name}，做${c.job}。二樓${room.name}我很喜歡，外樓梯獨立出入口太方便了。`),
      2600,
    );
  };

  const askTenant = (c: TenantCandidate, qi: number) => {
    unlockAudio();
    setTenantAsked((m) => ({ ...m, [c.id]: [...new Set([...(m[c.id] ?? []), qi])] }));
    if (qi % 2 === 0) ctx.shuSays(TENANT_QUESTIONS[qi]!);
    else ctx.tuanSays(TENANT_QUESTIONS[qi]!);
    window.setTimeout(() => tenantSays(c, c.answers[qi]!), 3200);
  };

  const endTenantInterview = () => {
    const c = tenantById(ctx.rental.interviewId);
    ctx.setRental((r) => ({ ...r, interviewRoom: -1, interviewId: "" }));
    if (c) ctx.say(`${c.name}面試結束先回去啦，想好了再簽約，或者看看其他申請人`);
  };

  useEffect(() => {
    const check = () => {
      ctx.rentalRef.current.rooms.forEach((room, idx) => {
        if (room.status === "occupied" && Date.now() >= room.nextRentAt) collectRent(idx, true);
      });
    };
    const first = window.setTimeout(check, 3500);
    const timer = window.setInterval(check, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Interacting with a tenant: chat, knock on their door, eat the
     meal they cooked, or remind them about rent. From home they walk
     up the outside stairs first. */
  const upstairsStep = (name: string) => {
    const step = PLACE_ACTS.upstairs.findIndex((a) => a.step === name);
    if (step >= 0) ctx.doThere("upstairs", step, true);
  };
  const tenantInteract = (idx: number, kind: "chat" | "visit" | "meal" | "rent") => {
    const room = RENTAL_ROOMS[idx]!;
    const c = tenantById(ctx.rentalRef.current.rooms[idx]?.tenantId);
    if (!c) { ctx.say(`二樓${room.name}還沒有租客，先發布出租招租吧`); return; }
    unlockAudio();
    const dish = tenantDish(c, Math.floor(Date.now() / 86400000) + idx);
    const arrive = () => {
      if (kind === "chat") {
        setTenantEvent({ kind: "chat", tenantId: c.id, at: Date.now() });
        upstairsStep("tenantChat");
        ctx.say(`在二樓客廳和租客${c.name}聊天，${c.personality}`);
        window.setTimeout(() => tenantSays(c, pickLine(`tenant-chat-${c.id}`, tenantChatLines(c))), 4200);
        ctx.onceRefs.follow = () => {
          setTenantEvent(null);
          ctx.bump({ mood: 8 });
          tenantSays(c, pickLine(`tenant-chat2-${c.id}`, tenantChatLines(c)));
        };
      } else if (kind === "visit") {
        setTenantEvent({ kind: "visit", tenantId: c.id, at: Date.now() });
        upstairsStep(`tenantVisit${idx + 1}`);
        ctx.say(`敲二樓${room.name}的門串門，${c.name}開門招呼`);
        window.setTimeout(() => tenantSays(c, pickLine(`tenant-visit-${c.id}`, [
          `小團小鼠來串門啦！快進來坐，我泡茶給你們，房間我收拾得乾乾淨淨。`,
          `哎呀房東來啦，進來看看，${room.detail}，住得很舒服。`,
          `敲門聲一聽就是你們，進來坐坐，剛烤了點心分你們吃。`,
        ])), 4200);
        ctx.onceRefs.follow = () => {
          setTenantEvent(null);
          ctx.bump({ mood: 9 });
          ctx.say(`在${c.name}房裡喝了茶聊了天，${c.habits}，鄰里關係真好`);
        };
      } else if (kind === "meal") {
        setTenantEvent({ kind: "cook", tenantId: c.id, at: Date.now() });
        upstairsStep("tenantChat");
        tenantSays(c, pickLine(`tenant-invite-${c.id}`, tenantInviteLines(c, dish)));
        ctx.say(`${c.name}在二樓廚房做${dish}，小團小鼠在客廳等，香味飄出來啦`);
        ctx.onceRefs.follow = () => {
          setTenantEvent({ kind: "meal", tenantId: c.id, at: Date.now() });
          upstairsStep("tenantMeal");
          ctx.say(`開飯啦：${dish}上桌，三個人坐下一起吃飯聊天`);
          window.setTimeout(() => tenantSays(c, pickLine(`tenant-meal-${c.id}`, [
            `嚐嚐我做的${dish}，合不合口味？多吃點，別客氣。`,
            `${dish}是我拿手的，你們喜歡我下次再做。`,
            `一起吃飯最開心了，${dish}趁熱吃，涼了就不好吃啦。`,
          ])), 4500);
          ctx.onceRefs.follow = () => {
            setTenantEvent(null);
            ctx.bump({ hunger: 42, mood: 14 });
            ctx.say(`吃飽啦，${c.name}做的${dish}真好吃，謝謝招待，下次請${c.name}下樓吃飯`);
            tenantSays(c, "你們喜歡就好，碗我來洗，你們慢慢走外樓梯下去，小心台階。");
          };
        };
      } else {
        setTenantEvent({ kind: "rent", tenantId: c.id, at: Date.now() });
        upstairsStep("tenantRent");
        const state = ctx.rentalRef.current.rooms[idx]!;
        const due = Date.now() >= state.nextRentAt;
        ctx.say(due
          ? `二樓${room.name}租金到期啦，和${c.name}確認收租 $${room.rent}`
          : `提醒${c.name}：二樓${room.name}下次收租 ${rentDateText(state.nextRentAt)}，$${room.rent} 每兩星期一次`);
        window.setTimeout(() => tenantSays(c, due
          ? pickLine(`tenant-rentdue-${c.id}`, [
            `租金 $${room.rent} 我現在就轉，兩星期一次記得很牢，謝謝提醒。`,
            `到期啦？我馬上轉賬 $${room.rent}，從不拖欠的。`,
          ])
          : pickLine(`tenant-rentsoon-${c.id}`, [
            `記得的，${rentDateText(state.nextRentAt)}轉 $${room.rent}，提前一天就轉好。`,
            `放心，租金我設了自動轉賬，${rentDateText(state.nextRentAt)}準時到。`,
          ])), 4200);
        ctx.onceRefs.follow = () => {
          setTenantEvent(null);
          if (due) collectRent(idx);
          else ctx.bump({ mood: 4 });
        };
      }
    };
    if (ctx.atUpstairs) { arrive(); return; }
    // from home (or elsewhere): go out, climb the outside stairs, then in
    ctx.goOut("upstairs");
    upstairsStep("stairsUp");
    ctx.say(`走外樓梯上二樓找租客${c.name}，獨立出入口不經過一樓`);
    ctx.onceRefs.follow = arrive;
  };

  return {
    tenantAsked, tenantSays, listRoom, unlistRoom, startTenantInterview, askTenant,
    endTenantInterview, signLease, collectRent, endLease, tenantInteract,
  };
}
