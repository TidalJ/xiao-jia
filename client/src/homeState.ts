import * as THREE from "three";
import type { HomeBuild, HomeItem } from "./furnish";
import { createScreens, drawDishTag, makeSheet, type PcMode, type ScreensInput, type Sheet } from "./screens";
import { sizzle } from "./parts/effects/effects";
import type { DrinkVariant, Held, PersonAction } from "./parts/characters/types";
import { isSoup, type HomePlace, type Scene3D, type Using, type Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Brings the placed pieces to life: water, fire, steam, doors, lamps, */
/* screens. It reads what is on (scene.things) and who has arrived,    */
/* and never decides anything about the game. Every piece may be       */
/* missing. A piece is only called while something on it changes or    */
/* runs, and once more with 0 when it is over.                         */
/* ------------------------------------------------------------------ */

export type VacuumPose = { x: number; z: number; heading: number; running: boolean };
export interface HomeStateInput {
  scene: Scene3D;
  /** True for each person who has arrived at the scene's spot, so water runs only when someone is there. */
  arrived: { tuan: boolean; shu: boolean; cat: boolean };
  /** The piece or place each was sent to by a tap and has reached ("item:shoe-cabinet.use", "fridge.tuan"). */
  visiting: { tuan: string | null; shu: string | null };
  /** What each does at this very moment, errands included. Doors, taps and machines follow the hand. Without it `arrived` and `visiting` have to do. */
  using?: { tuan: Using | null; shu: Using | null };
  night: boolean;
  tvFilm: number;
  tvPlaying: boolean;
  pcMode: PcMode;
  fitness: { tuan: number; shu: number };
  /** kind "kettle" boils the kettle without a cup. */
  drink: { kind: string; phase: number } | null;
  vacuum: VacuumPose | null;
  /** Camera position, so far or hidden screens are not redrawn. */
  camera: THREE.Vector3;
}
export interface HomeState {
  /** Every frame. */
  update(dt: number, t: number, input: HomeStateInput): void;
  /** Opens or switches a piece at once (item id, or a game label such as "水槽水龍頭"); doors, drawers and lids shut by themselves
      after about five seconds. Returns the line to show, or null. Whoever is sent to a piece needs no tap(): it follows their hand. */
  tap(itemId: string): string | null;
  /** Turn of the round chair in radians: people sitting on it turn with it. */
  roundSofaAngle(): number;
  /** Shut the doors that are open. */
  closeAll(): void;
}

/** Items that are moved, hidden or scaled as a whole: never merge them into their surroundings. */
export const LIVE_ITEMS = [
  "vacuum", "foot-basin-tuan", "foot-basin-shu", "served-table", "dirty-dishes", "cat-wand", "cat-brush",
] as const;

type Act = (k: number, t: number) => void;
type Loose = {
  animate?: Act;
  acts?: Record<string, Act | undefined>;
  extras?: Record<string, ((a: number, b?: number) => void) | undefined>;
  parts?: Record<string, ((...a: never[]) => void) | undefined>;
  setDish?: (dish: string | null) => void;
  setDrink?: (kind: string | null, phase: number, t: number) => void;
  fill?: (n: number) => void;
  knife?: THREE.Object3D;
  centre?: THREE.Object3D;
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => v * v * (3 - 2 * v);
const nothing: Act = () => undefined;
const TAP_SECONDS = 5;
/** Their doors would open into the legs of whoever stands there. */
const DOOR_IN_THE_WAY = new Set(["kitchen-run", "vanity", "dirty-basket"]);

/** Something that goes on and off. Eases towards its goal; the piece is called only while it changes (or runs, `loops`). */
class Switch {
  /** What the scene wants, 0..1. */
  goal = 0;
  /** Seconds a tap keeps it on. */
  tap = 0;
  /** Where it is now, 0..1, before easing. */
  at = 0;
  private told = true;
  constructor(readonly act: Act, private inS: number, private outS: number, private loops: boolean, private linear: boolean) {}
  get rest() { return this.at === 0 && this.told; }
  /** Play once more from the start. */
  restart() { this.at = 0; this.told = false; }
  step(dt: number, t: number) {
    if (this.tap > 0) this.tap = Math.max(0, this.tap - dt);
    const goal = this.tap > 0 ? 1 : this.goal;
    if (this.at !== goal) {
      this.at = this.at < goal ? Math.min(goal, this.at + dt / this.inS) : Math.max(goal, this.at - dt / this.outS);
      this.told = false;
    } else if (this.told && !(this.loops && this.at > 0)) return;
    this.act(this.linear ? this.at : smooth(this.at), t);
    this.told = this.at === goal;
  }
}

/* ---- names of the spots, made once so that comparing them costs nothing ---- */
type Pair = Record<Who, string>;
const pair = (place: HomePlace): Pair => ({ tuan: `${place}.tuan`, shu: `${place}.shu` });
const WHO: readonly Who[] = ["tuan", "shu"];
const AT = {
  bed: pair("bed"), guestBed: pair("guestBed"), cupping: pair("cupping"), roundSofa: pair("roundSofa"), wardrobe: pair("wardrobe"),
  vanity: pair("vanity"), toilet: pair("toilet"), flush: pair("flush"), shower: pair("shower"), towel: pair("towel"), spa: pair("spa"),
  laundry: pair("laundry"), hang: pair("hang"), desk: pair("desk"), sofa: pair("sofa"), footSoak: pair("footSoak"), sink: pair("sink"), board: pair("board"),
  stove: pair("stove"), rice: pair("rice"), serve: pair("serve"), dining: pair("dining"), fridge: pair("fridge"),
  microwave: pair("microwave"), catFeed: pair("catFeed"), catScoop: pair("catScoop"), catPlay: pair("catPlay"),
} as const;

const DISH_NAME: Record<string, string> = { "tomato-egg": "番茄炒蛋", "braised-pork": "紅燒肉", veg: "清炒時蔬", noodles: "湯麵", "牛奶麵包": "牛奶麵包" };
const SPIN = { slow: 0.38, fast: 1.5 } as const;

/** How far the tap over a basin is open. Brushing teeth only needs a rinse now and then. */
function basinWater(action: PersonAction | null, t: number): number {
  if (action === "washHands" || action === "washFace") return 1;
  if (action === "brushTeeth") return t % 7 < 2.2 ? 0.8 : 0;
  return 0;
}
/** What the drinks cart calls each cup. */
const CUP_KIND: Record<DrinkVariant, string> = {
  coffee: "coffee-americano", latte: "coffee-latte", milktea: "milktea", pearl: "milktea-pearl", tea: "tea", wellness: "wellness-tea",
};
/** Pressing at these switches the lamp on them. */
const LAMP_OF: Record<string, string> = { "nightstand-l": "bed-lamp-l", "nightstand-r": "bed-lamp-r" };
/** Acts of a hand that opens something, takes something out or puts something in. */
const REACHES = new Set<PersonAction>(["openDoor", "pickUp", "putDown", "loadLaundry", "tuckIn"]);

/** Lines for things that have no moving part. */
const LINES: Record<string, string> = {
  sofa: "沙發好軟，彈彈彈", "coffee-table": "茶几上有書和小點心", "tv-stand": "打開電視選頻道", bookshelf: "書架上的書排得整整齊齊",
  armchair: "單人沙發，窩著看書剛剛好", "side-table": "小邊几放杯茶正好", "round-sofa": "小團小鼠走去圓沙發並排坐下，靠著轉",
  "cupping-tray": "拔罐養生", "towel-rack": "毛巾軟軟的，剛曬過", "towel-stand": "毛巾架在洗衣機旁邊，新毛巾粉紅、藍、綠三種顏色，洗完澡拿新的，用過的扔髒衣籃", "standing-mirror": "照照鏡子，今天也很好看", "dressing-bench": "坐著穿襪子的小長凳",
  "laundry-shelf": "洗衣液和毛巾都在架上", "dining-set": "坐下來一起吃飯吧", "dish-rack": "碗盤瀝乾了", seasoning: "醬油、油、辣椒、鹽都在這裡",
  "dirty-dishes": "等一下洗碗", "coat-rack": "外套掛好了", "shoe-bench": "坐著換鞋的小凳", doormat: "進門先擦擦腳",
  "vacuum-dock": "掃拖機的充電座", "leisure-side-table": "小盆栽長得很好", "food-bowls": "libie 的食碗和水碗", "litter-box": "libie 的貓砂盆",
  "cat-tunnel": "libie 最愛鑽的貓隧道", "scratch-tree": "libie 在這裡磨爪子", "cat-bed": "libie 的小窩，暖暖的",
  "cat-wand": "逗貓棒，libie 看到就跳", "cat-brush": "給 libie 梳毛的小刷子", "dumbbell-rack": "舉啞鈴鍛煉", "hoop-stand": "搖呼啦圈", scale: "站上體重秤",
  "yoga-mats": "瑜伽墊鋪好了", desk: "打開電腦", "tea-table-1": "陽台小茶几", "tea-table-2": "陽台小茶几", "drying-rack": "陽台晾衣架",
  "balcony-tree": "小檸檬樹結果了", "foot-basin-tuan": "泡腳盆放在這裡", "foot-basin-shu": "泡腳盆放在這裡",
 vacuum: "打開掃拖機遙控", "served-table": "飯菜上桌啦", pot: "湯鍋和炒鍋都在爐上",
  "sale-chair": "這件在出售，點開看看",
  "fridge-calendar": "打開冰箱日曆，查看兩人真實行程", "fridge-recipe": "打開一周菜譜，選擇今天煮哪一道",
  "cushion-tuan": "小團的坐墊", "cushion-shu": "小鼠的坐墊", "dining-table": "坐下來一起吃飯吧",
};
const LABEL_LINES: Record<string, string> = {
  大沙發: "沙發好軟，彈彈彈", 客廳電視: "打開電視選頻道", 大圓真皮轉椅: "小團小鼠走去圓沙發並排坐下，靠著轉", 拔罐: "拔罐養生",
  冰箱日曆: "打開冰箱日曆，查看兩人真實行程", 一周菜譜: "打開一周菜譜，選擇今天煮哪一道", 啞鈴: "舉啞鈴鍛煉", 呼啦圈: "搖呼啦圈",
  體重秤: "站上體重秤", 書桌電腦: "打開電腦", 陽台休閒椅: "坐在陽台吹吹風", 晾衣架: "陽台晾衣架", "libie 食碗": "libie 的食碗和水碗",
  單人沙發: "單人沙發，窩著看書剛剛好", 貓砂盆: "libie 的貓砂盆", 貓隧道: "libie 最愛鑽的貓隧道", 貓抓柱: "libie 在這裡磨爪子",
};

export function createHomeState(home: HomeBuild): HomeState {
  const items = home.items;
  const all: Switch[] = [];
  const spare = new Switch(nothing, 1, 1, false, false); // stands in for whatever a missing piece would do

  const data = (id: string) => (items[id]?.piece.userData ?? {}) as unknown as Loose;
  const node = (id: string): THREE.Object3D | null => items[id]?.piece ?? null;
  const part = (id: string, name: string) => data(id).parts?.[name] as ((...a: unknown[]) => void) | undefined;
  /** A switch for one act; `loops`: it moves by itself while on. Without the act the switch does nothing. */
  const make = (act: Act | undefined, inS = 0.5, outS = 0.45, o: { loops?: boolean; linear?: boolean } = {}): Switch => {
    if (!act) return spare;
    const s = new Switch(act, inS, outS, o.loops ?? false, o.linear ?? false);
    all.push(s);
    return s;
  };
  const RUNS = { loops: true };
  const LONG = { loops: true, linear: true };

  /* ---- what a tap does ---- */
  interface Tap { switches: Switch[]; on: string; off: string; open: boolean; seconds: number }
  const taps: Record<string, Tap> = {};
  const onTap = (names: string[], switches: Switch[], on: string, off: string, seconds = TAP_SECONDS) => {
    const live = switches.filter((s) => s !== spare);
    if (!live.length) return;
    const entry: Tap = { switches: live, on, off, open: false, seconds };
    for (const n of names) taps[n] = entry;
  };

  /* ================= kitchen ================= */
  const run = data("kitchen-run").acts ?? {};
  const faucet = make(run["水槽水龍頭"], 0.35, 0.3, RUNS);
  const washVeg = make(run["洗菜"], 0.8, 0.6, RUNS);
  const washDish = make(run["洗碗"], 0.8, 0.6, RUNS);
  const dishwasher = make(run["洗碗機"], 1.3, 1, RUNS);
  /* The run lights both big burners at once. Only the one under the pan or pot in use should burn, and the steam comes
     from the pan itself, so the run gets a small k and the rings are set one by one. */
  const hob = data("kitchen-run") as Loose & { flames?: Act[]; burners?: [number, number, number][] };
  let inUse: "pan" | "pot" = "pan";
  const rings: { flame: Act; under: string }[] = [];
  const runPiece = node("kitchen-run");
  if (runPiece && hob.flames && hob.burners) {
    runPiece.updateWorldMatrix(true, false);
    const v = new THREE.Vector3();
    hob.flames.forEach((flame, i) => {
      v.fromArray(hob.burners![i]!).applyMatrix4(runPiece.matrixWorld);
      const on = ["pan", "pot"].find((id) => items[id] && Math.hypot(items[id].x - v.x, items[id].z - v.z) < 0.15);
      rings.push({ flame, under: on ?? "" });
    });
  }
  const fire = run["煮飯區"];
  const stove = make(fire && ((k, t) => {
    if (!items.pan || !rings.length) { fire(k, t); return; }
    fire(Math.min(k, 0.45), t);
    for (let i = 0; i < rings.length; i++) rings[i]!.flame(rings[i]!.under === inUse ? k : 0, t);
  }), 0.5, 0.4, RUNS);
  /** Each cabinet by itself, by the place in front of it ("kitchen-run.doors2-use"). */
  const cabinets: Record<string, Switch> = {};
  for (const id of ["kitchen-run", "buffet"]) for (const [name, act] of Object.entries((data(id) as Loose & { cabinets?: Record<string, Act> }).cabinets ?? {})) cabinets[`${id}.${name}`] = make(act, 0.6, 0.6);
  const islandDoors = ["island", "island-2"].map((id) => make(data(id).acts?.["廚房櫃子"] ?? data(id).animate, 0.6, 0.6));
  onTap(["kitchen-run", "island", "island-2", "廚房櫃子"], [...Object.entries(cabinets).flatMap(([name, s]) => (name.startsWith("kitchen-run") ? [s] : [])), ...islandDoors], "櫥櫃門打開，餐具在裡面", "櫥櫃門關上了");
  onTap(["水槽水龍頭"], [faucet], "水龍頭出水了", "水龍頭關了");
  onTap(["洗菜"], [washVeg, faucet], "洗菜啦，青菜沖乾淨", "菜洗好瀝水");
  onTap(["洗碗"], [washDish, faucet], "水槽洗碗，泡沫多多", "碗洗乾淨瀝水");
  onTap(["洗碗機"], [dishwasher], "洗碗機開門放碗，運行洗碗", "洗碗機洗好，碗碟亮晶晶");
  onTap(["煮飯區", "pan", "pot"], [stove], "開火炒菜，鍋裡滋滋響", "關火上菜啦");

  const vessel = (id: string) => {
    const u = data(id);
    return { set: u.setDish, sw: make(u.acts?.["煮飯區"] ?? u.animate, 9, 0.4, LONG) };
  };
  const pan = vessel("pan");
  const pot = items.pot ? vessel("pot") : null;
  const board = data("chopping-board");
  const chop = make(board.acts?.["切菜區"] ?? board.animate, 8, 0.4, LONG);
  const chopTap = make(chop === spare ? undefined : (board.acts?.["切菜區"] ?? board.animate), 3.6, 0.5, LONG);
  onTap(["chopping-board", "切菜區"], [chopTap], "切蔥切蘿蔔切肉，備菜下鍋", "菜切好裝碗啦");
  const rice = data("rice-cooker").acts ?? {};
  const riceCook = make(rice["電飯煲"], 0.6, 0.6, RUNS);
  const riceLid = make(rice["電飯煲蓋"], 0.7, 0.5);
  onTap(["rice-cooker", "電飯煲"], [riceCook], "電飯煲煮飯，蒸汽冒出來", "飯煮好啦，香噴噴");

  const served = node("served-table");
  const servedU = data("served-table");
  const centre = data("dining-set").centre ?? null;
  /* the dish's name floats over the table while it is being served */
  const tagSheet: Sheet | null = served ? makeSheet(256, 72, 2) : null;
  const tag = tagSheet ? new THREE.Sprite(new THREE.SpriteMaterial({ map: tagSheet.texture, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })) : null;
  if (served && tag) {
    /* Small and low over the dishes, below the seated nameplates, so
       the dish bubble never touches 小鼠's plate. */
    tag.scale.set(0.62, 0.62 * (72 / 256), 1);
    tag.position.set(served.position.x, served.position.y + 0.42, served.position.z);
    tag.visible = false;
    tag.renderOrder = 5;
    tag.raycast = () => undefined;
    home.group.add(tag);
  }
  const eat = make(servedU.acts?.eat, 24, 0.2, { linear: true });
  const servedSteam = make(servedU.acts?.steam, 1, 0.5, RUNS);
  const table = make(served ? (k) => {
    served.visible = k > 0.01;
    served.scale.setScalar(Math.max(0.01, 0.7 + 0.3 * k + Math.sin(k * Math.PI) * 0.06));
    if (centre) centre.visible = !served.visible;
  } : undefined, 0.45, 0.3);
  const dishTag = make(tag ? (k) => { tag.visible = k > 0.01; tag.material.opacity = k; } : undefined, 0.5, 0.5);
  const dirty = node("dirty-dishes");
  const dirtyShow = make(dirty ? (k) => { dirty.visible = k > 0.01; dirty.scale.setScalar(Math.max(0.01, k)); } : undefined, 0.35, 0.35);

  const fridgeActs = data("fridge").acts ?? {};
  const fridge = make(fridgeActs["巨大冰箱"] ?? data("fridge").animate, 0.7, 0.6);
  onTap(["fridge", "巨大冰箱"], [fridge], "冰箱門朝飯桌打開，燈亮了", "冰箱關好了");
  onTap(["冷凍抽屜"], [make(fridgeActs["冷凍抽屜"], 0.6, 0.5)], "冷凍抽屜拉開，冰淇淋在裡面", "冷凍抽屜關好了");

  const micro = data("microwave").acts ?? {};
  const microDoor = make(micro["微波爐門"], 0.45, 0.4); // before the run: both set the inner light
  const microRun = make(micro["微波爐"] ?? data("microwave").animate, 0.4, 0.35, RUNS);
  onTap(["microwave", "微波爐"], [microRun], "微波爐亮燈，轉盤轉起來", "叮！熱好了");

  const drinks = data("drinks-cart");
  const kettle = make(drinks.acts?.["燒水器"], 0.5, 0.6, RUNS);
  onTap(["燒水器"], [kettle], "燒水器開始燒水，指示燈亮了", "燒水器關了");
  onTap(["咖啡機"], [make(drinks.acts?.["咖啡機"], 3.2, 0.5, LONG)], "泡咖啡", "咖啡好了");
  onTap(["奶茶站"], [make(drinks.acts?.["奶茶站"], 0.6, 0.6, RUNS)], "做奶茶", "奶茶好了");
  const cupDoors = make(drinks.acts?.["茶水櫃門"], 0.6, 0.6);
  onTap(["drinks-cart", "茶水櫃門"], [cupDoors], "茶水櫃打開，杯子排排站", "茶水櫃關上了");

  /* ================= bathroom ================= */
  const vanity = data("vanity");
  const vanityDoors = make(vanity.animate, 0.6, 0.55);
  onTap(["vanity", "衛浴櫃"], [vanityDoors], "衛浴櫃打開，毛巾整齊", "衛浴櫃關上了");
  onTap(["bath-cabinet"], [make(data("bath-cabinet").animate, 0.6, 0.55)], "衛浴櫃打開，毛巾整齊", "衛浴櫃關上了");
  const basin: Record<Who, Switch> = {
    tuan: make(vanity.extras?.waterLeft ?? vanity.extras?.water, 0.4, 0.35, RUNS),
    shu: make(vanity.extras?.waterRight, 0.4, 0.35, RUNS),
  };
  const mirror = make(data("vanity-mirror").animate, 0.5, 0.8);
  onTap(["vanity-mirror", "衛浴鏡子"], [mirror], "鏡子裡照到小團小鼠，洗漱護膚都在這裡", "鏡燈調暗了");

  const bowls: Record<string, { lid: Switch; flush: Switch }> = {};
  /** Both kinds of toilet: lid 0 shut .. 1 open, whatever the piece itself counts. */
  const toilet = (id: string) => {
    const u = data(id);
    const lidE = u.extras?.lid;
    const lidP = part(id, "lid");
    const lid = make(lidE ? (k) => lidE(1 - k) : lidP ? (k) => lidP(k) : undefined, 0.5, 0.7);
    const flush = make((part(id, "flush") as Act | undefined) ?? u.animate, 0.35, 0.6, RUNS);
    onTap(id === "guest-toilet" ? [id] : [id, "馬桶沖水"], [lid, flush], "沖水啦", "沖好了", 3.6);
    bowls[id] = { lid, flush };
    return bowls[id]!;
  };
  const toilets: Record<Who, { lid: Switch; flush: Switch }> = { tuan: toilet("toilet-tuan"), shu: toilet("toilet-shu") };
  toilet("guest-toilet");
  const paper = make(data("paper-stand").extras?.pull as Act | undefined, 0.5, 0.4, RUNS);

  const showerU = data("shower");
  const doorE = showerU.extras?.door;
  /** 0 = shut, which is how it stands when nobody uses it. */
  const showerDoor = make(doorE ? (k) => doorE(1 - k) : undefined, 0.7, 0.7);
  const rain = make(showerU.animate, 0.6, 0.6, RUNS);
  onTap(["shower", "站立式淋浴"], [rain], "花灑出水，蒸汽冒起來", "淋浴關水啦");
  const spa = make(data("spa-tub").animate, 1.2, 1, RUNS);
  onTap(["spa-tub", "SPA", "SPA 大浴缸"], [spa], "SPA 冒泡泡了", "SPA 安靜下來");

  /* ---- laundry ---- */
  const washerDoor = make((part("washer", "door") as Act | undefined) ?? data("washer").animate, 0.6, 0.6);
  onTap(["washer", "洗衣機"], [washerDoor], "洗衣機門打開了", "洗衣機門關上了");
  const drum = part("washer", "drum"), shake = part("washer", "shake"), load = part("washer", "load");
  load?.(false);
  let drumAngle = 0, drumSpeed = 0, loadShown = false;
  const basketU = data("dirty-basket");
  const basketFill = basketU.extras?.fill ?? (part("dirty-basket", "count") as ((n: number) => void) | undefined);
  const basketPuff = make(basketU.extras?.fill ? basketU.animate : undefined, 0.7, 0.01, { linear: true });
  onTap(["dirty-basket", "髒衣籃"], [basketPuff], "髒衣籃", "髒衣籃");
  let basketN = -1;
  const rackU = data("drying-rack");
  const garments: Switch[] = [];
  part("drying-rack", "garments")?.(false);
  node("drying-rack")?.traverse((o) => {
    if (!o.name.startsWith("mv-garment")) return;
    garments.push(make((k) => { o.visible = k > 0.01; o.scale.setScalar(Math.max(0.01, 0.6 + 0.4 * k)); }, 0.45, 0.3));
  });
  const wind = make(rackU.animate, 0.8, 0.5, RUNS);

  /* ================= bedroom, wardrobe ================= */
  const bed = data("bed");
  const duvet = make(bed.animate, 0.8, 0.8);
  onTap(["bed", "特大雙人床"], [duvet], "被子掀開了", "被子鋪好了");
  const asleep: Record<Who, Switch> = {
    tuan: make((bed.extras?.sleepTuan ?? bed.extras?.sleep) as Act | undefined, 0.8, 0.7, RUNS),
    shu: make(bed.extras?.sleepShu as Act | undefined, 0.8, 0.7, RUNS),
  };
  const cushionsAway = make(bed.extras?.cushionsAway as Act | undefined, 0.5, 0.5);
  const guestBlanket = make((part("guest-bed", "blanket") as Act | undefined) ?? data("guest-bed").animate, 0.7, 0.7);
  onTap(["guest-bed", "客床"], [guestBlanket], "客床被子掀開了", "客床鋪好了");
  const guestSleeper = make(part("guest-bed", "sleeper") as Act | undefined, 0.8, 0.7);
  for (const id of ["nightstand-l", "nightstand-r", "guest-nightstand"]) {
    onTap(id === "nightstand-l" ? [id, "床頭櫃"] : [id], [make((part(id, "drawer") as Act | undefined) ?? data(id).animate, 0.5, 0.5)],
      id === "guest-nightstand" ? "床頭櫃抽屜拉開了" : "床頭櫃抽屜拉開、櫃門打開", "床頭櫃關好了");
  }
  const wardrobes: Record<Who, Switch> = {
    tuan: make(data("wardrobe-tuan").animate, 0.8, 0.7), shu: make(data("wardrobe-shu").animate, 0.8, 0.7),
  };
  for (const w of WHO) onTap([`wardrobe-${w}`], [wardrobes[w]], "衣櫃門打開，裡面掛滿衣服", "衣櫃門關上了");
  onTap(["衣帽間櫃門"], [wardrobes.tuan, wardrobes.shu], "衣櫃門打開，裡面掛滿衣服", "衣櫃門關上了");
  const flame = make(data("cupping-tray").animate, 0.5, 0.4, RUNS);

  /* the round chair: what turns is a part of the piece */
  const chair = data("round-sofa");
  const chairTop = node("round-sofa")?.getObjectByName("mv-spin") ?? null;
  const spinTo = chair.extras?.spin ?? (chairTop ? (a: number) => { chairTop.rotation.y = a; } : null);
  let chairAngle = 0, chairSpeed = 0;

  /* ================= living room, hall, guest ================= */
  const led = make(data("tv-stand").acts?.["客廳電視"], 0.3, 0.3);
  const tvDoors = make(data("tv-stand").acts?.["電視櫃門"], 0.6, 0.6);
  onTap(["電視櫃門"], [tvDoors], "電視櫃打開了", "電視櫃關上了");
  onTap(["shoe-cabinet", "鞋櫃"], [make(data("shoe-cabinet").animate, 0.6, 0.6)], "鞋櫃打開，鞋子排排站", "鞋櫃關上了");
  onTap(["leisure-shelf", "休閒室書櫃"], [make(data("leisure-shelf").animate, 0.45, 0.45)], "抽出一本書", "書放回去了");
  onTap(["guest-wardrobe", "客房衣櫃"], [make(data("guest-wardrobe").animate, 0.7, 0.7)], "客房衣櫃打開，衣物整齊", "客房衣櫃關上了");
  onTap(["guest-shower", "淋浴"], [make(data("guest-shower").animate, 0.4, 0.4, RUNS)], "淋浴出水了", "淋浴關了");
  const guestTap = make(data("guest-vanity").animate, 0.35, 0.3, RUNS);
  onTap(["guest-vanity"], [guestTap], "水龍頭出水了", "水龍頭關了");

  /* ---- dressers, towel cabinets, the dressing island: the furniture table says what may be opened ---- */
  for (const it of Object.values(items)) if (it.opens) onTap([it.id], [make(it.piece.userData.animate, 0.6, 0.55)], ...it.opens);

  /* ---- foot basins: beside the sofa, and at the feet while soaking ---- */
  interface Basin { who: Who; move: Switch; steam: Switch }
  const basins: Basin[] = [];
  for (const who of WHO) {
    const item = items[`foot-basin-${who}`];
    if (!item) continue;
    const p = item.piece;
    const park = p.position.clone();
    const seat = home.spots[AT.footSoak[who]] ?? home.spots[AT.sofa[who]];
    const given = (p.userData as { soak?: [number, number] }).soak; // the furniture table knows where the feet are
    const soak = given ? new THREE.Vector3(given[0], 0, given[1]) : seat ? new THREE.Vector3(seat.x + Math.sin(seat.facing) * 0.74, 0, seat.z + Math.cos(seat.facing) * 0.74) : park;
    const inPlace = Math.hypot(park.x - soak.x, park.z - soak.z) < 0.35; // no parking place: show it only in use
    if (inPlace) p.visible = false;
    basins.push({
      who,
      move: make((k) => {
        const there = inPlace || k > 0.5;
        const s = inPlace ? k : Math.abs(1 - 2 * k);
        p.position.copy(there ? soak : park);
        p.scale.setScalar(Math.max(0.01, s));
        p.visible = s > 0.02;
      }, 0.6, 0.6),
      steam: make(p.userData.animate, 0.9, 0.4, RUNS),
    });
  }

  /* ================= lamps ================= */
  interface Lamp { id: string; room: string; sw: Switch; flip: boolean; level: number }
  const lamps: Lamp[] = [];
  const lamp = (id: string, act: Act | undefined, level = 1) => {
    const sw = make(act, 0.9, 0.7);
    if (sw !== spare) lamps.push({ id, room: items[id]!.room, sw, flip: false, level });
  };
  for (const [id, it] of Object.entries(items)) {
    if (/lamp|lights/i.test(id) || /lamp|lights/i.test(it.piece.name)) lamp(id, it.piece.userData.animate);
  }
  lamp("guest-nightstand", part("guest-nightstand", "lamp") as Act | undefined);
  const deskLamp = make(data("desk").animate, 0.6, 0.6);
  const guestMirror = make(data("guest-mirror").animate, 0.8, 0.8);
  let wasNight: boolean | null = null;

  /* ================= libie, fitness ================= */
  const food = part("food-bowls", "food");
  const mound = node("litter-box")?.getObjectByName("mv-mound") ?? null;
  const scoop = node("litter-box")?.getObjectByName("mv-scoop") ?? null;
  const dirtyLitter = part("litter-box", "dirty");
  const tunnel = make(data("cat-tunnel").animate, 0.4, 0.6, RUNS);
  const tree = make(data("scratch-tree").animate, 0.4, 1, RUNS);
  onTap(["cat-tunnel", "貓隧道"], [tunnel], "libie 最愛鑽的貓隧道", "libie 最愛鑽的貓隧道", 1.6);
  onTap(["scratch-tree", "貓抓柱"], [tree], "libie 在這裡磨爪子", "libie 在這裡磨爪子", 2);
  let foodLevel = 1, feedStep = 0, scoopT = 0, moundK = -1;
  // only when they are lying about; the furniture may leave them out, since the characters bring their own
  const lying = (id: string) => (node(id)?.visible ? node(id) : null);
  const wandLies = lying("cat-wand"), brushLies = lying("cat-brush");
  const pairOff = part("dumbbell-rack", "show");
  const hoopOff = part("hoop-stand", "show");
  const lifted: Record<Who, boolean> = { tuan: false, shu: false };
  let hooping = false;

  /* ================= vacuum ================= */
  const vac = node("vacuum");
  const cleaning = make(data("vacuum").animate, 0.4, 0.5, RUNS);

  /* ---- small movements that never stop, only for whoever stands close ---- */
  interface Idle { act: Act; at: THREE.Vector3; busy: Switch | null }
  const idles: Idle[] = [];
  const idle = (id: string, busy: Switch | null = null) => {
    const it: HomeItem | undefined = items[id];
    const act = it?.piece.userData.animate;
    if (it && act) idles.push({ act, at: new THREE.Vector3(it.x, it.y, it.z), busy });
  };
  idle("spa-tub", spa); idle("plant-master"); idle("scratch-tree", tree);
  idle("sale-chair");
  for (const it of Object.values(items)) if (it.alive) idle(it.id);

  // some pieces are built with their inside showing: put everything into its quiet state once
  for (const s of all) s.act(0, 0);

  const screens = createScreens(home);
  const screenIn: ScreensInput = {
    tv: false, tvFilm: 0, tvPlaying: false, pc: false, pcMode: "work", fitness: { tuan: 0, shu: 0 }, camera: new THREE.Vector3(),
  };

  const spit = items.pan ? sizzle({ radius: 0.1 }) : null;
  if (spit) {
    spit.object.position.set(items.pan!.x, items.pan!.y + 0.045, items.pan!.z);
    home.group.add(spit.object);
  }
  let spitting = false;

  /* ================= every frame ================= */
  let cur!: HomeStateInput;
  /** Standing where the scene wants them, and not sent off by a tap on the floor. */
  const settled = (w: Who) => cur.arrived[w] && !cur.scene.walk?.[w];
  const at = (w: Who, place: Pair) => cur.scene[w].spot === place[w];
  const here = (w: Who, place: Pair) => settled(w) && at(w, place);
  /** Someone is at one of these places. If the scene sends nobody there, whoever has arrived counts. */
  const anyone = (a: Pair, b?: Pair): boolean => {
    let meant = false;
    for (const w of WHO) {
      if (!at(w, a) && !(b && at(w, b))) continue;
      if (settled(w)) return true;
      meant = true;
    }
    return !meant && (settled("tuan") || settled("shu"));
  };
  /** Still on the way to this place. */
  const walking = (w: Who, place: Pair) => at(w, place) && !cur.arrived[w] && !cur.scene.walk?.[w];
  const coming = (place: Pair) => walking("tuan", place) || walking("shu", place);

  /* ---- the hand ---- */
  interface Use { key: string; /** Piece or place ("fridge" for "fridge.tuan" and "item:fridge.use"). */ id: string; /** Rest of the name. */ name: string; action: PersonAction | null; carry: Held | null; /** Seconds of this act. */ t: number }
  const use: Record<Who, Use> = {
    tuan: { key: "", id: "", name: "", action: null, carry: null, t: 0 }, shu: { key: "", id: "", name: "", action: null, carry: null, t: 0 },
  };
  const readHands = (dt: number) => {
    for (const w of WHO) {
      const u = use[w];
      let key = "", action: PersonAction | null = null, carry: Held | null = null;
      if (cur.using) {
        const now = cur.using[w];
        if (now) { key = now.key; action = now.action; carry = now.carry; }
      } else if (cur.visiting[w]) { key = cur.visiting[w]!; action = "openDoor"; }
      else if (settled(w)) { key = cur.scene[w].spot; action = cur.scene[w].action ?? null; }
      if (key !== u.key) {
        const from = key.startsWith("item:") ? 5 : 0, dot = key.indexOf(".", from);
        u.key = key;
        u.id = dot < 0 ? key.slice(from) : key.slice(from, dot);
        u.name = dot < 0 ? "" : key.slice(dot + 1);
        u.t = 0;
      } else if (action !== u.action) u.t = 0;
      else u.t += dt;
      u.action = action;
      u.carry = carry;
    }
  };
  /** Who does this at that piece or place just now. */
  const by = (id: string, action: PersonAction): Who | null =>
    use.tuan.id === id && use.tuan.action === action ? "tuan" : use.shu.id === id && use.shu.action === action ? "shu" : null;
  /** Somebody reaches into it. */
  const reached = (id: string): boolean => {
    for (const w of WHO) if (use[w].id === id && use[w].action !== null && REACHES.has(use[w].action!)) return true;
    return false;
  };
  /** It stands on somebody's way to what they are going to do. */
  const planned = (place: string): boolean => {
    for (const w of WHO) if (cur.scene[w].first?.some((e) => e.spot.startsWith(place))) return true;
    return false;
  };

  const seen: Record<Who, string> = { tuan: "", shu: "" };
  const opened: Record<Who, Tap | null> = { tuan: null, shu: null };
  const switched: Record<Who, boolean> = { tuan: false, shu: false };
  let lastStep: string | null = null;
  let lastDish = "";
  let tagName = "";
  let loadT = 0;
  let riceT = 0, fridgeT = 0, microT = 0, microOut = 0, dryT = 0, openT = 0, hangT = 0;
  let drinkKind: string | null = null, drinkPhase = 0;
  let boardDish: string | null | undefined, riceOn = false;
  let brewT = 0, brewer: Who | null = null;
  const lidUp: Record<Who, boolean> = { tuan: false, shu: false };
  let showerHeld = false, pressed = false, washT = 0, takeT = 0;
  const fetched: Record<Who, boolean> = { tuan: false, shu: false };
  const taken: Record<Who, boolean> = { tuan: false, shu: false };

  const cook = (dt: number) => {
    const step = cur.scene.things.cookStep;
    const dish = cur.scene.things.dish || "tomato-egg";
    if (step !== lastStep || dish !== lastDish) {
      if (dish !== lastDish) { servedU.setDish?.(dish); lastDish = dish; }
      // what has been cut goes into the pan, so the board is empty until everything is over
      const hot = step === "stir" || step === "rice";
      const soup = pot !== null && isSoup(dish);
      pan.set?.(hot && !soup ? dish : null);
      pot?.set?.(hot && soup ? dish : null);
      if (step === "eat" && lastStep !== "eat") eat.restart();
      riceT = 0;
      riceOn = false;
      lastStep = step;
    }
    const cuts = by("board", "chop") !== null;
    const gone = step === "stir" || step === "rice" || step === "serve" || step === "eat" || step === "dishes";
    const onBoard = gone && !cuts ? null : dish;
    if (onBoard !== boardDish) { boardDish = onBoard; board.setDish?.(onBoard); }
    const wash = by("sink", "washVeg") !== null, rinse = by("sink", "dishes") !== null;
    washVeg.goal = wash ? 1 : 0;
    washDish.goal = rinse ? 1 : 0;
    // the dishwasher's door comes down where they stand: it is loaded when they step back
    if (rinse) loadT = 6;
    else if (loadT > 0) loadT -= dt;
    dishwasher.goal = !rinse && loadT > 0.6 && loadT < 4.3 ? 1 : 0;
    dirtyShow.goal = rinse || loadT > 3.6 ? 1 : 0;
    faucet.goal = wash || rinse || by("sink", "washHands") ? 1 : 0;
    chop.goal = cuts ? 1 : step === "chop" ? chop.at : 0;
    if (board.knife) board.knife.visible = !cuts;
    const hot = step === "stir" ? anyone(AT.stove) || stove.at > 0 : step === "rice";
    stove.goal = hot ? 1 : 0;
    const soup = pot !== null && isSoup(dish);
    if (hot) inUse = soup ? "pot" : "pan";
    else if (stove.rest) inUse = "pan";
    pan.sw.goal = hot && !soup ? 1 : 0;
    if (pot) pot.sw.goal = hot && soup ? 1 : 0;
    const fries = hot && !soup && pan.sw.at > 0;
    if (fries !== spitting) {
      spitting = fries;
      if (fries) spit?.start(); else spit?.stop();
    }
    // the rice cooks beside the frying, once somebody has switched it on; the lid opens for the scoop
    if (step === "rice" && anyone(AT.rice)) riceT += dt;
    if (step === "rice" || (step === "stir" && (by("stove", "press") || by("rice-cooker", "press") || (!planned("stove.") && stove.at > 0.9)))) riceOn = true;
    riceCook.goal = riceOn && step !== null ? 1 : 0;
    const scoops = by("rice", "scoopRice") ?? by("rice-cooker", "scoopRice");
    riceLid.goal = scoops && use[scoops].t > (step === "rice" ? 1.6 : 0.2) ? 1 : 0;
    // nothing is on the table before somebody has put it there
    const laid = by("serve", "putDown");
    const onTable = (step === "eat" || step === "serve")
      && (table.at > 0 || (laid ? use[laid].t > 0.35 : anyone(AT.dining) || (!cur.using && anyone(AT.serve))));
    table.goal = onTable ? 1 : 0;
    eat.goal = step === "eat" ? (anyone(AT.dining) ? 1 : eat.at) : table.at > 0 ? eat.at : 0;
    servedSteam.goal = onTable ? 1 - 0.9 * eat.at : 0;
    const showTag = onTable && (step === "serve" || eat.at < 0.2);
    dishTag.goal = showTag ? 1 : 0;
    if (showTag && tagSheet && tagName !== dish) {
      tagName = dish;
      drawDishTag(tagSheet.ctx, DISH_NAME[dish] ?? dish);
      tagSheet.texture.needsUpdate = true;
    }
  };

  const kitchen = (dt: number, t: number) => {
    const { things } = cur.scene;
    // the door is open as long as somebody holds it; an old game without `using` only shuts it after a while
    if (cur.using) fridge.goal = reached("fridge") ? 1 : 0;
    else {
      fridgeT = here("tuan", AT.fridge) || here("shu", AT.fridge) ? fridgeT + dt : 0;
      fridge.goal = (things.fridge && reached("fridge")) || (fridgeT > 0.1 && fridgeT < 4) ? 1 : 0;
    }
    if (things.microwave && (microT > 0 || anyone(AT.microwave))) { microT += dt; microOut = 2; }
    else if (!things.microwave) { microT = 0; microOut = Math.max(0, microOut - dt); }
    // food in, door shut, run; at the end the door opens for a moment
    microDoor.goal = things.microwave ? (microT > 0.1 && microT < 1.1 ? 1 : 0) : microOut > 0.4 || (cur.using && reached("microwave")) ? 1 : 0;
    cupDoors.goal = by("drinks", "openDoor") ? 1 : 0;
    for (const name in cabinets) cabinets[name]!.goal = 0;
    for (const w of WHO) {
      const u = use[w], door = u.action !== null && REACHES.has(u.action) ? cabinets[`${u.id}.${u.name}`] : undefined;
      if (door) door.goal = 1;
    }
    microRun.goal = things.microwave && microT > 1.6 ? 1 : 0;

    const d = cur.drink;
    const boil = d !== null && d.kind === "kettle";
    kettle.goal = boil && d.phase < 1 ? 1 : 0;
    if (d && !boil) {
      if (d.kind !== drinkKind || d.phase < drinkPhase - 0.3) { drinkKind = d.kind; drinkPhase = d.phase; }
      drinkPhase += (d.phase - drinkPhase) * Math.min(1, dt * 8); // the game counts in steps, the pots move smoothly
      if (d.phase - drinkPhase < 0.002) drinkPhase = d.phase;
      drinks.setDrink?.(drinkKind, drinkPhase, t);
    } else {
      // a cup made on the way to the sofa, the balcony or the desk
      const who = by("drinks-cart", "press");
      if (who !== brewer) { brewer = who; brewT = 0; }
      const errand = who ? cur.scene[who].first?.find((e) => e.spot === use[who].key) : undefined;
      if (who && errand) {
        brewT += dt;
        drinkKind = CUP_KIND[errand.drink ?? "tea"];
        drinks.setDrink?.(drinkKind, Math.min(1, brewT / (errand.seconds * 0.92)), t);
      } else if (drinkKind !== null) {
        drinkKind = null; drinkPhase = 0;
        drinks.setDrink?.(null, 0, t);
      }
    }
  };

  const bathroom = (dt: number, t: number) => {
    const { toilet: stage, shower, spa: bath, laundry } = cur.scene.things;
    let atBasin = false;
    basin.tuan.goal = basin.shu.goal = 0;
    for (const w of WHO) {
      const u = use[w];
      if (u.id !== "vanity") continue;
      const side: Who = u.name.endsWith("shu") ? "shu" : "tuan";
      atBasin ||= u.action !== null;
      basin[side].goal = basinWater(u.action, t + (w === "shu" ? 1.6 : 0));
    }
    if (atBasin) vanityDoors.tap = 0; // an open door would stand in their legs
    mirror.goal = atBasin ? 1 : cur.night ? 0.5 : 0;
    guestTap.goal = by("guest-vanity", "washHands") || by("guest-vanity", "washFace") ? 1 : 0;

    // the lid goes up by hand, and down again with the flush
    for (const w of WHO) {
      const u = use[w];
      const sits = here(w, AT.toilet) && stage !== null && stage !== "flush" && stage !== "wash";
      if (sits || (u.id === "flush" && u.action === "openDoor")) lidUp[w] = true;
      else if ((u.id === "flush" && u.action === "press" && u.t > 0.4) || (stage === null && !walking(w, AT.toilet))) lidUp[w] = false;
      toilets[w].lid.goal = lidUp[w] ? 1 : 0;
      toilets[w].flush.goal = u.id === "flush" && u.action === "press" && u.t > 0.6 && u.t < 5 ? 1 : 0;
    }
    paper.goal = by("toilet", "tissue") ? 1 : 0;

    const inside = shower === "scrub" && anyone(AT.shower);
    rain.goal = inside ? 1 : 0;
    dryT = shower === "dry" ? dryT + dt : 0;
    if (by("shower", "openDoor")) showerHeld = true;
    else if (shower !== "scrub" || (inside && !coming(AT.shower))) showerHeld = false;
    const byItself = !cur.using && shower === "scrub" && (coming(AT.shower) || !inside);
    showerDoor.goal = showerHeld || byItself || (dryT > 0 && dryT < 5) ? 1 : 0;
    spa.goal = bath ? (spa.at > 0.6 || anyone(AT.spa) ? 1 : 0.4) : 0;

    openT = laundry === "open" ? openT + dt : 0;
    const atWasher = cur.using ? reached("laundry") || reached("washer") : laundry === "open" && (openT > 8 || anyone(AT.laundry));
    washerDoor.goal = atWasher || (laundry === "open" && washerDoor.at > 0) ? 1 : 0;
    // it starts when the button is pressed; if nobody comes to do that, by itself
    if (laundry !== "washing") { pressed = false; washT = 0; }
    else {
      washT += dt;
      if (by("laundry", "press") || washT > 14 || !(at("tuan", AT.laundry) || at("shu", AT.laundry))) pressed = true;
    }
    const turning = laundry === "washing" && pressed && washerDoor.at < 0.05;
    drumSpeed += ((turning ? 3.4 : 0) - drumSpeed) * Math.min(1, dt * (turning ? 1 : 2.2));
    if (drumSpeed > 0.04) {
      drumAngle += drumSpeed * dt;
      drum?.(drumAngle);
      shake?.(t, drumSpeed / 3.4);
    } else if (drumAngle !== 0 && !turning) {
      drumAngle = 0; drumSpeed = 0;
      drum?.(0);
      shake?.(0, 0);
    }
    const loaded = laundry === "open" || laundry === "washing" || drumAngle !== 0;
    if (loaded !== loadShown) { loadShown = loaded; load?.(loaded); }
    const n = Math.max(0, Math.min(24, Math.round(cur.scene.things.dirtyCount)));
    if (n !== basketN) {
      basketFill?.(n);
      if (basketN >= 0) { basketPuff.restart(); basketPuff.goal = 1; }
      basketN = n;
    }
    if (laundry === "hanging") { if (hangT > 0 || anyone(AT.hang)) hangT += dt; takeT = 0; }
    else if (hangT > 0) {
      // dry: it hangs there until they have come to take it off
      const waits = laundry === null && planned("hang.") && takeT === 0 && openT < 25;
      if (waits) openT += dt;
      if (by("hang", "pickUp") || !waits) takeT += dt;
      if (takeT > garments.length * 0.3 + 0.5) { hangT = 0; openT = 0; }
    }
    for (let i = 0; i < garments.length; i++) garments[i]!.goal = hangT > 0.5 + i * 1.1 && (takeT === 0 || takeT < 0.3 + i * 0.3) ? 1 : 0;
    wind.goal = hangT > 0.5 ? 1 : 0;
  };

  const bedroom = (dt: number) => {
    const { sleeping, cupping, roundSofa } = cur.scene.things;
    let inBed = false;
    for (const w of WHO) {
      const guest = at(w, AT.guestBed);
      const lies = sleeping && !guest && settled(w) && (at(w, AT.bed) || !(at("tuan", AT.bed) || at("shu", AT.bed)));
      asleep[w].goal = lies ? 1 : 0;
      inBed ||= lies;
    }
    guestSleeper.goal = sleeping && (here("tuan", AT.guestBed) || here("shu", AT.guestBed)) ? 1 : 0;
    guestBlanket.goal = sleeping && !guestSleeper.goal && coming(AT.guestBed) ? 1 : 0;
    duvet.goal = sleeping && !inBed && coming(AT.bed) ? 1 : 0; // turned back until the first of them lies down
    if (inBed || cupping) duvet.tap = 0;
    cushionsAway.goal = cupping ? 1 : 0;
    flame.goal = cupping && anyone(AT.cupping) ? 1 : 0;
    for (const w of WHO) wardrobes[w].goal = use[w].id === "wardrobe" ? 1 : 0;

    if (!spinTo) return;
    const seated = here("tuan", AT.roundSofa) || here("shu", AT.roundSofa);
    const waiting = coming(AT.roundSofa);
    const speed = roundSofa && seated && !waiting ? SPIN[roundSofa] : 0;
    chairSpeed += (speed - chairSpeed) * Math.min(1, dt * 1.6);
    if (speed > 0 || (seated && !waiting)) {
      if (Math.abs(chairSpeed) < 0.004) { chairSpeed = 0; return; }
      chairAngle += chairSpeed * dt;
    } else {
      // empty, or someone comes to sit down: turn back to where the seats face the room
      chairSpeed = 0;
      if (chairAngle === 0) return;
      chairAngle = Math.atan2(Math.sin(chairAngle), Math.cos(chairAngle));
      chairAngle *= Math.exp(-dt * 2.4);
      if (Math.abs(chairAngle) < 0.002) chairAngle = 0;
    }
    spinTo(chairAngle);
  };

  const isLampId = (id: string) => lamps.some((l) => l.id === id && l.id !== "guest-nightstand") || LAMP_OF[id] !== undefined;
  /** Whoever reaches for a piece opens it, and it stays open as long as they stand there with a hand on it. Lamps are switched once. */
  const visits = () => {
    for (const w of WHO) {
      const u = use[w];
      if (u.key !== seen[w]) {
        const left = bowls[seen[w].startsWith("item:") ? seen[w].slice(5, seen[w].lastIndexOf(".")) : ""];
        if (left) { left.flush.tap = 3.2; left.lid.tap = 0.6; } // up from the toilet
        seen[w] = u.key;
        const id = u.key.startsWith("item:") ? u.id : null;
        const entry = id && !bowls[id] && id !== "drinks-cart" && id !== "shower" ? taps[id] ?? (items[id]?.label ? taps[items[id]!.label] : undefined) : undefined;
        opened[w] = entry && !DOOR_IN_THE_WAY.has(id!) ? entry : null;
        if (entry && !opened[w]) for (const s of entry.switches) s.tap = 0;
        switched[w] = false;
      }
      if (!switched[w] && u.action === "press" && u.t > 0.45 && u.key.startsWith("item:")) {
        switched[w] = true;
        if (isLampId(u.id)) flipLamp(LAMP_OF[u.id] ?? u.id);
      }
      if (bowls[u.id] && u.key.startsWith("item:")) bowls[u.id]!.lid.tap = Math.max(bowls[u.id]!.lid.tap, 0.4);
      const entry = opened[w];
      // sitting on a bed or a chair opens nothing
      if (entry && (u.action !== null || !cur.using)) for (const s of entry.switches) s.tap = Math.max(s.tap, 0.4);
    }
  };

  const living = () => {
    tvDoors.goal = by("tv-stand", "openDoor") ? 1 : 0;
    const { footSoak } = cur.scene.things;
    for (const b of basins) {
      const soaking = footSoak && (here(b.who, AT.footSoak) || here(b.who, AT.sofa));
      if (!footSoak) fetched[b.who] = false;
      else if (use[b.who].id === `foot-basin-${b.who}` && use[b.who].t > 0.3) fetched[b.who] = true;
      b.move.goal = soaking || fetched[b.who] ? 1 : 0;
      b.steam.goal = soaking && b.move.at > 0.9 ? 1 : 0;
    }
  };

  /** Switches a lamp; both bed lamps go together. Returns whether it is on now. */
  const flipLamp = (id: string): boolean => {
    const it = lamps.find((l) => l.id === id);
    if (!it) return false;
    const flip = !it.flip, bed = id.startsWith("bed-lamp");
    for (const l of lamps) if (l === it || (bed && l.id.startsWith("bed-lamp"))) l.flip = flip;
    return (wasNight ?? false) !== flip;
  };
  const lights = () => {
    const { night } = cur;
    if (night !== wasNight) { for (const l of lamps) l.flip = false; wasNight = night; }
    const bedDark = asleep.tuan.goal > 0 || asleep.shu.goal > 0;
    const guestDark = guestSleeper.goal > 0;
    for (const l of lamps) {
      const dark = (bedDark && l.room === "master") || (guestDark && l.room === "guest");
      l.sw.goal = (night && !dark) !== l.flip ? l.level : 0;
    }
    deskLamp.goal = cur.scene.things.desk && (here("tuan", AT.desk) || here("shu", AT.desk)) ? 1 : night && !guestDark ? 0.7 : 0;
    guestMirror.goal = night ? 0.6 : 0;
  };

  const leisure = (dt: number) => {
    const { catCare, litterClean } = cur.scene.things;
    // the bowl is nearly empty, somebody fills it, then libie eats
    if (catCare !== "feed") feedStep = 0;
    else if (feedStep === 0) feedStep = 1;
    else if (feedStep === 1 && foodLevel < 0.2 && (cur.using ? by("food-bowls", "feedCat") !== null : anyone(AT.catFeed, AT.catPlay))) feedStep = 2;
    else if (feedStep === 2 && foodLevel === 1 && cur.arrived.cat) feedStep = 3;
    const level = feedStep === 1 ? 0.12 : feedStep === 3 ? 0.3 : 1;
    if (foodLevel !== level) {
      const step = dt * (feedStep === 3 ? 0.055 : feedStep === 2 ? 1.1 : 0.7);
      foodLevel = foodLevel < level ? Math.min(level, foodLevel + step) : Math.max(level, foodLevel - step);
      food?.(foodLevel);
    }
    const scooping = catCare === "scoop" && by("catScoop", "scoopLitter") !== null;
    scoopT = catCare === "scoop" ? (scooping ? scoopT + dt : scoopT) : 0;
    const left = catCare === "scoop" ? clamp01(1 - (scoopT - 1) / 4.5) : litterClean ? 0 : 1;
    if (left !== moundK) {
      moundK = left;
      dirtyLitter?.(left > 0.05);
      mound?.scale.setScalar(Math.max(0.05, left));
    }
    if (scoop) scoop.visible = !scooping;
    tunnel.goal = catCare === "tunnel" && cur.arrived.cat ? 1 : 0;
    tree.goal = catCare === "scratch" && cur.arrived.cat ? 1 : 0;
    // what somebody holds is not lying about as well
    if (wandLies) wandLies.visible = !(catCare === "wand" && anyone(AT.catPlay));
    if (brushLies) brushLies.visible = !(catCare === "brush" && anyone(AT.catPlay));
    let hoop = false;
    for (const w of WHO) {
      const { action } = cur.scene[w];
      const { id, t: held } = use[w];
      const wants = action === "dumbbell" || action === "hoop";
      // out of the rack from the moment it is taken until they do something else
      taken[w] = wants && (taken[w] || use[w].action === action || (held > 0.4 && (id === "dumbbell-rack" || id === "hoop-stand")));
      const lifts = taken[w] && action === "dumbbell";
      if (lifts !== lifted[w]) { lifted[w] = lifts; pairOff?.(w, !lifts); }
      hoop ||= taken[w] && action === "hoop";
    }
    if (hoop !== hooping) { hooping = hoop; hoopOff?.(!hoop); }
  };

  return {
    update(rawDt, t, input) {
      const dt = Math.min(0.1, Math.max(0, rawDt)); // a phone that slept must not skip through everything
      cur = input;
      readHands(dt);
      visits();
      cook(dt);
      if (spit?.active) spit.update(t, dt);
      kitchen(dt, t);
      bathroom(dt, t);
      bedroom(dt);
      living();
      leisure(dt);
      lights();
      const { tv, desk } = input.scene.things;
      led.goal = tv ? 1 : 0;

      const v = input.vacuum;
      if (v && vac) {
        vac.position.x = v.x;
        vac.position.z = v.z;
        vac.rotation.y = v.heading;
      }
      cleaning.goal = v?.running ? 1 : 0;

      for (let i = 0; i < all.length; i++) all[i]!.step(dt, t);
      for (let i = 0; i < idles.length; i++) {
        const o = idles[i]!;
        if ((!o.busy || o.busy.rest) && o.at.distanceToSquared(input.camera) < 81) o.act(0, t);
      }

      screenIn.tv = tv; screenIn.tvFilm = input.tvFilm; screenIn.tvPlaying = input.tvPlaying;
      screenIn.pc = desk; screenIn.pcMode = input.pcMode;
      screenIn.fitness = input.fitness; screenIn.camera = input.camera;
      screens.update(dt, t, screenIn);
    },

    tap(id) {
      const item = items[id];
      const lampId = lamps.find((l) => l.id === id && id !== "guest-nightstand")?.id ?? (id === "床頭燈" ? "bed-lamp-l" : undefined);
      if (lampId) {
        const on = flipLamp(lampId);
        return lampId.startsWith("bed-lamp") ? (on ? "床頭燈亮了" : "床頭燈關了") : on ? "燈亮了，暖暖的" : "燈關了";
      }
      const entry = taps[id] ?? (item?.label ? taps[item.label] : undefined);
      if (entry) {
        if (id === "dirty-basket" || id === "髒衣籃") {
          basketPuff.restart(); basketPuff.goal = 1;
          return basketN > 0 ? `髒衣籃裡有 ${basketN} 件衣服` : "髒衣籃是空的";
        }
        const open = !entry.switches.some((s) => s.tap > 0);
        for (const s of entry.switches) s.tap = open ? entry.seconds : 0;
        return open ? entry.on : entry.off;
      }
      if (!item) return LINES[id] ?? LABEL_LINES[id] ?? null;
      return LINES[id] ?? item.line ?? LABEL_LINES[item.label] ?? (item.label ? `${item.label}收拾得整整齊齊` : null);
    },
    roundSofaAngle: () => chairAngle,
    closeAll() { for (let i = 0; i < all.length; i++) all[i]!.tap = 0; },
  };
}
