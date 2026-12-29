import type { DrinkVariant, Effects, PersonAction } from "./parts/characters/types";
import { LASTS, type Over } from "./once";
import { PLACE_ACTS } from "./placeActs";
import type { Point, RoomId } from "./plan";
import {
  HOME_CAT_SPOTS, HOME_PEOPLE_SPOTS, QUIET_HOME, isSoup,
  type ActorScene, type CatCare, type CatScene, type CookStep, type Errand, type GroomMode, type HomePlace, type HomeThings,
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
  { id: "cat", label: "擼 libie", say: "兩人走到 libie 身邊摸摸牠" },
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
  { id: "babyshop", label: "母嬰店", at: "母嬰店" },
  { id: "carshop", label: "車行", at: "車行" },
  { id: "garden", label: "後花園", at: "後花園" },
  { id: "upstairs", label: "二樓出租", at: "二樓出租層" },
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
}> = {
  sofa: { label: "窩沙發", say: "窩到大沙發上" },
  phone: { label: "刷手機", say: "靠在沙發上刷手機" },
  cook: { label: "炒個菜", say: "去廚房開火炒菜" },
  eat: { label: "吃飯", say: "去餐桌吃飯" },
  sleep: { label: "去睡覺", say: "先去大床躺好" },
  book: { label: "窩著看書", say: "窩進圓沙發看書" },
  groom: { label: "刷牙", say: "去洗手台刷牙" },
  toilet: { label: "上廁所", say: "去上廁所" },
  shower: { label: "淋浴", say: "去沖個澡" },
  spa: { label: "泡 SPA", say: "一個人泡 SPA" },
  cat: { label: "擼 libie", say: "走到 libie 身邊摸摸牠" },
  dumbbell: { label: "舉啞鈴", say: "去舉啞鈴" },
  hoop: { label: "搖呼啦圈", say: "去搖呼啦圈" },
  scale: { label: "站體重秤", say: "站上體重秤" },
  work: { label: "用電腦", say: "去客房書桌用電腦" },
  balcony: { label: "喝飲品", say: "去陽台坐著喝飲品" },
};

/** How long somebody alone is at it, from when they are there; null: until somebody ends it. */
export const soloLasts = (id: SoloId): number | null => { const n = LASTS[id]; return typeof n === "number" ? n : null; };

/** Said when it is over. */
export const DONE_LINE: Partial<Record<string, string>> = {
  eat: "吃飽啦，放下筷子歇一會", spa: "泡好了，全身暖暖的", balcony: "吹夠風了，杯子放下", phone: "手機放下，讓眼睛休息一下",
  workout: "練完了，出了一身汗", cat: "libie 舒服得瞇起眼睛", wellness: "養生茶喝完了", roundSofa: "坐夠了，起來走走",
};

/* Work goes from one thing to the next different one, with a pause in between; by the names of the acts out there. */
export const WORK_DAY = {
  tuan: ["main", "coffee", "main", "meeting", "main", "water", "main", "snacks"],
  shu: ["main", "desk", "main", "wash", "main", "rest", "main", "read"],
} as const satisfies Record<Who, readonly string[]>;
export const workOf = (who: Who, n: number): string => `${who === "tuan" ? "it" : "clinic"}/${WORK_DAY[who][n % WORK_DAY[who].length]!}`;

/** Which act of which place each of them is at while they are out: the name the places use for the news that it is over. */
export function actsOut(place: PlaceId, step: number, jobs: Record<Who, number>): Record<Who, string> {
  if (step === 0 && (place === "it" || place === "clinic")) return { tuan: workOf("tuan", jobs.tuan), shu: workOf("shu", jobs.shu) };
  const name = place === "market" ? MARKET_STEPS[step]?.label : place === "gym" ? GYM_STEPS[step]?.label : undefined;
  const key = `${place}/${name ?? (PLACE_ACTS[place][step] ?? PLACE_ACTS[place][0]!).step}`;
  return { tuan: key, shu: key };
}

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
  /** Counts half minutes since they began with this. The list of what they do while resting is gone through once; then it is quiet. */
  beat: number;
  /** What they were doing together is done: they are still there, with nothing in hand. */
  finished?: boolean;
  /** At work: the how manieth thing of the day each of them is at. */
  jobs?: Record<Who, number>;
  /** Outside: what each of them has done to its end (once.ts). */
  over?: Over;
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
const turn = <T,>(list: readonly T[], beat: number): T => list[((beat % list.length) + list.length) % list.length]!;

/** The list once, and quiet afterwards: a word now and then, not the same round again. */
const CALM: readonly [Act, Act] = [null, null];
const CHAT: readonly [Act, Act] = ["talk", "talk"];
const pass = (list: Pairs, beat: number): readonly [Act, Act] => (beat < list.length ? turn(list, beat) : (beat - list.length) % 5 === 4 ? CHAT : CALM);
/** The same for one alone. */
const alonePass = (list: readonly Act[], beat: number): Act => (beat < list.length ? turn(list, beat) : (beat - list.length) % 5 === 4 ? "stretch" : null);

const NEST: CatScene = { spot: "nest.cat", pose: "curl", action: null };
const ON_SOFA: CatScene = { spot: "sofa.cat", pose: "side", action: null };
const ZZZ: Effects = { zzz: true };
/** Swimwear and bare feet. */
const SWIM: More = { effects: { swim: true } };
const power = (level: 1 | 2 | 3) => ({ 1: 0.8, 2: 1.1, 3: 1.5 })[level];

/** His cup and hers. */
const cups = (hour: number): Record<Who, DrinkVariant> =>
  hour >= 17 || hour < 7 ? { tuan: "tea", shu: "milktea" } : { tuan: "coffee", shu: "latte" };

/* ---- what is fetched before it is used ---- */

/** The machine on the drinks cart that makes it. */
const MACHINE: Record<DrinkVariant, "use-coffee" | "use-kettle" | "use-milktea"> = {
  coffee: "use-coffee", latte: "use-coffee", tea: "use-kettle", wellness: "use-kettle", milktea: "use-milktea", pearl: "use-milktea",
};
/** Makes a cup at the drinks cart and walks on with it. */
const brew = (drink: DrinkVariant): Errand => ({ spot: `item:drinks-cart.${MACHINE[drink]}`, action: "press", drink, seconds: 3.4, carry: "cup" });
/** Takes something and walks on with it. */
const take = (spot: SpotId, carry: Errand["carry"] = undefined, seconds = 1.1, pose?: Errand["pose"]): Errand =>
  ({ spot, action: "pickUp", seconds, ...(carry !== undefined && { carry }), ...(pose && { pose }) });
/** Opens it, takes something out. */
const open = (spot: SpotId, carry: Errand["carry"] = undefined, seconds = 1.5): Errand =>
  ({ spot, action: "openDoor", seconds, ...(carry !== undefined && { carry }) });
const lay = (spot: SpotId, seconds = 0.9): Errand => ({ spot, action: "putDown", seconds, carry: null });

const BOOK = take("item:bookshelf.use", "book");
const REMOTE = take("item:tv-stand.use", null);
/** One of the two cups on the tray of the sofa table, or on the little table outside. */
const TRAY_CUP = take("item:coffee-table.serve-back", "cup");
const TEA_POT = take("item:tea-table-1.serve", "cup", 1.6);
const TOWEL: Record<Who, Errand> = { tuan: take("item:towel-ladder.use", "towel"), shu: take("item:towel-ladder.use-side", "towel") };
const PAJAMAS: Record<Who, Errand> = { tuan: open("wardrobe.tuan", null, 1.8), shu: open("wardrobe.shu", null, 1.8) };
const NIGHT_BOOK: Record<Who, Errand> = { tuan: take("item:bookshelf-master.use", "book"), shu: take("item:bookshelf-master.use-right", "book") };
const TO_TABLE: Record<Who, Errand> = {
  tuan: take("stove.tuan", "plate"), shu: { spot: "item:rice-cooker.use", action: "scoopRice", seconds: 2.4, carry: "bowl" },
};
const SPORT: Record<Exclude<FitnessMode, "scale">, Record<Who, Errand>> = {
  dumbbell: { tuan: take("item:dumbbell-rack.use", null), shu: take("item:dumbbell-rack.use-left", null) },
  hoop: { tuan: take("item:hoop-stand.use", null), shu: take("item:hoop-stand.use", null) },
};
const PLATES = take("item:buffet.doors-use", "bowl");
const EMPTY_BASKET = take("item:dirty-basket.use", "basket");
const first = (...errands: Errand[]): More => ({ first: errands });

/* Resting together: one does something, the other leans in, answers or
   does something else; a new pair of actions every beat. Whoever drinks
   or reads here has fetched it (the errands stand beside the scenes). */
type Pairs = readonly (readonly [Act, Act])[];
type RestId = "sofaTv" | "sofa" | "eat" | "work" | "balcony" | "spa" | "phone" | "tea" | "chair" | "chairBook" | "wash" | "dry" | "sip" | "beach" | "film" | "pool";
const REST: Record<RestId, Pairs> = {
  sofaTv: [["drink", "remote"], ["talk", "talk"], ["drink", null], ["stretch", "talk"], ["talk", "phone"]],
  sofa: [["drink", "read"], ["talk", "talk"], ["phone", "read"], ["drink", "talk"], ["stretch", "read"]],
  eat: [["eat", "eat"], ["talk", "eat"], ["eat", "talk"]],
  work: [["type", "type"], ["type", "drink"], ["talk", "type"], ["writeNote", "type"], ["type", "drink"], ["stretch", "talk"]],
  balcony: [["drink", "drink"], ["talk", "drink"], ["drink", "talk"], ["stretch", "drink"]],
  spa: [["talk", "scrubBody"], ["stretch", "talk"], ["scrubBody", null], ["talk", "stretch"]],
  phone: [["phone", "phone"], ["phone", "talk"], ["talk", "phone"]],
  tea: [["drink", "drink"], ["talk", "drink"], ["drink", "talk"], ["stretch", "drink"]],
  chair: [["phone", "phone"], ["talk", "phone"], ["phone", "talk"]],
  chairBook: [["read", "read"], ["read", "talk"], ["talk", "read"], ["stretch", "read"]],
  wash: [["talk", "wipe"], ["talk", "talk"], ["stretch", "talk"]],
  dry: [["talk", "talk"], ["stretch", "talk"], ["talk", "stretch"]],
  sip: [["drink", "drink"], ["talk", "drink"], ["drink", "talk"]],
  beach: [["phone", "cheer"], ["cheer", "cheer"], ["talk", "wave"]],
  film: [[null, null], ["talk", null], [null, "talk"]],
  pool: [[null, null], ["cheer", "talk"], ["talk", "cheer"]],
};

/* ---------------- the shared activities ---------------- */

/** One of them at work, at one thing of the day. */
function atWork(who: Who, n: number): ActorScene {
  const [place, name] = workOf(who, n).split("/") as [PlaceId, string];
  const act = (PLACE_ACTS[place].find((a) => a.step === name) ?? PLACE_ACTS[place][0]!)[who];
  return { spot: `${place}/${name}.${who}`, ...act, action: act.action ?? null };
}

function activityLane(s: Situation): Lane {
  const { beat, hour } = s;
  const cup = cups(hour);
  if (s.workday) {
    const { tuan, shu } = s.workday;
    const home = { cat: shu === "sofa" ? ON_SOFA : NEST, things: { desk: tuan === "desk", tv: shu === "sofa" && s.tv } };
    return {
      tuan: tuan === "office"
        ? atWork("tuan", s.jobs?.tuan ?? 0)
        : at("desk", "tuan", turn<Act>(["type", "type", "drink", "writeNote", "stretch"], beat), { drink: "coffee", ...first(brew("coffee")) }),
      shu: shu === "clinic"
        ? atWork("shu", s.jobs?.shu ?? 0)
        : at("sofa", "shu", alonePass(s.tv ? ["remote", "drink", "phone"] : ["read", "drink", "read", "phone"], beat),
          { drink: "latte", ...first(brew("latte"), s.tv ? REMOTE : BOOK) }),
      ...home,
    };
  }
  switch (s.activity) {
    case "sleep":
      return {
        ...pair("bed", [null, null], { effects: ZZZ, ...first(PAJAMAS.tuan) }, { effects: ZZZ, ...first(PAJAMAS.shu) }),
        cat: { spot: "bed.cat", pose: "curl", action: null }, things: { sleeping: true },
      };
    case "cook": {
      // 小團 keeps the pan moving; 小鼠 cuts the next vegetables, washes some more, or starts the rice and has a chat.
      const helps: ActorScene = turn<ActorScene>([
        { spot: "board.tuan", action: "chop" }, { spot: "sink.tuan", action: "washVeg" },
        at("stove", "shu", "talk", first({ spot: "stove.shu", action: "press", seconds: 1.8 })),
      ], beat);
      return {
        tuan: at("stove", "tuan", "stir", first(open("fridge.tuan", "bowl"))),
        shu: helps,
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
        ...pair("dining", turn(pairs, beat), first(TO_TABLE.tuan, lay("serve.tuan")), first(TO_TABLE.shu)),
        cat: { spot: "dining.cat", pose: "sit", action: "watch" },
        things: { cookStep: "eat", dish: s.dish },
      };
    }
    case "work":
      return {
        ...(s.gaming ? pair("desk", ["gamepad", "gamepad"]) : pair("desk", turn(REST.work, beat), {}, { drink: cup.shu, ...first(brew(cup.shu)) })),
        cat: { spot: "desk.cat", pose: "loaf", action: null }, things: { desk: true },
      };
    case "sofa":
      return { ...sofaPair(s.tv, beat, cup.tuan), cat: ON_SOFA, things: { tv: s.tv } };
    case "balcony": // he brings his cup from the kitchen; she waters the plants and takes tea from the pot out there
      return {
        ...pair("balcony", pass(REST.balcony, beat), { drink: cup.tuan, ...first(brew(cup.tuan)) },
          { drink: "tea", ...first({ spot: "item:planter-2.use", action: "waterPlant", seconds: 3.4 }, TEA_POT) }),
        cat: { spot: "balcony.cat", pose: "sit", action: "watch" },
      };
    case "spa":
      return {
        ...pair("spa", pass(REST.spa, beat), { effects: { headTowel: true }, ...first(TOWEL.tuan) }, { effects: { headTowel: true }, ...first(TOWEL.shu) }),
        cat: NEST, things: { spa: true },
      };
    case "cat":
      return catLane(turn(["pet", "brush", "wand"] as const, Math.min(beat, 2))); // one after the other, each once
    case "phone":
      return { ...pair("sofa", pass(REST.phone, beat), first(take("item:side-table.use", "phone", 0.8)), first(take("item:coffee-table.serve-back", "phone", 0.8))), cat: ON_SOFA };
    case "workout": {
      const cat: CatScene = { spot: "nest.cat", pose: "loaf", action: null };
      if (s.fitness === "scale") return { ...pair("scale", ["scale", turn<Act>(["cheer", "writeNote", "talk"], beat)]), cat };
      const more: More = { intensity: power(s.intensity), effects: { sweat: s.intensity > 1 } };
      const get = SPORT[s.fitness];
      return { ...pair(s.fitness, [s.fitness, s.fitness], { ...more, ...first(get.tuan) }, { ...more, ...first(get.shu) }), cat };
    }
    case "wellness": // he makes the tea, she sets out the cups
      return { ...pair("sofa", pass(REST.tea, beat), { drink: "wellness", ...first(brew("wellness")) }, { drink: "wellness", ...first(TRAY_CUP) }), cat: ON_SOFA };
    default: // an activity this version does not know yet: at home on the sofa rather than an empty page
      return { ...sofaPair(false, beat, cup.tuan), cat: ON_SOFA };
  }
}

/** An evening on the sofa: he brings his cup, she the remote or a book. */
function sofaPair(tv: boolean, beat: number, drink: DrinkVariant): Pick<Lane, "tuan" | "shu"> {
  return pair("sofa", pass(tv ? REST.sofaTv : REST.sofa, beat), { drink, ...first(brew(drink)) }, first(tv ? REMOTE : BOOK));
}

/** Both beside libie, wherever she is just now; what they do waits until they have reached her. */
const withCat = ([tuan, shu]: readonly [Act, Act], more: More = {}, shuMore: More = more) => ({
  tuan: { spot: "cat.tuan", action: tuan, needs: "cat", ...more } as ActorScene,
  shu: { spot: "cat.shu", action: shu, needs: "cat", ...shuMore } as ActorScene,
});
/** Looking after libie, for a moment. People go to her; only being called makes her come (to where they are: `base`). */
function catLane(care: CatCare, base?: Lane): Lane {
  const things = { catCare: care };
  /** She stays where she is. */
  const stays = (action: CatScene["action"], pose?: CatScene["pose"]): CatScene => ({ spot: "here.cat", action, ...(pose && { pose }) });
  switch (care) {
    case "feed": // the food comes out of the low cabinet, she pours it, both look on while libie eats
      return {
        tuan: at("catFeed", "tuan", "talk"),
        shu: at("catFeed", "shu", null, first(
          { spot: "item:low-unit-lamp.food", pose: "crouch", action: "openDoor", seconds: 1.3, carry: "catFood" },
          { spot: "item:food-bowls.pour", pose: "crouch", action: "feedCat", seconds: 2.8, carry: null },
        )),
        cat: { spot: "catFeed.cat", action: "eat" }, things,
      };
    case "pet":
      return { ...withCat(["petCat", "petCat"]), cat: stays("pet"), things };
    case "brush": // the brush lies in the toy corner
      return { ...withCat(["petCat", "brushCat"], {}, first(take("item:cat-toys.use", "catBrush", 1, "crouch"))), cat: stays("brush"), things };
    case "wand":
      return { ...withCat(["cheer", "wand"], { pose: "stand" }, { pose: "stand", ...first(take("item:cat-toys.use", null, 1, "crouch")) }), cat: stays("wand"), things };
    case "knead":
      return { ...withCat(["petCat", "petCat"]), cat: stays("knead"), things };
    case "scoop": // he digs, she holds the bag open
      return {
        tuan: at("catScoop", "tuan", "scoopLitter"),
        shu: at("catScoop", "shu", "talk", first({ spot: "catScoop.shu", action: null, seconds: 0.2, carry: "bag" })),
        cat: { spot: "nest.cat", pose: "sit", action: "watch" }, things,
      };
    case "come": { // they stay where they are and call
      const here = base ?? { ...pair("sofa", [null, null]) };
      if (here.tuan.spot === "bed.tuan" || here.shu.spot === "bed.shu") return { ...here, cat: { spot: "bed.cat", pose: "sit", action: "come" }, things: { ...here.things, ...things } };
      const calls = (a: ActorScene, action: Act): ActorScene => (a.spot.includes("/") ? a : { ...a, action, needs: undefined });
      return { ...here, tuan: calls(here.tuan, "callCat"), shu: calls(here.shu, "wave"), cat: { spot: "catCome.cat", action: "come" }, things: { ...here.things, ...things } };
    }
    case "tunnel":
      return {
        tuan: { spot: "item:cat-tunnel.watch-front", action: "cheer" }, shu: { spot: "item:cat-tunnel.watch-back", action: "callCat" },
        cat: { spot: "catTunnel.cat", action: "tunnel" }, things,
      };
    case "scratch":
      return {
        tuan: { spot: "item:scratch-tree.watch-far", action: "talk" }, shu: { spot: "item:scratch-tree.watch-near", action: "cheer" },
        cat: { spot: "catScratch.cat", action: "scratch" }, things,
      };
    case "meow":
      // Sitting up, looking at them, little mouth opening on each meow.
      return { ...pair("sofa", ["wave", "cheer"]), cat: { spot: "catCome.cat", pose: "sit", action: "meow" }, things };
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
    case "wash": // she takes the vegetables out of the fridge, he washes them, she keeps the worktop dry
      return { tuan: at("sink", "tuan", "washVeg"), shu: at("sink", "shu", "wipe", first(open("fridge.shu", "bowl"))), cat, things };
    case "chop": // he has the knife, she holds the plate for what is cut
      return { tuan: at("board", "tuan", "chop"), shu: at("board", "shu", "serve", first(PLATES)), cat, things };
    case "stir": // she starts the rice, then leans over to him
      return { tuan: at("stove", "tuan", "stir"), shu: at("stove", "shu", "talk", first({ spot: "stove.shu", action: "press", seconds: 1.8 })), cat, things };
    case "rice":
      return { tuan: at("rice", "tuan", "scoopRice"), shu: at("rice", "shu", "serve", first(PLATES)), cat, things };
    case "serve": // the dish and the rice are carried over and put on the table
      return { ...pair("serve", ["serve", "serve"], first(TO_TABLE.tuan, lay("serve.tuan")), first(take("item:rice-cooker.use", "bowl"), lay("serve.shu"))), cat, things };
    case "eat":
      return { ...pair("dining", ["eat", "eat"]), cat, things };
    case "dishes": // both clear the table; he washes, she wipes
      return { ...pair("sink", ["dishes", "wipe"], first(take("serve.tuan", "plate")), first(take("serve.shu", "bowl"))), cat, things };
  }
}

function doingLane(doing: Doing, s: Situation): Lane {
  const { beat } = s;
  switch (doing.kind) {
    case "cook":
      return cookLane((COOK_STEPS[doing.step] ?? COOK_STEPS[0]!).id, doing.dish?.id.startsWith("recipe-") ? doing.dish.name : doing.dish?.id ?? null);
    case "tv": {
      const drink = cups(s.hour).tuan;
      return {
        ...(s.tv ? sofaPair(true, beat, drink) : pair("sofa", ["talk", "remote"], { drink, ...first(brew(drink)) }, first(REMOTE))),
        cat: ON_SOFA, things: { tv: true },
      };
    }
    case "roundSofa":
      return {
        ...(doing.mode === "book"
          ? pair("roundSofa", pass(REST.chairBook, beat), first(NIGHT_BOOK.tuan), first(NIGHT_BOOK.shu))
          : pair("roundSofa", pass(REST.chair, beat))),
        cat: doing.cat ? { spot: "roundSofa.cat", pose: "loaf", action: null } : NEST,
        things: { roundSofa: doing.fast ? "fast" : "slow" },
      };
    case "foot": { // each brings a basin to the feet
      const more: More = { effects: { sweat: s.sweating } };
      return {
        ...pair("footSoak", s.soakDone ? ["talk", "talk"] : ["footSoak", "footSoak"],
          { ...more, ...first(take("item:foot-basin-tuan.use", null, 1, "crouch")) }, { ...more, ...first(take("item:foot-basin-shu.use", null, 1, "crouch")) }),
        cat: ON_SOFA, things: { footSoak: true },
      };
    }
    case "guasha": case "acupuncture": case "cupping": {
      // she fetches what she needs from the tray and stands at the part of the body it is for; at the end she covers him
      const { cupPart, cupCount, soakDone } = s;
      const effects: Effects = doing.kind === "guasha" ? { guasha: !soakDone, shaMarks: true, cupPart }
        : doing.kind === "acupuncture" ? { needles: true, cupPart }
        : { cupping: !soakDone, cupMarks: soakDone, cupCount, cupPart };
      return {
        tuan: at("cupping", "tuan", null, { pose: "prone", effects }),
        shu: {
          spot: `item:bed.care-${cupPart}`, action: soakDone ? "tuckIn" : doing.kind === "cupping" ? "applyCupping" : doing.kind,
          ...first(take("item:cupping-stand.use", "medicine", 1.3)),
        },
        cat: NEST, things: { cupping: true },
      };
    }
    case "groom": {
      const action = GROOM_ACTION[doing.mode];
      return { ...pair("vanity", [action, action], doing.mode === "mask" ? { effects: { mask: true } } : {}), things: { groom: doing.mode } };
    }
    case "toilet":
      switch (doing.stage) {
        case "sit": return { ...pair("toilet", ["phone", "talk"], first(open("flush.tuan", null, 0.8)), first(open("flush.shu", null, 0.8))), things: { toilet: "sit" } };
        case "wipe": return { ...pair("toilet", ["tissue", "tissue"]), things: { toilet: "wipe" } };
        case "flush": return { ...pair("flush", ["press", "press"]), things: { toilet: "flush" } };
        case "wash": return { ...pair("vanity", ["washHands", "washHands"]), things: { toilet: "wash", groom: "hands" } };
      }
    // eslint-disable-next-line no-fallthrough
    case "shower": {
      const wrapped: Effects = { towel: true };
      switch (doing.stage) {
        case "undress": // the clothes go in the basket, and there is a clean towel for each
          return {
            ...pair("towel", ["stretch", "talk"], { effects: wrapped, ...first(lay("item:dirty-basket.use"), TOWEL.tuan) }, { effects: wrapped, ...first(TOWEL.shu) }),
            things: { shower: "undress" },
          };
        case "scrub":
          return {
            ...pair("shower", turn<readonly [Act, Act]>([["washHair", "scrubBody"], ["scrubBody", "washHair"]], beat),
              { effects: { towel: true, foam: true }, ...first(open("item:shower.open", null, 0.8)) }, { effects: { towel: true, foam: true }, ...first({ spot: "towel.shu", action: "talk", seconds: 3.6 }) }), // she goes in after him
            things: { shower: "scrub" },
          };
        case "dry": // dry off in front of the shower; the used towels go in the basket, then a look in the mirror, and her hair
          return {
            tuan: {
              spot: "item:standing-mirror.use", action: "mirror", effects: wrapped,
              ...first({ spot: "towel.tuan", action: "towelDry", seconds: 3.6, carry: "towel" }, lay("item:dirty-basket.use")),
            },
            shu: { spot: "item:dressing-bench.seat-left", action: "towelDry", effects: wrapped, ...first({ spot: "towel.shu", action: "towelDry", seconds: 4.4 }) },
            things: { shower: "dry" },
          };
      }
    }
    // eslint-disable-next-line no-fallthrough
    case "laundry": {
      const basket = first(EMPTY_BASKET);
      switch (s.laundry) {
        case "open": return pair("laundry", ["loadLaundry", "carry"], {}, basket); // she brings the basket and holds it
        case "washing": return pair("laundry", turn(REST.wash, beat), first({ spot: "laundry.tuan", action: "press", seconds: 1.5 }), {});
        case "hanging": // the wet things go to the balcony in the basket
          return pair("hang", ["hangLaundry", "hangLaundry"], first({ spot: "laundry.tuan", action: "loadLaundry", seconds: 2, carry: "basket" }), {});
        case "drying": return pair("balcony", turn(REST.dry, beat)); // nobody has to stand by while it dries
        case "collected": // off the rack and into the wardrobes
          return pair("wardrobe", ["openDoor", "openDoor"], first(take("hang.tuan", "laundry", 1.5)), first(take("hang.shu", "laundry", 1.5)));
        case "done": return pair("laundry", ["openDoor", "carry"], {}, basket);
        default: return pair("laundry", ["openDoor", "talk"], {}, basket);
      }
    }
    case "microwave": // what is left over goes from the fridge into the microwave; she has the plates ready
      return pair("microwave", s.microwaveOn ? ["talk", "talk"] : ["openDoor", "serve"], first(open("fridge.tuan", "bowl")), first(PLATES));
    case "drink": {
      const variant = s.drink?.variant;
      if (s.drink?.ready) { // the cup in the hand, turned to each other
        const [tuan, shu] = pass(REST.sip, beat);
        const his = variant === "milktea" || variant === "pearl" ? "use-kettle" : MACHINE[variant ?? "tea"]; // room for both at the cart
        return {
          tuan: { spot: "item:drinks-cart.sip-left", action: tuan, drink: variant, ...first(take(`item:drinks-cart.${his}`, "cup", 0.9)) },
          shu: { spot: "item:drinks-cart.sip-right", action: shu, drink: variant, ...first(take("item:drinks-cart.use-milktea", "cup", 0.9)) },
        };
      }
      // nothing chosen yet: he looks for cups in the cabinet
      if (!variant && !s.kettleOn) return { tuan: at("drinks", "tuan", "openDoor"), shu: { spot: "item:drinks-cart.wait-right", action: "talk" } };
      // whoever stands nearer to the machine works it: the milk tea is on her side, coffee and kettle on his
      const hers = variant === "milktea" || variant === "pearl";
      const machine: ActorScene = { spot: `item:drinks-cart.${MACHINE[variant ?? "tea"]}`, action: "press", drink: variant ?? "tea" };
      return hers
        ? { tuan: { spot: "item:drinks-cart.wait-left", action: "talk" }, shu: machine }
        : { tuan: machine, shu: { spot: "item:drinks-cart.wait-right", action: "talk" } };
    }
    case "snack":
      if (!doing.got) return { tuan: at("fridge", "tuan", "openDoor"), shu: at("serve", "shu", "serve", first(take("item:buffet.doors-use", doing.how === "drink" ? "cup" : "bowl"), lay("serve.shu"))) };
      return {
        ...pair("dining", [doing.how, doing.how],
          { ...(doing.how === "drink" && { drink: "milktea" as const }), ...first(open("fridge.tuan", doing.how === "drink" ? "cup" : "plate", 0.7)) },
          { ...(doing.how === "drink" && { drink: "milktea" as const }), ...first(take("serve.shu", doing.how === "drink" ? "cup" : "bowl", 0.7)) }),
        cat: { spot: "dining.cat", pose: "sit", action: "watch" },
      };
    case "nap": { // just as they are
      const bed = activityLane({ ...s, activity: "sleep", workday: null });
      return { ...bed, tuan: { ...bed.tuan, first: undefined }, shu: { ...bed.shu, first: undefined } };
    }
    case "outing":
      return outingLane(doing.place, doing.step, beat, s.jobs ?? { tuan: 0, shu: 0 });
  }
}

/** What there is to do in a place, both of them together. What they do there one after the other is written down with the places. */
function placeLane(place: PlaceId, name: string, more: More = {}): Lane {
  const { tuan, shu } = PLACE_ACTS[place].find((a) => a.step === name) ?? PLACE_ACTS[place][0]!;
  return {
    tuan: { spot: `${place}/${name}.tuan`, ...more, ...tuan, action: tuan.action ?? null },
    shu: { spot: `${place}/${name}.shu`, ...more, ...shu, action: shu.action ?? null },
    cat: NEST,
  };
}
function outingLane(place: PlaceId, step: number, beat: number, jobs: Record<Who, number>): Lane {
  if (place === "market") {
    // she fills the fridge, he the cabinet next to it, with the shopping bag in his hand
    if (step >= MARKET_HOME) return { tuan: { spot: "item:kitchen-run.doors2-use", action: "openDoor", ...first(take("item:island.use-tuan", "bag")) }, shu: { spot: "fridge.tuan", action: "openDoor" } };
    return placeLane(place, (MARKET_STEPS[step] ?? MARKET_STEPS[0]!).label);
  }
  if (place === "gym") return placeLane(place, (GYM_STEPS[step] ?? GYM_STEPS[0]!).label, { intensity: 1.1, effects: { sweat: step !== 1 } });
  if (step === 0 && (place === "it" || place === "clinic")) {
    // one working day: he is at the office, she is at the clinic
    return { tuan: atWork("tuan", jobs.tuan), shu: atWork("shu", jobs.shu), cat: NEST };
  }
  if (step === 0 && (place === "pool" || place === "travel" || place === "play")) {
    // resting together at the main spot, a new pair of actions every beat
    const rest = place === "pool" ? REST.pool : place === "travel" ? REST.beach : REST.film;
    const [tuan, shu] = turn(rest, beat);
    const lane = placeLane(place, "main", place === "play" ? {} : SWIM);
    return { ...lane, tuan: { ...lane.tuan, action: tuan }, shu: { ...lane.shu, action: shu } };
  }
  return placeLane(place, (PLACE_ACTS[place][step] ?? PLACE_ACTS[place][0]!).step); // into a shop or a hospital they go in their own clothes
}

/** What one person does while the other goes on with something else. */
function soloLane(id: SoloId, who: Who, s: Situation): { actor: ActorScene; cat?: CatScene; things?: Partial<HomeThings> } {
  const more: More = { intensity: power(s.intensity) };
  switch (id) {
    case "sofa": return {
      actor: at("sofa", who, alonePass(s.tv ? ["remote", "drink", "stretch"] : ["read", "drink", "read", "stretch"], s.beat), { drink: "tea", ...first(brew("tea"), s.tv ? REMOTE : BOOK) }),
      things: { tv: s.tv },
    };
    case "phone": return { actor: at("sofa", who, "phone", first(take("item:side-table.use", "phone", 0.8))) };
    // the button says frying, so no soup in the pot
    case "cook": return { actor: { spot: "stove.tuan", action: "stir", ...first(open("fridge.tuan", "bowl")) }, things: { cookStep: "stir", dish: isSoup(s.dish) ? "veg" : s.dish } };
    case "eat": return { actor: at("dining", who, "eat", first(TO_TABLE.tuan, lay(`serve.${who}`))), things: { cookStep: "eat", dish: s.dish } };
    case "sleep": return { actor: at("bed", who, null, { effects: ZZZ, ...first(PAJAMAS[who]) }), things: { sleeping: true } };
    case "book": return { actor: at("roundSofa", who, "read", first(NIGHT_BOOK[who])), things: { roundSofa: "slow" } };
    case "groom": return { actor: at("vanity", who, "brushTeeth"), things: { groom: "brush" } };
    case "toilet": return { actor: at("toilet", who, "phone", first(open(`flush.${who}`, null, 0.8))), things: { toilet: "sit" } };
    case "shower": return {
      actor: at("shower", who, turn<Act>(["washHair", "scrubBody"], s.beat), { effects: { towel: true, foam: true }, ...first(TOWEL[who], open("item:shower.open", null, 0.8)) }),
      things: { shower: "scrub" },
    };
    case "spa": return { actor: at("spa", who, turn<Act>(["scrubBody", "stretch"], s.beat), { effects: { headTowel: true }, ...first(TOWEL[who]) }), things: { spa: true } };
    case "cat": return { actor: { spot: `cat.${who}`, action: "petCat", needs: "cat" }, cat: { spot: "here.cat", action: "pet" }, things: { catCare: "pet" } };
    case "dumbbell": return { actor: at("dumbbell", who, "dumbbell", { ...more, ...first(SPORT.dumbbell[who]) }) };
    case "hoop": return { actor: at("hoop", who, "hoop", { ...more, ...first(SPORT.hoop[who]) }) };
    case "scale": return { actor: { spot: "scale.tuan", action: "scale" } };
    case "work": return { actor: at("desk", who, s.gaming ? "gamepad" : turn<Act>(["type", "type", "writeNote"], s.beat)), things: { desk: true } };
    case "balcony": {
      const drink = cups(s.hour)[who];
      return { actor: at("balcony", who, turn<Act>(["drink", "stretch"], s.beat), { drink, ...first(brew(drink)) }) };
    }
  }
}

const LAUNDRY_STAGE: Record<Situation["laundry"], LaundryStage | null> = {
  idle: null, open: "open", washing: "washing", done: null, hanging: "hanging", drying: "hanging", collected: null,
};
/** Actions that need the other one there. */
const NEEDS_COMPANY: readonly Act[] = ["talk", "cheer", "wave"];
/** What somebody does instead while the other one is elsewhere. */
const alone = (a: ActorScene): Act =>
  a.drink ? "drink" : a.spot.startsWith("toilet.") ? "phone" : /^(stove|sink|laundry|microwave)\./.test(a.spot) ? "wipe" : "stretch";

/** Done with it: still there, the hands empty, what belonged to it off. */
function atRest(a: ActorScene): ActorScene {
  if (a.spot.includes("/")) return a; // the places outside see to that themselves
  const { zzz, swim, towel, headTowel, cupMarks, shaMarks } = a.effects ?? {};
  return { spot: a.spot, pose: a.pose, action: null, effects: a.effects && { zzz, swim, towel, headTowel, cupMarks, shaMarks } };
}

/** Done outside: the place empties the hands; here they get up from their knees. */
export const upAgain = (a: ActorScene, who: Who, over: Over): ActorScene =>
  a.pose === "crouch" && a.spot === `${over[who]}.${who}` ? { ...a, pose: "stand" } : a;

export function sceneFor(s: Situation): Scene3D {
  /* Everyone starts from what they do together. Whoever does something on
     their own leaves it, and the other one stays exactly as they were. */
  const base = s.doing ? doingLane(s.doing, s) : activityLane(s);
  const shared = s.catCare ? catLane(s.catCare, base) : base;
  const rests = s.finished === true && !s.catCare;
  const actors: Record<Who, ActorScene> = rests ? { tuan: atRest(shared.tuan), shu: atRest(shared.shu) } : { tuan: shared.tuan, shu: shared.shu };
  let cat = shared.cat ?? NEST;
  if (rests && cat.action) cat = { ...cat, action: null };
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
    // cheering libie on needs nobody else
    if (apart && NEEDS_COMPANY.includes(actors[who].action ?? null) && !(s.catCare && !s.solo[who] && actors[who].action !== "talk")) {
      actors[who] = { ...actors[who], action: alone(actors[who]) };
    }
  }
  if (s.over) for (const who of ["tuan", "shu"] as const) actors[who] = upAgain(actors[who], who, s.over);
  // Two people never get the same place.
  if (actors.tuan.spot === actors.shu.spot && !actors.tuan.spot.startsWith("item:")) {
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
  dumbbell: "leisure", hoop: "leisure", scale: "leisure", catPlay: "leisure", catFeed: "leisure", catScoop: "leisure", entry: "hall", crib: "livingRoom", cribNight: "master",
};
/** Rooms of the pieces that scenes send people to. */
const ITEM_ROOM: Record<string, RoomId> = {
  bed: "master", "standing-mirror": "wardrobe", "dressing-bench": "wardrobe", "drinks-cart": "kitchen", buffet: "kitchen",
  "cat-tunnel": "leisure", "scratch-tree": "leisure",
};
/** The room of a spot at home, or the place outside; null for beside somebody, and for most single pieces of furniture. */
export function roomOfSpot(spot: SpotId): RoomId | PlaceId | null {
  if (spot.startsWith("item:")) return ITEM_ROOM[spot.slice(5, spot.lastIndexOf("."))] ?? null;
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
