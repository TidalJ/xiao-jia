/* ------------------------------------------------------------------ */
/* Static home tables, lookup maps, and small pure helpers extracted   */
/* from App.tsx to keep the main app component focused on wiring.      */
/* ------------------------------------------------------------------ */

import type { DrinkKind, OutfitId, VacuumRoom, VacuumState } from "../House3D";
import type { AnyIcon } from "../HomeUI";
import type { Tint } from "../interact";
import type { DrinkVariant, PersonAction } from "../parts/characters/types";
import { ROOM_LABEL, toOldPlan, type RoomId } from "../plan";
import type { Doing } from "../scenes";
import type { CatCare, PlaceId, TapTarget, Who } from "../sceneTypes";

export const LIBIE_CARE: { id: CatCare; label: string; does: { hunger?: number; mood?: number; coat?: number; litter?: number }; say: string }[] = [
  { id: "feed", label: "餵食", does: { hunger: 45, mood: 6 }, say: "倒貓糧，libie 低頭大口吃" },
  { id: "pet", label: "擼貓", does: { mood: 22 }, say: "擼 libie，牠翻肚皮呼嚕呼嚕" },
  { id: "wand", label: "逗貓棒", does: { mood: 26, hunger: -6 }, say: "逗貓棒揮起來，libie 撲跳追羽毛" },
  { id: "brush", label: "梳長毛", does: { coat: 45, mood: 10 }, say: "慢慢梳長毛，金漸層蓬鬆發亮" },
  { id: "scoop", label: "鏟貓砂", does: { litter: 100, mood: 4 }, say: "鏟乾淨貓砂盆，換上新砂" },
  { id: "come", label: "叫過來", does: { mood: 14 }, say: "叫 libie，牠小跑過來蹭蹭" },
  { id: "tunnel", label: "鑽隧道", does: { mood: 20, hunger: -4 }, say: "libie 整隻鑽進隧道，一會兒探頭" },
  { id: "scratch", label: "抓柱子", does: { mood: 16, coat: 4 }, say: "libie 伸長身子抓貓抓柱" },
  { id: "knead", label: "踩奶", does: { mood: 24 }, say: "libie 趴下來踩奶，呼嚕呼嚕好開心" },
];

export const SALE_ITEMS = ["Sihoo M57 椅子"];

export const VACUUM_ROOMS: { id: VacuumRoom; room: RoomId; icon: AnyIcon }[] = [
  { id: "master", room: "master", icon: "bedroom" },
  { id: "living", room: "livingRoom", icon: "living" },
  { id: "kitchen", room: "kitchen", icon: "kitchen" },
  { id: "leisure", room: "leisure", icon: "leisure" },
  { id: "guest", room: "guest", icon: "guest" },
  { id: "hall", room: "hall", icon: "hall" },
];

export const vacuumRoomLabel = (id: VacuumRoom): string =>
  ROOM_LABEL[VACUUM_ROOMS.find((r) => r.id === id)?.room ?? "hall"];

export const toVacuum = (x: number, z: number): { x: number; y: number } => {
  const [px, py] = toOldPlan(x, z);
  return { x: Math.round(Math.min(1180, Math.max(60, px))), y: Math.round(Math.min(800, Math.max(90, py))) };
};

export const DOCK: VacuumState = { mode: "docked", room: "hall", x: 922, y: 798 };

export const VACUUM_MODE_LABEL: Record<VacuumState["mode"], string> = {
  docked: "充電中",
  cleaning: "清掃中",
  paused: "已暫停",
  manual: "手動遙控",
};

export const CUP: Record<DrinkKind, DrinkVariant> = {
  "coffee-americano": "coffee",
  "coffee-latte": "latte",
  milktea: "milktea",
  "milktea-pearl": "pearl",
  tea: "tea",
  "wellness-tea": "wellness",
};

export type PanelId =
  | "do" | "outing" | "phone" | "status" | "rooms" | "more" | "notices" | "console"
  | "dish" | "cook" | "drink" | "snack" | "fridge" | "microwave" | "tv" | "pc" | "roundSofa"
  | "wellness" | "soak" | "fitness" | "groom" | "toilet" | "shower" | "clothes" | "wardrobe" | "laundry"
  | "sweep" | "vacuum" | "libie" | "npc" | "patient" | "deals" | "web"
  | "market" | "gym" | "calendar" | "recipes" | "sale" | "wallet" | "rental" | "school";

export const DOING_PANEL: Record<Doing["kind"], PanelId | null> = {
  snack: "snack", nap: null, cook: "cook", tv: "tv", roundSofa: "roundSofa",
  foot: "soak", cupping: "soak", guasha: "soak", acupuncture: "soak", groom: "groom",
  toilet: "toilet", shower: "shower", laundry: "laundry", microwave: "microwave", drink: "drink", outing: "outing",
};

export const LAUNDRY_LOAD = 8;
export const CAT_DOER: Partial<Record<CatCare, Who>> = { brush: "shu", wand: "shu", feed: "shu", scoop: "tuan" };
export const SHORT: Record<string, string> = { 拔罐刮痧針灸: "拔罐針灸", 抓藥稱藥包藥: "抓藥" };
export const CLINIC_BREAK = new Set(["bed", "wait", "rest", "water", "wash", "read"]);

export type NoticeAct = "greet" | "laundry" | "heat" | "nap" | "snack" | "medicine" | "babyshop";
export const NOTICE_ACT: Record<NoticeAct, string> = {
  greet: "回早安", laundry: "去晾", heat: "拿去吃", nap: "小睡", snack: "吃點東西", medicine: "喝茶吃藥", babyshop: "去母嬰店買",
};

export type CoupleId = "hug" | "holdHands" | "talk" | "highFive";
export const COUPLE: Record<CoupleId, { action: PersonAction; seconds: number; line: string }> = {
  hug: { action: "hug", seconds: 7, line: "抱一下，暖暖的" },
  holdHands: { action: "holdHands", seconds: 12, line: "牽著手，不說話也很好" },
  talk: { action: "talk", seconds: 16, line: "面對面聊聊今天的事" },
  highFive: { action: "highFive", seconds: 4, line: "擊掌！配合得真好" },
};

export const LIGHT: ReadonlySet<PersonAction | null | undefined> = new Set<PersonAction | null | undefined>([
  null, undefined, "talk", "drink", "read", "remote", "wave", "cheer", "stretch",
]);
export const COOK_SECONDS = [11, 12, 14, 8, 7, 24];
export const MARKET_FIRST = 6;

export const DISH_ICON: Record<string, AnyIcon> = {
  "tomato-egg": "tomato", "braised-pork": "meat", veg: "greens", noodles: "noodles",
};
export const OUTFIT_ICON: Record<OutfitId, AnyIcon> = {
  home: "outfitHome", outing: "outfitOut", sport: "outfitSport", pajamas: "pajamas", formal: "outfitFormal",
};

const lastLinePick = new Map<string, number>();
export const pickLine = (key: string, pool: string[]): string => {
  let i = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && i === lastLinePick.get(key)) i = (i + 1) % pool.length;
  lastLinePick.set(key, i);
  return pool[i]!;
};

export const PLACE_TINT: Record<PlaceId, Tint> = {
  it: "home", clinic: "body", tcm: "body", market: "food", pool: "wash", gym: "love", travel: "wash",
  play: "cat", clothing: "love", jewelry: "love", estate: "home", hospital: "body", babyshop: "love",
  mountain: "home", onsen: "wash", oldtown: "food", city: "home", farm: "food", island: "wash",
  carshop: "home", garden: "home", upstairs: "home",
};

export const sameTarget = (a: TapTarget, b: TapTarget): boolean =>
  a.kind === b.kind && ("id" in a ? a.id === (b as typeof a).id : a.kind !== "person" || a.who === (b as typeof a).who);

export const placeOf = (spot: string): string | null =>
  (spot.includes("/") ? spot.slice(0, spot.indexOf("/")) : null);
