/* ------------------------------------------------------------------ */
/* Baby Care, Night Crying & Pregnancy Symptoms Domain Hook.          */
/* ------------------------------------------------------------------ */

import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { localNow } from "../homeClock";
import { pickLine } from "../homeConstants";
import { babyItemById } from "../../babyshop";
import { BABY_MAX_MONTHS, babyAgeLabel, babyAgeNow, babyStage, type PregnancyState } from "../../pregnancy";
import { NAME } from "../../scenes";
import type { Who } from "../../sceneTypes";
import { playBabyCoo, playBabyCry, playMorningSickness, playYawn, unlockAudio } from "../../sound";
import type { OwnAction } from "./useHospitalJourney";

export interface BabySymptomsInput {
  pregnancy: PregnancyState;
  pregnancyRef: MutableRefObject<PregnancyState>;
  updatePregnancy: (fn: (p: PregnancyState) => PregnancyState) => void;
  babyItemIds: string[];
  isOuting: boolean;
  say: (text: string) => void;
  bump: (patch: { mood?: number; energy?: number }) => void;
  setOwn: Dispatch<SetStateAction<Partial<Record<Who, OwnAction>>>>;
  showSpeech: (
    speaker: string, text: string, pitch: number, color: string,
    emotion?: "happy" | "calm" | "cry" | "affection", rate?: number,
  ) => void;
  shuSays: (text: string, emotion?: "happy" | "cry" | "affection") => void;
  tuanSays: (text: string, emotion?: "happy" | "cry" | "affection") => void;
}

function runMorningSickness(ctx: BabySymptomsInput, done: () => void) {
  ctx.shuSays(pickLine("sick-shu", [
    "唔……胃裡翻翻的，我想吐……",
    "等一下，我有點噁心，捂著嘴去廁所……",
    "聞到味道就想吐，寶寶你乖一點嘛……",
  ]), "cry");
  ctx.say("小鼠臉色不舒服，捂著嘴小跑去廁所，小團趕緊跟在後面");
  ctx.setOwn((all) => ({
    ...all,
    shu: { label: "孕吐", scene: { spot: "flush.shu" as const, pose: "crouch" as const, action: "tissue" as const }, seconds: 16 },
    tuan: { label: "陪著拍背", scene: { spot: "flush.tuan" as const, pose: "stand" as const, action: "talk" as const }, seconds: 16 },
  }));
  window.setTimeout(() => {
    playMorningSickness(0.5);
    ctx.say("小鼠扶著馬桶吐了一陣，小團在旁邊輕輕拍她的背");
    ctx.tuanSays(pickLine("sick-tuan", [
      "慢慢來，我拍拍背。吐完漱漱口，我給你倒溫水。",
      "我在這裡，扶著你。頭三個月辛苦你了，寶寶也在努力長大。",
      "不急，喘口氣。水在這裡，小口小口喝。",
    ]), "affection");
  }, 4200);
  window.setTimeout(() => {
    ctx.setOwn((all) => ({
      ...all,
      shu: { label: "漱口喝水", scene: { spot: "vanity.shu" as const, pose: "stand" as const, action: "drink" as const }, seconds: 10 },
    }));
    ctx.shuSays(pickLine("sick-better", [
      "好一點了……喝口溫水，胃裡舒服多了。",
      "吐完輕鬆些。謝謝你陪我，拍背很有用。",
      "嗯，緩過來了。想吃一點清淡的蘇打餅乾。",
    ]), "affection");
    ctx.say("小鼠漱口喝了溫水，臉色慢慢恢復，小團扶她回來休息");
  }, 9500);
  window.setTimeout(() => {
    ctx.setOwn((all) => ({ ...all, shu: undefined, tuan: undefined }));
    ctx.bump({ energy: -3, mood: 2 });
    done();
  }, 15000);
}

function runSleepySymptom(ctx: BabySymptomsInput, hour: number, done: () => void) {
  playYawn(0.45);
  const napTime = (hour >= 13 && hour < 16) || hour >= 21;
  ctx.shuSays(pickLine("sleepy-shu", napTime ? [
    "哈啊……好睏，眼睛都睜不開了，我想睡一會兒。",
    "懷孕以後好容易困，沙發借我躺一下下。",
    "睏意來了，寶寶說媽媽要休息啦。",
  ] : [
    "哈啊……又打哈欠了，懷孕真的好容易困。",
    "眼皮好重，昨晚明明睡夠了還是睏。",
    "我先靠一下，緩一緩再繼續。",
  ]), "affection");
  if (napTime) {
    ctx.say(hour >= 21 ? "小鼠困得直打哈欠，今晚早點睡，小團陪她在沙發上先眯一會兒" : "小鼠睏了，去沙發午睡一會兒，小團輕輕給她蓋毯子");
    ctx.setOwn((all) => ({
      ...all,
      shu: { label: "孕期午睡", scene: { spot: "sofa.shu" as const, pose: "lounge" as const, action: null }, seconds: 26 },
      tuan: { label: "陪著休息", scene: { spot: "sofa.tuan" as const, pose: "lounge" as const, action: "talk" as const }, seconds: 26 },
    }));
    window.setTimeout(() => {
      ctx.tuanSays(pickLine("sleepy-tuan", [
        "睡吧，我在旁邊守著，醒了叫我。",
        "毯子蓋好，慢慢睡，不用趕時間。",
        "寶寶和媽媽一起休息，我去倒杯水放旁邊。",
      ]), "affection");
    }, 5000);
    window.setTimeout(() => {
      ctx.setOwn((all) => ({ ...all, shu: undefined, tuan: undefined }));
      ctx.bump({ energy: 8, mood: 3 });
      done();
    }, 26000);
    return;
  }
  ctx.tuanSays(pickLine("sleepy-tuan2", [
    "困了就靠著我休息一下，別硬撐。",
    "要不要去沙發躺一會兒？我陪你。",
    "懷孕容易困很正常，累了就睡，家裡有我。",
  ]), "affection");
  ctx.say("小鼠打了個大哈欠，靠著小團休息了一會兒");
  window.setTimeout(() => { ctx.bump({ energy: 2 }); done(); }, 6000);
}

function runHungrySymptom(ctx: BabySymptomsInput, weeks: number, done: () => void) {
  const food = pickLine("hungry-food", weeks < 12
    ? ["蘇打餅乾", "熱牛奶", "一小碗白粥", "蘋果片"]
    : weeks < 28
      ? ["小餛飩", "紅棗湯", "全麥三明治", "酸奶加堅果", "蒸蛋羹"]
      : ["小碗麵條", "紅豆湯", "牛奶加燕麥", "水果拼盤", "小籠包"]);
  ctx.shuSays(pickLine("hungry-shu", [
    `肚子咕咕叫了，我想吃${food}……`,
    `又餓了，寶寶長得快。想吃一點${food}。`,
    `餓得有點心慌，想吃${food}，可以嗎？`,
  ]), "affection");
  ctx.say(`小鼠餓了想加餐，小團去廚房準備${food}`);
  ctx.setOwn((all) => ({
    ...all,
    tuan: { label: "準備加餐", scene: { spot: "stove.tuan" as const, pose: "stand" as const, action: "wipe" as const }, seconds: 14 },
    shu: { label: "等加餐", scene: { spot: "dining.shu" as const, pose: "sit" as const, action: "talk" as const }, seconds: 14 },
  }));
  window.setTimeout(() => {
    ctx.tuanSays(pickLine("hungry-tuan", [
      `${food}好了，趁熱慢慢吃，不夠我再做。`,
      `來，你的${food}。懷孕容易餓，餓了就跟我說。`,
      `${food}端來啦，寶寶和媽媽一起補充營養。`,
    ]), "affection");
    ctx.setOwn((all) => ({
      ...all,
      tuan: { label: "陪吃加餐", scene: { spot: "dining.tuan" as const, pose: "sit" as const, action: "talk" as const }, seconds: 14 },
      shu: { label: "吃加餐", scene: { spot: "dining.shu" as const, pose: "sit" as const, action: "eat" as const }, seconds: 14 },
    }));
    ctx.say(`小鼠開心吃著${food}，小團坐在對面陪她`);
  }, 7000);
  window.setTimeout(() => {
    ctx.shuSays(pickLine("hungry-full", [
      "吃飽了，肚子暖暖的，寶寶也安靜啦。",
      "嗯，滿足。謝謝你隨時給我做吃的。",
      "加餐真幸福，餓的感覺沒有了。",
    ]), "happy");
    ctx.setOwn((all) => ({ ...all, shu: undefined, tuan: undefined }));
    ctx.bump({ mood: 5, energy: 3 });
    done();
  }, 16000);
}

function useNightCryEffect(ctx: BabySymptomsInput) {
  const nightCryRef = useRef<{ running: boolean; nextAt: number; turn: Who; care: number }>(
    { running: false, nextAt: 0, turn: "shu", care: 0 },
  );
  useEffect(() => {
    const tick = () => {
      const st = nightCryRef.current;
      if (st.running || ctx.pregnancyRef.current.stage !== "born" || ctx.isOuting) return;
      const hour = localNow().hour;
      if (!(hour >= 23 || hour < 7)) return;
      const months = babyAgeNow(ctx.pregnancyRef.current);
      if (months >= 24) return;
      const now = Date.now();
      if (!st.nextAt) { st.nextAt = now + (months < 3 ? 20000 : months < 12 ? 45000 : 90000); return; }
      if (now < st.nextAt) return;
      const chance = months < 3 ? 0.85 : months < 6 ? 0.6 : months < 12 ? 0.35 : 0.15;
      if (Math.random() > chance) { st.nextAt = now + 60000; return; }
      st.running = true;
      const who = st.turn;
      st.turn = who === "shu" ? "tuan" : "shu";
      const careKind = ["抱起安撫", "餵奶", "換尿布"][st.care % 3]!;
      st.care += 1;
      const items = ctx.babyItemIds.map((id) => babyItemById(id));
      const itemName = careKind === "餵奶"
        ? items.find((i) => i?.id.includes("bottle") || i?.id.includes("formula"))?.name
        : careKind === "換尿布"
          ? items.find((i) => i?.id.includes("diaper") || i?.id.includes("wipes"))?.name
          : items.find((i) => i?.id.includes("blanket") || i?.id.includes("teddy"))?.name;
      playBabyCry(0.5);
      ctx.say(`半夜寶寶哭了，嗚哇嗚哇。${NAME[who]}被吵醒，揉揉眼睛起床去嬰兒床邊`);
      window.setTimeout(() => {
        ctx.setOwn((all) => ({
          ...all, [who]: { label: `半夜${careKind}`, scene: { spot: `bedside.${who}` as const, pose: "stand" as const, action: "carry" as const }, seconds: 14 },
        }));
        if (who === "shu") {
          ctx.shuSays(pickLine("night-shu", ["寶寶不哭不哭，媽媽來了，抱抱哦。", "乖，媽媽在這裡。是不是餓了，慢慢喝奶。", "哦哦，不哭了，換好尿布就舒服啦。"]), "affection");
        } else {
          ctx.tuanSays(pickLine("night-tuan", ["寶寶乖，爸爸來了。抱起來搖一搖，不哭了哦。", "來，爸爸餵奶，慢慢喝，喝完就睡覺覺。", "尿布換好了，屁屁乾爽。寶寶最乖了，睡吧。"]), "affection");
        }
        ctx.say(`${NAME[who]}在嬰兒床邊${careKind}${itemName ? `，用上母嬰店買的${itemName}` : ""}，輕輕拍著寶寶`);
      }, 2600);
      window.setTimeout(() => playBabyCry(0.32, true), 6500);
      window.setTimeout(() => {
        playBabyCoo(0.45);
        ctx.say(`寶寶慢慢不哭了，咿呀兩聲，重新睡著。${NAME[who]}輕手輕腳回床，兩人繼續睡覺`);
        ctx.setOwn((all) => ({ ...all, [who]: undefined }));
        ctx.bump({ energy: -3, mood: 4 });
        st.running = false;
        const gap = months < 3 ? 150000 : months < 6 ? 240000 : months < 12 ? 420000 : 720000;
        st.nextAt = Date.now() + gap + Math.random() * 60000;
      }, 12500);
    };
    const t = window.setInterval(tick, 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.isOuting, ctx.babyItemIds]);
}

function usePregnancySymptomsEffect(ctx: BabySymptomsInput) {
  const symptomRef = useRef({ running: false, sickAt: 0, sleepyAt: 0, hungryAt: 0 });
  useEffect(() => {
    const tick = () => {
      const st = symptomRef.current;
      const preg = ctx.pregnancyRef.current;
      if (st.running || preg.stage !== "pregnant" || ctx.isOuting) return;
      const hour = localNow().hour;
      if (hour < 7 || hour >= 23) return;
      const now = Date.now(), weeks = preg.weeks;
      if (!st.sickAt) {
        st.sickAt = now + 60000 + Math.random() * 60000;
        st.sleepyAt = now + 90000 + Math.random() * 90000;
        st.hungryAt = now + 120000 + Math.random() * 120000;
        return;
      }
      if (weeks < 12 && now >= st.sickAt) {
        st.sickAt = now + 240000 + Math.random() * 180000;
        if (Math.random() > (weeks < 10 ? 0.85 : 0.45)) return;
        st.running = true;
        runMorningSickness(ctx, () => { st.running = false; });
        return;
      }
      if (now >= st.sleepyAt) {
        const strong = weeks < 12 || weeks >= 28;
        st.sleepyAt = now + (strong ? 180000 : 300000) + Math.random() * 120000;
        if (Math.random() > (strong ? 0.85 : 0.6)) return;
        st.running = true;
        runSleepySymptom(ctx, hour, () => { st.running = false; });
        return;
      }
      if (now >= st.hungryAt) {
        const strong = weeks >= 12;
        st.hungryAt = now + (strong ? 240000 : 360000) + Math.random() * 120000;
        if (Math.random() > (strong ? 0.85 : 0.55)) return;
        st.running = true;
        runHungrySymptom(ctx, weeks, () => { st.running = false; });
      }
    };
    const t = window.setInterval(tick, 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.isOuting]);
}

export function useBabyAndSymptoms(ctx: BabySymptomsInput) {
  useNightCryEffect(ctx);
  usePregnancySymptomsEffect(ctx);

  const careBaby = () => {
    unlockAudio();
    if (ctx.pregnancy.stage !== "born") { ctx.say("寶寶還沒出生，先去醫院一步步來哦"); return; }
    const months = babyAgeNow(ctx.pregnancy);
    const stage = babyStage(months);
    const next = Math.min(BABY_MAX_MONTHS, months + 1);
    const nextStage = babyStage(next);
    const owned = ctx.babyItemIds.map((id) => babyItemById(id)).filter(Boolean);
    const helper = months < 6
      ? owned.find((i) => i!.id.includes("bottle") || i!.id.includes("formula"))
      : owned.find((i) => i!.id.includes("toy") || i!.id.includes("blanket") || i!.id.includes("stroller"));
    ctx.updatePregnancy((p) => ({ ...p, babyAgeMonths: next, babyAgeAt: Date.now() }));
    ctx.bump({ mood: 10, energy: -4 });
    ctx.say(
      `${stage.care}${helper ? `，用上母嬰店買的${helper!.name}` : ""}。寶寶現在${babyAgeLabel(next)}，`
      + `${nextStage.label}：${nextStage.line}${nextStage.label !== stage.label ? "，長大啦，進入新階段！" : ""}`,
    );
    if (next < 12) playBabyCoo(0.45);
    else {
      ctx.showSpeech("寶寶", pickLine("baby-talk", next < 24
        ? ["媽媽！爸爸！抱抱！", "咿呀，球球，玩！", "奶奶，喝奶奶！"]
        : ["媽媽爸爸，我們一起玩積木好不好？", "我會自己走路啦，看我看我！", "libie 姐姐，陪我玩嘛。"]),
      1.8, "#b34f68", "happy", 1.05);
    }
    window.setTimeout(() => ctx.shuSays(pickLine("care-shu", [
      `寶寶${babyAgeLabel(next)}啦，${nextStage.care}，慢慢長大哦。`,
      `看，寶寶${nextStage.label}了。媽媽陪你，爸爸也陪你。`,
      `照顧寶寶真幸福，${nextStage.line}。`,
    ]), "affection"), 2400);
  };

  return { careBaby };
}
