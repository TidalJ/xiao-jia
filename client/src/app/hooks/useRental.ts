/* ------------------------------------------------------------------ */
/* Upstairs Rental Domain Hook: list rooms, interview, sign & collect.*/
/* ------------------------------------------------------------------ */

import { useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { pickLine } from "../homeConstants";
import { unlockAudio } from "../../sound";
import { moneyText } from "../../wallet";
import {
  RENTAL_ROOMS, RENT_PERIOD_MS, TENANT_QUESTIONS, rentDateText, tenantById,
  type RentalState, type TenantCandidate,
} from "../../rental";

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
  bump: (patch: { mood?: number }) => void;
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

  return {
    tenantAsked, tenantSays, listRoom, unlistRoom, startTenantInterview, askTenant,
    endTenantInterview, signLease, collectRent, endLease,
  };
}
