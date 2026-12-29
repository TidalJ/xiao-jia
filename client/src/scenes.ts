import type { DrinkVariant, Effects, PersonAction } from "./parts/characters/types";
import { PLACE_ACTS } from "./placeActs";
import type { Point, RoomId } from "./plan";
import {
  HOME_CAT_SPOTS, HOME_PEOPLE_SPOTS, QUIET_HOME, isSoup,
  type ActorScene, type CatCare, type CatScene, type CookStep, type GroomMode, type HomePlace, type HomeThings,
  type LaundryStage, type PlaceId, type Scene3D, type ShowerStage, type SpotId, type ToiletStage, type Who,
} from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* What the two can do, and what that looks like in the 3D home.       */
/* The tables hold names and texts; sceneFor() turns the situation     */
/* into a scene: who is at which named spot, doing what, and which     */
/* things in the house are on. There are no coordinates here.          */
/* ------------------------------------------------------------------ */

export type ActivityId =
  | "auto" | "sleep" | "cook" | "eat" | "work" | "sofa" | "balcony" | "spa" | "cat" | "phone" | "workout" | "wellness";
export type Resolved = Exclude<ActivityId, "auto">;
export type FitnessMode = "dumbbell" | "hoop" | "scale";
export type CupPart = "back" | "neck" | "waist" | "leg";
export interface Dish { id: string; name: string; prep: string; chop: string; cook: string }

export const NAME: Record<Who, string> = { tuan: "小團", shu: "小鼠" };
export const other = (who: Who): Who => (who === "tuan" ? "shu" : "tuan");

/** The shared activities, and the line shown when one is chosen. */
export const ACTIVITIES: { id: ActivityId; label: string; say: string }[] = [
  { id: "auto", label: "跟著作息", say: "照平常的作息過" },
  { id: "sleep", label: "一起睡大床", say: "兩人去大床並排躺好" },
  { id: "cook", label: "一起做飯", say: "兩人到廚房一起忙活" },
  { id: "eat", label: "對坐吃飯", say: "兩人到餐桌對坐吃飯" },
  { id: "work", label: "並排工作", say: "兩人去客房書桌並排工作" },
  { id: "sofa", label: "沙發耍廢", say: "兩人窩到大沙發上，libie 趴旁邊" },
  { id: "balcony", label: "陽台喝飲品", say: "兩人去陽台坐著看風景" },
  { id: "spa", label: "泡 SPA", say: "兩人一起泡 SPA" },
  { id: "cat", label: "擼 libie", say: "兩人去休閒室擼 libie" },
  { id: "phone", label: "刷手機", say: "兩人靠在沙發上刷手機" },
  { id: "workout", label: "健身鍛煉", say: "兩人去健身區鍛煉" },
  { id: "wellness", label: "養生套餐", say: "兩人去沙發坐好，選一個養生項目" },
];
export const activityOf = (id: ActivityId) => ACTIVITIES.find((a) => a.id === id) ?? ACTIVITIES[0]!;

/* The one thing the couple is busy with right now, on top of the shared
   activity. One value instead of a flag per activity: two of them can
   never be on together, and starting one always ends the other. Machines
   (washer, microwave, kettle, vacuum) have their own state and go on. */
export type Doing =
  | { kind: "cook"; step: number; dish: Dish | null } // no dish: only washing up
  | { kind: "tv" }
  | { kind: "roundSofa"; mode: "phone" | "book"; fast: boolean; cat: boolean }
  | { kind: "foot"; min: number }
  | { kind: "cupping"; min: number }
  | { kind: "guasha"; min: number }
  | { kind: "acupuncture"; min: number }
  | { kind: "groom"; mode: GroomMode }
  | { kind: "toilet"; stage: ToiletStage }
  | { kind: "shower"; stage: ShowerStage }
  | { kind: "laundry" }
  | { kind: "microwave" }
  | { kind: "drink" }
  | { kind: "snack"; how: "eat" | "drink"; got: boolean } // something out of the fridge, then to the table with it
  | { kind: "nap" }
  | { kind: "outing"; place: PlaceId; step: number };

/* Cooking: wash -> chop -> stir-fry -> rice -> serve -> eat -> dishes. */
export const COOK_STEPS: { id: CookStep; label: string; say: (dish: Dish | null) => string }[] = [
  { id: "wash", label: "洗菜", say: (d) => d?.prep ?? "在水槽洗菜" },
  { id: "chop", label: "切菜", say: (d) => d?.chop ?? "備菜裝碗" },
  { id: "stir", label: "炒菜", say: (d) => d?.cook ?? "開火炒菜" },
  { id: "rice", label: "煮飯", say: () => "電飯煲煮飯，蒸汽冒出來" },
  { id: "serve", label: "裝盤上桌", say: (d) => `${d?.name ?? "飯菜"}裝盤，端到飯桌擺好` },
  { id: "eat", label: "坐下吃飯", say: (d) => `${d?.name ?? ""}開飯啦，吃飽飽` },
  { id: "dishes", label: "收碗洗碗", say: () => "收碗去水槽洗，洗碗機一起洗" },
];
export const DISHES: Dish[] = [
  { id: "tomato-egg", name: "番茄炒蛋", prep: "洗番茄、打雞蛋", chop: "切番茄、切蔥花", cook: "熱鍋炒蛋再下番茄，酸甜開胃" },
  { id: "braised-pork", name: "紅燒肉", prep: "五花肉洗淨、薑切片", chop: "五花肉切塊、切薑蔥", cook: "炒糖色燉紅燒肉，香噴噴" },
  { id: "veg", name: "清炒時蔬", prep: "洗青菜、剝蒜頭", chop: "青菜切段、蒜切片", cook: "大火快炒時蔬，清爽脆嫩" },
  { id: "noodles", name: "湯麵", prep: "洗青菜、備雞蛋", chop: "切蔥花、切火腿片", cook: "煮湯下面條，臥個荷包蛋" },
];

export const GROOM_STEPS: { id: GroomMode; label: string; say: string }[] = [
  { id: "brush", label: "刷牙", say: "牙膏泡沫刷刷刷，牙齒亮晶晶" },
  { id: "wash", label: "洗臉", say: "捧水洗臉，泡沫沖乾淨" },
  { id: "hands", label: "洗手", say: "開水龍頭搓手泡沫，沖水擦乾" },
  { id: "toner", label: "爽膚水", say: "拍拍臉，爽膚水吸收啦" },
  { id: "cream", label: "面霜", say: "塗面霜按摩，臉嫩嫩的" },
  { id: "mask", label: "面膜", say: "敷上面膜，靜靜等變美" },
];
export const TOILET_STEPS: { id: ToiletStage; label: string; say: string }[] = [
  { id: "sit", label: "坐好", say: "兩人並排坐好，含蓄可愛日常" },
  { id: "wipe", label: "紙巾擦", say: "撕下紙巾折好，伸手到身後擦擦，乾淨啦" },
  { id: "flush", label: "起來沖水", say: "站起來按沖水，清清爽爽" },
  { id: "wash", label: "洗手", say: "洗手台前搓泡沫洗手" },
];
export const SHOWER_LABEL: Record<ShowerStage, string> = { undress: "脫好衣服了", scrub: "淋浴沖澡中", dry: "擦乾身體" };
export const CUP_PARTS: { id: CupPart; label: string }[] = [
  { id: "back", label: "背部" },
  { id: "neck", label: "肩頸" },
  { id: "waist", label: "腰部" },
  { id: "leg", label: "腿部" },
];

/** Each cup leaves a different colour, and the colour says what it found:
    deep purple = stagnation, bright red = heat, pale = damp/cold, dark = old strain. */
export const CUP_MARKS: readonly { color: string; name: string; meaning: string }[] = [
  { color: "#6e2a5e", name: "深紫色", meaning: "淤堵較重，氣血不通" },
  { color: "#c93b3b", name: "鮮紅色", meaning: "上火，體內有熱" },
  { color: "#e8a0a8", name: "淡粉色", meaning: "濕氣重，偏寒濕" },
  { color: "#4a2438", name: "紫黑色", meaning: "舊勞損，淤血較久" },
  { color: "#9e4a6e", name: "紫紅色", meaning: "經絡不暢，肩背僵硬" },
  { color: "#d96a4a", name: "橘紅色", meaning: "氣血偏旺，微有熱" },
  { color: "#b88aa0", name: "灰紫色", meaning: "氣血偏虛，循環慢" },
];

/** `at` is where they are, for "在…". */
export const OUTINGS: { id: PlaceId; label: string; at: string }[] = [
  { id: "it", label: "上班", at: "公司" },
  { id: "clinic", label: "診所", at: "診所" },
  { id: "tcm", label: "中醫院", at: "中醫院" },
  { id: "market", label: "超市", at: "超市" },
  { id: "pool", label: "游泳池", at: "泳池" },
  { id: "gym", label: "健身房", at: "健身房" },
  { id: "travel", label: "去旅遊", at: "海邊" },
  { id: "play", label: "去玩", at: "公園" },
  { id: "clothing", label: "衣服店", at: "衣服店" },
  { id: "jewelry", label: "首飾店", at: "首飾店" },
  { id: "estate", label: "地產商", at: "地產商" },
  { id: "hospital", label: "醫院", at: "醫院" },
];
/** The labels are also the names of the spots: "gym/跑步機.tuan". */
export const GYM_STEPS: { label: string; say: string }[] = [
  { label: "跑步機", say: "跑步機跑起來，出汗燃脂" },
  { label: "瑜伽", say: "瑜伽墊拉伸，呼吸放鬆" },
  { label: "啞鈴", say: "舉啞鈴練肌肉" },
  { label: "動感單車", say: "動感單車踩起來" },
];
export const MARKET_STEPS: { label: string; say: string; next: string }[] = [
  { label: "推車入場", say: "推購物車進超市", next: "去挑蔬菜水果" },
  { label: "蔬菜水果", say: "挑蔬菜水果放推車", next: "去拿肉和零食" },
  { label: "肉零食", say: "拿肉類零食飲料", next: "去收銀付錢（$65）" },
  { label: "收銀付錢", say: "付錢裝袋，花了 $65", next: "回家放進冰箱" },
  { label: "回家補貨", say: "食材放進冰箱，補貨完成", next: "好了" },
];
/** The last step of shopping happens at the fridge at home. */
export const MARKET_HOME = MARKET_STEPS.length - 1;

/* ---------------- one person on their own ---------------- */

export type SoloId =
  | "sofa" | "phone" | "cook" | "eat" | "sleep" | "book" | "groom" | "toilet" | "shower" | "spa"
  | "cat" | "dumbbell" | "hoop" | "scale" | "work" | "balcony";
export const SOLO: Record<SoloId, {
  label: string;
  say: string;
  /** Ends by itself this many seconds after the tap; the way there is part of it. */
  ends?: number;
}> = {
  sofa: { label: "窩沙發", say: "窩到大沙發上" },
  phone: { label: "刷手機", say: "靠在沙發上刷手機" },
  cook: { label: "炒個菜", say: "去廚房開火炒菜" },
  eat: { label: "吃飯", say: "去餐桌吃飯" },
  sleep: { label: "去睡覺", say: "先去大床躺好" },
  book: { label: "窩著看書", say: "窩進圓沙發看書" },
  groom: { label: "刷牙", say: "去洗手台刷牙", ends: 50 },
  toilet: { label: "上廁所", say: "去上廁所", ends: 50 },
  shower: { label: "淋浴", say: "去沖個澡", ends: 60 },
  spa: { label: "泡 SPA", say: "一個人泡 SPA" },
  cat: { label: "擼 libie", say: "去休閒室擼 libie" },
  dumbbell: { label: "舉啞鈴", say: "去舉啞鈴" },
  hoop: { label: "搖呼啦圈", say: "去搖呼啦圈" },
  scale: { label: "站體重秤", say: "站上體重秤", ends: 45 },
  work: { label: "用電腦", say: "去客房書桌用電腦" },
  balcony: { label: "喝飲品", say: "去陽台坐著喝飲品" },
};

/* ---------------- the situation ---------------- */

export interface Situation {
  /** The shared activity, or what the time of day says. */
  activity: Resolved;
  /** An ordinary working day: who is at the office, and who is at home. */
  workday: { tuan: "office" | "desk"; shu: "clinic" | "sofa" } | null;
  doing: Doing | null;
  solo: Partial<Record<Who, SoloId>>;
  catCare: CatCare | null;
  walk: { tuan?: Point | SpotId; shu?: Point | SpotId };
  hour: number;
  /** Counts minutes. People at rest do something else every minute. */
  beat: number;
  /** The TV plays. */
  tv: boolean;
  /** A game is on the computer. */
  gaming: boolean;
  /** What is cooked today when nobody has chosen. */
  dish: string;
  fitness: FitnessMode;
  intensity: 1 | 2 | 3;
  /** The water is heating. */
  kettleOn: boolean;
  /** The cup that is being made. */
  drink: { variant: DrinkVariant; ready: boolean } | null;
  microwaveOn: boolean;
  laundry: "idle" | "open" | "washing" | "done" | "hanging" | "drying" | "collected";
  sweating: boolean;
  soakDone: boolean;
  cupCount: 3 | 5 | 7;
  cupPart: CupPart;
  dirtyCount: number;
  litterClean: boolean;
  /** The fridge is being looked into. */
  fridgeOpen: boolean;
}

/** What one entry of the tables below sets: both people, libie when the entry is about it, the things it needs. */
interface Lane {
  tuan: ActorScene;
  shu: ActorScene;
  cat?: CatScene;
  things?: Partial<HomeThings>;
}
type Act = PersonAction | null;
type More = Omit<ActorScene, "spot" | "action">;

const at = (place: HomePlace, who: Who, action: Act = null, more: More = {}): ActorScene => ({
  spot: `${place}.${who}`, action, ...more,
});
/** Both at the same place, each with their own action. */
const pair = (place: HomePlace, [tuan, shu]: readonly [Act, Act], more: More = {}, shuMore: More = more) => ({
  tuan: at(place, "tuan", tuan, more), shu: at(place, "shu", shu, shuMore),
});
const away = (place: PlaceId, step: string, [tuan, shu]: readonly [Act, Act], more: More = {}) => ({
  tuan: { spot: `${place}/${step}.tuan`, action: tuan, ...more } as ActorScene,
  shu: { spot: `${place}/${step}.shu`, action: shu, ...more } as ActorScene,
});
const turn = <T,>(list: readonly T[], beat: number): T => list[((beat % list.length) + list.length) % list.length]!;

const NEST: CatScene = { spot: "nest.cat", pose: "curl", action: null };
const ON_SOFA: CatScene = { spot: "sofa.cat", pose: "side", action: null };
const ZZZ: Effects = { zzz: true };
/** Swimwear and bare feet. */
const SWIM: More = { effects: { swim: true } };
const power = (level: 1 | 2 | 3) => ({ 1: 0.8, 2: 1.1, 3: 1.5 })[level];

/** His cup and hers. */
const cups = (hour: number): Record<Who, DrinkVariant> =>
  hour >= 17 || hour < 7 ? { tuan: "tea", shu: "milktea" } : { tuan: "coffee", shu: "latte" };

/* Resting together: one does something, the other leans in, answers or
   does something else; a new pair of actions every minute. */
type Pairs = readonly (readonly [Act, Act])[];
type RestId = "sofaTv" | "sofa" | "eat" | "work" | "balcony" | "spa" | "phone" | "tea" | "chair" | "chairBook" | "beach" | "film" | "pool";
const REST: Record<RestId, Pairs> = {
  sofaTv: [["remote", null], ["talk", "talk"], ["drink", null], ["remote", "phone"]],
  sofa: [["read", "phone"], ["talk", "talk"], ["phone", "read"], [null, "read"]],
  eat: [["eat", "eat"], ["talk", "eat"], ["eat", "talk"]],
  work: [["type", "type"], ["type", "drink"], ["talk", "type"], ["type", "read"]],
  balcony: [["drink", "drink"], ["talk", "drink"], ["drink", "talk"], [null, "drink"]],
  spa: [[null, null], ["talk", null], [null, "talk"]],
  phone: [["phone", "phone"], ["phone", "talk"], ["talk", "phone"]],
  tea: [["drink", "drink"], ["talk", "drink"], ["drink", "talk"]],
  chair: [["phone", "phone"], ["talk", "phone"], ["phone", "talk"]],
  chairBook: [["read", "read"], ["read", "talk"], ["talk", "read"]],
  beach: [["phone", "cheer"], ["cheer", "cheer"], ["talk", "wave"]],
  film: [[null, null], ["talk", null], [null, "talk"]],
  pool: [[null, null], ["cheer", "talk"], ["talk", "cheer"]],
};

/* ---------------- the shared activities ---------------- */

function activityLane(s: Situation): Lane {
  const { beat, hour } = s;
  const cup = cups(hour);
  if (s.workday) {
    const { tuan, shu } = s.workday;
    const home = { cat: shu === "sofa" ? ON_SOFA : NEST, things: { desk: tuan === "desk", tv: shu === "sofa" && s.tv } };
    return {
      tuan: tuan === "office"
        ? { spot: "it/main.tuan", action: turn<Act>(["type", "type", "talk", "drink"], beat), drink: "coffee" }
        : at("desk", "tuan", turn<Act>(["type", "type", "talk", "drink"], beat), { drink: "coffee" }),
      shu: shu === "clinic"
        ? { spot: "clinic/main.shu", action: turn<Act>(["type", "type", "phone", "read"], beat) }
        : at("sofa", "shu", turn<Act>(s.tv ? ["remote", "phone", "drink"] : ["read", "phone", "drink"], beat), { drink: "latte" }),
      ...home,
    };
  }
  switch (s.activity) {
    case "sleep":
      return { ...pair("bed", [null, null], { effects: ZZZ }), cat: { spot: "bed.cat", pose: "curl", action: null }, things: { sleeping: true } };
    case "cook": {
      // 小團 keeps the pan moving while 小鼠 cuts the next vegetables, or comes over to taste and chat.
      const helps = turn([0, 1], beat) === 0;
      return {
        tuan: at("stove", "tuan", "stir"),
        shu: helps ? { spot: "board.tuan", action: "chop" } : at("stove", "shu", "talk"),
        cat: { spot: "kitchen.cat", pose: "sit", action: "watch" },
        things: { cookStep: "stir", dish: s.dish },
      };
    }
    case "eat": {
      /* Milk and bread is eaten by hand with a cup, never bowl and
         chopsticks. */
      const breakfast = s.dish === "牛奶麵包";
      const pairs = breakfast
        ? [["breakfast", "breakfast"], ["talk", "breakfast"], ["breakfast", "talk"]] as const
        : REST.eat;
      return {
        ...pair("dining", turn(pairs, beat)), cat: { spot: "dining.cat", pose: "sit", action: "watch" },
        things: { cookStep: "eat", dish: s.dish },
      };
    }
    case "work":
      return {
        ...pair("desk", s.gaming ? ["gamepad", "gamepad"] : turn(REST.work, beat), { drink: cup.shu }),
        cat: { spot: "desk.cat", pose: "loaf", action: null }, things: { desk: true },
      };
    case "sofa":
      return {
        ...pair("sofa", turn(s.tv ? REST.sofaTv : REST.sofa, beat), { drink: cup.tuan }), cat: ON_SOFA, things: { tv: s.tv },
      };
    case "balcony":
      return {
        ...pair("balcony", turn(REST.balcony, beat), { drink: cup.tuan }, { drink: cup.shu }),
        cat: { spot: "balcony.cat", pose: "sit", action: "watch" },
      };
    case "spa":
      return { ...pair("spa", turn(REST.spa, beat), { effects: { headTowel: true } }), cat: NEST, things: { spa: true } };
    case "cat": {
      const game = turn(["pet", "brush", "wand"] as const, beat);
      return catLane(game);
    }
    case "phone":
      return { ...pair("sofa", turn(REST.phone, beat)), cat: ON_SOFA };
    case "workout": {
      const more: More = { intensity: power(s.intensity), effects: { sweat: s.fitness !== "scale" && s.intensity > 1 } };
      return {
        ...(s.fitness === "scale" ? pair("scale", ["scale", "cheer"]) : pair(s.fitness, [s.fitness, s.fitness], more)),
        cat: { spot: "nest.cat", pose: "loaf", action: null },
      };
    }
    case "wellness":
      return { ...pair("sofa", turn(REST.tea, beat), { drink: "wellness" }), cat: ON_SOFA };
    default: // an activity this version does not know yet: at home on the sofa rather than an empty page
      return { ...pair("sofa", turn(REST.sofa, beat), { drink: cup.tuan }), cat: ON_SOFA };
  }
}

/** Looking after libie, for a moment: one does it, the other keeps it company. */
function catLane(care: CatCare): Lane {
  const things = { catCare: care };
  const near = { spot: "catPlay.cat" } as const;
  switch (care) {
    case "feed":
      return { ...pair("catFeed", ["talk", "feedCat"]), cat: { spot: "catFeed.cat", action: "eat" }, things };
    case "pet":
      return { ...pair("catPlay", ["petCat", "petCat"]), cat: { ...near, pose: "side", action: "pet" }, things };
    case "brush":
      return { ...pair("catPlay", ["petCat", "brushCat"]), cat: { ...near, pose: "sit", action: "brush" }, things };
    case "wand":
      return { ...pair("catPlay", ["cheer", "wand"]), cat: { ...near, action: "wand" }, things };
    case "scoop":
      return { ...pair("catScoop", ["scoopLitter", "talk"]), cat: { spot: "nest.cat", pose: "sit", action: "watch" }, things };
    case "come":
      return { ...pair("sofa", ["wave", "cheer"]), cat: { spot: "catCome.cat", action: "come" }, things };
    case "tunnel":
      return { ...pair("catPlay", ["cheer", "wave"]), cat: { spot: "catTunnel.cat", action: "tunnel" }, things };
    case "scratch":
      return { ...pair("catPlay", ["talk", "cheer"]), cat: { spot: "catScratch.cat", action: "scratch" }, things };
    case "meow":
      // Sitting up, looking at them, little mouth opening on each meow.
      return { ...pair("sofa", ["wave", "cheer"]), cat: { spot: "catCome.cat", pose: "sit", action: "meow" }, things };
    case "knead":
      return { ...pair("catPlay", ["petCat", "petCat"]), cat: { ...near, pose: "side", action: "knead" }, things };
  }
}

/* ---------------- things done on top ---------------- */

const GROOM_ACTION: Record<GroomMode, PersonAction> = {
  brush: "brushTeeth", wash: "washFace", hands: "washHands", toner: "toner", cream: "cream", mask: "mask",
};

function cookLane(step: CookStep, dish: string | null): Lane {
  const things = { cookStep: step, dish };
  const cat: CatScene = step === "serve" || step === "eat"
    ? { spot: "dining.cat", pose: "sit", action: "watch" }
    : { spot: "kitchen.cat", pose: "sit", action: "watch" };
  switch (step) {
    case "wash": // there is room for one at the sink: 小團 washes, 小鼠 keeps him company
      return { tuan: at("sink", "tuan", "washVeg"), shu: at("sink", "shu", "talk"), cat, things };
    case "chop": // 小團 has the knife, 小鼠 rinses what is still to be cut
      return { tuan: at("board", "tuan", "chop"), shu: at("board", "shu", "talk"), cat, things };
    case "stir":
      return { tuan: at("stove", "tuan", "stir"), shu: at("stove", "shu", "talk"), cat, things };
    case "rice":
      return { tuan: at("rice", "tuan", "scoopRice"), shu: at("rice", "shu", "serve"), cat, things };
    case "serve":
      return { ...pair("serve", ["serve", "serve"]), cat, things };
    case "eat":
      return { ...pair("dining", ["eat", "eat"]), cat, things };
    case "dishes":
      return { ...pair("sink", ["dishes", "dishes"]), cat, things };
  }
}

function doingLane(doing: Doing, s: Situation): Lane {
  const { beat } = s;
  switch (doing.kind) {
    case "cook":
      return cookLane((COOK_STEPS[doing.step] ?? COOK_STEPS[0]!).id, doing.dish?.id.startsWith("recipe-") ? doing.dish.name : doing.dish?.id ?? null);
    case "tv":
      return { ...pair("sofa", s.tv ? turn(REST.sofaTv, beat) : ["remote", "talk"], { drink: cups(s.hour).tuan }), cat: ON_SOFA, things: { tv: true } };
    case "roundSofa":
      return {
        ...pair("roundSofa", turn(doing.mode === "book" ? REST.chairBook : REST.chair, beat)),
        cat: doing.cat ? { spot: "roundSofa.cat", pose: "loaf", action: null } : NEST,
        things: { roundSofa: doing.fast ? "fast" : "slow" },
      };
    case "foot":
      return {
        ...pair("footSoak", ["footSoak", "footSoak"], { effects: { sweat: s.sweating } }), cat: ON_SOFA, things: { footSoak: true },
      };
    case "guasha": case "acupuncture":
      return {
        tuan: at("cupping", "tuan", null, {
          pose: "prone",
          effects: doing.kind === "guasha"
            ? { guasha: !s.soakDone, shaMarks: true, cupPart: s.cupPart }
            : { needles: true, cupPart: s.cupPart },
        }),
        shu: at("cupping", "shu", s.soakDone ? "talk" : doing.kind),
        cat: NEST, things: { cupping: true },
      };
    case "cupping":
      return {
        tuan: at("cupping", "tuan", null, {
          pose: "prone",
          effects: { cupping: !s.soakDone, cupMarks: s.soakDone, cupCount: s.cupCount, cupPart: s.cupPart },
        }),
        shu: at("cupping", "shu", s.soakDone ? "talk" : "applyCupping"),
        cat: NEST, things: { cupping: true },
      };
    case "groom": {
      const action = GROOM_ACTION[doing.mode];
      return { ...pair("vanity", [action, action], doing.mode === "mask" ? { effects: { mask: true } } : {}), things: { groom: doing.mode } };
    }
    case "toilet":
      switch (doing.stage) {
        case "sit": return { ...pair("toilet", ["phone", "talk"]), things: { toilet: "sit" } };
        case "wipe": return { ...pair("toilet", ["tissue", "tissue"]), things: { toilet: "wipe" } };
        case "flush": return { ...pair("flush", ["press", "press"]), things: { toilet: "flush" } };
        case "wash": return { ...pair("vanity", ["washHands", "washHands"]), things: { toilet: "wash", groom: "hands" } };
      }
    // eslint-disable-next-line no-fallthrough
    case "shower":
      return doing.stage === "scrub"
        ? { ...pair("shower", turn<readonly [Act, Act]>([["washHair", "scrubBody"], ["scrubBody", "washHair"]], beat), { effects: { towel: true, foam: true } }), things: { shower: "scrub" } }
        : { ...pair("towel", doing.stage === "dry" ? ["towelDry", "towelDry"] : ["talk", null], { effects: { towel: true } }), things: { shower: doing.stage } };
    case "laundry":
      switch (s.laundry) {
        case "open": return pair("laundry", ["loadLaundry", "carry"]); // she holds the basket
        case "washing": return pair("laundry", ["press", "talk"]);
        case "hanging": return pair("hang", ["hangLaundry", "hangLaundry"]);
        case "drying":
        case "collected": return pair("hang", ["talk", null]);
        default: return pair("laundry", [null, "talk"]);
      }
    case "microwave":
      return pair("microwave", s.microwaveOn ? [null, "talk"] : ["openDoor", null]);
    case "drink": {
      const variant = s.drink?.variant;
      if (s.drink?.ready) return pair("drinks", ["drink", "drink"], { drink: variant });
      // whoever stands nearer to the machine works it: the milk tea is on her side, coffee and kettle on his
      const hers = variant === "milktea" || variant === "pearl";
      return pair("drinks", !s.drink && !s.kettleOn ? ["talk", null] : hers ? ["talk", "press"] : ["press", "talk"], { drink: variant ?? "tea" });
    }
    case "snack":
      if (!doing.got) return pair("fridge", ["openDoor", null]);
      return { ...pair("dining", [doing.how, doing.how], doing.how === "drink" ? { drink: "milktea" } : {}), cat: { spot: "dining.cat", pose: "sit", action: "watch" } };
    case "nap":
      return activityLane({ ...s, activity: "sleep", workday: null });
    case "outing":
      return outingLane(doing.place, doing.step, beat);
  }
}

/** The further things to do in a place, both of them together. */
function placeLane(place: PlaceId, step: number): Lane {
  const { step: name, tuan, shu } = PLACE_ACTS[place][step] ?? PLACE_ACTS[place][0]!;
  return {
    tuan: { spot: `${place}/${name}.tuan`, ...tuan, action: tuan.action ?? null },
    shu: { spot: `${place}/${name}.shu`, ...shu, action: shu.action ?? null },
    cat: NEST,
  };
}
function outingLane(place: PlaceId, step: number, beat: number): Lane {
  if (step > 0 && place !== "market" && place !== "gym") return placeLane(place, step);
  switch (place) {
    case "it":
    case "clinic": // one working day: he is at the office, she is at the clinic
      return {
        tuan: { spot: "it/main.tuan", action: turn<Act>(["type", "type", "talk", "drink"], beat), drink: "coffee" },
        shu: { spot: "clinic/main.shu", action: turn<Act>(["type", "type", "phone", "read"], beat) },
        cat: NEST,
      };
    case "market": {
      if (step >= MARKET_HOME) return pair("fridge", ["carry", "openDoor"]);
      const acts: (readonly [Act, Act])[] = [["push", "talk"], ["push", "carry"], ["push", "carry"], ["carry", "phone"]];
      return { ...away("market", (MARKET_STEPS[step] ?? MARKET_STEPS[0]!).label, acts[step] ?? acts[0]!), cat: NEST };
    }
    case "gym": {
      const acts: (readonly [Act, Act])[] = [["treadmill", "treadmill"], ["yoga", "yoga"], ["dumbbell", "dumbbell"], ["spinBike", "spinBike"]];
      return {
        ...away("gym", (GYM_STEPS[step] ?? GYM_STEPS[0]!).label, acts[step] ?? acts[0]!, { intensity: 1.1, effects: { sweat: step !== 1 } }),
        cat: NEST,
      };
    }
    case "tcm": return { ...placeLane("tcm", 0), cat: NEST };
    case "clothing": return { ...placeLane("clothing", 0), cat: NEST };
    case "jewelry": return { ...placeLane("jewelry", 0), cat: NEST };
    case "estate": return { ...placeLane("estate", 0), cat: NEST };
    case "hospital": return { ...placeLane("hospital", 0), cat: NEST };
    case "pool": return { ...away("pool", "main", turn(REST.pool, beat), SWIM), cat: NEST };
    case "travel": return { ...away("travel", "main", turn(REST.beach, beat), SWIM), cat: NEST };
    case "play": return { ...away("play", "main", turn(REST.film, beat)), cat: NEST };
  }
}

/** What one person does while the other goes on with something else. */
function soloLane(id: SoloId, who: Who, s: Situation): { actor: ActorScene; cat?: CatScene; things?: Partial<HomeThings> } {
  const more: More = { intensity: power(s.intensity) };
  switch (id) {
    case "sofa": return { actor: at("sofa", who, turn<Act>(s.tv ? ["remote", null, "drink"] : ["read", "drink", null], s.beat), { drink: "tea" }), things: { tv: s.tv } };
    case "phone": return { actor: at("sofa", who, "phone") };
    // the button says frying, so no soup in the pot
    case "cook": return { actor: { spot: "stove.tuan", action: "stir" }, things: { cookStep: "stir", dish: isSoup(s.dish) ? "veg" : s.dish } };
    case "eat": return { actor: at("dining", who, "eat"), things: { cookStep: "eat", dish: s.dish } };
    case "sleep": return { actor: at("bed", who, null, { effects: ZZZ }), things: { sleeping: true } };
    case "book": return { actor: at("roundSofa", who, "read"), things: { roundSofa: "slow" } };
    case "groom": return { actor: at("vanity", who, "brushTeeth"), things: { groom: "brush" } };
    case "toilet": return { actor: at("toilet", who, "phone"), things: { toilet: "sit" } };
    case "shower": return { actor: at("shower", who, "washHair", { effects: { towel: true, foam: true } }), things: { shower: "scrub" } };
    case "spa": return { actor: at("spa", who, null, { effects: { headTowel: true } }), things: { spa: true } };
    case "cat": return { actor: at("catPlay", who, "petCat"), cat: { spot: "catPlay.cat", pose: "side", action: "pet" }, things: { catCare: "pet" } };
    case "dumbbell": return { actor: at("dumbbell", who, "dumbbell", more) };
    case "hoop": return { actor: at("hoop", who, "hoop", more) };
    case "scale": return { actor: { spot: "scale.tuan", action: "scale" } };
    case "work": return { actor: at("desk", who, s.gaming ? "gamepad" : "type"), things: { desk: true } };
    case "balcony": return { actor: at("balcony", who, turn<Act>(["drink", null], s.beat), { drink: cups(s.hour)[who] }) };
  }
}

const LAUNDRY_STAGE: Record<Situation["laundry"], LaundryStage | null> = {
  idle: null, open: "open", washing: "washing", done: null, hanging: "hanging", drying: "hanging", collected: null,
};
/** Actions that need the other one there. */
const NEEDS_COMPANY: readonly Act[] = ["talk", "cheer", "wave"];

export function sceneFor(s: Situation): Scene3D {
  /* Everyone starts from what they do together. Whoever does something on
     their own leaves it, and the other one stays exactly as they were. */
  const shared = s.catCare ? catLane(s.catCare) : s.doing ? doingLane(s.doing, s) : activityLane(s);
  const actors: Record<Who, ActorScene> = { tuan: shared.tuan, shu: shared.shu };
  let cat = shared.cat ?? NEST;
  const things: HomeThings = { ...QUIET_HOME };
  if (!s.solo.tuan || !s.solo.shu) Object.assign(things, shared.things);
  for (const who of ["tuan", "shu"] as const) {
    const id = s.solo[who];
    if (!id) continue;
    const own = soloLane(id, who, s);
    actors[who] = own.actor;
    if (own.cat) cat = own.cat;
    for (const [key, value] of Object.entries(own.things ?? {})) {
      // What the other one uses keeps its state: the food stays in the pan while one of them eats.
      const k = key as keyof HomeThings;
      if (things[k] === QUIET_HOME[k]) Object.assign(things, { [k]: value });
    }
  }
  for (const who of ["tuan", "shu"] as const) {
    const mate = other(who);
    const apart = Boolean(s.solo[who] || s.solo[mate] || s.walk[mate]);
    if (apart && NEEDS_COMPANY.includes(actors[who].action ?? null)) actors[who] = { ...actors[who], action: null };
  }
  // Two people never get the same place.
  if (actors.tuan.spot === actors.shu.spot) {
    const place = actors.tuan.spot.replace(/\.\w+$/, "");
    actors.tuan = { ...actors.tuan, spot: `${place}.tuan` as SpotId };
    actors.shu = { ...actors.shu, spot: `${place}.shu` as SpotId };
  }
  return {
    ...actors,
    cat,
    walk: s.walk,
    // The machines run whoever is near them.
    things: {
      ...things, laundry: LAUNDRY_STAGE[s.laundry], microwave: s.microwaveOn,
      dirtyCount: s.dirtyCount, litterClean: s.litterClean, fridge: s.fridgeOpen,
    },
  };
}

/* ---------------- names ---------------- */

const PLACE_ROOM: Record<HomePlace, RoomId> = {
  bed: "master", bedside: "master", cupping: "master", roundSofa: "master", wardrobe: "wardrobe",
  vanity: "masterBath", toilet: "masterBath", flush: "masterBath", shower: "masterBath", towel: "masterBath", spa: "masterBath",
  laundry: "masterBath", hang: "balcony", sofa: "livingRoom", footSoak: "livingRoom", balcony: "balcony",
  sink: "kitchen", board: "kitchen", stove: "kitchen", rice: "kitchen", serve: "kitchen", dining: "kitchen",
  fridge: "kitchen", microwave: "kitchen", drinks: "kitchen", desk: "guest", guestBed: "guest",
  dumbbell: "leisure", hoop: "leisure", scale: "leisure", catPlay: "leisure", catFeed: "leisure", catScoop: "leisure", entry: "hall",
};
/** The room of a spot at home, or the place outside; null for a single piece of furniture. */
export function roomOfSpot(spot: SpotId): RoomId | PlaceId | null {
  const outside = /^(\w+)\//.exec(spot);
  if (outside) return outside[1] as PlaceId;
  return PLACE_ROOM[spot.replace(/\.\w+$/, "") as HomePlace] ?? null;
}

/** Every name sceneFor may use, for the tests. */
export function knownSpots(): Set<string> {
  const people = ["tuan", "shu"].flatMap((who) => [
    ...HOME_PEOPLE_SPOTS.map((p) => `${p}.${who}`),
    ...OUTINGS.flatMap((o) => PLACE_ACTS[o.id].map((a) => `${o.id}/${a.step}.${who}`)),
    ...GYM_STEPS.map((g) => `gym/${g.label}.${who}`),
    ...MARKET_STEPS.slice(0, MARKET_HOME).map((m) => `market/${m.label}.${who}`),
  ]);
  return new Set([...people, ...HOME_CAT_SPOTS.map((c) => `${c}.cat`)]);
}
