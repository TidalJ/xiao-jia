/* 小鼠懷孕流程: 驗孕隨機成功（兩條線，開心抱抱）或沒成功（一條線，
   傷心安慰，可以再試）-> B超醫生面對兩人說結果（揭曉隨機性別）->
   產檢週數推進、肚子慢慢變大 -> 老師出聲講課學照顧寶寶 -> 產房生產
   -> 寶寶出生（隨機性格，行為跟性格走）。State lives in localStorage
   (App); this module also holds the visual copy the 3D actors read
   every frame (belly size, baby in the crib, test result sign). */
export type BabyGender = "boy" | "girl";
export type PregnancyStage = "none" | "pregnant" | "born";
/** How the last pregnancy test turned out; "" = not tested yet. */
export type TestResult = "" | "positive" | "negative";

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
  /** How many times they have taken the test, and how the last one went. */
  testAttempts: number;
  lastTest: TestResult;
  lastTestAt: number;
  /** Baby's age in months when last stamped (babyAgeAt, epoch ms).
      The baby then keeps growing with real time — one real day is one
      month in the home — and caring for the baby grows them a month
      too, the way a check-up advances the pregnancy eight weeks.
      Both phones read the same shared state, so they always see the
      same baby at the same age. 小團 and 小鼠 themselves never age. */
  babyAgeMonths: number;
  babyAgeAt: number;
  /** Last shared-state write (epoch ms); newer wins between phones. */
  updatedAt: number;
}

export const freshPregnancy = (): PregnancyState => ({
  stage: "none", weeks: 0, gender: "girl", genderRevealed: false,
  personality: "", checkups: 0, ultrasoundDone: false, classDone: false, bornAt: 0,
  testAttempts: 0, lastTest: "", lastTestAt: 0,
  babyAgeMonths: 0, babyAgeAt: 0, updatedAt: 0,
});

/** Each test is a fresh coin toss: pregnant, or not this time. */
export const PREGNANCY_TEST_CHANCE = 0.5;
export const randomTestResult = (): Exclude<TestResult, ""> =>
  Math.random() < PREGNANCY_TEST_CHANCE ? "positive" : "negative";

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

/** Belly size by weeks (0..1): barely there in the first trimester,
    a clear bump in the second, a big round belly in the third.
    After delivery the stage leaves "pregnant" and the belly is gone. */
export const bellyScale = (weeks: number): number => {
  if (weeks <= 0) return 0;
  if (weeks < 12) return 0.05 + (weeks / 12) * 0.13; // 孕早期：小隆起
  if (weeks < 28) return 0.18 + ((weeks - 12) / 16) * 0.47; // 孕中期：明顯隆起
  return Math.min(1, 0.65 + ((weeks - 28) / 12) * 0.35); // 孕晚期：大而圓，38週一眼看得出
};
export const bellyStageLabel = (weeks: number): string =>
  weeks < 12 ? "孕早期，肚子還不明顯"
  : weeks < 28 ? "孕中期，肚子隆起來了"
  : "孕晚期，大肚子圓圓的，走路慢慢的";

/** What the doctor says at each stage of the journey. */
export const weekNote = (weeks: number): string =>
  weeks < 12 ? "寶寶還很小，要好好休息，補充葉酸"
  : weeks < 20 ? "寶寶心跳很有力，肚子開始慢慢變大了"
  : weeks < 28 ? "寶寶會踢肚子了，記得數胎動"
  : weeks < 36 ? "寶寶長得很快，準備好待產包"
  : "寶寶足月了，隨時準備迎接寶寶出生";

/* ---- the baby grows up (小團 and 小鼠 stay exactly as they are) ---- */

/** Pinky decided 小小團 grows all the way up: kindergarten, primary,
    secondary, university graduation, work, love, marriage and a home
    of her own. Cap at 30 years old (360 months = 15 real days at
    1 hour per month); 小團 and 小鼠 never age. */
export const BABY_MAX_MONTHS = 360;
/** Pinky chose faster growth (v79): one real hour is one month of baby
    age — 12 hours to one year old, 48 hours to the four-year cap.
    小團 and 小鼠 never age. */
export const babyAgeNow = (s: PregnancyState, now = Date.now()): number => {
  if (s.stage !== "born") return 0;
  const stamped = s.babyAgeAt > 0 ? s.babyAgeAt : s.bornAt;
  const grown = stamped > 0 ? Math.max(0, (now - stamped) / 3_600_000) : 0;
  return Math.min(BABY_MAX_MONTHS, Math.max(0, (s.babyAgeMonths ?? 0) + grown));
};
/** Where 小小團 sleeps at night, by age: the solid-wood crib beside
    the master bed until 2 years old, then the guest-room bed. Shown
    in the hospital panel so the thresholds are checkable in game. */
export const CRIB_MAX_MONTHS = 24;
export const sleepPlace = (months: number): { id: "crib" | "guestBed"; label: string } =>
  months < CRIB_MAX_MONTHS
    ? { id: "crib", label: "主臥實木嬰兒床（大床旁邊）" }
    : { id: "guestBed", label: "客房床（自己的房間）" };
export const SLEEP_RULE = "睡覺門檻：0–2 歲睡主臥大床旁的實木嬰兒床，2 歲起睡客房床；晚上 10 點到早上 7 點躺進去蓋被睡覺";
export const babyAgeLabel = (months: number): string => {
  const m = Math.floor(months);
  if (m < 1) return "新生兒，剛出生不久";
  if (m < 12) return `${m} 個月大`;
  const y = Math.floor(m / 12), rest = m % 12;
  return rest ? `${y} 歲 ${rest} 個月` : `${y} 歲`;
};

/** The one identity line for 小小團, derived only from her age in
    months: banner, tap title, hospital panel and the 3D nameplate all
    read this, so they can never disagree about how old she is. */
export const babyIdentity = (months: number): string =>
  `小小團 · ${babyAgeLabel(months)} · ${babyStage(months).label}階段`;

export interface BabyStage {
  id: "newborn" | "sit" | "crawl" | "stand" | "toddle" | "toddler" | "child"
    | "kindergarten" | "primary" | "secondary" | "university" | "work" | "married";
  label: string;
  /** How 小團 and 小鼠 look after the baby at this age. */
  care: string;
  /** What the baby does / says at this age. */
  line: string;
  /** Standing height in world units (the parents are about 1.3). */
  height: number;
}
export const babyStage = (months: number): BabyStage =>
  months < 3 ? { id: "newborn", label: "新生兒", care: "抱在懷裡餵奶、拍嗝，躺嬰兒床睡覺", line: "寶寶在懷裡睡得香香的，小嘴動一動", height: 0.34 }
  : months < 6 ? { id: "sit", label: "會翻身、學坐", care: "抱著餵奶，扶著練習坐起來", line: "寶寶咿咿呀呀，扶著能坐一會兒啦", height: 0.44 }
  : months < 9 ? { id: "crawl", label: "會坐、會爬", care: "餵輔食，陪寶寶在地上爬來爬去", line: "寶寶自己坐得穩穩的，爬得飛快", height: 0.52 }
  : months < 12 ? { id: "stand", label: "扶站、學走路", care: "牽著小手學走路，餵飯擦嘴巴", line: "寶寶扶著站起來，搖搖晃晃邁步子", height: 0.6 }
  : months < 18 ? { id: "toddle", label: "幼兒學走路、學說話", care: "牽手慢慢走，餵飯，教寶寶說話", line: "寶寶會叫爸爸媽媽啦，走路一搖一擺", height: 0.7 }
  : months < 36 ? { id: "toddler", label: "幼兒自己走動說話", care: "陪玩、講故事，牽手去散步", line: "寶寶自己走來走去，話越來越多", height: 0.84 }
  : months < 48 ? { id: "child", label: "小朋友", care: "陪玩、讀繪本，一起去公園玩", line: "寶寶長成小朋友啦，會跑會跳會講故事", height: 0.98 }
  : months < 72 ? { id: "kindergarten", label: "幼兒園", care: "送上學、接放學，聽她講幼兒園的事", line: "小小團背著小書包上幼兒園，認識好多朋友", height: 1.05 }
  : months < 144 ? { id: "primary", label: "小學", care: "陪做功課、參加家長會，週末一起去公園", line: "小小團上小學啦，讀書寫字，考試拿好成績", height: 1.14 }
  : months < 216 ? { id: "secondary", label: "中學", care: "聊心事、支持她的興趣，陪她準備考試", line: "小小團上中學了，有自己的想法和夢想", height: 1.22 }
  : months < 264 ? { id: "university", label: "大學", care: "送她上大學，聽她講課業和社團生活", line: "小小團考上大學啦，讀書交朋友，慢慢長成大人", height: 1.27 }
  : months < 300 ? { id: "work", label: "大學畢業、工作", care: "慶祝她畢業，聽她講工作上的事", line: "小小團大學畢業開始工作啦，靠自己賺錢生活", height: 1.28 }
  : { id: "married", label: "戀愛結婚、成家立室", care: "祝福她和伴侶，歡迎他們回家吃飯", line: "小小團和伴侶結婚成家啦，住在二樓，常常回家看爸爸媽媽", height: 1.28 };

/** Life milestones, announced with dialogue when 小小團 reaches them. */
export const BABY_MILESTONES: { months: number; title: string; line: string; reply: string }[] = [
  { months: 48, title: "上幼兒園", line: "爸爸媽媽，我背著書包上幼兒園啦！", reply: "小小團第一天上幼兒園，勇敢又開心" },
  { months: 72, title: "上小學", line: "我上小學啦，要好好讀書！", reply: "小小團成為小學生，書包裡裝滿期待" },
  { months: 144, title: "上中學", line: "中學生活開始了，我有自己的夢想。", reply: "小小團長成少女，爸媽在身後支持她" },
  { months: 216, title: "考上大學", line: "我考上大學啦！謝謝爸爸媽媽一直陪著我。", reply: "小小團考上大學，全家一起慶祝" },
  { months: 264, title: "大學畢業", line: "我畢業啦！穿著畢業袍，把帽子拋向天空！", reply: "畢業典禮上，小小團笑得最燦爛" },
  { months: 300, title: "結婚成家", line: "爸爸媽媽，我結婚啦，以後住二樓，常常回家吃飯。", reply: "小小團和伴侶成家立室，幸福美滿" },
];

/* ---- visual copy for the 3D actors ---- */
export interface PregnancyVisual {
  stage: PregnancyStage; weeks: number; gender: BabyGender; personality: string;
  lastTest: TestResult;
  /** Effective baby age in months right now (grows with real time). */
  babyMonths: number;
  /** Baby things bought at the 母嬰店 and brought home (ids). */
  babyItems: string[];
}
let visual: PregnancyVisual = { stage: "none", weeks: 0, gender: "girl", personality: "", lastTest: "", babyMonths: 0, babyItems: [] };
/** The 母嬰店 things at home, for the 3D baby to actually use. */
export const setBabyItemsVisual = (ids: string[]): void => { visual = { ...visual, babyItems: ids }; };
let visualState: PregnancyState = freshPregnancy();
export const setPregnancyVisual = (s: PregnancyState): void => {
  visualState = s;
  visual = {
    ...visual,
    stage: s.stage, weeks: s.weeks, gender: s.gender, personality: s.personality,
    babyMonths: babyAgeNow(s),
    // A pregnancy already under way reads as a positive test on the sign,
    // even for saves from before the random test existed.
    lastTest: s.stage === "none" ? s.lastTest ?? "" : "positive",
  };
};
/** Baby age is recomputed on every read, so the baby visibly keeps
    growing with real time even while the page stays open. */
export const getPregnancyVisual = (): PregnancyVisual =>
  visual.stage === "born" ? { ...visual, babyMonths: babyAgeNow(visualState) } : visual;
