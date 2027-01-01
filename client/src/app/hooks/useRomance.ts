/* ------------------------------------------------------------------ */
/* Next-Gen Romance & Grandchild Domain Hook for 小小團.               */
/* ------------------------------------------------------------------ */

import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { babyAgeLabel } from "../../pregnancy";
import { GIFTS, girlById, grandchildMonths, type RomanceState } from "../../romance";
import type { PlaceId } from "../../sceneTypes";

export interface RomanceHookInput {
  romance: RomanceState;
  updateRomance: (fn: (r: RomanceState) => RomanceState) => void;
  money: number;
  moneyRef: MutableRefObject<number>;
  setMoney: Dispatch<SetStateAction<number>>;
  recordLedger: (amount: number, label: string, place: string, who: string, balanceAfter: number) => void;
  closePanel: () => void;
  goOut: (place: PlaceId) => void;
  say: (text: string) => void;
  showSpeech: (
    speaker: string, text: string, pitch: number, color: string,
    emotion?: "happy" | "calm" | "cry" | "affection", rate?: number,
  ) => void;
}

function useDatingActions(ctx: RomanceHookInput) {
  const romanceGirl = girlById(ctx.romance.girlId);
  const girlSays = (g: { name: string }, text: string) =>
    ctx.showSpeech(g.name, text, 1.45, "#b04468", "affection");

  const romanceBump = (delta: number, text: string, reply?: string) => {
    const g = romanceGirl;
    if (!g) return;
    ctx.updateRomance((r) => ({ ...r, affection: Math.max(0, Math.min(100, r.affection + delta)) }));
    ctx.say(text);
    if (reply) window.setTimeout(() => girlSays(g, reply), 1400);
  };

  const meetGirl = (id: string) => {
    const g = girlById(id);
    if (!g) return;
    ctx.updateRomance((r) => ({ ...r, girlId: id, affection: 15, stage: "knowing", dates: 0 }));
    ctx.say(`小小團認識了${g.name}（${g.age} 歲，${g.job}）：${g.personality}。慢慢相處，尊重她的意願。`);
    window.setTimeout(() => girlSays(g, g.hello), 1200);
  };

  const romanceDate = (spot: string, label: string) => {
    const g = romanceGirl;
    if (!g) return;
    const hit = g.dateSpot === spot;
    ctx.updateRomance((r) => ({ ...r, dates: r.dates + 1, affection: Math.min(100, r.affection + (hit ? 14 : 7)) }));
    ctx.closePanel();
    ctx.goOut(spot as PlaceId);
    ctx.say(`小小團和${g.name}去${label}約會${hit ? "，正是她喜歡的地方，她很開心" : "，聊得很愉快"}。`);
    window.setTimeout(() => girlSays(g, hit ? "這裡是我最喜歡的地方，謝謝你記得。" : "今天很開心，謝謝你陪我。"), 2600);
  };

  const romanceGift = (giftId: string) => {
    const g = romanceGirl;
    const gift = GIFTS.find((x) => x.id === giftId);
    if (!g || !gift) return;
    if (ctx.money < gift.cost) { ctx.say(`錢包不夠買${gift.name}（$${gift.cost}），先賺點錢吧`); return; }
    const hit = g.likes.includes(giftId);
    ctx.setMoney((m) => { const v = m - gift.cost; ctx.moneyRef.current = v; return v; });
    ctx.recordLedger(-gift.cost, `小小團送${g.name}${gift.name}`, "戀愛", "小小團", ctx.moneyRef.current);
    romanceBump(
      hit ? 15 : 5,
      `小小團送${g.name}${gift.name}${hit ? "，正中她的喜好" : "，她禮貌地收下了"}`,
      hit ? "哇，你怎麼知道我喜歡這個！謝謝你。" : "謝謝你的心意。",
    );
  };

  const romanceTalk = (style: string, line: string) => {
    const g = romanceGirl;
    if (!g) return;
    const hit = g.talkStyle === style;
    romanceBump(hit ? 12 : 5, `小小團對${g.name}說：「${line}」`, hit ? "和你聊天總是很舒服。" : "嗯嗯，我在聽。");
  };

  const meetParents = () => {
    const g = romanceGirl;
    if (!g) return;
    romanceBump(10, `小小團帶${g.name}回家見小鼠小团，媽媽做了一桌菜，爸爸聊得很開心。`);
    window.setTimeout(() => girlSays(g, "叔叔阿姨好，你們家好溫暖，libie 也好可愛。"), 1500);
    window.setTimeout(() => ctx.showSpeech("小鼠", "這孩子真懂事，小小團你要好好對人家。", 1.35, "#b04468", "affection"), 5600);
  };

  return { romanceGirl, girlSays, meetGirl, romanceDate, romanceGift, romanceTalk, meetParents };
}

function useMilestoneActions(ctx: RomanceHookInput) {
  const romanceGirl = girlById(ctx.romance.girlId);
  const girlSays = (g: { name: string }, text: string) =>
    ctx.showSpeech(g.name, text, 1.45, "#b04468", "affection");

  const confess = () => {
    const g = romanceGirl;
    if (!g) return;
    if (ctx.romance.affection >= 60) {
      ctx.updateRomance((r) => ({ ...r, stage: "dating" }));
      ctx.say(`小小團向${g.name}表白，她答應了！兩人正式戀愛，繼續約會互動吧。`);
      window.setTimeout(() => girlSays(g, g.acceptLine), 1300);
      return;
    }
    ctx.updateRomance((r) => ({
      ...r, stage: "none", girlId: "", affection: 0, dates: 0, rejectedIds: [...r.rejectedIds, g.id],
    }));
    ctx.say(`${g.name}禮貌地拒絕了小小團。小小團有點傷心，回家找爸爸媽媽。感情不能強迫，可以再認識別人。`);
    window.setTimeout(() => girlSays(g, g.rejectLine), 1300);
    window.setTimeout(() => ctx.showSpeech("小鼠", "沒關係，媽媽抱抱。喜歡一個人要尊重她，你做得很好。", 1.35, "#b04468", "affection"), 5600);
    window.setTimeout(() => ctx.showSpeech("小團", "爸爸陪你散散步，下一個會更好。", 0.95, "#41603b", "calm"), 9600);
  };

  const propose = () => {
    const g = romanceGirl;
    if (!g) return;
    if (ctx.romance.affection >= 85 && ctx.romance.dates >= 3) {
      ctx.updateRomance((r) => ({ ...r, stage: "married" }));
      ctx.say(`小小團向${g.name}求婚，她答應啦！全家去公園舉行婚禮，兩人結婚成家，住在二樓，常常回家吃飯。`);
      window.setTimeout(() => { ctx.closePanel(); ctx.goOut("play"); }, 2400);
      window.setTimeout(() => girlSays(g, "我願意！以後我們一起把日子過好。"), 1300);
      window.setTimeout(() => ctx.showSpeech("小鼠", "小小團成家了，媽媽又開心又捨不得。", 1.35, "#b04468", "affection"), 5600);
      return;
    }
    ctx.updateRomance((r) => ({ ...r, affection: Math.max(0, r.affection - 5) }));
    ctx.say(`${g.name}還沒準備好，溫柔地說再等等。小小團尊重她，繼續好好相處。`);
    window.setTimeout(() => girlSays(g, "謝謝你，我想再相處一段時間，確定了再答應你，好嗎？"), 1300);
  };

  const welcomeGrandchild = () => {
    if (ctx.romance.stage !== "married" || ctx.romance.grandchildBornAt > 0) return;
    if (!ctx.romance.grandchildDueAt) {
      ctx.updateRomance((r) => ({ ...r, grandchildDueAt: Date.now() }));
      ctx.say(`好消息：${romanceGirl?.name ?? "伴侶"}懷孕啦！小小團陪她產檢，小鼠小团準備做爺爺奶奶，買好嬰兒用品。`);
      window.setTimeout(() => girlSays(romanceGirl ?? { name: "伴侶" }, "寶寶在肚子裡動了一下，好期待見到他。"), 1500);
      return;
    }
    ctx.updateRomance((r) => ({ ...r, grandchildBornAt: Date.now() }));
    ctx.say(
      `小小團和${romanceGirl?.name ?? "伴侶"}的孩子出生啦，叫${ctx.romance.grandchildName}！`
      + "小鼠小团做爺爺奶奶了，抱著孫輩笑得合不攏嘴。孫輩也會按 1 小時長 1 個月長大。",
    );
    window.setTimeout(() => ctx.showSpeech("小鼠", "奶奶抱抱，乖乖的，和小小團小時候一模一樣。", 1.35, "#b04468", "affection"), 1500);
    window.setTimeout(() => ctx.showSpeech("小團", "爺爺在這裡，以後爺爺陪你玩。", 0.95, "#41603b", "happy"), 5600);
  };

  const holdGrandchild = () => {
    try { localStorage.setItem("home-hold-grandchild", String(Date.now() + 25_000)); } catch { /* ignore */ }
    const gm = grandchildMonths(ctx.romance);
    ctx.say(`爺爺奶奶抱著${ctx.romance.grandchildName}（${babyAgeLabel(gm)}），餵奶、拍嗝、講故事，幫小小團小兩口照顧孩子。`);
    window.setTimeout(() => ctx.showSpeech("小鼠", "孫輩在懷裡睡得香香的，奶奶最幸福了。", 1.35, "#b04468", "affection"), 1400);
  };

  return { confess, propose, welcomeGrandchild, holdGrandchild };
}

export function useRomance(ctx: RomanceHookInput) {
  return { ...useDatingActions(ctx), ...useMilestoneActions(ctx) };
}
