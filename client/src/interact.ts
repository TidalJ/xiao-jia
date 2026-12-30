import type { AnyIcon } from "./buttonIcons";
import type { ActorScene, CatCare, PlaceId, SpotId, TapTarget, Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* What a tap means. A finger lands on somebody or something; this     */
/* table says what that is good for. One use: it happens at once.      */
/* Several: they appear as a few round choices right beside it.        */
/* Only names here; App.tsx does what they stand for.                  */
/* ------------------------------------------------------------------ */

/** Colour family of a choice: the same kind of thing always has the same colour. */
export type Tint = "rest" | "food" | "wash" | "body" | "home" | "cat" | "love";

type Row = readonly [label: string, icon: AnyIcon, tint: Tint];
/** Everything that can be started, by name. `…One`: only the person in focus; without it both of them. */
export const DEEDS = {
  /* resting */
  sofaOne: ["坐下", "seat", "rest"], sofa: ["窩沙發", "living", "rest"],
  tv: ["看電視", "tv", "rest"], remote: ["遙控器", "remote", "rest"],
  phoneOne: ["刷手機", "phone", "rest"], phone: ["刷手機", "phone", "rest"],
  bookOne: ["看書", "book", "rest"], book: ["看書", "book", "rest"],
  roundSofa: ["一起坐", "roundSofa", "rest"], chairBook: ["看書", "book", "rest"], chairPhone: ["刷手機", "phone", "rest"],
  spin: ["轉快點", "spin", "rest"], slow: ["轉慢點", "spin", "rest"], chairCat: ["叫 libie", "cat", "cat"], chairNoCat: ["讓 libie 去玩", "cat", "cat"], up: ["起來", "stand", "home"],
  balconyOne: ["坐一會", "balcony", "rest"], balcony: ["陽台吹風", "balcony", "rest"],
  nap: ["小睡", "sleep", "rest"], sleepOne: ["睡覺", "bedroom", "rest"], sleep: ["睡覺", "deepSleep", "rest"], wake: ["起床", "wake", "home"],
  game: ["打遊戲", "gamepad", "rest"], deals: ["特價遊戲", "sale", "home"], web: ["上網", "globe", "home"],
  /* eating and drinking */
  cookToday: ["做飯", "cook", "food"], cookOne: ["炒個菜", "cook", "food"], dish: ["做飯", "cook", "food"], cookStep: ["做這一步", "cook", "food"],
  eatOne: ["吃飯", "eat", "food"], eat: ["吃飯", "eat", "food"], heat: ["熱飯", "microwave", "food"], dishes: ["洗碗", "dishes", "home"],
  snack: ["吃點東西", "fruit", "food"], drink: ["泡一杯", "coffee", "food"],
  latte: ["拿鐵", "latte", "food"], americano: ["美式", "coffee", "food"], plainMilktea: ["奶茶", "milktea", "food"], pearl: ["珍珠奶茶", "milktea", "food"], sweetness: ["調甜度", "settings", "food"],
  coffee: ["咖啡", "coffee", "food"], milktea: ["奶茶", "milktea", "food"], tea: ["熱茶", "tea", "food"], wellnessTea: ["養生茶", "wellnessTea", "food"],
  /* washing */
  brushOne: ["刷牙", "toothbrush", "wash"], brush: ["刷牙", "toothbrush", "wash"], washFace: ["洗臉", "washFace", "wash"], washHands: ["洗手", "washHands", "wash"], skin: ["護膚", "cream", "wash"],
  toiletOne: ["上廁所", "toilet", "wash"], toilet: ["上廁所", "toilet", "wash"], showerOne: ["沖澡", "shower", "wash"], shower: ["洗澡", "shower", "wash"],
  spaOne: ["泡澡", "bath", "wash"], spa: ["泡澡", "bath", "wash"], clothes: ["換衣服", "wardrobe", "wash"],
  /* body */
  dumbbellOne: ["舉啞鈴", "dumbbell", "body"], dumbbell: ["舉啞鈴", "dumbbell", "body"], hoopOne: ["呼啦圈", "hoop", "body"], hoop: ["呼啦圈", "hoop", "body"],
  scaleOne: ["量體重", "scale", "body"], scale: ["量體重", "scale", "body"],
  foot: ["泡腳", "footbath", "body"], cupping: ["拔罐", "cupping", "body"], guasha: ["刮痧", "massage", "body"], acupuncture: ["針灸", "drip", "body"],
  /* the house */
  workOne: ["工作", "laptop", "home"], work: ["工作", "laptop", "home"], laundry: ["洗衣服", "washer", "home"],
  sweep: ["開始打掃", "vacuum", "home"], pause: ["暫停", "pause", "home"], dock: ["回去充電", "charge", "home"], sweepRoom: ["掃哪間", "rooms", "home"], steer: ["帶它走", "pin", "home"],
  water: ["澆花", "can", "home"], restock: ["冰箱補貨", "restock", "home"], calendar: ["日曆", "calendar", "home"], recipes: ["菜譜", "recipe", "food"],
  rainToggle: ["看窗外細雨", "window", "home"],
  /* the two of them */
  hug: ["抱抱", "hug", "love"], holdHands: ["牽手", "hands", "love"], talk: ["聊天", "message", "love"], highFive: ["擊掌", "highFive", "love"],
  photo: ["合照", "camera", "love"], call: ["打電話", "phoneCall", "love"], goHome: ["回家", "home", "home"], stop: ["先停下", "stand", "home"],
  /* libie */
  pet: ["摸摸", "petCat", "cat"], comb: ["梳毛", "comb", "cat"], wand: ["逗貓棒", "wand", "cat"], feed: ["餵食", "feed", "cat"], scoop: ["鏟貓砂", "scoop", "cat"],
  come: ["叫過來", "call", "cat"], tunnel: ["鑽隧道", "tunnel", "cat"], scratch: ["抓柱子", "scratch", "cat"], knead: ["踩奶", "paw", "cat"],
  /* people outside */
  chat: ["聊天", "message", "love"], treat: ["中醫看診", "pulse", "body"], nurse: ["照顧", "stethoscope", "body"],
  /* the baby */
  babyHug: ["抱抱", "hug", "love"], babyFeed: ["餵奶", "feed", "food"], babyNappy: ["換尿布", "washer", "wash"], babySleep: ["哄睡", "sleep", "rest"],
  babyPlay: ["逗笑", "petCat", "love"], babyBath: ["洗澡", "shower", "wash"], babySong: ["唱歌", "message", "love"], babyPhoto: ["拍照", "camera", "love"], babyStroll: ["推車散步", "pin", "love"],
} as const satisfies Record<string, Row>;
export type DeedId = keyof typeof DEEDS;

/** The nine ways to look after libie, by the names of the scenes. */
export const CARE: Partial<Record<DeedId, CatCare>> = {
  pet: "pet", comb: "brush", wand: "wand", feed: "feed", scoop: "scoop", come: "come", tunnel: "tunnel", scratch: "scratch", knead: "knead",
};

/** Going up to one piece and using it. With `scene` it is done there in a way of its own, for `seconds`. */
export interface Visit {
  to: SpotId;
  label: string;
  icon: AnyIcon;
  tint?: Tint;
  line: string;
  scene?: Omit<ActorScene, "spot">;
  seconds?: number;
}
/** Something else to do in the place they are in, by the name of the act. */
export interface Step { step: string; label: string; icon: AnyIcon }
export type Use = { deed: DeedId; label?: string } | Visit | Step;
export const isVisit = (use: Use): use is Visit => "to" in use;
export const isStep = (use: Use): use is Step => "step" in use;
export const faceOf = (use: Use): { label: string; icon: AnyIcon; tint: Tint } => {
  if (isStep(use)) return { label: use.label, icon: use.icon, tint: "body" };
  if (isVisit(use)) return { label: use.label, icon: use.icon, tint: use.tint ?? "home" };
  const [label, icon, tint] = DEEDS[use.deed];
  return { label: use.label ?? label, icon, tint };
};

/* ---- when something is done: what suits next ---- */

/** At home, by what has just been done: two or three things, the likeliest first. */
const AFTER: Record<string, readonly DeedId[]> = {
  eat: ["dishes", "tv", "balcony"], cook: ["tv", "coffee", "balcony"], snack: ["tv", "pet"], microwave: ["eat", "tv"],
  spa: ["skin", "tv", "sleep"], shower: ["skin", "tv", "tea"], workout: ["shower", "wellnessTea", "tv"], balcony: ["tv", "cookToday", "pet"],
  phone: ["tv", "book", "pet"], book: ["tea", "tv"], dumbbell: ["shower", "wellnessTea"], hoop: ["shower", "wellnessTea"], scale: ["dumbbell", "hoop"], cat: ["feed", "tv"], wellness: ["foot", "tv", "sleep"], roundSofa: ["tv", "tea", "pet"],
  groom: ["skin", "tea", "sleep"], toilet: ["tv", "tea"], drink: ["tv", "book"], nap: ["coffee", "brush"], laundry: ["tv", "coffee"],
  foot: ["tv", "sleep"], cupping: ["wellnessTea", "nap"], guasha: ["wellnessTea", "nap"], acupuncture: ["wellnessTea", "nap"],
};
export const usesAfter = (key: string): readonly Use[] => (AFTER[key] ?? ["tv", "tea"]).map((deed) => ({ deed }));
/** Outside, by place and act; what is not here goes on with the next things of the place. */
export const AFTER_OUT: Record<string, readonly string[]> = {
  "clinic/main": ["desk", "rest"], "clinic/desk": ["bp", "consult"], "clinic/bp": ["consult", "rest"], "clinic/consult": ["inject", "tcm"], "clinic/inject": ["bed", "rest"],
  "clinic/bed": ["water", "wait"], "clinic/tcm": ["tcmTreat", "tcmHerbs"], "clinic/tcmTreat": ["tcmHerbs", "rest"], "clinic/tcmHerbs": ["rest", "read"],
  "tcm/main": ["consult", "wait"], "tcm/consult": ["herbs", "treat"], "tcm/treat": ["herbs", "wait"],
  "gym/跑步機": ["瑜伽", "rest"], "gym/瑜伽": ["啞鈴", "rest"], "gym/啞鈴": ["動感單車", "rest"], "gym/動感單車": ["瑜伽", "rest"], "gym/main": ["跑步機", "rest"],
  "pool/swim": ["rest", "main"], "pool/main": ["swim", "rest"], "pool/wade": ["edge", "rest"], "play/main": ["swing", "bench"],
  "clothing/main": ["fitting", "shoes"], "clothing/mirror": ["shoes", "main"], "clothing/shoeWalk": ["fitting", "main"], "jewelry/main": ["try"], "jewelry/try": ["main"],
};

/** Acts that only follow from another one, or from walking in: never offered by themselves. */
export const STORY: ReadonlySet<string> = new Set(["entry", "pay", "testHappy", "testSad", "ultrasoundResult", "classPractice", "wardNight"]);

/** What the table needs to know about the moment. */
export interface Moment {
  /** The person in focus. */
  me: Who;
  /** The one who was tapped, when it was not the person in focus before. */
  switched?: boolean;
  /** They are in the same place and can reach each other. */
  together: boolean;
  out: PlaceId | null;
  asleep: boolean;
  /** Undressed, lying or treated: nothing else fits in between. */
  tiedUp: boolean;
  /** They have just finished something: what suits next. */
  next?: readonly Use[];
  /** The spot the person in focus is at, "" on the way. */
  on: string;
  tvOn: boolean;
  cooking: boolean;
  chair: { fast: boolean; cat: boolean; mode: "phone" | "book" } | null;
  vacuum: "docked" | "cleaning" | "paused" | "manual";
  cat: { hunger: number; mood: number; coat: number; litter: number };
  /** Contacts who can be seen by the Chinese doctor. */
  patients: readonly string[];
  /** 小小团's age + stage, shown only when she is tapped. */
  babyLabel?: string;
}
export interface Answer {
  /** A word on how somebody is, over the choices. */
  title?: string;
  uses: readonly Use[];
  /** The choices are shown even if there is only one. */
  ask?: boolean;
}

const go = (...deeds: (DeedId | readonly [DeedId, string])[]): Use[] =>
  deeds.map((d) => (typeof d === "string" ? { deed: d } : { deed: d[0] as DeedId, label: d[1] as string }));
const visit = (id: string, label: string, icon: AnyIcon, line: string, more: Partial<Visit> = {}): Visit => ({
  to: (id.includes(".") ? id : `item:${id}.use`) as SpotId, label, icon, line, ...more,
});
const water = (id: string): Visit => visit(id, "澆花", "can", "給花草澆澆水", { scene: { action: "waterPlant" }, seconds: 11 });
const TOWEL = { towel: true, foam: true } as const;

const desk = (): Use[] => go("work", "game", "deals", "web");
const mirror = (id: string): Visit => visit(id, "照鏡子", "mirror", "照照鏡子，今天也很好看", { tint: "wash", scene: { action: "mirror" }, seconds: 8 });

/** Pieces of the home by id. What is not listed is walked up to and used (see below). */
const PIECES: Record<string, (m: Moment) => readonly Use[]> = {
  bed: (m) => (m.asleep ? go("wake") : go(["sleepOne", "躺下睡"], ["sleep", "一起睡"], "nap")),
  "cupping-tray": () => go("cupping", "guasha", "acupuncture"),
  "round-sofa": (m) => (m.chair
    ? go(m.chair.mode === "phone" ? "chairBook" : "chairPhone", m.chair.fast ? "slow" : "spin", m.chair.cat ? "chairNoCat" : "chairCat", "up")
    : go("bookOne", "roundSofa")),
  "wardrobe-tuan": () => go("clothes"), "wardrobe-shu": () => go("clothes"),
  "standing-mirror": () => [mirror("standing-mirror"), ...go("clothes")],
  washer: () => go("laundry"), "dirty-basket": () => go("laundry"), "drying-rack": () => go("laundry"),
  vanity: () => go("brush", "washFace", "washHands", "skin"), "vanity-mirror": () => go("brush", "washFace", "washHands", "skin"),
  "toilet-tuan": () => go("toiletOne", ["toilet", "一起去"]), "toilet-shu": () => go("toiletOne", ["toilet", "一起去"]),
  "towel-stand": () => go("laundry"),
  shower: () => go("showerOne", ["shower", "一起洗"]), "spa-tub": () => go("spaOne", ["spa", "一起泡"]),
  sofa: (m) => (m.tvOn ? go("remote", "up") : m.on.startsWith("sofa.") ? go("tv", "phoneOne", "foot", "up") : go("sofaOne", ["sofa", "一起坐"], "tv", "phoneOne")),
  "tv-stand": (m) => go(m.tvOn ? "remote" : "tv"),
  "foot-basin-tuan": () => go("foot"), "foot-basin-shu": () => go("foot"),
  "kitchen-run": (m) => [...(m.cooking ? go("cookStep") : go("dish")), ...go("dishes"), visit("item:kitchen-run.doors2-use", "開櫃子", "cabinet", "打開櫃子看看")],
  island: (m) => [...(m.cooking ? go("cookStep") : go("dish")), visit("item:island.use-tuan", "開抽屜", "cabinet", "打開抽屜看看")],
  pan: (m) => go(m.cooking ? "cookStep" : "dish"), pot: (m) => go(m.cooking ? "cookStep" : "dish"),
  "chopping-board": (m) => go(m.cooking ? "cookStep" : "dish"), "rice-cooker": (m) => go(m.cooking ? "cookStep" : "dish"),
  "dirty-dishes": () => go("dishes"), microwave: () => go("heat"),
  fridge: () => go("snack", "dish", "calendar", "recipes"), "fridge-calendar": () => go("calendar"), "fridge-recipe": () => go("recipes"),
  "drinks-cart": () => go("drink"),
  "dining-set": () => go("eatOne", ["eat", "一起吃"]), "served-table": () => go(["eat", "一起吃"]),
  "yoga-mats": (m) => [visit(`item:yoga-mats.${m.me}`, "瑜伽", "yoga", "在瑜伽墊上伸展一下", { tint: "body" })],
  "dumbbell-rack": () => go("dumbbellOne", ["dumbbell", "一起練"]), "hoop-stand": () => go("hoopOne", ["hoop", "一起搖"]), scale: () => go("scaleOne"),
  "scratch-tree": () => go("scratch"), "cat-tunnel": () => go("tunnel"), "food-bowls": () => go("feed"), "litter-box": () => go("scoop"), "cat-bed": () => go("come"), "cushion-tuan": () => go("pet"), "cushion-shu": () => go("pet"),
  "guest-bed": (m) => [visit(`guestBed.${m.me}`, "躺一會", "guest", "去客床躺一會", { tint: "rest" })],
  desk, "desk-chair-tuan": desk, "desk-chair-shu": desk,
  "cat-toys": () => go("wand", "comb"), "cat-wand": () => go("wand"), "cat-brush": () => go("comb"),
  "gym-mirror": () => [mirror("gym-mirror")], "mirror-hall": () => [mirror("mirror-hall")], "mirror-dresser": () => [mirror("dresser-master")], "guest-mirror": () => [mirror("guest-vanity")],
  "guest-toilet": () => [visit("item:guest-toilet.sit", "上廁所", "toilet", "去客廁上廁所", { scene: { action: "phone" }, seconds: 24 })],
  "guest-shower": () => [visit("item:guest-shower.shower", "沖澡", "shower", "在客廁沖個澡", { scene: { action: "washHair", effects: TOWEL }, seconds: 26 })],
  "guest-tub": () => [visit("item:guest-tub.spa", "泡澡", "bath", "在客廁浴缸泡個澡", { scene: { pose: "spa", effects: { headTowel: true } } })],
  "lounge-1": () => go("balconyOne", ["balcony", "一起坐"]), "lounge-2": () => go("balconyOne", ["balcony", "一起坐"]),
  "planter-1": () => [water("planter-1")], "planter-2": () => [water("planter-2")], "planter-3": () => [water("planter-3")], "planter-4": () => [water("planter-4")],
  "balcony-tree": () => [water("balcony-tree")],
  "bed-lamp-l": () => [visit("nightstand-l", "開關燈", "lamp", "")], "bed-lamp-r": () => [visit("nightstand-r", "開關燈", "lamp", "")],
  vacuum: robot, "vacuum-dock": robot,
};
function robot(m: Moment): readonly Use[] {
  return m.vacuum === "cleaning" ? go("pause", "dock", "sweepRoom", "steer") : m.vacuum === "docked" ? go("sweep", "sweepRoom", "steer") : go(["sweep", "繼續掃"], "dock", "sweepRoom", "steer");
}
/** Long cabinets tell which part of them was tapped; that part is good for one thing. */
const PARTS: Record<string, (m: Moment) => readonly Use[]> = {
  咖啡機: () => go("latte", "americano"), 奶茶站: () => go("pearl", "plainMilktea", "sweetness"), 燒水器: () => go("tea", "wellnessTea"),
  水槽水龍頭: () => go("dishes"), 洗碗機: () => go("dishes"),
  煮飯區: (m) => go(m.cooking ? "cookStep" : "dish"), 切菜區: (m) => go(m.cooking ? "cookStep" : "dish"),
};
/** Pieces that only have something to say. */
const ONLY_SAYS = new Set(["seasoning", "cat-fountain"]);
/** Plants without a pot of their own above: they get water too. */
const PLANT = /^plant-|plant$|-plant-/;
const LAMP = /lamp$|lamp-|^sconce/;

const need = (c: Moment["cat"]): string | undefined =>
  c.hunger < 35 ? "libie 餓了" : c.litter < 35 ? "貓砂該鏟了" : c.coat < 40 ? "毛有點打結" : c.mood < 40 ? "libie 想玩" : undefined;

/** What the thing under the finger is good for right now. Null: nothing, it only answers with its line. */
export function usesOf(t: TapTarget, m: Moment): Answer | null {
  switch (t.kind) {
    case "person":
      if (m.asleep) return { uses: go("wake"), ask: true };
      if (m.tiedUp) return { uses: go("stop"), ask: true };
      if (m.next?.length) return { title: "做好了，接下來", uses: [...m.next, ...(m.together ? go("hug") : [])], ask: true };
      if (!m.together) return { uses: go("call", "goHome"), ask: true };
      if (m.switched || m.out) return { uses: go("hug", "holdHands", "talk", m.out ? "photo" : "highFive") };
      return { uses: go("hug", "talk", "clothes", "photo") };
    case "cat": {
      const title = need(m.cat);
      return { title, uses: m.cat.litter < 35 && m.cat.hunger >= 35 ? go("pet", "comb", "wand", "scoop") : go("pet", "comb", "wand", "feed") };
    }
    case "baby":
      return { title: m.babyLabel ?? "小小团", uses: go("babyHug", "babyFeed", "babyNappy", "babySleep", "babyPlay", "babyBath", "babySong", "babyPhoto", "babyStroll") };
    case "visitor":
      return { uses: m.patients.includes(t.id) ? go("chat", "treat", "nurse") : go("chat") };
    case "vacuum": return { uses: robot(m) };
    case "door":
      return { uses: [{ to: `door:${t.id}` as SpotId, label: "開關門", icon: "door", line: "" }] };
    case "window":
      return {
        uses: [
          { to: `window:${t.id}` as SpotId, label: "開關窗", icon: "window", line: "" },
          { deed: "rainToggle" },
        ],
      };
    case "item": {
      const uses = PARTS[t.label]?.(m) ?? PIECES[t.id]?.(m);
      if (uses) return { uses };
      if (!t.label || t.id.startsWith("sale-") || ONLY_SAYS.has(t.id)) return null;
      if (PLANT.test(t.id) || /盆栽|花/.test(t.label)) return { uses: [water(t.id)] };
      if (LAMP.test(t.id) || t.label.endsWith("燈")) return { uses: [visit(t.id, "開關燈", "lamp", "")] };
      return { uses: [visit(t.id, t.label, "pin", t.line === t.label ? "" : t.line)] };
    }
    default: return null; // places outside and the floor are answered in App.tsx
  }
}

/* ---- the sheet with everything there is to do at home ---- */

/** By what one feels like, eight at most in each. The second name is for one person alone, null: only together. */
export type Wish = readonly [both: DeedId, one: DeedId | null];
export const WISHES: { id: string; label: string; wishes: readonly Wish[] }[] = [
  { id: "rest", label: "放鬆", wishes: [["sofa", "sofaOne"], ["tv", null], ["phone", "phoneOne"], ["book", "bookOne"], ["game", null], ["balcony", "balconyOne"], ["nap", null], ["sleep", "sleepOne"]] },
  { id: "food", label: "吃喝", wishes: [["cookToday", "cookOne"], ["eat", "eatOne"], ["heat", null], ["dishes", null], ["coffee", null], ["milktea", null], ["tea", null], ["wellnessTea", null]] },
  { id: "wash", label: "梳洗", wishes: [["brush", "brushOne"], ["washFace", null], ["washHands", null], ["skin", null], ["toilet", "toiletOne"], ["shower", "showerOne"], ["spa", "spaOne"]] },
  { id: "body", label: "養身", wishes: [["dumbbell", "dumbbellOne"], ["hoop", "hoopOne"], ["scale", "scaleOne"], ["foot", null], ["cupping", null], ["guasha", null], ["acupuncture", null]] },
  { id: "home", label: "家務", wishes: [["work", "workOne"], ["laundry", null], ["sweep", null], ["water", "water"], ["scoop", "scoop"], ["restock", null]] },
  { id: "cat", label: "libie", wishes: [["pet", "pet"], ["comb", "comb"], ["wand", "wand"], ["feed", "feed"], ["come", "come"], ["tunnel", "tunnel"], ["scratch", "scratch"], ["knead", "knead"]] },
  { id: "baby", label: "寶寶", wishes: [["babyHug", "babyHug"], ["babyFeed", "babyFeed"], ["babyNappy", "babyNappy"], ["babySleep", "babySleep"], ["babyPlay", "babyPlay"], ["babyBath", "babyBath"], ["babySong", "babySong"], ["babyPhoto", "babyPhoto"], ["babyStroll", "babyStroll"]] },
];

/* ---- where the finger was, for a host that does not know TapTarget yet ---- */

const ITEM_OF: Record<string, string> = {
  特大雙人床: "bed", 拔罐: "cupping-tray", 大圓真皮轉椅: "round-sofa", 衣帽間櫃門: "wardrobe-tuan", 全身鏡: "standing-mirror", 洗衣機: "washer", 髒衣籃: "dirty-basket", 晾衣架: "drying-rack",
  衛浴鏡子: "vanity-mirror", 馬桶沖水: "toilet-tuan", 淋浴: "shower", 站立式淋浴: "shower", SPA: "spa-tub", 大沙發: "sofa", 客廳電視: "tv-stand", 泡腳盆: "foot-basin-tuan",
  洗菜: "kitchen-run", 水槽水龍頭: "kitchen-run", 切菜區: "chopping-board", 煮飯區: "pan", 電飯煲: "rice-cooker", 洗碗: "dirty-dishes", 洗碗機: "dirty-dishes", 微波爐: "microwave",
  巨大冰箱: "fridge", 冰箱日曆: "fridge-calendar", 一周菜譜: "fridge-recipe", 咖啡機: "drinks-cart", 奶茶站: "drinks-cart", 燒水器: "drinks-cart", 餐桌: "dining-set",
  啞鈴: "dumbbell-rack", 呼啦圈: "hoop-stand", 體重秤: "scale", 貓抓柱: "scratch-tree", 貓隧道: "cat-tunnel", "libie 食碗": "food-bowls", 貓砂盆: "litter-box", 客床: "guest-bed", 書桌電腦: "desk", 陽台休閒椅: "lounge-1",
};
export const itemOf = (label: string): string => ITEM_OF[label] ?? "";
