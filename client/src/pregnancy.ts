/* 小鼠懷孕流程: 驗孕兩條線 -> B超看寶寶（揭曉隨機性別）-> 產檢週數推進、
   肚子慢慢變大 -> 上課學照顧寶寶 -> 產房生產 -> 寶寶出生（隨機性格，
   行為跟性格走）。State lives in localStorage (App); this module also
   holds the visual copy the 3D actors read every frame (belly size,
   baby in the crib). */
export type BabyGender = "boy" | "girl";
export type PregnancyStage = "none" | "pregnant" | "born";

export interface PregnancyState {
  stage: PregnancyStage;
  /** Gestational weeks; belly grows with this. */
  weeks: number;
  /** Decided at random when the test turns positive. */
  gender: BabyGender;
  /** Revealed at the ultrasound (or at delivery if never scanned). */
  genderRevealed: boolean;
  /** Decided at random, shown after birth; behaviour follows it. */
  personality: string;
  checkups: number;
  ultrasoundDone: boolean;
  classDone: boolean;
  bornAt: number;
}

export const freshPregnancy = (): PregnancyState => ({
  stage: "none", weeks: 0, gender: "girl", genderRevealed: false,
  personality: "", checkups: 0, ultrasoundDone: false, classDone: false, bornAt: 0,
});

/** Random gender, decided once per pregnancy. */
export const randomGender = (): BabyGender => (Math.random() < 0.5 ? "boy" : "girl");
export const genderLabel = (g: BabyGender): string => (g === "boy" ? "男寶寶" : "女寶寶");

export interface Personality {
  id: string; label: string; desc: string;
  /** How the baby behaves in the crib: kicking, crying, laughing, sleeping (0..1). */
  kick: number; cry: number; laugh: number; sleep: number;
  /** What they say about the baby. */
  lines: string[];
}
export const PERSONALITIES: Personality[] = [
  { id: "lively", label: "活潑好動", desc: "小手小腳踢個不停，醒著就想玩", kick: 1, cry: 0.25, laugh: 0.8, sleep: 0.2,
    lines: ["寶寶又踢被子啦，活潑得不得了", "小腳丫蹬蹬蹬，以後肯定愛運動", "寶寶揮著小手，要人陪玩"] },
  { id: "calm", label: "安靜乖巧", desc: "很少哭鬧，靜靜看著爸爸媽媽", kick: 0.25, cry: 0.1, laugh: 0.45, sleep: 0.55,
    lines: ["寶寶安安靜靜的，眼睛亮亮看著我們", "乖寶寶，喝完奶就自己玩手指", "寶寶輕輕哼哼，心情很好"] },
  { id: "smiley", label: "愛笑", desc: "一逗就咯咯笑，笑聲甜甜的", kick: 0.55, cry: 0.15, laugh: 1, sleep: 0.3,
    lines: ["寶寶咯咯笑啦，太可愛了", "小團一做鬼臉，寶寶就笑出聲", "寶寶笑得眼睛彎彎，像小鼠"] },
  { id: "curious", label: "好奇寶寶", desc: "東看西看，對什麼都好奇", kick: 0.6, cry: 0.2, laugh: 0.6, sleep: 0.25,
    lines: ["寶寶盯著 libie 看，好奇得很", "寶寶轉著小腦袋，到處看新鮮事", "聽到聲音寶寶就豎起耳朵"] },
  { id: "clingy", label: "黏人精", desc: "喜歡被抱著，一放下就哼哼", kick: 0.4, cry: 0.75, laugh: 0.5, sleep: 0.35,
    lines: ["寶寶哼哼要抱抱，黏人精一個", "一抱起來寶寶就不哭了，喜歡貼貼", "寶寶抓著小鼠的手指不放"] },
  { id: "sleepy", label: "愛睡覺", desc: "吃飽就睡，睡得香香的", kick: 0.15, cry: 0.1, laugh: 0.3, sleep: 1,
    lines: ["寶寶睡得香香的，小嘴還動一動", "寶寶又睡著啦，夢裡肯定有奶喝", "噓，寶寶睡覺，我們小聲點"] },
];
export const randomPersonality = (): Personality =>
  PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)] ?? PERSONALITIES[0]!;
export const personalityById = (id: string): Personality =>
  PERSONALITIES.find((p) => p.id === id) ?? PERSONALITIES[1]!;

/** Belly radius by weeks: barely there at 6, round by 36. */
export const bellyScale = (weeks: number): number =>
  weeks <= 0 ? 0 : Math.min(1, Math.max(0.12, (weeks - 6) / 32));

/** What the doctor says at each stage of the journey. */
export const weekNote = (weeks: number): string =>
  weeks < 12 ? "寶寶還很小，要好好休息，補充葉酸"
  : weeks < 20 ? "寶寶心跳很有力，肚子開始慢慢變大了"
  : weeks < 28 ? "寶寶會踢肚子了，記得數胎動"
  : weeks < 36 ? "寶寶長得很快，準備好待產包"
  : "寶寶足月了，隨時準備迎接寶寶出生";

/* ---- visual copy for the 3D actors ---- */
export interface PregnancyVisual {
  stage: PregnancyStage; weeks: number; gender: BabyGender; personality: string;
}
let visual: PregnancyVisual = { stage: "none", weeks: 0, gender: "girl", personality: "" };
export const setPregnancyVisual = (s: PregnancyState): void => {
  visual = { stage: s.stage, weeks: s.weeks, gender: s.gender, personality: s.personality };
};
export const getPregnancyVisual = (): PregnancyVisual => visual;
