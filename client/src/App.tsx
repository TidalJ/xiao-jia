import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { markStage } from "./perf";
import { setFailureNoticeText, useSpaceViewer } from "@hatch/space-sdk/client";
import {
  House3D, INSPECT_MODE, OUTFITS, TV_CHANNELS, weightOf,
  type DrinkKind, type Focus3D, type HomeViewControls, type OutfitId, type PcMode, type VacuumRoom, type VacuumState,
} from "./House3D";
import { isAnimationPaused } from "./capture";
import { HOME_ROOMS, ROOM_LABEL, roomAt, roomBox, toOldPlan, type Point, type RoomId } from "./plan";
import {
  COOK_STEPS, CUP_MARKS, CUP_PARTS, DISHES, GROOM_STEPS, GYM_STEPS, MARKET_HOME, MARKET_STEPS, NAME, OUTINGS, SHOWER_LABEL, SOLO,
  TOILET_STEPS, activityOf, other, roomOfSpot, sceneFor,
  type ActivityId, type CupPart, type Dish, type Doing, type FitnessMode, type Resolved, type Situation, type SoloId,
} from "./scenes";
import { LASTS } from "./once";
import type { DrinkVariant, PersonAction } from "./parts/characters/types";
import { PLACE_ACTS } from "./placeActs";
import { expectPlaces } from "./places";
import { parkingOf } from "./town/plan";
import type { ActorScene, CatCare, PlaceId, Scene3D, ShowerStage, SpotId, TapTarget, Who } from "./sceneTypes";
import {
  APP_LABEL, Beside, BottomBar, ChoiceBubble, Icon, ListRow, MOOD_LABEL, MainButton, MeterRow, NoticeLine, PhonePage, Pick, Picks, Progress,
  Grid, Meter, ScreenCanvas, Section, Segments, SettingRow, Sheet, Tabs, Tile, TopBar, VersionBadge,
  type AnyIcon, type MoodId, type NowDoing, type PhoneApp, type ScreenPoint,
} from "./HomeUI";
import { PLACE_ICON } from "./buttonIcons";
import { useOnce, useSince } from "./app/useOnce";
import { useOnceFlow } from "./app/useOnceFlow";
import { useAmbientSync } from "./app/useAmbientSync";
import { useForegroundSync } from "./app/useForegroundSync";
import { useWeather } from "./app/useWeather";
import { appendJournal, moodFromClock } from "./app/lifeJournal";
import { WeatherAndJournal } from "./app/WeatherAndJournal";
import { CARE, DEEDS, WISHES, faceOf, isStep, isVisit, itemOf, usesAfter, usesOf, type DeedId, type Moment, type Tint, type Use, type Visit } from "./interact";
import { CallButtons, NpcPanel, type OpenChat, type PhoneEvent } from "./WeChat";
import { TV_EPISODE_SECONDS, tvEpisode } from "./tv";
import {
  MEOW_MEANING, audioReady, playBabyCoo, playBabyCry, playCluck, playDrive, playMeow, playMorningSickness, playPurr, playReaction, playShutter, playYawn, speak, startTvAudio, stopSpeech, unlockAudio,
  type MeowKind, type ReactionSound, type TvAudioHandle,
} from "./sound";
import { NPC_CONTACTS, contactById, onPartnerMessage } from "./social";
import { TCM_COURSE_VISITS, TCM_PATIENTS, TCM_POOL, TCM_STAGES, tcmCourseStage, tcmVisit } from "./tcm";
import { savePhoto, type PhotoKind } from "./photos";
import { addFanPost, formatCount, followerCount, isInfluencer } from "./xhs";
import {
  CLOTHING_SHOP, DEFAULT_COMBO, DEFAULT_SUPPLIES, JEWELRY_SHOP, SLOT_LABEL, SUPPLIES,
  comboLabel, comboLook, comboOutfit, dailyNewArrivals, itemsFor, type Person, type Slot, type WearItem, type WornCombo,
} from "./wardrobe";
import { LISTINGS, LISTING_TYPES, bedroomsOf, floorsOf, getSelectedListing, listingById, setSelectedListing, type Listing, type ListingType } from "./estate";
import {
  BABY_MAX_MONTHS, BABY_MILESTONES, babyAgeLabel, babyAgeNow, babyStage, bellyStageLabel,
  freshPregnancy, genderLabel, personalityById, randomGender, randomPersonality, randomTestResult,
  setBabyItemsVisual, setPregnancyVisual, weekNote, type PregnancyState,
} from "./pregnancy";
import {
  BABY_SHOP, MATERNITY_SHOP, babyItemById, dailyBabyNewArrivals, type BabyItem,
} from "./babyshop";
import { moneyText, signedMoneyText, type LedgerEntry } from "./wallet";
import {
  DESTINATIONS, destinationById, isDestination, rollVisit,
  type Destination, type Souvenir, type TravelVisit,
} from "./travel";
import {
  VEHICLE_MODELS, driveVerb, energyLabel, newPlate, tripEnergy, vehicleKind, vehicleModel, vehicleName,
  type Garage, type OwnedVehicle,
} from "./vehicles";
import {
  CROPS, CUSTOMERS, HAGGLE_LINES, SELL_LINES, STAGE_LABEL, cropById, eggsReady, emptyPlot,
  freshness, plotStage, seededChickens, seededPlots, sellValue, setGardenVisual, stageHint,
  type BasketItem, type Chickens, type Plot,
} from "./garden";
import { YUESAO_CANDIDATES, YUESAO_QUESTIONS, interviewIntro, yuesaoById, type YuesaoCandidate } from "./yuesao";
import {
  RENTAL_ROOMS, RENT_PERIOD_MS, TENANT_QUESTIONS, applicantsFor, freshRental, rentDateText, tenantById,
  type RentalState, type TenantCandidate,
} from "./rental";
import {
  GIRLS, GIFTS, TALK_OPTIONS, freshRomance, girlById, grandchildMonths, type RomanceState,
} from "./romance";

/* Calendar / recipes / game-deals panels are not first screen: their
   code loads on first open, off the critical path, instead of being
   parsed before the skeleton frame can paint. */
const CalendarPanel = lazy(() =>
  import("./SyncPanels").then((m) => ({ default: m.CalendarPanel })),
);
const RecipesPanel = lazy(() =>
  import("./SyncPanels").then((m) => ({ default: m.RecipesPanel })),
);
const GameDealsPanel = lazy(() =>
  import("./SyncPanels").then((m) => ({ default: m.GameDealsPanel })),
);
const PanelLoading = () => (
  <p className="px-4 py-8 text-center text-[14px] text-dim" role="status">
    載入中…
  </p>
);

// Save failures speak the home's language and never tell anyone to refresh:
// a timed-out save may already have landed, so retrying in place is enough.
setFailureNoticeText(
  () => "尚未確認結果，可能已經保存。無需刷新，稍後再試一次。",
);

/* ---------------- what the home knows ---------------- */

const LIBIE_CARE: { id: CatCare; label: string; does: { hunger?: number; mood?: number; coat?: number; litter?: number }; say: string }[] = [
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
/* The Sony TV and LG monitor have sold; only the chair remains, no price shown. */
const SALE_ITEMS = ["Sihoo M57 椅子"];

const VACUUM_ROOMS: { id: VacuumRoom; room: RoomId; icon: AnyIcon }[] = [
  { id: "master", room: "master", icon: "bedroom" },
  { id: "living", room: "livingRoom", icon: "living" },
  { id: "kitchen", room: "kitchen", icon: "kitchen" },
  { id: "leisure", room: "leisure", icon: "leisure" },
  { id: "guest", room: "guest", icon: "guest" },
  { id: "hall", room: "hall", icon: "hall" },
];
const vacuumRoomLabel = (id: VacuumRoom) => ROOM_LABEL[VACUUM_ROOMS.find((r) => r.id === id)?.room ?? "hall"];
/* The robot's place is saved in the units of the first floor plan, within these limits. */
const toVacuum = (x: number, z: number): { x: number; y: number } => {
  const [px, py] = toOldPlan(x, z);
  return { x: Math.round(Math.min(1180, Math.max(60, px))), y: Math.round(Math.min(800, Math.max(90, py))) };
};
const DOCK: VacuumState = { mode: "docked", room: "hall", x: 922, y: 798 };
const VACUUM_MODE_LABEL: Record<VacuumState["mode"], string> = {
  docked: "充電中",
  cleaning: "清掃中",
  paused: "已暫停",
  manual: "手動遙控",
};

const CUP: Record<DrinkKind, DrinkVariant> = {
  "coffee-americano": "coffee", "coffee-latte": "latte", milktea: "milktea", "milktea-pearl": "pearl", tea: "tea", "wellness-tea": "wellness",
};
/** A room at home or a place outside. */
type Here = RoomId | PlaceId;

/* ---- sheets ---- */

/* The three buttons and the clock open the first four; the others belong
   to one thing in the house or one line of what is going on. None of them
   leads to another one. */
type PanelId =
  | "do" | "outing" | "phone" | "status" | "rooms" | "more" | "notices" | "console"
  | "dish" | "cook" | "drink" | "snack" | "fridge" | "microwave" | "tv" | "pc" | "roundSofa"
  | "wellness" | "soak" | "fitness" | "groom" | "toilet" | "shower" | "clothes" | "wardrobe" | "laundry"
  | "sweep" | "vacuum" | "libie" | "npc" | "patient" | "deals" | "web"
  | "market" | "gym" | "calendar" | "recipes" | "sale" | "wallet" | "rental";
/** Sheets that list other sheets. */
const MENUS: readonly PanelId[] = ["do", "rooms", "more", "status", "notices", "console"];
void MENUS;

const DOING_PANEL: Record<Doing["kind"], PanelId | null> = {
  snack: "snack", nap: null,
  cook: "cook", tv: "tv", roundSofa: "roundSofa", foot: "soak", cupping: "soak", guasha: "soak", acupuncture: "soak", groom: "groom",
  toilet: "toilet", shower: "shower", laundry: "laundry", microwave: "microwave", drink: "drink", outing: "outing",
};

type Laundry = Situation["laundry"];
const LAUNDRY_LOAD = 8;
/** Who does it when both look after libie; alone, either of them does the same. */
const CAT_DOER: Partial<Record<CatCare, Who>> = { brush: "shu", wand: "shu", feed: "shu", scoop: "tuan" };
/** Names too long for a round button. */
const SHORT: Record<string, string> = { 拔罐刮痧針灸: "拔罐針灸", 抓藥稱藥包藥: "抓藥" };
/** What one does in the clinic between patients. */
const CLINIC_BREAK = new Set(["bed", "wait", "rest", "water", "wash", "read"]);

/** What the button on a notice does. */
type NoticeAct = "greet" | "laundry" | "heat" | "nap" | "snack" | "medicine" | "babyshop";
const NOTICE_ACT: Record<NoticeAct, string> = { greet: "回早安", laundry: "去晾", heat: "拿去吃", nap: "小睡", snack: "吃點東西", medicine: "喝茶吃藥", babyshop: "去母嬰店買" };
interface Notice {
  id: number;
  time: string;
  text: string;
  act?: NoticeAct;
}

/** A moment of the two of them. Each comes up to the other first. */
type CoupleId = "hug" | "holdHands" | "talk" | "highFive";
const COUPLE: Record<CoupleId, { action: PersonAction; seconds: number; line: string }> = {
  hug: { action: "hug", seconds: 7, line: "抱一下，暖暖的" },
  holdHands: { action: "holdHands", seconds: 12, line: "牽著手，不說話也很好" },
  talk: { action: "talk", seconds: 16, line: "面對面聊聊今天的事" },
  highFive: { action: "highFive", seconds: 4, line: "擊掌！配合得真好" },
};
/** One of them busy at one piece in a way the tables of scenes.ts do not have. */
interface Own { label: string; scene: ActorScene; seconds?: number }
/** What the hands can put down for a look at the phone. */
const LIGHT: ReadonlySet<PersonAction | null | undefined> = new Set<PersonAction | null | undefined>([null, undefined, "talk", "drink", "read", "remote", "wave", "cheer", "stretch"]);

/* Things done in steps go on by themselves; the button only hurries them. Seconds at each step, once they are there. */
const COOK_SECONDS = [11, 12, 14, 8, 7, 24];
/** Into the shop with the trolley; after that every shelf takes as long as it takes. */
const MARKET_FIRST = 6;

/* The home keeps Adelaide time wherever it is opened: the clock, the
   routine/pajama logic, night lighting, wake-up, wages and the daily
   outfit rotation all read this one clock, never UTC or the viewing
   device's timezone. */
const HOME_TIME_ZONE = "Australia/Adelaide";

function localNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("zh-TW", {
    timeZone: HOME_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const weekdayMap: Record<string, string> = { "週一": "Mon", "週二": "Tue", "週三": "Wed", "週四": "Thu", "週五": "Fri", "週六": "Sat", "週日": "Sun", "周一": "Mon", "周二": "Tue", "周三": "Wed", "周四": "Thu", "周五": "Fri", "周六": "Sat", "周日": "Sun" };
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  return {
    hour,
    weekday: weekdayMap[get("weekday")] ?? get("weekday"),
    time: `${String(hour).padStart(2, "0")}:${get("minute")}`,
    date: `${month}/${day} ${get("weekday")}`,
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    // Whole days since the epoch for the Adelaide calendar date, so the
    // daily outfit rotation flips at Adelaide midnight, not UTC midnight.
    dayIndex: Math.floor(Date.UTC(year, month - 1, day) / 86400000),
  };
}

/** Which days they work: 小團 in the office or at the desk at home, 小鼠 at the clinic. */
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const isOfficeDay = (weekday: string) => ["Mon", "Tue", "Fri"].includes(weekday);
const isDeskDay = (weekday: string) => ["Wed", "Thu"].includes(weekday);

function routineFor(hour: number, weekday: string): { activity: Resolved; label: string } {
  const works = isOfficeDay(weekday) || isDeskDay(weekday);
  if (hour >= 23 || hour < 7) return { activity: "sleep", label: "睡覺時間" };
  if (hour < 9) return { activity: "eat", label: works ? "起床早餐牛奶麵包，準備上班" : "週末慢慢吃早餐牛奶麵包" };
  if (hour < 17) {
    if (isOfficeDay(weekday)) return { activity: "work", label: "上班 9-5：小團 IT 公司 · 小鼠診所" };
    if (isDeskDay(weekday)) return { activity: "work", label: "小團居家辦公 coding 開會 · 小鼠休息" };
    return { activity: "sofa", label: "週末休息" };
  }
  if (hour < 18) return { activity: "cook", label: isOfficeDay(weekday) ? "下班回家，做晚飯" : "一起做晚飯" };
  if (hour < 20) return { activity: "eat", label: "晚飯時間" };
  if (hour < 22) return { activity: "sofa", label: "晚上放鬆" };
  return { activity: "spa", label: "睡前泡澡" };
}

/* A hand-chosen activity always expires: it holds until the day moves
   to its next part, an hour at most, and never across bedtime — choosing
   the phone at 22:30 ends at 23:00, not at breakfast. In the sleep
   window (23:00-07:00) a non-sleep choice gets only a ten-minute grace
   before auto sleep preempts it; choosing sleep at night holds to 07:00. */
const DAY_PARTS = [7, 9, 17, 18, 20, 22, 23];
const SLEEP_GRACE_MS = 10 * 60000;
function choiceEnds(time: string, id: ActivityId): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const now = h * 60 + m;
  const sleepWindow = now >= 23 * 60 || now < 7 * 60;
  if (sleepWindow) {
    if (id !== "sleep") return Date.now() + SLEEP_GRACE_MS;
    const toSeven = now < 7 * 60 ? 7 * 60 - now : 24 * 60 - now + 7 * 60;
    return Date.now() + toSeven * 60000;
  }
  const next = DAY_PARTS.find((b) => b * 60 > now) ?? 24;
  return Date.now() + Math.min(next * 60 - now, 60) * 60000;
}

/* Auto outfit by Adelaide time slot. The day slot (07:00-22:00) wears day
   clothes — the morning getting-ready-for-work hours included — the
   evening winds down in home clothes, and the night slot (22:00-07:00,
   bedtime bath and sleep) wears pajamas. This slot logic overrides a
   hand-picked outfit retained from an earlier slot, so last night's
   pajamas never carry into the morning; a fresh hand-pick still holds
   until its slot ends. */
const DAY_OUTFITS: OutfitId[] = ["home", "outing", "sport", "formal"];

function autoOutfitFor(hour: number, dailyDayOutfit: OutfitId): OutfitId {
  if (hour >= 22 || hour < 7) return "pajamas";
  if (hour >= 17) return "home";
  return dailyDayOutfit;
}

/** Identity of the day/night outfit slot an Adelaide date+hour falls in. */
function outfitSlotKey(dateKey: string, hour: number): string {
  if (hour >= 22) return `${dateKey} night`;
  if (hour >= 7) return `${dateKey} day`;
  const [y = 1970, m = 1, d = 1] = dateKey.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const prevKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-${String(prev.getUTCDate()).padStart(2, "0")}`;
  return `${prevKey} night`;
}

/** The outfit slot an instant (epoch ms) fell in, in Adelaide time. */
function outfitSlotKeyAt(epochMs: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: HOME_TIME_ZONE,
    hour: "numeric",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(epochMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return outfitSlotKey(`${get("year")}-${get("month")}-${get("day")}`, Number(get("hour")) % 24);
}

/** Milliseconds since 17:00 today (negative before it). */
const msSince17 = (time: string): number => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return ((h - 17) * 60 + m + 1) * 60000;
};

const DISH_ICON: Record<string, AnyIcon> = { "tomato-egg": "tomato", "braised-pork": "meat", veg: "greens", noodles: "noodles" };
const OUTFIT_ICON: Record<OutfitId, AnyIcon> = { home: "outfitHome", outing: "outfitOut", sport: "outfitSport", pajamas: "pajamas", formal: "outfitFormal" };
/* Rotating lines: the same scene never says the same sentence twice
   running — doctor, teacher, parents and baby all vary their wording. */
const lastLinePick = new Map<string, number>();
const pickLine = (key: string, pool: string[]): string => {
  let i = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && i === lastLinePick.get(key)) i = (i + 1) % pool.length;
  lastLinePick.set(key, i);
  return pool[i]!;
};
const PLACE_TINT: Record<PlaceId, Tint> = { it: "home", clinic: "body", tcm: "body", market: "food", pool: "wash", gym: "love", travel: "wash", play: "cat", clothing: "love", jewelry: "love", estate: "home", hospital: "body", babyshop: "love", mountain: "home", onsen: "wash", oldtown: "food", city: "home", farm: "food", island: "wash", carshop: "home", garden: "home", upstairs: "home" };
/** The clinic's patients the Chinese doctor knows, as the people one can tap there. */
const patientId = (name: string): string | undefined =>
  NPC_CONTACTS.find((c) => c.id.startsWith("npc-clinic-") && c.name.endsWith(name))?.id;
const PATIENT_IDS = TCM_PATIENTS.flatMap((p) => patientId(p.name) ?? []);
const sameTarget = (a: TapTarget, b: TapTarget): boolean =>
  a.kind === b.kind && ("id" in a ? a.id === (b as typeof a).id : a.kind !== "person" || a.who === (b as typeof a).who);
/** The place outside a spot belongs to; null at home. */
const placeOf = (spot: string): string | null => (spot.includes("/") ? spot.slice(0, spot.indexOf("/")) : null);

/** The same object as long as its content is the same, so timers here don't make the 3D home re-apply it. */
function useStable<T>(value: T): T {
  const key = JSON.stringify(value);
  const ref = useRef({ key, value });
  if (ref.current.key !== key) ref.current = { key, value };
  return ref.current.value;
}

const readStored = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; } // private mode
};
const store = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
};

/** State that survives closing the page. */
function useKept<T extends object>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return { ...initial, ...(JSON.parse(readStored(key) ?? "{}") as Partial<T>) };
    } catch {
      return initial;
    }
  });
  useEffect(() => { if (!INSPECT_MODE) store(key, JSON.stringify(value)); }, [key, value]);
  return [value, setValue] as const;
}
/** The activity this phone knows about, and until when it holds. */
const readChoice = (): { id: ActivityId; until: number } | null => {
  try { return JSON.parse(readStored("home-choice") ?? "null"); } catch { return null; }
};
const storeChoice = (id: ActivityId, until: number) => store("home-choice", JSON.stringify({ id, until }));

/* Where they are and where the camera looks survive a remount or reload
   (new version arriving, memory pressure): without this, touring the
   upstairs floor flashed and dumped them back in the cottage. */
interface KeptView { doing: Doing | null; focus: string; who: Who }
const readKeptView = (): KeptView | null => {
  try {
    const v = JSON.parse(sessionStorage.getItem("home-view") ?? "null") as KeptView | null;
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
};
const KEPT_VIEW = readKeptView();

const percent = (value: number) => Math.max(0, Math.min(100, value));

/* ---------------- app ---------------- */

export function App() {
  const queryClient = useQueryClient();
  // Keeps this page present for the other person and refetches when they
  // change shared data (calendar, recipes, activity) from their side.
  useSpaceViewer();
  useEffect(() => {
    markStage("app-mounted");
  }, []);

  /* ---- the one sheet, and the choices beside a thing ---- */
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [clinicPart, setClinicPart] = useState<"care" | "break">("care");
  const [phoneApp, setPhoneApp] = useState<PhoneApp | null>(null);
  const [chat, setChat] = useState<OpenChat | null>(null);
  const phoneBack = useRef<(() => boolean) | null>(null);
  const [bubble, setBubble] = useState<{ target: TapTarget; title?: string; uses: readonly Use[]; at: ScreenPoint; nonce: number } | null>(null);
  const [npcId, setNpcId] = useState<string | null>(null);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [wish, setWish] = useState("rest"); // which page of the 做事 sheet
  const [onlyOne, setOnlyOne] = useState(false);
  const [steer, setSteer] = useState(false); // a tap on the floor sends the robot there
  const workHours = useRef(false);
  const openPanel = (id: PanelId) => {
    setBubble(null);
    // Going out is quick when the likely places are ready.
    if (id === "outing") expectPlaces(workHours.current ? ["it", "clinic"] : ["market", "gym", "play"]);
    setPanel(id);
  };
  const openPhone = (app: PhoneApp | null = null) => {
    setPhoneApp(app);
    setChat(null);
    openPanel("phone");
  };
  const closePanel = () => {
    setPanel(null);
    setBubble(null);
  };

  /* ---- shared state ---- */
  // Refetch once a minute so a page left open across the 07:00 slot flip
  // re-reads state and the morning day outfit gets persisted server-side.
  const state = useQuery({
    queryKey: ["home-state"],
    // Timed but never blocking: the skeleton first frame renders from
    // defaults and settled fires before this resolves; the saved
    // activity/outfits apply when it lands.
    queryFn: async () => {
      markStage("getstate-start");
      try {
        const result = await api.getState({});
        markStage("getstate-done");
        return result;
      } catch (error) {
        markStage("getstate-error");
        throw error;
      }
    },
    refetchInterval: useForegroundSync(
      () => { void queryClient.invalidateQueries({ queryKey: ["home-state"] }); },
      INSPECT_MODE,
    ),
    retry: INSPECT_MODE ? false : 3, // capture: a failed read must settle, not retry-storm
  });
  type HomeState = NonNullable<typeof state.data>;
  /* Show a change at once instead of after the round trip: the people
     start walking on the tap, and a second tap is never ignored because
     the first one is still being saved. */
  const patchState = async (patch: (prev: HomeState) => Partial<HomeState>) => {
    await queryClient.cancelQueries({ queryKey: ["home-state"] });
    const prev = queryClient.getQueryData<HomeState>(["home-state"]);
    if (prev) queryClient.setQueryData(["home-state"], { ...prev, ...patch(prev) });
    return { prev };
  };
  // Re-read only after the last save of a quick series, or an earlier
  // answer would put the home back for a moment.
  const settleState = () => {
    if (queryClient.isMutating({ mutationKey: ["home"] }) <= 1) {
      queryClient.invalidateQueries({ queryKey: ["home-state"] });
    }
  };

  // Calendar/recipes/deals are panel data, not first screen: the
  // feed loads when a panel opens, or warms up idle after the home
  // has settled (so the stale-games check still runs shortly after
  // opening) — never in competition with the skeleton first frame
  // and the getState read. Inspect mode stays panel-only.
  const [syncWarm, setSyncWarm] = useState(false);
  useEffect(() => {
    if (INSPECT_MODE) return;
    // Warm only after the first frame has settled, then at idle:
    // panel data is non-first-screen, so it never competes with the
    // skeleton frame, the settle signal, or the getState read. The
    // idle timeout bounds the wait so the stale-games check still
    // runs shortly after opening; the fallback timer covers a first
    // frame that never settles (e.g. WebGL unavailable).
    let idle = 0;
    let timer = 0;
    let armed = false;
    const warm = () => {
      markStage("sync-warm");
      setSyncWarm(true);
    };
    const arm = () => {
      if (armed) return;
      armed = true;
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(warm, { timeout: 3500 });
      } else {
        timer = window.setTimeout(warm, 1500);
      }
    };
    window.addEventListener("home-settled", arm, { once: true });
    const fallback = window.setTimeout(arm, 4000);
    return () => {
      window.removeEventListener("home-settled", arm);
      window.clearTimeout(fallback);
      if (idle) window.cancelIdleCallback(idle);
      if (timer) window.clearTimeout(timer);
    };
  }, []);
  const syncData = useQuery({
    queryKey: ["sync-data"],
    queryFn: () => api.getSyncData({}),
    enabled: panel === "phone" || panel === "deals" || panel === "dish" || syncWarm,
    retry: INSPECT_MODE ? false : 3,
  });
  const invalidateSync = () => queryClient.invalidateQueries({ queryKey: ["sync-data"] });
  const refreshCalendar = useMutation({
    mutationFn: (person: Who) => api.refreshCalendar({ person }),
    onSuccess: (result) => {
      invalidateSync();
      say(result.message);
    },
    onError: () => say("同步尚未確認，無需刷新，稍後再按一次。"),
  });
  const refreshRecipes = useMutation({
    mutationFn: () => api.refreshRecipes({}),
    onSuccess: (result) => {
      invalidateSync();
      say(result.message);
    },
    onError: () => say("菜譜同步尚未確認，無需刷新，稍後再按一次。"),
  });
  const refreshGameDeals = useMutation({
    mutationFn: () => api.refreshGameDeals({}),
    onSuccess: (result) => {
      invalidateSync();
      if (!result.ok) say(result.message);
    },
    onError: () => say("打折遊戲尚未更新，無需刷新，稍後再按更新。"),
  });
  const addCalendarEvent = useMutation({
    mutationFn: (args: { person: Who; title: string; start: string; location: string }) =>
      api.addCalendarEvent(args),
    onSuccess: () => {
      invalidateSync();
      say("事項已加入冰箱日曆");
    },
    onError: () => say("事項尚未確認，無需刷新，稍後再加一次。"),
  });
  const deleteCalendarEvent = useMutation({
    mutationFn: (id: string) => api.deleteCalendarEvent({ id }),
    onSuccess: invalidateSync,
    onError: () => say("刪除尚未確認，無需刷新，稍後再按一次。"),
  });
  const markGameOwned = useMutation({
    mutationFn: (args: { appId: number; owned: boolean }) => api.markGameOwned(args),
    onSuccess: (_result, args) => {
      invalidateSync();
      say(args.owned ? "已標記為已擁有，不再推薦這一款" : "已還原，會再次顯示");
    },
    onError: () => say("標記尚未確認，無需刷新，稍後再按一次。"),
  });
  const setRecipeDay = useMutation({
    mutationFn: (args: { dayIndex: number; dish: string; detail: string }) =>
      api.setRecipeDay(args),
    onSuccess: () => {
      invalidateSync();
      say("菜譜已保存，兩個人都看得到");
    },
    onError: () => say("菜譜尚未確認，無需刷新，稍後再保存一次。"),
  });
  // Discounted games refresh themselves when the cache is over half a day old.
  const gamesCheckedRef = useRef(false);
  useEffect(() => {
    // Inspect mode shows the cached board as-is: no background Steam
    // refresh holding the capture's network open past the first frame.
    if (INSPECT_MODE || gamesCheckedRef.current || !syncData.data) return;
    gamesCheckedRef.current = true;
    const gamesMeta = syncData.data.meta.find((m) => m.key === "games");
    const age = gamesMeta?.syncedAt ? Date.now() - gamesMeta.syncedAt : Infinity;
    const stale =
      syncData.data.deals.length === 0 ||
      age > 12 * 60 * 60 * 1000 ||
      // A board carrying an unreleased title or missing discount
      // deadlines refreshes on open (at most hourly) so the real
      // Steam data replaces it without waiting half a day.
      (age > 60 * 60 * 1000 &&
        syncData.data.deals.some(
          (deal) =>
            !deal.discountExpiration ||
            /Forza Horizon 6|FC\s*27|ACE COMBAT 8/i.test(deal.name),
        ));
    if (stale) refreshGameDeals.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncData.data]);
  const [clock, setClock] = useState(localNow);
  useEffect(() => {
    if (INSPECT_MODE) return; // frozen frame: the clock label never ticks
    const t = setInterval(() => { if (!isAnimationPaused()) setClock(localNow()); }, 20000); // capture pause: clock label stays still
    return () => clearInterval(t);
  }, []);

  /* ---- notices: one line for 4 s, all kept in the notice list ---- */
  const [notices, setNotices] = useState<Notice[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeId = useRef(0);
  const say = (text: string, act?: NoticeAct) => {
    noticeId.current += 1;
    const item: Notice = { id: noticeId.current, time: localNow().time, text, act };
    setNotices((list) => [item, ...list].slice(0, 40));
    setNotice(item);
  };
  /* Each phone is separate: a WeChat one sends the other arrives on the
     other's phone, and the home shows that notification. */
  useEffect(() => {
    onPartnerMessage((to, fromName, text) => {
      say(`${NAME[to]}手機收到${fromName}的微信：${text}`);
    });
    return () => onPartnerMessage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!notice || INSPECT_MODE) return;
    const t = setTimeout(() => setNotice(null), notice.act ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [notice]);
  const greetBack = (id: number) => {
    setNotices((list) => list.map((n) => (n.id === id ? { ...n, act: undefined } : n)));
    bump({ mood: 8 });
    say("對方已回覆：早安，今天也要加油");
  };

  /* ---- camera ---- */
  /* The view follows the operated character unless the free view or a
     room was chosen. Going out, coming home and choosing a character
     bring it back; notices, libie and plain activities never move it. */
  const [controlWho, setControlWho] = useState<Who>(KEPT_VIEW?.who === "tuan" ? "tuan" : "shu");
  const [focus, setFocus] = useState<Focus3D>(
    typeof KEPT_VIEW?.focus === "string" && KEPT_VIEW.focus ? (KEPT_VIEW.focus as Focus3D) : "follow");
  const [followNonce, setFollowNonce] = useState(0);
  const viewRef = useRef<HomeViewControls | null>(null);
  const requestFollow = (who?: Who) => {
    if (who) setControlWho(who);
    setFocus("follow");
    setFollowNonce((n) => n + 1);
  };
  const lookAt = (next: Focus3D) => {
    if (focus !== next) return setFocus(next);
    // Chosen again after dragging away: let go first so it counts as a change.
    setFocus("free");
    window.setTimeout(() => setFocus(next), 0);
  };
  useEffect(() => {
    if (INSPECT_MODE || focus === "follow" || readStored("home-free-hint")) return;
    store("home-free-hint", "1");
    say("單指拖動看別的房間，雙指縮放旋轉");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  useEffect(() => {
    if (INSPECT_MODE || readStored("home-tap-hint")) return;
    const timer = window.setTimeout(() => {
      store("home-tap-hint", "1");
      say("想做什麼就直接點：人、libie、家具、門窗都可以");
    }, 9000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** The room the 3D home last reported, and for whom. */
  const [sceneRoom, setSceneRoom] = useState<{ who: Who; room: RoomId | PlaceId | "out" } | null>(null);

  /* ---- the couple ---- */
  const [doing, setDoing] = useState<Doing | null>(
    KEPT_VIEW?.doing && typeof KEPT_VIEW.doing.kind === "string" ? KEPT_VIEW.doing : null);
  useEffect(() => {
    try {
      sessionStorage.setItem("home-view", JSON.stringify({ doing, focus, who: controlWho }));
    } catch { /* private mode */ }
  }, [doing, focus, controlWho]);
  /* Someone doing something on their own; the other one stays with what
     they were doing together. */
  const [solo, setSolo] = useState<Partial<Record<Who, SoloId>>>({});
  /* Where someone was sent by tapping the floor or a piece of furniture.
     It wins over their activity, so every new activity has to clear it. */
  const [walk, setWalk] = useState<Scene3D["walk"] & object>({});
  /* One of them at one piece, and a short moment of both: over what they were doing, for a while. */
  const [own, setOwn] = useState<Partial<Record<Who, Own>>>({});
  const [moment, setMoment] = useState<CoupleId | null>(null);
  const [stats, setStats] = useKept("home-stats", { energy: 72, hunger: 64, clean: 80, mood: 76 });
  const [health, setHealth] = useKept("home-health", { sick: false });
  const sick = health.sick;
  const setSick = (value: boolean) => setHealth({ sick: value });
  const bump = (patch: Partial<typeof stats>) =>
    setStats((st) => ({
      energy: percent(st.energy + (patch.energy ?? 0)),
      hunger: percent(st.hunger + (patch.hunger ?? 0)),
      clean: percent(st.clean + (patch.clean ?? 0)),
      mood: percent(st.mood + (patch.mood ?? 0)),
    }));
  const [money, setMoney] = useState(() => {
    const kept = Number(readStored("home-money") ?? 320);
    return Number.isFinite(kept) ? kept : 320;
  });
  useEffect(() => store("home-money", String(money)), [money]);
  const moneyRef = useRef(money);
  moneyRef.current = money;
  /* Wallet ledger: every income/expense with date, item, place, who. */
  const [ledger, setLedger] = useKept<{ entries: LedgerEntry[] }>("home-wallet-ledger", { entries: [] });
  const recordLedger = (amount: number, label: string, place: string, who: string, balanceAfter: number) => {
    const now = localNow();
    const entry: LedgerEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      at: Date.now(), when: `${now.date} ${now.time}`, label, place, who,
      amount: Math.round(amount * 10) / 10, balance: Math.round(balanceAfter * 10) / 10,
    };
    setLedger((all) => ({ entries: [entry, ...all.entries].slice(0, 300) }));
  };
  /* Houses they own and which one is home now ("home" = the original 小屋). */
  const [residence, setResidence] = useKept<{ owned: string[]; current: string }>(
    "home-residence", { owned: [], current: "home" });
  const [pregnancy, setPregnancy] = useKept<PregnancyState>("home-pregnancy", freshPregnancy());
  useEffect(() => { setPregnancyVisual(pregnancy); }, [pregnancy]);
  /* Baby things bought at the 母嬰店 and brought home for the baby. */
  const [babyItems, setBabyItems] = useKept<{ ids: string[] }>("home-baby-items", { ids: [] });
  /* Vehicles, travel, garden: bought/driven/planted through the wallet,
     kept on this phone like the wardrobe and supplies. */
  const [garage, setGarage] = useKept<Garage>("home-vehicles", { owned: [], activeUid: "" });
  const activeVehicle: OwnedVehicle | null =
    garage.owned.find((v) => v.uid === garage.activeUid) ?? garage.owned[0] ?? null;
  const [souvenirs, setSouvenirs] = useKept<{ items: Souvenir[] }>("home-souvenirs", { items: [] });
  const [travelVisit, setTravelVisit] = useKept<{ visit: TravelVisit | null }>("home-travel-visit", { visit: null });
  const [gardenState, setGardenState] = useKept<{ plots: Plot[] }>("home-garden",
    { plots: seededPlots() });
  const [basket, setBasket] = useKept<{ items: BasketItem[] }>("home-basket", { items: [] });
  const [chickens, setChickens] = useKept<Chickens>("home-chickens", seededChickens());
  /* One-time fill for gardens saved empty before v71: beds get their
     seedlings and the coop its hens and chicks, visibly, once. After
     that, harvesting everything empty stays empty until re-sown. */
  useEffect(() => {
    if (readStored("home-garden-seeded-v71")) return;
    store("home-garden-seeded-v71", "1");
    setGardenState((g) => (g.plots.some((p) => p.crop) ? g : { plots: seededPlots() }));
    setChickens((c) => (c.count > 0 ? c : seededChickens()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { setGardenVisual(gardenState.plots, chickens); }, [gardenState, chickens]);
  /* 招月嫂: who is interviewing in the living room, who is hired and
     looking after 小鼠 and the baby, and when her wage was last paid. */
  const [yuesao, setYuesao] = useKept<{ hiredId: string; interviewId: string; hiredAt: number; lastPaidDay: string }>(
    "home-yuesao", { hiredId: "", interviewId: "", hiredAt: 0, lastPaidDay: "" });
  const [yuesaoAsked, setYuesaoAsked] = useState<Record<string, number[]>>({});
  /* 二樓出租層: five rooms, applicants, interviews, leases, rent every
     two weeks into the wallet. Kept on this phone like the 月嫂. */
  const [rental, setRental] = useKept<RentalState>("home-rental", freshRental());
  const [romance, setRomance] = useKept<RomanceState>("home-romance", freshRomance());
  const [tenantAsked, setTenantAsked] = useState<Record<string, number[]>>({});
  const rentalRef = useRef(rental);
  rentalRef.current = rental;
  const [babyName] = useKept<{ name: string }>("home-baby-name", { name: "小小团" });
  const [babyBond, setBabyBond] = useKept<{ bond: number; plays: number }>("home-baby-bond", { bond: 10, plays: 0 });
  const [babySupplies, setBabySupplies] = useKept<{ nappy: number; formula: number; wipes: number; clothes: number }>(
    "home-baby-supplies", { nappy: 12, formula: 8, wipes: 10, clothes: 6 });
  const [driveView, setDriveView] = useState<"follow" | "inside">("follow");
  const [driving, setDriving] = useState(false);
  const [arrival, setArrival] = useState<"walk" | "vehicle" | "bus">(
    () => (readStored("home-arrival") as "walk" | "vehicle" | "bus" | null) ?? "walk");
  const [pendingDest, setPendingDest] = useState<PlaceId | null>(null);
  const [travelPicker, setTravelPicker] = useState(false);
  const [carColors, setCarColors] = useState<Record<string, string>>({});
  const [seedPick, setSeedPick] = useState<string>("tomato");
  useEffect(() => { setBabyItemsVisual(babyItems.ids); }, [babyItems]);
  /* A spoken line on screen while it is read aloud (doctor, teacher,
     the couple, the baby): voice first, subtitle with it. */
  const [speechLine, setSpeechLine] = useState<{ id: number; speaker: string; text: string; color: string } | null>(null);
  const speechSeq = useRef(0);
  const showSpeech = (speaker: string, text: string, pitch: number, color: string, emotion: "happy" | "calm" | "cry" | "affection" = "calm", rate = 0.95) => {
    speechSeq.current += 1;
    const id = speechSeq.current;
    setSpeechLine({ id, speaker, text, color });
    speak(text, { pitch, emotion, rate });
    window.setTimeout(() => setSpeechLine((cur) => (cur?.id === id ? null : cur)), Math.max(3200, text.length * 260));
  };
  /* Doctor and teacher voices, clearly apart from 小團 (0.85) and 小鼠 (1.25). */
  const doctorSays = (text: string, emotion: "happy" | "calm" = "calm") =>
    showSpeech("醫生", text, 0.72, "#2c5f6e", emotion, 0.9);
  const teacherSays = (text: string) => showSpeech("老師", text, 1.45, "#b34f68", "happy", 0.92);
  const nurseSays = (text: string) => showSpeech("護士", text, 1.05, "#33707f", "calm", 0.95);
  const shuSays = (text: string, emotion: "happy" | "cry" | "affection" = "happy") =>
    showSpeech("小鼠", text, 1.25, "#c9859b", emotion, 1.0);
  const tuanSays = (text: string, emotion: "happy" | "cry" | "affection" = "happy") =>
    showSpeech("小團", text, 0.85, "#5b7fa6", emotion, 1.0);
  /* Pregnancy and the baby's age are shared: both phones see the same
     test result, the same belly and the same baby at the same age. */
  const savePregnancy = useMutation({
    mutationFn: (p: PregnancyState) => api.setPregnancyState({ pregnancy: p }),
    onError: () => { /* kept on this phone; next change retries */ },
  });
  const saveRomance = useMutation({
    mutationFn: (r: RomanceState) => api.setRomanceState({ json: JSON.stringify(r), updatedAt: r.updatedAt }),
    onError: () => { /* kept on this phone; next change retries */ },
  });
  const updateRomance = (fn: (r: RomanceState) => RomanceState) => {
    setRomance((prev) => {
      const next = { ...freshRomance(), ...fn({ ...freshRomance(), ...prev }), updatedAt: Date.now() };
      window.setTimeout(() => saveRomance.mutate(next), 0);
      return next;
    });
  };
  const updatePregnancy = (fn: (p: PregnancyState) => PregnancyState) => {
    setPregnancy((prev) => {
      const next = { ...fn(prev), updatedAt: Date.now() };
      window.setTimeout(() => savePregnancy.mutate(next), 0);
      return next;
    });
  };
  const pregnancyRef = useRef(pregnancy);
  pregnancyRef.current = pregnancy;
  const pregnancyPushedRef = useRef(false);
  useEffect(() => {
    const shared = state.data?.pregnancy;
    if (!shared) return;
    const local = pregnancyRef.current;
    if (shared.updatedAt > local.updatedAt) {
      setPregnancy(shared); // the other phone's newer state wins
    } else if (!pregnancyPushedRef.current && shared.updatedAt === 0 &&
      (local.stage !== "none" || local.testAttempts > 0)) {
      pregnancyPushedRef.current = true; // first share: keep this phone's journey
      const next = { ...local, updatedAt: Date.now() };
      setPregnancy(next);
      savePregnancy.mutate(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data?.pregnancy]);
  /* v79 growth-rate change (1 real hour = 1 month): restamp the baby's
     age once at the old rate so she does not jump months overnight;
     from the restamp she grows at the new rate on both phones. */
  const growthRestampedRef = useRef(false);
  useEffect(() => {
    if (growthRestampedRef.current || pregnancy.stage !== "born") return;
    growthRestampedRef.current = true;
    try {
      if (localStorage.getItem("home-baby-growth-v79")) return;
      localStorage.setItem("home-baby-growth-v79", "1");
    } catch { return; }
    const stamped = pregnancy.babyAgeAt > 0 ? pregnancy.babyAgeAt : pregnancy.bornAt;
    // Shared guard: once either phone restamps (stamp moves past the
    // v79 cutoff and syncs), the other phone must not restamp again.
    if (!stamped || stamped >= Date.parse("2026-12-29T12:00:00Z")) return;
    const oldAge = Math.min(BABY_MAX_MONTHS, Math.max(0,
      (pregnancy.babyAgeMonths ?? 0) + Math.max(0, (Date.now() - stamped) / 86_400_000)));
    updatePregnancy((p) => ({ ...p, babyAgeMonths: oldAge, babyAgeAt: Date.now() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pregnancy.stage]);
  /* Life milestones: when 小小团 reaches kindergarten / school /
     university / graduation / marriage, she says so herself and the
     family celebrates — checked on open and while the page stays open. */
  useEffect(() => {
    if (pregnancy.stage !== "born") return;
    const check = () => {
      const months = babyAgeNow(pregnancyRef.current);
      let seen = 0;
      try { seen = Number(localStorage.getItem("home-baby-milestone") ?? 0) || 0; } catch { /* ignore */ }
      const hit = BABY_MILESTONES.filter((m) => months >= m.months && m.months > seen).pop();
      if (!hit) return;
      try { localStorage.setItem("home-baby-milestone", String(hit.months)); } catch { /* ignore */ }
      say(`人生大事：小小团${hit.title}啦！${hit.reply}。`);
      window.setTimeout(() => showSpeech("小小团", hit.line, 1.5, "#a83a5a", "happy"), 1200);
      window.setTimeout(() => showSpeech("小鼠", "小小团長大了，媽媽好驕傲！", 1.35, "#b04468", "affection"), 5200);
      window.setTimeout(() => showSpeech("小團", "爸爸一直在你身邊，加油！", 0.95, "#41603b", "happy"), 9200);
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pregnancy.stage]);
  const romanceRef = useRef(romance);
  romanceRef.current = romance;
  useEffect(() => {
    const shared = state.data?.romance;
    if (!shared || !shared.json) return;
    if (shared.updatedAt > (romanceRef.current.updatedAt ?? 0)) {
      try { setRomance({ ...freshRomance(), ...JSON.parse(shared.json) }); } catch { /* ignore */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data?.romance]);
  const residenceName = residence.current === "home"
    ? "小團 & 小鼠的小家"
    : listingById(residence.current)?.name ?? "小團 & 小鼠的小家";
  const [wageDay, setWageDay] = useState(() => readStored("home-wage-day") ?? "");
  const [fridgeStock, setFridgeStock] = useKept("home-fridge", { leftover: 2, fruit: 3, yogurt: 2, drink: 4, ingredient: 3 });
  const [tvFilm, setTvFilm] = useState(0);
  const [tcmPatient, setTcmPatient] = useState(0);
  const [tcmStage, setTcmStage] = useState(0);
  /* How many visits each 中醫院 patient has finished: a returning patient
     （複診） is visibly better and gets an adjusted formula. */
  const [tcmVisits, setTcmVisits] = useKept<Record<string, number>>("home-tcm-visits", {});
  /* Waiting list: cured patients are discharged off the list and a new
     patient joins, so the roster keeps turning over. */
  const [tcmRoster, setTcmRoster] = useKept<{ names: string[]; cured: string[] }>(
    "home-tcm-roster", { names: TCM_PATIENTS.slice(0, 4).map((x) => x.name), cured: [] });
  const tcmWaiting = tcmRoster.names
    .map((name) => TCM_POOL.find((x) => x.name === name))
    .filter((x): x is NonNullable<typeof x> => !!x);
  /* Wardrobe: bought pieces, layered combos, household supplies. */
  const [ownedItems, setOwnedItems] = useKept<{ ids: string[] }>("home-wardrobe-owned", { ids: [] });
  const [wornCombo, setWornCombo] = useKept<Record<Person, WornCombo>>("home-wardrobe-worn", DEFAULT_COMBO);
  const [lookActive, setLookActive] = useKept<Record<Person, boolean>>("home-wardrobe-look-active", { tuan: false, shu: false });
  const [supplies, setSupplies] = useKept<Record<string, number>>("home-supplies", DEFAULT_SUPPLIES);
  /* Trying something on in a shop: worn on the body until they leave,
     without buying it into the wardrobe first. */
  const [tryOn, setTryOn] = useState<Partial<Record<Person, WornCombo>>>({});
  const [estateFilter, setEstateFilter] = useState<"全部" | ListingType>("全部");
  const [tvPlaying, setTvPlaying] = useState(true);
  /* Today's episode progress, shared: both phones resume the same place. */
  const [tvSeconds, setTvSeconds] = useState(0);
  /* Each channel remembers its own place in today's episode. */
  const [tvProgress, setTvProgress] = useState<Record<number, { date: string; seconds: number }>>({});
  const [tvVolume, setTvVolume] = useState(() => {
    const kept = Number(readStored("home-tv-volume") ?? 70);
    return Number.isFinite(kept) ? Math.max(0, Math.min(100, kept)) : 70;
  });
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [phoneReaction, setPhoneReaction] = useState<{ text: string; ringing: boolean; id: number } | null>(null);
  const [callState, setCallState] = useState<{ phase: "ringing" | "talking" | "photo"; video: boolean } | null>(null);
  const [libieBubble, setLibieBubble] = useState<{ text: string; id: number } | null>(null);
  const [fanLine, setFanLine] = useState<{ id: number; speaker: string; text: string } | null>(null);
  /* A fan who recognises the influencer talks, asks for an autograph and
     a photo; 小鼠/小團 answer back. Subtitle + voice, selfie to album. */
  useEffect(() => {
    const onFan = (e: Event) => {
      const d = (e as CustomEvent<{ speaker: string; line: string; who: Person; kind: string; place: string; pitch?: number; fan?: boolean }>).detail;
      if (!d) return;
      setFanLine({ id: Date.now(), speaker: d.speaker, text: d.line });
      speak(d.line, { pitch: d.fan ? (d.pitch ?? 1.25) : d.who === "shu" ? 1.2 : 0.85, emotion: "happy" });
      if (d.kind === "photo") {
        const placeLabel = OUTINGS.find((o) => o.id === d.place)?.label ?? "外面";
        savePhoto(d.who, "couple", `粉絲合照：${NAME[d.who]}簽名合影`, placeLabel);
        const fanName = d.speaker;
        window.setTimeout(() => {
          const post = addFanPost(d.who, fanName, placeLabel);
          say(`${fanName}在小紅書發帖 @${NAME[d.who]}：「${post.title}」帶合照圖，打開${NAME[d.who]}手機小紅書消息查看`);
        }, 4500);
      }
      if (d.kind === "sign" && !d.fan) say(`${NAME[d.who]}給粉絲簽了名，粉絲開心得不得了`);
    };
    window.addEventListener("fan-talk", onFan);
    const onXhs = (e: Event) => {
      const d = (e as CustomEvent<{ owner: Person; text: string }>).detail;
      if (d) say(`${NAME[d.owner]}手機收到${d.text}，打開小紅書消息頁查看`);
    };
    window.addEventListener("xhs-notice", onXhs);
    return () => { window.removeEventListener("fan-talk", onFan); window.removeEventListener("xhs-notice", onXhs); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);  const tvAudioRef = useRef<TvAudioHandle | null>(null);
  const tvSavedRef = useRef("");
  const phoneReactionTimer = useRef<number | null>(null);
  const libieBubbleTimer = useRef<number | null>(null);
  const [fitnessMode, setFitnessMode] = useState<FitnessMode>("dumbbell");
  const [intensity, setIntensity] = useState<1 | 2 | 3>(2);
  const [footTemp, setFootTemp] = useState<"溫熱" | "熱" | "很熱">("熱");
  const [herbPack, setHerbPack] = useState<"無" | "艾草" | "生薑">("艾草");
  const [cupPart, setCupPart] = useState<CupPart>("back");
  const [cupCount, setCupCount] = useState<3 | 5 | 7>(5);
  const [pcMode, setPcMode] = useState<PcMode | "deals">("deals");
  const [browserUrl, setBrowserUrl] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [frameKey, setFrameKey] = useState(0);
  /* libie: status + the care action going on for a moment */
  const [libieStats, setLibieStats] = useKept("home-libie", { hunger: 68, mood: 74, coat: 62, litter: 55 });
  const [libieAction, setLibieAction] = useState<CatCare | null>(null);
  /** Counts taps on the thing somebody stands at already. */
  const [again, setAgain] = useState(0);
  /** Only this one looks after libie, the other goes on with their own thing; null: both. */
  const [catBy, setCatBy] = useState<Who | null>(null);
  /** She comes up to them by herself; nobody has to get up for that. */
  const [libieComes, setLibieComes] = useState(false);
  const bumpLibie = (patch: Partial<typeof libieStats>) =>
    setLibieStats((st) => ({
      hunger: percent(st.hunger + (patch.hunger ?? 0)),
      mood: percent(st.mood + (patch.mood ?? 0)),
      coat: percent(st.coat + (patch.coat ?? 0)),
      litter: percent(st.litter + (patch.litter ?? 0)),
    }));
  // Until the saved state arrives, the last one known here, so nobody jumps when it does.
  const [lastChoice] = useState(readChoice);
  const saved: ActivityId =
    state.data?.activity ?? (lastChoice && lastChoice.until > Date.now() ? lastChoice.id : "auto");
  const routine = routineFor(clock.hour, clock.weekday);
  /* A manual activity only holds while it is fresh (see choiceEnds).
     Freshness is judged synchronously here, so a stale phone activity
     saved hours ago — or on the other phone — never blocks late-night
     auto sleep, not even in the frozen inspect frame. A choice made on
     the other phone counts from when the server last changed it (the
     morning clothes stamp is nobody's choice). */
  const keptChoice = readChoice();
  const serverTouched = state.data?.updated_at ? Date.parse(state.data.updated_at) : 0;
  const touchedByClothes = !!state.data && Object.values(state.data.outfitSetAt)
    .some((t) => Math.abs(t - serverTouched) < 1000);
  /* Sleep never outlives the night: a sleep written to the backend in
     the small hours ends at 07:00 sharp, so breakfast, the activity
     bar, the pose and the day clothes all switch together instead of
     lingering in bed in pajamas for up to an hour. */
  const manualFresh = saved === "auto"
    || (saved === "sleep" && routine.activity !== "sleep" ? false
      : keptChoice?.id === saved
        ? Date.now() < keptChoice.until
        : serverTouched > 0 && !touchedByClothes
          && Date.now() - serverTouched < (routine.activity === "sleep" ? SLEEP_GRACE_MS : 60 * 60000));
  const resolved: Resolved = saved === "auto" || !manualFresh ? routine.activity : saved;
  /** An ordinary working day by the timetable. */
  const workday = saved === "auto" && resolved === "work";
  workHours.current = workday;
  const night = clock.hour >= 19 || clock.hour < 7;
  const weather = useWeather(clock.hour, clock.time);
  const out = doing?.kind === "outing" && !(doing.place === "market" && doing.step === MARKET_HOME);
  useAmbientSync(doing?.kind === "outing" ? doing.place : null, night, false, weather.rain);
  /* Every act is done once and is over then (once.ts). */
  const once = useOnce({
    resolved, saved, part: routine.label, doing, out, moment: moment !== null, chosenAt: touchedByClothes ? 0 : serverTouched,
    apart: { tuan: Boolean(solo.tuan || own.tuan), shu: Boolean(solo.shu || own.shu) },
  });
  const { acting } = once;

  const setActivity = useMutation({
    mutationKey: ["home", "activity"],
    scope: { id: "activity" }, // one after the other, so the last tap wins
    mutationFn: (activity: ActivityId) => api.setActivity({ activity }),
    onMutate: (activity) => patchState(() => ({ activity })),
    // The save may already have landed; the re-read below shows the truth
    // instead of asking anyone to refresh, and they can tap again.
    onError: () => say("尚未確認結果，可能已經保存。稍後再點一次。"),
    onSettled: settleState,
  });

  const knownActivity = useRef<ActivityId | null>(null);
  const autoSaveAttempt = useRef("");
  const saveActivity = (id: ActivityId) => {
    knownActivity.current = id;
    storeChoice(id, choiceEnds(clock.time, id));
    setActivity.mutate(id);
  };
  useEffect(() => {
    const id = state.data?.activity;
    if (!id) return;
    // Chosen on the other phone: what was going on here is over.
    if (knownActivity.current !== null && knownActivity.current !== id) {
      setDoing(null);
      setSolo({});
      setWalk({});
      setOwn({});
      setMoment(null);
    }
    knownActivity.current = id;
  }, [state.data?.activity]);
  useEffect(() => {
    if (!state.data || saved === "auto") return;
    /* Out somewhere (touring upstairs, driving): an expired shared
       activity must never flash them back home mid-interaction. */
    if (doing?.kind === "outing") return;
    if (manualFresh) {
      // Chosen on the other phone: remember its expiry here too.
      const kept = readChoice();
      if (!kept || kept.id !== saved) storeChoice(saved, choiceEnds(clock.time, saved));
      return;
    }
    /* Expired, or late-night sleep preempting a manual activity: whatever
       was going on ends and both follow the time of day again (at night:
       back to the big bed together, lights out). The frozen inspect
       frame only settles the picture; it writes nothing. */
    setDoing(null);
    setSolo({});
    setWalk({});
    // The shared backend activity itself becomes sleep at night, so
    // the other phone reads sleep too, not a stale manual activity.
    // Capture mode writes nothing, and a failed save is tried once
    // per expired choice — never in a retry loop that keeps the
    // page (and any screenshot of it) busy forever.
    const target = routine.activity === "sleep" ? "sleep" : "auto";
    const attempt = `${saved}->${target}`;
    if (!INSPECT_MODE && autoSaveAttempt.current !== attempt) {
      autoSaveAttempt.current = attempt;
      saveActivity(target);
    }
    if (!INSPECT_MODE) {
      say(routine.activity === "sleep"
        ? "深夜啦，兩人回大床同床睡覺，頭露被外，熄燈晚安"
        : saved === "sleep" && routine.activity === "eat"
          ? "起床啦，兩人換好衣服吃早餐牛奶麵包"
          : "活動結束，兩人跟著時間過日子");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, manualFresh, routine.activity]);

  useEffect(() => {
    // Deep night and already following the routine: write sleep to the
    // shared backend so both phones agree they are asleep.
    if (!state.data) return;
    if (!INSPECT_MODE && routine.activity === "sleep" && resolved === "sleep" && saved === "auto"
      && autoSaveAttempt.current !== "auto->sleep") {
      autoSaveAttempt.current = "auto->sleep";
      saveActivity("sleep");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routine.activity, resolved, saved]);

  /* Doing something at home on a working day is a break: afterwards they rest on the sofa,
     instead of being back at the office the moment the dishes are done. */
  const stayHome = () => {
    if (workday && isOfficeDay(clock.weekday)) saveActivity("sofa");
  };

  /* The single way to change what they are busy with: whatever was going
     on ends, nobody stays pinned to an old walk spot, machines go on. */
  const begin = (next: Doing | null, sameBath = false) => {
    once.begin(next !== null);
    if (!(next?.kind === "outing" && (next.place === "clothing" || next.place === "jewelry" || next.place === "babyshop"))) setTryOn({});
    if (doing?.kind === "shower" && next?.kind !== "shower" && !sameBath) nextBath();
    if (doing?.kind === "drink" && next?.kind !== "drink" && cupReady) setMaking(null); // the cup is empty
    if (out && next?.kind !== "outing") requestFollow(); // they come home, so the view does too
    if (next && next.kind !== "outing") stayHome();
    setWalk({});
    setOwn({});
    setMoment(null);
    setLibieAction(null);
    // A new thing is for both; its next step, or its end, leaves alone whoever is not taking part.
    if (next && doing?.kind !== next.kind) setSolo({});
    setDoing(next);
  };
  const leaveWalk = (who: Who) => {
    setWalk(({ [who]: _gone, ...rest }) => rest);
    setOwn(({ [who]: _gone, ...rest }) => rest);
  };
  const endSolo = (who: Who, only?: SoloId) =>
    setSolo((all) => {
      if (!all[who] || (only && all[who] !== only)) return all;
      const { [who]: _gone, ...rest } = all;
      return rest;
    });
  /** One of them goes to do something; the other one stays where they are. */
  const goAlone = (who: Who, id: SoloId) => {
    // Cupping takes two, and nothing goes on when both have left it.
    if (doing && (doing.kind === "cupping" || solo[other(who)])) setDoing(null);
    leaveWalk(who);
    setMoment(null);
    setSolo((all) => ({ ...all, [who]: id }));
    if (out) requestFollow(who);
    if (id === "shower" || id === "spa") changeDirty.mutate({ delta: 2 }); // one person's clothes and towel
    if (id === "dumbbell" || id === "hoop" || id === "scale") setFitnessMode(id);
    once.setDone(null);
    say(`${NAME[who]}${SOLO[id].say}`);
    closePanel();
  };
  /** Whoever goes somewhere alone leaves what takes two, and what they were doing alone. */
  const stepAway = (who: Who) => {
    if (doing?.kind === "cupping" || doing?.kind === "guasha" || doing?.kind === "acupuncture") endDoing();
    endSolo(who);
    leaveWalk(who);
    setMoment(null);
    setLibieAction(null);
  };
  /** Someone walks to a point or a piece of furniture; the other one is not disturbed. */
  const sendTo = (target: Point | SpotId, line?: string) => {
    stepAway(controlWho);
    // the same lamp or cabinet once more: again (doors and windows see to that themselves)
    if (typeof target === "string" && target.startsWith("item:") && walk[controlWho] === target) setAgain((n) => n + 1);
    setWalk((all) => ({ ...all, [controlWho]: target }));
    if (line) say(line);
  };
  /** Up to a piece, and use it there. */
  const goTo = (use: Visit) => {
    if (out && placeOf(use.to) === null) begin(null);
    if (!use.scene) return sendTo(use.to, use.line);
    stepAway(controlWho);
    setOwn((all) => ({ ...all, [controlWho]: { label: use.label, scene: { ...use.scene, spot: use.to }, seconds: use.seconds } }));
    if (use.line) say(use.line);
  };

  /* ---- clothes, bath and laundry ---- */
  /* The basket lives in the shared home state, not page state: it used
     to reset to 6 on every reopen (and cap at 8, one shower after the
     starting 6), so showers never seemed to add anything. 8 is one
     washer load; clothes past that stay for the next load. */
  const dirtyCount = state.data?.dirtyCount ?? 6;
  const bathCountedRef = useRef(false);
  const towelsCountedRef = useRef(false);
  const changeDirty = useMutation({
    mutationKey: ["home", "dirty"],
    mutationFn: (args: { delta: number; bath?: "clothes" | "towels" }) => api.changeDirtyCount({ delta: args.delta }),
    onMutate: ({ delta }) => patchState((prev) => ({ dirtyCount: Math.max(0, Math.min(99, prev.dirtyCount + delta)) })),
    onError: (_error, args, context) => {
      if (context?.prev) queryClient.setQueryData(["home-state"], context.prev);
      /* A failed bath count must not lock this bath out: tapping
         脫衣服 / 擦乾身體 again retries that half of it. */
      if (args.bath === "clothes") bathCountedRef.current = false;
      if (args.bath === "towels") towelsCountedRef.current = false;
      say("髒衣籃尚未確認，無需刷新，稍後再試一次。");
    },
    onSuccess: (result) => {
      const prev = queryClient.getQueryData<HomeState>(["home-state"]);
      if (prev) queryClient.setQueryData(["home-state"], { ...prev, dirtyCount: result.dirtyCount });
    },
    onSettled: settleState,
  });
  /* One bath for two puts both halves in the basket: a set of clothes
     per person when they undress (+2) and the used towel per person
     once they have dried off (+2). Each half is counted once however
     the bath is entered or finished, and never twice for the same bath.
     Both return how many pieces that added. */
  const countBathClothes = (): number => {
    if (bathCountedRef.current) return 0;
    bathCountedRef.current = true;
    changeDirty.mutate({ delta: 2, bath: "clothes" });
    return 2;
  };
  const countBathTowels = (): number => {
    if (towelsCountedRef.current) return 0;
    towelsCountedRef.current = true;
    changeDirty.mutate({ delta: 2, bath: "towels" });
    return 2;
  };
  const nextBath = () => { bathCountedRef.current = false; towelsCountedRef.current = false; };
  /** The bath is over: whatever it has not put in the basket yet goes in now. */
  const finishBathLaundry = (): number => {
    const added = countBathClothes() + countBathTowels();
    nextBath();
    return added;
  };
  const savedOutfits = state.data?.outfits ?? { tuan: "auto", shu: "auto" };
  const outfitSetAt = state.data?.outfitSetAt ?? { tuan: 0, shu: 0 };
  /* Daily rotation is day clothes only — pajamas come from the night
     slot, never from the rotation landing on them all day. */
  const dailyOutfit = (offset: number): OutfitId =>
    DAY_OUTFITS[(clock.dayIndex + offset) % DAY_OUTFITS.length] ?? "home";
  const currentSlotKey = outfitSlotKey(clock.dateKey, clock.hour);
  /* A hand-picked outfit holds only for the slot it was picked in; one
     retained from an earlier slot (or from before picks were timed) is
     overridden by the auto time-slot outfit. */
  const handPickedThisSlot = (person: Who): boolean => {
    const setAt = outfitSetAt[person];
    if (!OUTFITS.some((o) => o.id === savedOutfits[person])) return false; // "auto", or a name from another version
    // Pajamas never cross into daytime or work: a pajama pick only holds
    // in the night slot (22:00-07:00); by day the time-slot outfit wins.
    if (savedOutfits[person] === "pajamas" && clock.hour >= 7 && clock.hour < 22) return false;
    if (setAt <= 0 || outfitSlotKeyAt(setAt) !== currentSlotKey) return false;
    // The day outfit the server stored in the morning is not a pick: at 17:00 it gives way to home clothes.
    const storedByServer = savedOutfits[person] === dailyOutfit(person === "tuan" ? 0 : 2) && Date.now() - setAt > msSince17(clock.time);
    return !(clock.hour >= 17 && storedByServer);
  };
  /* The server persists the morning effective day outfit into the stored
     outfit (stamped this slot), so a stored outfit equal to the auto
     outfit is the auto outfit, not a hand-pick — label it as auto. */
  const autoOutfit = (person: Who): OutfitId =>
    autoOutfitFor(clock.hour, dailyOutfit(person === "tuan" ? 0 : 2));
  const handPickedDistinct = (person: Who): boolean =>
    handPickedThisSlot(person) && savedOutfits[person] !== autoOutfit(person);
  const effectiveOutfit = (person: Who): OutfitId =>
    handPickedThisSlot(person) ? (savedOutfits[person] as OutfitId) : autoOutfit(person);
  const outfits = useStable({ tuan: effectiveOutfit("tuan"), shu: effectiveOutfit("shu") });
  /* What suits the moment: sports clothes for a workout, pajamas in bed. Something they picked themselves stays on. */
  const suitFor = (who: Who): OutfitId | null => {
    const alone = solo[who];
    if (alone) return alone === "sleep" ? "pajamas" : alone === "dumbbell" || alone === "hoop" ? "sport" : null;
    if (libieAction || walk[who] || own[who]) return null;
    if (doing) return doing.kind === "nap" ? "pajamas" : doing.kind === "outing" && doing.place === "gym" ? "sport" : null;
    return acting === "sleep" ? "pajamas" : acting === "workout" && fitnessMode !== "scale" ? "sport" : null;
  };
  const comboSuitsSlot = (who: Who): boolean => {
    if (!lookActive[who]) return false;
    // A pajama combo worn last night expires at 07:00 like any pick.
    if (comboOutfit(wornCombo[who]) === "pajamas" && clock.hour >= 7 && clock.hour < 22
      && suitFor(who) !== "pajamas") return false;
    return true;
  };
  const wearing = (who: Who): OutfitId => tryOn[who] ? comboOutfit(tryOn[who]!) : comboSuitsSlot(who) ? comboOutfit(wornCombo[who]) : (handPickedDistinct(who) ? null : suitFor(who)) ?? outfits[who];
  const worn = useStable({ tuan: wearing("tuan"), shu: wearing("shu") });
  /* The exact wardrobe pieces show on the body while that combo is the outfit worn. */
  const looks = useStable({
    tuan: tryOn.tuan ? comboLook(tryOn.tuan) : comboSuitsSlot("tuan") && worn.tuan === comboOutfit(wornCombo.tuan) ? comboLook(wornCombo.tuan) : null,
    shu: tryOn.shu ? comboLook(tryOn.shu) : comboSuitsSlot("shu") && worn.shu === comboOutfit(wornCombo.shu) ? comboLook(wornCombo.shu) : null,
  });
  const setOutfit = useMutation({
    mutationKey: ["home", "outfit"],
    mutationFn: (args: { person: Who; outfit: "auto" | OutfitId }) => api.setOutfit(args),
    onMutate: ({ person, outfit }) => patchState((prev) => ({
      outfits: { ...prev.outfits, [person]: outfit },
      outfitSetAt: { ...prev.outfitSetAt, [person]: Date.now() },
    })),
    onError: () => say("衣服尚未確認，無需刷新，稍後再選一次。"),
    onSettled: settleState,
  });
  /* Layered wardrobe: outer + top + bottom/dress + shoes + jewellery.
     Buying deducts the shared wallet and shows the balance. */
  const spend = (amount: number, label: string, place = "商店", who = "小團小鼠"): boolean => {
    if (money < amount) { say(`錢包只剩 ${moneyText(money)}，不夠買${label}（${moneyText(amount)}）`); return false; }
    const balance = Math.round((money - amount) * 10) / 10;
    setMoney(balance);
    recordLedger(-amount, label, place, who, balance);
    say(`支出 ${signedMoneyText(-amount)}（${label}），錢包餘額 ${moneyText(balance)}`);
    return true;
  };
  const earn = (amount: number, label: string, place: string, who: string): number => {
    const balance = Math.round((money + amount) * 10) / 10;
    setMoney(balance);
    recordLedger(amount, label, place, who, balance);
    return balance;
  };
  const wearItem = (person: Person, item: WearItem) => {
    const combo: WornCombo = { ...wornCombo[person] };
    if (combo[item.slot] === item.id && (item.slot === "outer" || item.slot === "jewelry")) delete combo[item.slot];
    else combo[item.slot] = item.id;
    if (item.slot === "dress") { delete combo.top; delete combo.bottom; }
    if (item.slot === "top" || item.slot === "bottom") delete combo.dress;
    setWornCombo((all) => ({ ...all, [person]: combo }));
    setLookActive((all) => ({ ...all, [person]: true }));
    setOutfit.mutate({ person, outfit: comboOutfit(combo) });
    changeDirty.mutate({ delta: 1 });
    say(`${NAME[person]}穿搭：${comboLabel(combo)}`);
  };
  const buyItem = (item: WearItem) => {
    if (ownedItems.ids.includes(item.id)) { say(`${item.name}已經在衣櫃裡啦`); return; }
    if (!spend(item.price ?? 0, item.name, item.shop === "jewelry" ? "首飾店" : item.shop === "babyshop" ? "母嬰店" : "衣服店",
      item.person === "both" ? NAME[controlWho] : NAME[item.person])) return;
    setOwnedItems((o) => ({ ids: [...o.ids, item.id] }));
    say(`${item.name}買好了，已存進衣櫃，去衣櫃就能穿`);
  };
  /** Baby things from the 母嬰店: paid from the wallet, brought home,
      kept with the baby and used when caring for them. */
  const buyBabyItem = (item: BabyItem) => {
    const restock = item.id.includes("diaper") ? { nappy: 12 } : item.id.includes("wipes") ? { wipes: 10 }
      : item.id.includes("formula") ? { formula: 8 } : item.category === "嬰兒衣服" ? { clothes: 4 } : null;
    if (!restock && babyItems.ids.includes(item.id)) { say(`${item.name}家裡已經有啦，寶寶在用`); return; }
    if (!spend(item.price, item.name, "母嬰店", "小團小鼠")) return;
    if (!babyItems.ids.includes(item.id)) setBabyItems((o) => ({ ids: [...o.ids, item.id] }));
    if (restock) setBabySupplies((o) => {
      const next = { ...o };
      for (const k of Object.keys(restock) as (keyof typeof next)[]) next[k] += restock[k as keyof typeof restock] ?? 0;
      return next;
    });
    const step = PLACE_ACTS.babyshop.findIndex((a) => a.step === "pay");
    if (step >= 0) doThere("babyshop", step, true);
    if (item.id === "baby-carseat") {
      say(pickLine("install-carseat", [
        "兒童安全座椅買好了，抱到車邊裝進後座，安全帶固定好，小小团坐進去系好啦",
        "粉紅寶寶椅安裝完成，頭枕調好、卡扣扣緊，開車就能看到小小团坐後座",
      ]));
      return;
    }
    say(`${item.name}買好了，裝袋帶回家。${item.use}`);
  };
  /** Estate: book a viewing (walk the show home room by room), buy the
      house through the wallet, then move in / switch residence. */
  const tourListing = (listing: Listing) => {
    setSelectedListing(listing.id);
    say(`預約看房成功：${listing.development} ${listing.name}（${listing.type}，${listing.place}，${listing.layout}，${listing.area}㎡），進真實戶型參觀：客廳、廚房、餐廳、${bedroomsOf(listing)}間睡房、浴室，全部豪華裝修`);
    const step = PLACE_ACTS.estate.findIndex((a) => a.step === "tourLiving");
    if (step >= 0) doThere("estate", step, true);
  };
  const buyHouse = (listing: Listing) => {
    setSelectedListing(listing.id);
    if (residence.owned.includes(listing.id)) { say(`${listing.name}已經是你們的房子啦`); return; }
    if (!spend(listing.price, `買房：${listing.name}`, "地產商", "小團小鼠")) return;
    setResidence((r) => ({ owned: [...r.owned, listing.id], current: listing.id }));
    const step = PLACE_ACTS.estate.findIndex((a) => a.step === "pay");
    if (step >= 0) doThere("estate", step, true);
    say(`簽約買房成功！${listing.development} ${listing.name}（${listing.type}，${listing.place}）是小團小鼠的房子啦，已經搬進去，錢包明細看得到這筆`);
  };
  const moveIn = (id: string) => {
    setResidence((r) => ({ ...r, current: id }));
    say(id === "home" ? "搬回小團 & 小鼠的小家啦" : `搬進${listingById(id)?.name ?? "新家"}啦，這裡就是你們的住所`);
    goHome();
  };
  /** Hospital: 小鼠's pregnancy journey — test, ultrasound (random gender
      revealed), check-ups as weeks pass and the belly grows, parenting
      class, delivery, then the baby (random personality) in the nursery. */
  const hospitalStep = (name: string) => {
    const step = PLACE_ACTS.hospital.findIndex((a) => a.step === name);
    if (step >= 0) doThere("hospital", step, true);
  };
  const [testWaiting, setTestWaiting] = useState(false);
  const hospitalSeq = useRef(0);
  const babySeq = useRef(0);
  /** 驗孕 is random every time: two lines and a happy hug, or one line,
      a little sadness and 小團 comforting 小鼠. Retry any time. */
  const pregnancyTest = () => {
    unlockAudio();
    if (testWaiting) { say("等一下，驗孕棒還在等結果……"); return; }
    if (pregnancy.stage === "pregnant") { say(`小鼠已經懷孕 ${pregnancy.weeks} 週啦，${bellyStageLabel(pregnancy.weeks)}，記得產檢`); return; }
    if (pregnancy.stage === "born") { say("寶寶已經出生啦，去嬰兒房看寶寶吧"); hospitalStep("nursery"); return; }
    const seq = ++hospitalSeq.current;
    setTestWaiting(true);
    hospitalStep("test");
    say("小鼠拿著驗孕棒等結果，小團握著她的手一起等……隨機結果，成功或沒成功都有可能");
    window.setTimeout(() => {
      setTestWaiting(false);
      if (hospitalSeq.current !== seq) return;
      const result = randomTestResult();
      if (result === "positive") {
        updatePregnancy((p) => ({
          ...p, stage: "pregnant", weeks: 6, gender: randomGender(), genderRevealed: false,
          personality: randomPersonality().id, checkups: 0, ultrasoundDone: false, classDone: false,
          bornAt: 0, testAttempts: p.testAttempts + 1, lastTest: "positive", lastTestAt: Date.now(),
          babyAgeMonths: 0, babyAgeAt: 0,
        }));
        hospitalStep("testHappy");
        bump({ mood: 18 });
        say(pickLine("test-happy", [
          "兩條線！小鼠懷孕啦！小團抱著小鼠又笑又哭，libie 要當姐姐啦",
          "驗孕棒兩條線，成功啦！兩個人開心抱抱，肚子慢慢會有變化",
          "兩條線！小鼠眼睛亮了，小團把她抱起來轉圈圈",
        ]));
        tuanSays(pickLine("test-happy-tuan", [
          "兩條線！老婆，我們有寶寶啦！",
          "懷孕了！我要當爸爸了，老婆你太棒了！",
          "真的嗎真的嗎，兩條線！抱抱，我們的寶寶來了！",
        ]));
        window.setTimeout(() => { if (hospitalSeq.current === seq) shuSays(pickLine("test-happy-shu", [
          "我懷孕啦！肚子裡有小寶寶了，好開心好開心。",
          "兩條線……我們等到了。寶寶，媽媽在這裡哦。",
          "太好了！小團，我們要一起迎接寶寶啦。",
        ])); }, 2600);
      } else {
        updatePregnancy((p) => ({
          ...p, stage: "none", weeks: 0,
          testAttempts: p.testAttempts + 1, lastTest: "negative", lastTestAt: Date.now(),
        }));
        hospitalStep("testSad");
        bump({ mood: -8 });
        say(pickLine("test-sad", [
          "一條線，這次沒懷上。小鼠有點傷心，小團抱著她安慰：沒關係，下次再試",
          "驗孕棒一條線，沒成功。小鼠低著頭，小團輕輕抱住她",
          "這次是一條線。小鼠眼圈紅了，小團握著她的手陪著她",
        ]));
        shuSays(pickLine("test-sad-shu", [
          "一條線……這次沒有寶寶，有一點傷心。",
          "沒懷上……我本來好期待的。",
          "又是 一條線。沒關係，我緩一緩就好。".replace(" ", ""),
        ]), "cry");
        window.setTimeout(() => { if (hospitalSeq.current === seq) tuanSays(pickLine("test-sad-tuan", [
          "沒關係老婆，我們慢慢來，寶寶會來的。我陪著你。",
          "別傷心，抱抱。下次再試，我一直都在。",
          "這次沒有，不代表下次沒有。今晚我做你愛吃的，好不好？",
        ]), "affection"); }, 2800);
      }
    }, 4500);
  };
  /** B超: the doctor is there, faces 小鼠小團 and reads the result aloud
      in Mandarin; the couple react. Wording varies every time. */
  const doUltrasound = () => {
    unlockAudio();
    if (pregnancy.stage !== "pregnant") { say("先驗孕，確認懷孕再做B超哦"); return; }
    const seq = ++hospitalSeq.current;
    hospitalStep("ultrasound");
    const weeks = Math.max(pregnancy.weeks, 12);
    const gender = genderLabel(pregnancy.gender);
    const firstReveal = !pregnancy.genderRevealed;
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      doctorSays(pickLine("us-intro", [
        "來，小鼠躺好，放鬆。我們看看寶寶，探頭有點涼，忍一下哦。",
        "小團站在旁邊牽著手就好。屏幕上這個小小的，就是你們的寶寶。",
        "開始檢查了，聽，這是寶寶的心跳，咚咚咚，很有力。",
      ]));
    }, 2200);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      updatePregnancy((p) => ({ ...p, weeks: Math.max(p.weeks, 12), ultrasoundDone: true, genderRevealed: true }));
      hospitalStep("ultrasoundResult");
      doctorSays(firstReveal ? pickLine("us-result", [
        `檢查結果很好，寶寶發育正常，心跳很有力。現在懷孕${weeks}週，恭喜你們，是${gender}。`,
        `寶寶很健康，小手小腳都長好了。懷孕${weeks}週，這一胎是${gender}，恭喜小團小鼠。`,
        `一切正常，羊水和胎盤都很好。${weeks}週了，告訴你們一個好消息，是${gender}。`,
      ]) : pickLine("us-again", [
        `複查結果很好，${gender}長大了一點，活動很有勁。懷孕${weeks}週，繼續保持。`,
        `寶寶一切正常，${gender}在肚子裡翻身呢。${weeks}週，記得按時產檢。`,
        `檢查完了，${gender}很健康。${weeks}週，肚子會慢慢變大，注意休息。`,
      ]), "happy");
      say(`醫生面對小鼠小團說B超結果：寶寶健康，懷孕 ${weeks} 週，是${gender}。兩個人開心得不得了`);
      bump({ mood: 14 });
      window.setTimeout(() => { if (hospitalSeq.current === seq) shuSays(pickLine("us-shu", [
        `是${gender}！寶寶，媽媽聽到你的心跳了。`,
        `太好了，寶寶健康就好。${gender}，我們等你哦。`,
        `心跳咚咚咚，好有力。寶寶要乖乖長大呀。`,
      ])); }, 4200);
      window.setTimeout(() => { if (hospitalSeq.current === seq) tuanSays(pickLine("us-tuan", [
        `醫生說是${gender}！老婆辛苦了，回家我給你燉湯。`,
        `寶寶健康太好了。我要開始準備嬰兒床和奶瓶了！`,
        `聽到心跳那一刻，我差點哭出來。我們的小寶寶呀。`,
      ])); }, 7600);
    }, 6500);
  };
  const doCheckup = () => {
    unlockAudio();
    if (pregnancy.stage !== "pregnant") { say("先驗孕，懷孕了再產檢哦"); return; }
    const seq = ++hospitalSeq.current;
    hospitalStep("checkup");
    const weeks = Math.min(38, pregnancy.weeks + 8);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      updatePregnancy((p) => ({ ...p, weeks, checkups: p.checkups + 1 }));
      say(`產檢完成：懷孕 ${weeks} 週，${bellyStageLabel(weeks)}。醫生說：${weekNote(weeks)}`);
      doctorSays(pickLine("checkup", [
        `懷孕${weeks}週，${weekNote(weeks)}。下次產檢記得帶產檢本。`,
        `這次產檢一切順利，已經${weeks}週了。${weekNote(weeks)}，有不舒服隨時來。`,
        `${weeks}週，寶寶和媽媽都很好。${weekNote(weeks)}，小團要多陪陪小鼠散步。`,
      ]));
    }, 4500);
  };
  /** 孕期課程: the teacher teaches aloud in Mandarin, facing the class;
      小鼠小團 listen, answer and practise. Content varies each lesson. */
  const doParentClass = () => {
    unlockAudio();
    if (pregnancy.stage === "none") { say("先驗孕，懷孕了再來上孕婦課哦"); return; }
    const seq = ++hospitalSeq.current;
    hospitalStep("class");
    const lessons: [string, string, string][] = [
      ["同學們好，今天我們學抱寶寶：托住頭和屁股，貼近胸口，寶寶最有安全感。",
       "餵完奶要輕輕拍嗝，豎抱靠在肩膀上，拍到打嗝為止。",
       "換尿布先擦乾淨再包好，動作輕一點。大家拿娃娃練習一下。"],
      ["歡迎小團小鼠，今天講餵奶：姿勢舒服最重要，媽媽背後墊個枕頭。",
       "寶寶哭不一定是餓，也可能是尿布濕了或者想被抱，先檢查再安撫。",
       "爸爸也要學會抱和拍嗝，媽媽休息的時候就靠爸爸啦。"],
      ["今天的課程是新生兒護理：洗澡水溫三十七度左右，先洗臉再洗身子。",
       "寶寶睡覺要仰睡，嬰兒床裡不要放枕頭和毛絨玩具，安全第一。",
       "半夜寶寶哭，抱起來安撫、餵奶、換尿布，慢慢就會重新睡著。"],
    ];
    const lesson = lessons[Math.floor(Math.random() * lessons.length)]!;
    window.setTimeout(() => { if (hospitalSeq.current === seq) teacherSays(lesson[0]); }, 2000);
    window.setTimeout(() => { if (hospitalSeq.current === seq) teacherSays(lesson[1]); }, 6500);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      teacherSays(lesson[2]);
      hospitalStep("classPractice");
      updatePregnancy((p) => ({ ...p, classDone: true }));
      say("老師面對學員講課，小鼠小團認真聽，拿娃娃練習抱寶寶、餵奶拍嗝、換尿布");
      bump({ mood: 8 });
    }, 11000);
    window.setTimeout(() => { if (hospitalSeq.current === seq) shuSays(pickLine("class-shu", [
      "老師，我學會托住頭了，這樣抱對嗎？",
      "拍嗝要輕輕的，我記住了。寶寶出生就這樣照顧。",
      "換尿布先擦乾淨，記住了。謝謝老師，講得真清楚。",
    ])); }, 14500);
    window.setTimeout(() => { if (hospitalSeq.current === seq) tuanSays(pickLine("class-tuan", [
      "我也來練習，抱娃娃的手勢老師幫我看看。",
      "半夜寶寶哭就交給我，我抱起來安撫，讓小鼠多睡一會兒。",
      "學到了學到了，爸爸也要能幹，餵奶換尿布我都行。",
    ])); }, 18000);
  };
  const doDelivery = () => {
    unlockAudio();
    if (pregnancy.stage === "born") { say("寶寶已經出生啦，去嬰兒房看寶寶"); hospitalStep("nursery"); return; }
    if (pregnancy.stage !== "pregnant") { say("先驗孕，一步步來哦"); return; }
    if (pregnancy.weeks < 36) { say(`寶寶才 ${pregnancy.weeks} 週，還沒足月，先產檢到 36 週再生產`); return; }
    const seq = ++hospitalSeq.current;
    hospitalStep("delivery");
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      if (money >= 300) spend(300, "醫院生產費", "醫院", "小團小鼠");
      const bornAt = Date.now();
      updatePregnancy((p) => ({ ...p, stage: "born", weeks: 40, genderRevealed: true, bornAt, babyAgeMonths: 0, babyAgeAt: bornAt }));
      const pers = personalityById(pregnancy.personality);
      say(`寶寶出生啦！是${genderLabel(pregnancy.gender)}，哭聲響亮。性格是「${pers.label}」：${pers.desc}。小鼠肚子慢慢恢復，小團握著她的手，兩個人都哭了`);
      playBabyCry(0.45);
      window.setTimeout(() => doctorSays(pickLine("delivery", [
        `恭喜，${genderLabel(pregnancy.gender)}出生啦，母子平安。寶寶哭聲響亮，很健康。`,
        `生出來了，是${genderLabel(pregnancy.gender)}！媽媽辛苦了，寶寶一切正常。`,
        `恭喜小團小鼠，${genderLabel(pregnancy.gender)}平安出生，先抱給媽媽看看。`,
      ]), "happy"), 1200);
      savePhoto("shu", "couple", `寶寶出生：${genderLabel(pregnancy.gender)}`, "醫院產房");
      /* 住院一晚: mother and baby stay in the postnatal ward, 小團
         keeps her company, the nurse does rounds and brings meals;
         tomorrow they hold the baby and go home. */
      window.setTimeout(() => { if (hospitalSeq.current === seq) stayWardNight(); }, 8000);
    }, 9000);
  };
  /** 住院一晚: the postnatal ward — 小鼠 rests in the ward bed, the
      baby sleeps in the crib beside her, 小團 keeps her company and
      sleeps on the companion sofa-bed, the nurse does rounds. */
  const stayWardNight = () => {
    unlockAudio();
    if (pregnancy.stage !== "born") { say("寶寶還沒出生，先去醫院一步步來哦"); return; }
    const seq = ++hospitalSeq.current;
    hospitalStep("ward");
    say(pickLine("ward", [
      "生產後住院一晚：小鼠躺在病房病床上休息，寶寶在旁邊嬰兒床睡覺，小團陪床握著她的手",
      "轉到產後病房啦，母嬰同室。小鼠好好休息，寶寶萌萌的臉睡得香香的，小團在旁邊陪著",
      "住院一晚觀察：小鼠睡病床，寶寶睡嬰兒床，小團陪床，護士定時查房送月子餐",
    ]));
    window.setTimeout(() => { if (hospitalSeq.current === seq) nurseSays(pickLine("ward-nurse", [
      "小鼠，我來查房啦。傷口恢復得很好，寶寶吃奶也正常。這是月子餐，趁熱吃。",
      "量一下體溫……正常。寶寶睡得很香，你們也休息，夜裡有事按鈴叫我。",
      "母子平安，今晚好好睡。明天醫生檢查完，就可以抱寶寶回家啦。",
    ])); }, 3500);
    window.setTimeout(() => { if (hospitalSeq.current === seq) shuSays(pickLine("ward-shu", [
      "寶寶就在旁邊睡著，小臉粉粉的，我看著就安心。",
      "小團，謝謝你陪我。寶寶的小手小腳好可愛。",
      "有點累，但好幸福。明天我們就抱寶寶回家啦。",
    ]), "affection"); }, 8000);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      hospitalStep("wardNight");
      say("夜裡病房安安靜靜：小鼠和寶寶睡了，小團在陪床沙發上睡。半夜寶寶哼哼，小團起來看看，拍拍哄哄又睡著了");
      playBabyCoo(0.35);
    }, 14000);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      say("第二天早上啦，醫生檢查完說母子平安，可以出院。點「抱寶寶出院回家」，小鼠抱著寶寶回家");
      nurseSays(pickLine("ward-morning", [
        "早上好，檢查都正常，可以出院啦。回家好好坐月子，記得回來複查。",
        "小鼠恢復得很好，寶寶也健康。出院手續辦好了，抱寶寶回家吧。",
      ]));
    }, 21000);
  };
  /** 第二天抱寶寶回家: 小鼠 holds the baby properly, 小團 carries the
      bags, libie waits at the door, and they can hire a 月嫂. */
  const dischargeHome = () => {
    unlockAudio();
    if (pregnancy.stage !== "born") { say("寶寶還沒出生，先去醫院一步步來哦"); return; }
    const seq = ++hospitalSeq.current;
    hospitalStep("discharge");
    try { localStorage.setItem("home-held-baby", "1"); } catch { /* ignore */ }
    say(pickLine("discharge", [
      "出院啦：小鼠抱著寶寶，托住頭和屁股貼近胸口，寶寶萌萌的臉靠著媽媽；小團提著待產包，兩個人抱寶寶回家",
      "第二天抱寶寶回家：小鼠抱姿正確，寶寶在懷裡揮揮小手；小團在旁邊護著，慢慢走回家",
    ]));
    shuSays(pickLine("discharge-shu", [
      "寶寶，我們回家啦。libie 姐姐在家等你哦。",
      "抱著你好安心，媽媽帶你回家，爸爸提東西。",
    ]), "affection");
    window.setTimeout(() => { if (hospitalSeq.current === seq) tuanSays(pickLine("discharge-tuan", [
      "慢點走老婆，我護著你們。回家我給你燉湯。",
      "寶寶到家啦，我們一家四口，libie 也在。",
    ])); }, 4000);
    window.setTimeout(() => {
      if (hospitalSeq.current !== seq) return;
      goHome();
      say("抱寶寶到家啦！libie 在門口迎接，聞聞寶寶。坐月子可以招月嫂幫忙：在出門面板醫院區或狀態裡點月嫂面試，選人錄用");
      savePhoto("shu", "couple", "抱小小团出院回家", "家門口");
      // then she carries the baby to the crib and puts her down gently
      const hour = localNow().hour;
      const cribSpot = hour >= 7 && hour < 22 ? "crib.shu" as const : "cribNight.shu" as const;
      window.setTimeout(() => {
        if (hospitalSeq.current !== seq) return;
        setOwn((all) => ({ ...all, shu: { label: "抱小小团回嬰兒床", scene: { spot: cribSpot, pose: "stand" as const, action: "holdBaby" as const }, seconds: 20 } }));
      }, 9000);
      window.setTimeout(() => {
        if (hospitalSeq.current !== seq) return;
        try { localStorage.removeItem("home-held-baby"); } catch { /* ignore */ }
        setOwn((all) => ({ ...all, shu: { label: "放小小团進嬰兒床", scene: { spot: cribSpot, pose: "stand" as const, action: "putDown" as const }, seconds: 6 } }));
      }, 15000);
    }, 7500);
  };
  /* ---- 招月嫂: interview candidates at home, hire, pay, let go ---- */
  const yuesaoSays = (c: YuesaoCandidate, text: string) =>
    showSpeech(c.name, text, 1.02 + (c.seed % 5) * 0.05, "#7a5a3a", "calm", 0.95);
  const startInterview = (c: YuesaoCandidate) => {
    unlockAudio();
    setYuesao((y) => ({ ...y, interviewId: c.id }));
    if (out) goHome();
    say(interviewIntro(c));
    window.setTimeout(() => yuesaoSays(c, pickLine(`ys-hello-${c.id}`, [
      `小團小鼠你們好，我是${c.name}，做月嫂${c.years}年了，帶過${c.babies}個寶寶。`,
      `你們好，我是${c.name}。${c.resume}`,
    ])), 2500);
  };
  const askYuesao = (c: YuesaoCandidate, qi: number) => {
    unlockAudio();
    setYuesaoAsked((m) => ({ ...m, [c.id]: [...new Set([...(m[c.id] ?? []), qi])] }));
    if (qi % 2 === 0) shuSays(YUESAO_QUESTIONS[qi]!); else tuanSays(YUESAO_QUESTIONS[qi]!);
    window.setTimeout(() => yuesaoSays(c, c.answers[qi]!), 3200);
  };
  const hireYuesao = (c: YuesaoCandidate) => {
    unlockAudio();
    if (!spend(c.wage, `月嫂${c.name}工資（第一天）`, "家裡", "小團小鼠")) return;
    setYuesao({ hiredId: c.id, interviewId: "", hiredAt: Date.now(), lastPaidDay: localNow().dateKey });
    say(`${c.name}錄用啦！她來家裡照顧小鼠和寶寶：做月子餐、抱寶寶哄睡、換尿布、洗澡，工資 $${c.wage}/天從錢包扣。${c.personality}，小鼠好好坐月子`);
    yuesaoSays(c, pickLine(`ys-hired-${c.id}`, [
      "謝謝你們信任我，我一定把小鼠和寶寶照顧好。先給小鼠燉碗湯去。",
      "放心交給我吧，寶寶我來抱，小鼠好好休息坐月子。",
    ]));
    bump({ mood: 12, energy: 6 });
  };
  const fireYuesao = () => {
    const c = yuesaoById(yuesao.hiredId);
    setYuesao((y) => ({ ...y, hiredId: "", interviewId: "" }));
    if (c) {
      say(`${c.name}的月嫂工作結束啦，謝謝她的照顧。可以再面試其他月嫂換人`);
      yuesaoSays(c, "寶寶長得很好，小鼠也恢復了。我走啦，你們一家好好過日子。");
    }
  };
  const endInterview = () => {
    const c = yuesaoById(yuesao.interviewId);
    setYuesao((y) => ({ ...y, interviewId: "" }));
    if (c) say(`${c.name}面試結束先回去啦，想好了再錄用，或者看看其他候選人`);
  };
  /* The hired 月嫂's daily wage comes out of the wallet each new day,
     and she talks while she works (lines rotate, never twice running). */
  useEffect(() => {
    const c = yuesaoById(yuesao.hiredId);
    if (!c) return;
    const today = localNow().dateKey;
    if (yuesao.lastPaidDay && yuesao.lastPaidDay !== today) {
      if (spend(c.wage, `月嫂${c.name}工資（今天）`, "家裡", "小團小鼠"))
        setYuesao((y) => ({ ...y, lastPaidDay: today }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yuesao.hiredId]);
  /* ---- 二樓出租: list, interview, sign, rent every two weeks ---- */
  const tenantSays = (c: TenantCandidate, text: string) =>
    showSpeech(c.name, text, c.build === "shu" ? 1.18 : 0.88, "#41603b", "calm", 0.98);
  const setRoom = (idx: number, patch: Partial<RentalState["rooms"][number]>) =>
    setRental((r) => ({ ...r, rooms: r.rooms.map((room, i) => (i === idx ? { ...room, ...patch } : room)) }));
  const listRoom = (idx: number) => {
    unlockAudio();
    const room = RENTAL_ROOMS[idx]!;
    setRental((r) => ({
      ...r,
      rooms: r.rooms.map((x, i) => (i === idx
        ? { ...x, status: "listed" as const, tenantId: "", listSeed: x.listSeed + 1 } : x)),
    }));
    say(`二樓${room.name}發布出租啦：${room.detail}。租金 $${room.rent}/兩星期，押金 $${room.rent}。外樓梯獨立出入口，家具齊全，申請人馬上就來`);
  };
  const unlistRoom = (idx: number) => {
    setRoom(idx, { status: "empty" });
    if (rental.interviewRoom === idx) setRental((r) => ({ ...r, interviewRoom: -1, interviewId: "" }));
    say(`二樓${RENTAL_ROOMS[idx]!.name}先不租了，空著隨時可以再發布`);
  };
  const startTenantInterview = (idx: number, c: TenantCandidate) => {
    unlockAudio();
    setRental((r) => ({ ...r, interviewRoom: idx, interviewId: c.id }));
    if (out) goHome();
    const room = RENTAL_ROOMS[idx]!;
    say(`${c.name}來家裡面試二樓${room.name}啦：${c.age} 歲，${c.job}，週收入 $${c.income}，${c.personality}。${c.habits}。小團小鼠坐在客廳提問，聽完再決定簽不簽`);
    window.setTimeout(() => tenantSays(c, `小團小鼠你們好，我是${c.name}，做${c.job}。二樓${room.name}我很喜歡，外樓梯獨立出入口太方便了。`), 2600);
  };
  const askTenant = (c: TenantCandidate, qi: number) => {
    unlockAudio();
    setTenantAsked((m) => ({ ...m, [c.id]: [...new Set([...(m[c.id] ?? []), qi])] }));
    if (qi % 2 === 0) shuSays(TENANT_QUESTIONS[qi]!); else tuanSays(TENANT_QUESTIONS[qi]!);
    window.setTimeout(() => tenantSays(c, c.answers[qi]!), 3200);
  };
  const endTenantInterview = () => {
    const c = tenantById(rental.interviewId);
    setRental((r) => ({ ...r, interviewRoom: -1, interviewId: "" }));
    if (c) say(`${c.name}面試結束先回去啦，想好了再簽約，或者看看其他申請人`);
  };
  const signLease = (idx: number, c: TenantCandidate) => {
    unlockAudio();
    const room = RENTAL_ROOMS[idx]!;
    const now = Date.now();
    const total = room.rent * 2; // first two weeks + bond
    const before = moneyRef.current;
    const balance = Math.round((before + total) * 10) / 10;
    moneyRef.current = balance;
    setMoney(balance);
    recordLedger(room.rent, `二樓${room.name}租金（首兩星期，租客${c.name}）`, "二樓出租層", "小團小鼠", Math.round((before + room.rent) * 10) / 10);
    recordLedger(room.rent, `二樓${room.name}押金（租客${c.name}，退租退還）`, "二樓出租層", "小團小鼠", balance);
    setRental((r) => ({
      interviewRoom: -1, interviewId: "",
      rooms: r.rooms.map((x, i) => (i === idx
        ? { ...x, status: "occupied" as const, tenantId: c.id, signedAt: now, nextRentAt: now + RENT_PERIOD_MS } : x)),
    }));
    say(`簽約啦！${c.name}搬進二樓${room.name}：首兩星期租金 $${room.rent} 加押金 $${room.rent} 進錢包，餘額 ${moneyText(balance)}。下次收租 ${rentDateText(now + RENT_PERIOD_MS)}，每兩星期一次。${c.name}從外樓梯上樓，開始二樓生活啦`);
    window.setTimeout(() => tenantSays(c, pickLine(`tenant-in-${c.id}`, [
      "謝謝小團小鼠！房間家具齊全，我今晚就搬進來，租金每兩星期準時轉。",
      "簽好啦！外樓梯進出好方便，我會把共用廚房浴室收拾乾淨的。",
    ])), 2800);
    bump({ mood: 10 });
  };
  const collectRent = (idx: number, auto = false): boolean => {
    const state = rentalRef.current.rooms[idx];
    const room = RENTAL_ROOMS[idx]!;
    const c = tenantById(state?.tenantId);
    if (!state || state.status !== "occupied" || !c) return false;
    if (Date.now() < state.nextRentAt) {
      if (!auto) say(`二樓${room.name}下次收租是 ${rentDateText(state.nextRentAt)}，每兩星期一次，還沒到哦`);
      return false;
    }
    let periods = 0;
    let next = state.nextRentAt;
    while (next <= Date.now() && periods < 6) { next += RENT_PERIOD_MS; periods += 1; }
    const amount = room.rent * periods;
    const balance = Math.round((moneyRef.current + amount) * 10) / 10;
    moneyRef.current = balance; // several rooms due in one sweep accumulate
    setMoney(balance);
    recordLedger(amount, `二樓${room.name}租金（租客${c.name}，${periods} 期）`, "二樓出租層", "小團小鼠", balance);
    setRoom(idx, { nextRentAt: next });
    say(`收租啦：二樓${room.name}租客${c.name}交了 $${amount}（${periods} 期，每兩星期一期），進錢包餘額 ${moneyText(balance)}。下次收租 ${rentDateText(next)}`);
    window.setTimeout(() => tenantSays(c, pickLine(`tenant-rent-${c.id}`, c.lines)), 2400);
    return true;
  };
  const endLease = (idx: number) => {
    unlockAudio();
    const room = RENTAL_ROOMS[idx]!;
    const c = tenantById(rental.rooms[idx]?.tenantId);
    if (!c) return;
    const balance = Math.round((moneyRef.current - room.rent) * 10) / 10;
    moneyRef.current = balance;
    setMoney(balance);
    recordLedger(-room.rent, `二樓${room.name}退租退押金（租客${c.name}）`, "二樓出租層", "小團小鼠", balance);
    setRoom(idx, { status: "empty", tenantId: "", signedAt: 0, nextRentAt: 0 });
    say(`${c.name}退租啦，押金 $${room.rent} 退還，錢包餘額 ${moneyText(balance)}。二樓${room.name}空出來了，收拾乾淨隨時可以再發布出租`);
    window.setTimeout(() => tenantSays(c, "謝謝小團小鼠這段時間的照顧，二樓住得很舒服。我搬走啦，房間收拾乾淨了。"), 2400);
  };
  /* Rent lands by itself every two weeks: checked on open and while
     the home is open, each payment into the wallet with a ledger line. */
  useEffect(() => {
    const check = () => {
      rentalRef.current.rooms.forEach((room, idx) => {
        if (room.status === "occupied" && Date.now() >= room.nextRentAt) collectRent(idx, true);
      });
    };
    const first = window.setTimeout(check, 3500);
    const timer = window.setInterval(check, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Care for the baby: how they care changes with age, and each care
      session the baby grows a month (real days grow the baby too).
      小鼠小團 themselves never change or grow older. */
  /* 小小团的戀愛：小鼠 參與選擇，女生按自己的意願答應或拒絕。 */
  const romanceGirl = girlById(romance.girlId);
  const girlSays = (g: { name: string }, text: string) =>
    showSpeech(g.name, text, 1.45, "#b04468", "affection");
  const meetGirl = (id: string) => {
    const g = girlById(id); if (!g) return;
    updateRomance((r) => ({ ...r, girlId: id, affection: 15, stage: "knowing", dates: 0 }));
    say(`小小团認識了${g.name}（${g.age} 歲，${g.job}）：${g.personality}。慢慢相處，尊重她的意願。`);
    window.setTimeout(() => girlSays(g, g.hello), 1200);
  };
  const romanceBump = (delta: number, text: string, reply?: string) => {
    const g = romanceGirl; if (!g) return;
    updateRomance((r) => ({ ...r, affection: Math.max(0, Math.min(100, r.affection + delta)) }));
    say(text);
    if (reply) window.setTimeout(() => girlSays(g, reply), 1400);
  };
  const romanceDate = (spot: string, label: string) => {
    const g = romanceGirl; if (!g) return;
    const hit = g.dateSpot === spot;
    updateRomance((r) => ({ ...r, dates: r.dates + 1, affection: Math.min(100, r.affection + (hit ? 14 : 7)) }));
    setPanel(null); goOut(spot as never);
    say(`小小团和${g.name}去${label}約會${hit ? "，正是她喜歡的地方，她很開心" : "，聊得很愉快"}。`);
    window.setTimeout(() => girlSays(g, hit ? "這裡是我最喜歡的地方，謝謝你記得。" : "今天很開心，謝謝你陪我。"), 2600);
  };
  const romanceGift = (giftId: string) => {
    const g = romanceGirl; const gift = GIFTS.find((x) => x.id === giftId);
    if (!g || !gift) return;
    if (money < gift.cost) { say(`錢包不夠買${gift.name}（$${gift.cost}），先賺點錢吧`); return; }
    const hit = g.likes.includes(giftId);
    setMoney((m) => { const v = m - gift.cost; moneyRef.current = v; return v; });
    recordLedger(-gift.cost, `小小团送${g.name}${gift.name}`, "戀愛", "小小团", moneyRef.current);
    romanceBump(hit ? 15 : 5, `小小团送${g.name}${gift.name}${hit ? "，正中她的喜好" : "，她禮貌地收下了"}`,
      hit ? "哇，你怎麼知道我喜歡這個！謝謝你。" : "謝謝你的心意。");
  };
  const romanceTalk = (style: string, line: string) => {
    const g = romanceGirl; if (!g) return;
    const hit = g.talkStyle === style;
    romanceBump(hit ? 12 : 5, `小小团對${g.name}說：「${line}」`,
      hit ? "和你聊天總是很舒服。" : "嗯嗯，我在聽。");
  };
  const meetParents = () => {
    const g = romanceGirl; if (!g) return;
    romanceBump(10, `小小团帶${g.name}回家見小鼠小团，媽媽做了一桌菜，爸爸聊得很開心。`);
    window.setTimeout(() => girlSays(g, "叔叔阿姨好，你們家好溫暖，libie 也好可愛。"), 1500);
    window.setTimeout(() => showSpeech("小鼠", "這孩子真懂事，小小团你要好好對人家。", 1.35, "#b04468", "affection"), 5600);
  };
  const confess = () => {
    const g = romanceGirl; if (!g) return;
    if (romance.affection >= 60) {
      updateRomance((r) => ({ ...r, stage: "dating" }));
      say(`小小团向${g.name}表白，她答應了！兩人正式戀愛，繼續約會互動吧。`);
      window.setTimeout(() => girlSays(g, g.acceptLine), 1300);
    } else {
      updateRomance((r) => ({ ...r, stage: "none", girlId: "", affection: 0, dates: 0,
        rejectedIds: [...r.rejectedIds, g.id] }));
      say(`${g.name}禮貌地拒絕了小小团。小小团有點傷心，回家找爸爸媽媽。感情不能強迫，可以再認識別人。`);
      window.setTimeout(() => girlSays(g, g.rejectLine), 1300);
      window.setTimeout(() => showSpeech("小鼠", "沒關係，媽媽抱抱。喜歡一個人要尊重她，你做得很好。", 1.35, "#b04468", "affection"), 5600);
      window.setTimeout(() => showSpeech("小團", "爸爸陪你散散步，下一個會更好。", 0.95, "#41603b", "calm"), 9600);
    }
  };
  const propose = () => {
    const g = romanceGirl; if (!g) return;
    if (romance.affection >= 85 && romance.dates >= 3) {
      updateRomance((r) => ({ ...r, stage: "married" }));
      say(`小小团向${g.name}求婚，她答應啦！全家去公園舉行婚禮，兩人結婚成家，住在二樓，常常回家吃飯。`);
      window.setTimeout(() => { setPanel(null); goOut("play"); }, 2400);
      window.setTimeout(() => girlSays(g, "我願意！以後我們一起把日子過好。"), 1300);
      window.setTimeout(() => showSpeech("小鼠", "小小团成家了，媽媽又開心又捨不得。", 1.35, "#b04468", "affection"), 5600);
    } else {
      updateRomance((r) => ({ ...r, affection: Math.max(0, r.affection - 5) }));
      say(`${g.name}還沒準備好，溫柔地說再等等。小小团尊重她，繼續好好相處。`);
      window.setTimeout(() => girlSays(g, "謝謝你，我想再相處一段時間，確定了再答應你，好嗎？"), 1300);
    }
  };
  const welcomeGrandchild = () => {
    if (romance.stage !== "married" || romance.grandchildBornAt > 0) return;
    if (!romance.grandchildDueAt) {
      updateRomance((r) => ({ ...r, grandchildDueAt: Date.now() }));
      say(`好消息：${romanceGirl?.name ?? "伴侶"}懷孕啦！小小团陪她產檢，小鼠小团準備做爺爺奶奶，買好嬰兒用品。`);
      window.setTimeout(() => girlSays(romanceGirl ?? { name: "伴侶" }, "寶寶在肚子裡動了一下，好期待見到他。"), 1500);
      return;
    }
    updateRomance((r) => ({ ...r, grandchildBornAt: Date.now() }));
    say(`小小团和${romanceGirl?.name ?? "伴侶"}的孩子出生啦，叫${romance.grandchildName}！小鼠小团做爺爺奶奶了，抱著孫輩笑得合不攏嘴。孫輩也會按 1 小時長 1 個月長大。`);
    window.setTimeout(() => showSpeech("小鼠", "奶奶抱抱，乖乖的，和小小团小時候一模一樣。", 1.35, "#b04468", "affection"), 1500);
    window.setTimeout(() => showSpeech("小團", "爺爺在這裡，以後爺爺陪你玩。", 0.95, "#41603b", "happy"), 5600);
  };
  const holdGrandchild = () => {
    try { localStorage.setItem("home-hold-grandchild", String(Date.now() + 25_000)); } catch { /* ignore */ }
    const gm = grandchildMonths(romance);
    say(`爺爺奶奶抱著${romance.grandchildName}（${babyAgeLabel(gm)}），餵奶、拍嗝、講故事，幫小小团小兩口照顧孩子。`);
    window.setTimeout(() => showSpeech("小鼠", "孫輩在懷裡睡得香香的，奶奶最幸福了。", 1.35, "#b04468", "affection"), 1400);
  };
  const careBaby = () => {
    unlockAudio();
    if (pregnancy.stage !== "born") { say("寶寶還沒出生，先去醫院一步步來哦"); return; }
    const months = babyAgeNow(pregnancy);
    const stage = babyStage(months);
    const next = Math.min(BABY_MAX_MONTHS, months + 1);
    const nextStage = babyStage(next);
    const owned = babyItems.ids.map((id) => babyItemById(id)).filter(Boolean);
    const helper = months < 6
      ? owned.find((i) => i!.id.includes("bottle") || i!.id.includes("formula"))
      : owned.find((i) => i!.id.includes("toy") || i!.id.includes("blanket") || i!.id.includes("stroller"));
    updatePregnancy((p) => ({ ...p, babyAgeMonths: next, babyAgeAt: Date.now() }));
    bump({ mood: 10, energy: -4 });
    say(`${stage.care}${helper ? `，用上母嬰店買的${helper!.name}` : ""}。寶寶現在${babyAgeLabel(next)}，${nextStage.label}：${nextStage.line}${nextStage.label !== stage.label ? "，長大啦，進入新階段！" : ""}`);
    if (next < 12) { playBabyCoo(0.45); }
    else showSpeech("寶寶", pickLine("baby-talk", next < 24
      ? ["媽媽！爸爸！抱抱！", "咿呀，球球，玩！", "奶奶，喝奶奶！"]
      : ["媽媽爸爸，我們一起玩積木好不好？", "我會自己走路啦，看我看我！", "libie 姐姐，陪我玩嘛。"]),
      1.8, "#b34f68", "happy", 1.05);
    window.setTimeout(() => shuSays(pickLine("care-shu", [
      `寶寶${babyAgeLabel(next)}啦，${nextStage.care}，慢慢長大哦。`,
      `看，寶寶${nextStage.label}了。媽媽陪你，爸爸也陪你。`,
      `照顧寶寶真幸福，${nextStage.line}。`,
    ]), "affection"), 2400);
  };
  /* 半夜寶寶哭: soft crying (not shrill), 小鼠 or 小團 wakes, goes to the
     crib, holds / feeds / changes the baby until they settle, then back
     to bed. Older babies cry at night less and less. */
  const nightCryRef = useRef<{ running: boolean; nextAt: number; turn: Who; care: number }>(
    { running: false, nextAt: 0, turn: "shu", care: 0 });
  useEffect(() => {
    const tick = () => {
      const st = nightCryRef.current;
      if (st.running || pregnancyRef.current.stage !== "born") return;
      const hour = localNow().hour;
      if (!(hour >= 23 || hour < 7)) return;
      if (doing?.kind === "outing") return;
      const months = babyAgeNow(pregnancyRef.current);
      if (months >= 24) return; // toddlers sleep through
      const now = Date.now();
      if (!st.nextAt) { st.nextAt = now + (months < 3 ? 20000 : months < 12 ? 45000 : 90000); return; }
      if (now < st.nextAt) return;
      // chance per check falls with age: newborns often, 1-year-olds rarely
      const chance = months < 3 ? 0.85 : months < 6 ? 0.6 : months < 12 ? 0.35 : 0.15;
      if (Math.random() > chance) { st.nextAt = now + 60000; return; }
      st.running = true;
      const who = st.turn;
      st.turn = who === "shu" ? "tuan" : "shu";
      const careKind = ["抱起安撫", "餵奶", "換尿布"][st.care % 3]!;
      st.care += 1;
      const itemName = careKind === "餵奶"
        ? babyItems.ids.map((id) => babyItemById(id)).find((i) => i?.id.includes("bottle") || i?.id.includes("formula"))?.name
        : careKind === "換尿布"
          ? babyItems.ids.map((id) => babyItemById(id)).find((i) => i?.id.includes("diaper") || i?.id.includes("wipes"))?.name
          : babyItems.ids.map((id) => babyItemById(id)).find((i) => i?.id.includes("blanket") || i?.id.includes("teddy"))?.name;
      playBabyCry(0.5);
      say(`半夜寶寶哭了，嗚哇嗚哇。${NAME[who]}被吵醒，揉揉眼睛起床去嬰兒床邊`);
      window.setTimeout(() => {
        setOwn((all) => ({
          ...all,
          [who]: { label: `半夜${careKind}`, scene: { spot: `bedside.${who}` as const, pose: "stand" as const, action: "carry" as const }, seconds: 14 },
        }));
        if (who === "shu") shuSays(pickLine("night-shu", [
          "寶寶不哭不哭，媽媽來了，抱抱哦。",
          "乖，媽媽在這裡。是不是餓了，慢慢喝奶。",
          "哦哦，不哭了，換好尿布就舒服啦。",
        ]), "affection");
        else tuanSays(pickLine("night-tuan", [
          "寶寶乖，爸爸來了。抱起來搖一搖，不哭了哦。",
          "來，爸爸餵奶，慢慢喝，喝完就睡覺覺。",
          "尿布換好了，屁屁乾爽。寶寶最乖了，睡吧。",
        ]), "affection");
        say(`${NAME[who]}在嬰兒床邊${careKind}${itemName ? `，用上母嬰店買的${itemName}` : ""}，輕輕拍著寶寶`);
      }, 2600);
      window.setTimeout(() => playBabyCry(0.32, true), 6500);
      window.setTimeout(() => {
        playBabyCoo(0.45);
        say(`寶寶慢慢不哭了，咿呀兩聲，重新睡著。${NAME[who]}輕手輕腳回床，兩人繼續睡覺`);
        setOwn((all) => ({ ...all, [who]: undefined }));
        bump({ energy: -3, mood: 4 });
        st.running = false;
        const gap = months < 3 ? 150000 : months < 6 ? 240000 : months < 12 ? 420000 : 720000;
        st.nextAt = Date.now() + gap + Math.random() * 60000;
      }, 12500);
    };
    const t = window.setInterval(tick, 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doing?.kind, babyItems.ids]);
  /* 孕期症狀, true to life but gentle: morning sickness in the first
     three months （捂嘴跑廁所、小團拍背遞水）, sleepier and hungrier the
     whole pregnancy （打哈欠午睡、加餐）, easing by stage and gone after
     the birth. Only at home, only while awake, never exaggerated. */
  const symptomRef = useRef<{ running: boolean; sickAt: number; sleepyAt: number; hungryAt: number }>(
    { running: false, sickAt: 0, sleepyAt: 0, hungryAt: 0 });
  useEffect(() => {
    const tick = () => {
      const st = symptomRef.current;
      const preg = pregnancyRef.current;
      if (st.running || preg.stage !== "pregnant") return;
      if (doing?.kind === "outing") return;
      const hour = localNow().hour;
      if (hour < 7 || hour >= 23) return;
      const now = Date.now(), weeks = preg.weeks;
      if (!st.sickAt) {
        st.sickAt = now + 60000 + Math.random() * 60000;
        st.sleepyAt = now + 90000 + Math.random() * 90000;
        st.hungryAt = now + 120000 + Math.random() * 120000;
        return;
      }
      const clearBoth = () => setOwn((all) => ({ ...all, shu: undefined, tuan: undefined }));
      /* ---- 孕吐: first trimester only, easing towards week 12 ---- */
      if (weeks < 12 && now >= st.sickAt) {
        st.sickAt = now + 240000 + Math.random() * 180000;
        if (Math.random() > (weeks < 10 ? 0.85 : 0.45)) return;
        st.running = true;
        shuSays(pickLine("sick-shu", [
          "唔……胃裡翻翻的，我想吐……",
          "等一下，我有點噁心，捂著嘴去廁所……",
          "聞到味道就想吐，寶寶你乖一點嘛……",
        ]), "cry");
        say("小鼠臉色不舒服，捂著嘴小跑去廁所，小團趕緊跟在後面");
        setOwn((all) => ({
          ...all,
          shu: { label: "孕吐", scene: { spot: "flush.shu" as const, pose: "crouch" as const, action: "tissue" as const }, seconds: 16 },
          tuan: { label: "陪著拍背", scene: { spot: "flush.tuan" as const, pose: "stand" as const, action: "talk" as const }, seconds: 16 },
        }));
        window.setTimeout(() => {
          playMorningSickness(0.5);
          say("小鼠扶著馬桶吐了一陣，小團在旁邊輕輕拍她的背");
          tuanSays(pickLine("sick-tuan", [
            "慢慢來，我拍拍背。吐完漱漱口，我給你倒溫水。",
            "我在這裡，扶著你。頭三個月辛苦你了，寶寶也在努力長大。",
            "不急，喘口氣。水在這裡，小口小口喝。",
          ]), "affection");
        }, 4200);
        window.setTimeout(() => {
          setOwn((all) => ({
            ...all,
            shu: { label: "漱口喝水", scene: { spot: "vanity.shu" as const, pose: "stand" as const, action: "drink" as const }, seconds: 10 },
          }));
          shuSays(pickLine("sick-better", [
            "好一點了……喝口溫水，胃裡舒服多了。",
            "吐完輕鬆些。謝謝你陪我，拍背很有用。",
            "嗯，緩過來了。想吃一點清淡的蘇打餅乾。",
          ]), "affection");
          say("小鼠漱口喝了溫水，臉色慢慢恢復，小團扶她回來休息");
        }, 9500);
        window.setTimeout(() => { clearBoth(); bump({ energy: -3, mood: 2 }); st.running = false; }, 15000);
        return;
      }
      /* ---- 容易困: the whole pregnancy, strongest early and late ---- */
      if (now >= st.sleepyAt) {
        const strong = weeks < 12 || weeks >= 28;
        st.sleepyAt = now + (strong ? 180000 : 300000) + Math.random() * 120000;
        if (Math.random() > (strong ? 0.85 : 0.6)) return;
        st.running = true;
        playYawn(0.45);
        const napTime = (hour >= 13 && hour < 16) || hour >= 21;
        shuSays(pickLine("sleepy-shu", napTime ? [
          "哈啊……好睏，眼睛都睜不開了，我想睡一會兒。",
          "懷孕以後好容易困，沙發借我躺一下下。",
          "睏意來了，寶寶說媽媽要休息啦。",
        ] : [
          "哈啊……又打哈欠了，懷孕真的好容易困。",
          "眼皮好重，昨晚明明睡夠了還是睏。",
          "我先靠一下，緩一緩再繼續。",
        ]), "affection");
        if (napTime) {
          say(hour >= 21 ? "小鼠困得直打哈欠，今晚早點睡，小團陪她在沙發上先眯一會兒" : "小鼠睏了，去沙發午睡一會兒，小團輕輕給她蓋毯子");
          setOwn((all) => ({
            ...all,
            shu: { label: "孕期午睡", scene: { spot: "sofa.shu" as const, pose: "lounge" as const, action: null }, seconds: 26 },
            tuan: { label: "陪著休息", scene: { spot: "sofa.tuan" as const, pose: "lounge" as const, action: "talk" as const }, seconds: 26 },
          }));
          window.setTimeout(() => {
            tuanSays(pickLine("sleepy-tuan", [
              "睡吧，我在旁邊守著，醒了叫我。",
              "毯子蓋好，慢慢睡，不用趕時間。",
              "寶寶和媽媽一起休息，我去倒杯水放旁邊。",
            ]), "affection");
          }, 5000);
          window.setTimeout(() => { clearBoth(); bump({ energy: 8, mood: 3 }); st.running = false; }, 26000);
        } else {
          tuanSays(pickLine("sleepy-tuan2", [
            "困了就靠著我休息一下，別硬撐。",
            "要不要去沙發躺一會兒？我陪你。",
            "懷孕容易困很正常，累了就睡，家裡有我。",
          ]), "affection");
          say("小鼠打了個大哈欠，靠著小團休息了一會兒");
          window.setTimeout(() => { bump({ energy: 2 }); st.running = false; }, 6000);
        }
        return;
      }
      /* ---- 容易餓: snacks between meals, 小團 prepares them ---- */
      if (now >= st.hungryAt) {
        const strong = weeks >= 12;
        st.hungryAt = now + (strong ? 240000 : 360000) + Math.random() * 120000;
        if (Math.random() > (strong ? 0.85 : 0.55)) return;
        st.running = true;
        const food = pickLine("hungry-food", weeks < 12
          ? ["蘇打餅乾", "熱牛奶", "一小碗白粥", "蘋果片"]
          : weeks < 28
            ? ["小餛飩", "紅棗湯", "全麥三明治", "酸奶加堅果", "蒸蛋羹"]
            : ["小碗麵條", "紅豆湯", "牛奶加燕麥", "水果拼盤", "小籠包"]);
        shuSays(pickLine("hungry-shu", [
          `肚子咕咕叫了，我想吃${food}……`,
          `又餓了，寶寶長得快。想吃一點${food}。`,
          `餓得有點心慌，想吃${food}，可以嗎？`,
        ]), "affection");
        say(`小鼠餓了想加餐，小團去廚房準備${food}`);
        setOwn((all) => ({
          ...all,
          tuan: { label: "準備加餐", scene: { spot: "stove.tuan" as const, pose: "stand" as const, action: "wipe" as const }, seconds: 14 },
          shu: { label: "等加餐", scene: { spot: "dining.shu" as const, pose: "sit" as const, action: "talk" as const }, seconds: 14 },
        }));
        window.setTimeout(() => {
          tuanSays(pickLine("hungry-tuan", [
            `${food}好了，趁熱慢慢吃，不夠我再做。`,
            `來，你的${food}。懷孕容易餓，餓了就跟我說。`,
            `${food}端來啦，寶寶和媽媽一起補充營養。`,
          ]), "affection");
          setOwn((all) => ({
            ...all,
            tuan: { label: "陪吃加餐", scene: { spot: "dining.tuan" as const, pose: "sit" as const, action: "talk" as const }, seconds: 14 },
            shu: { label: "吃加餐", scene: { spot: "dining.shu" as const, pose: "sit" as const, action: "eat" as const }, seconds: 14 },
          }));
          say(`小鼠開心吃著${food}，小團坐在對面陪她`);
        }, 7000);
        window.setTimeout(() => {
          shuSays(pickLine("hungry-full", [
            "吃飽了，肚子暖暖的，寶寶也安靜啦。",
            "嗯，滿足。謝謝你隨時給我做吃的。",
            "加餐真幸福，餓的感覺沒有了。",
          ]), "happy");
          clearBoth(); bump({ mood: 5, energy: 3 }); st.running = false;
        }, 16000);
      }
    };
    const t = window.setInterval(tick, 5000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doing?.kind]);
  /** Try a shop piece on the body first: clothes in the fitting room,
      shoes on the bench, jewellery at the mirror. Buying is separate. */
  const tryItem = (item: WearItem) => {
    const person: Person = item.person === "both" ? controlWho : item.person;
    const combo: WornCombo = { ...(tryOn[person] ?? wornCombo[person]), [item.slot]: item.id };
    if (item.slot === "dress") { delete combo.top; delete combo.bottom; }
    if (item.slot === "top" || item.slot === "bottom") delete combo.dress;
    const place = item.shop ?? "clothing";
    const stepName = place === "jewelry" ? "try" : place === "babyshop" ? "maternity" : item.slot === "shoes" ? "shoes" : "fitting";
    const step = PLACE_ACTS[place].findIndex((a) => a.step === stepName);
    say(`${NAME[person]}試${item.slot === "shoes" ? "鞋" : place === "jewelry" ? "戴" : "穿"}${item.name}，喜歡再買`);
    // The piece goes on only once they are behind the curtain / seated
    // on the bench / at the mirror, not standing at the rail.
    if (step >= 0) doThere(place, step, true, { [person]: combo });
  };
  const useSupply = (id: string) => {
    const supply = SUPPLIES.find((x) => x.id === id)!;
    const level = supplies[id] ?? 0;
    if (level <= 0) { say(`${supply.name}用完了，去超市買一支新的吧`); return; }
    const next = Math.max(0, level - supply.drain);
    setSupplies((all) => ({ ...all, [id]: next }));
    say(next <= 0 ? `${supply.use}：${supply.name}用完了，記得去超市買補充`
      : next <= 20 ? `${supply.use}：${supply.name}只剩 ${next}%，快用完了，去超市買補充`
      : `${supply.use}：${supply.name}還剩 ${next}%`);
  };
  const buySupply = (id: string) => {
    const supply = SUPPLIES.find((x) => x.id === id)!;
    if (!spend(supply.price, supply.name, "超市", NAME[controlWho])) return;
    setSupplies((all) => ({ ...all, [id]: 100 }));
    say(`${supply.name}買好了，補充到 100%`);
  };
  const putOnPajamas = () => {
    setOutfit.mutate({ person: "tuan", outfit: "pajamas" });
    setOutfit.mutate({ person: "shu", outfit: "pajamas" });
  };

  // Kept, or the clothes in the machine would be gone after a reload.
  const [wash, setWash] = useKept<{ stage: Laundry; min: number }>("home-wash", { stage: "idle", min: 0 });
  const { stage: laundry, min: laundryMin } = wash;
  const setLaundry = (stage: Laundry) => setWash((w) => ({ ...w, stage }));
  const setLaundryMin = (min: number) => setWash((w) => ({ ...w, min }));
  const laundryRunning = laundry === "washing" || laundry === "drying";
  const laundryTotal = laundry === "washing" ? 30 : 20;
  useEffect(() => {
    if (!laundryRunning) return;
    const t = setInterval(() => setWash((w) => ({ ...w, min: w.min + 2 })), 450);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laundryRunning]);
  useEffect(() => {
    if (!laundryRunning || laundryMin < laundryTotal) return;
    if (laundry === "washing") {
      setLaundry("done");
      say("洗好了，可以晾到陽台了", "laundry");
    } else {
      setLaundry("collected");
      say("衣服乾啦，收回衣櫃");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laundryMin]);
  const laundryText: Record<Laundry, string> = {
    idle: `髒衣籃 ${dirtyCount} 件`,
    open: "衣服放進去了，還沒開始洗",
    washing: `洗衣中 ${Math.min(laundryMin, 30)}/30 分`,
    done: "洗好了，可以晾到陽台",
    hanging: "晾到陽台晾衣架上",
    drying: `晾乾中 ${Math.min(laundryMin, 20)}/20 分`,
    collected: "乾了，已收回衣櫃",
  };
  const laundryFree = laundry === "idle" || laundry === "collected";

  /* The house is large: what they walk to begins when they get there.
     The effect below the scene keeps this up to date. */
  const [settled, setSettled] = useState(false);
  const onTheWay = doing !== null && !settled;

  /* ---- drinks and the microwave ---- */
  const [coffeeType, setCoffeeType] = useState<"americano" | "latte">("latte");
  const [sweetness, setSweetness] = useState<"無糖" | "半糖" | "全糖">("半糖");
  const [making, setMaking] = useState<{ kind: DrinkKind; label: string; phase: number } | null>(null);
  const brewing = making !== null && making.phase < 1;
  const cupReady = making !== null && making.phase >= 1;
  const makerThere = settled || doing?.kind !== "drink";
  useEffect(() => {
    if (!brewing || !makerThere) return;
    const t = setInterval(
      () => setMaking((m) => m && { ...m, phase: Math.min(1, m.phase + 0.028) }),
      110,
    );
    return () => clearInterval(t);
  }, [brewing, makerThere]);
  useEffect(() => {
    if (cupReady && making) say(`${making.label}好啦，端起來喝`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cupReady]);
  const brewText = (): string => {
    if (!making) return "";
    if (making.phase === 0 && onTheWay) return "走去飲品角";
    if (making.phase >= 1) return "端著慢慢喝";
    const stage = making.phase < 0.35 ? 0 : making.phase < 0.7 ? 1 : 2;
    const lines =
      making.kind === "wellness-tea" ? ["放紅棗枸杞菊花", "倒熱水沖泡", "紅棗枸杞浮起來了"]
      : making.kind === "tea" ? ["倒熱水泡茶", "茶葉慢慢舒展", "茶香出來了"]
      : making.kind.startsWith("coffee") ? ["磨豆中", "萃取咖啡液中", making.kind === "coffee-latte" ? "加牛奶拉花" : "熱氣冒出來了"]
      : ["煮茶中", "加牛奶攪拌", making.kind === "milktea-pearl" ? "加珍珠" : "調甜度中"];
    return lines[stage] ?? "";
  };
  /* Tea needs hot water: the kettle first, then the cup by itself. */
  const [kettle, setKettle] = useState<number | null>(null);
  const [teaNext, setTeaNext] = useState<{ kind: DrinkKind; label: string } | null>(null);
  const kettleHeating = kettle !== null && kettle < 1;
  const kettleReady = kettle !== null && kettle >= 1;
  useEffect(() => {
    if (!kettleHeating || !makerThere) return;
    const t = setInterval(() => setKettle((ph) => (ph === null ? null : Math.min(1, ph + 0.03))), 180);
    return () => clearInterval(t);
  }, [kettleHeating, makerThere]);
  useEffect(() => {
    if (!kettleReady) return;
    if (teaNext) makeDrink(teaNext.kind, teaNext.label);
    else say("水開啦，自動跳停");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kettleReady]);
  const makeDrink = (kind: DrinkKind, label: string) => {
    begin({ kind: "drink" });
    setTeaNext(null);
    if (kind === "tea" || kind === "wellness-tea") setKettle(null); // the hot water is used up
    setMaking({ kind, label, phase: 0 });
  };
  const makeTea = (kind: "tea" | "wellness-tea") => {
    const label = kind === "tea" ? "熱茶" : "紅棗枸杞菊花養生茶";
    if (kettleReady) return makeDrink(kind, label);
    begin({ kind: "drink" });
    setMaking(null);
    setTeaNext({ kind, label });
    if (kettle === null) setKettle(0);
    say(`先燒水，水開了就泡${label}`);
  };
  const makeMilktea = (pearls: boolean) => makeDrink(pearls ? "milktea-pearl" : "milktea", `${sweetness}${pearls ? "珍珠" : ""}奶茶`);
  const makeCoffee = (type: typeof coffeeType) => {
    setCoffeeType(type);
    makeDrink(type === "latte" ? "coffee-latte" : "coffee-americano", type === "latte" ? "拿鐵咖啡" : "美式咖啡");
  };
  const [microwave, setMicrowave] = useState<"off" | "on" | "done">("off");
  const heaterThere = settled || doing?.kind !== "microwave";
  useEffect(() => {
    if (microwave !== "on" || !heaterThere) return;
    const t = window.setTimeout(() => {
      setMicrowave("done");
      say("叮！飯熱好了", "heat");
    }, 5000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [microwave, heaterThere]);

  /* ---- vacuum ---- */
  const vacuum: VacuumState = useStable(state.data?.vacuum ?? DOCK);
  const setVacuum = useMutation({
    mutationKey: ["home", "vacuum"],
    scope: { id: "vacuum" },
    mutationFn: (v: VacuumState) => api.setVacuum(v),
    onMutate: (v) => patchState(() => ({ vacuum: v })),
    onError: () => say("掃拖機指令尚未確認，無需刷新，稍後再按一次。"),
    onSettled: settleState,
  });
  /** The robot goes to a point of the floor; not out to the balcony. */
  const driveVacuum = (x: number, z: number) => {
    const room = roomAt(x, z);
    if (room === null || room === "balcony") return say("掃拖機去不了那裡");
    setVacuum.mutate({ mode: "manual", room: vacuum.room, ...toVacuum(x, z) });
  };
  const sweep = (r: (typeof VACUUM_ROOMS)[number]) => {
    const box = roomBox(r.room);
    setVacuum.mutate({ mode: "cleaning", room: r.id, ...toVacuum(box.x, box.z) });
    setSteer(false);
    say(`掃拖機去掃${ROOM_LABEL[r.room]}`);
  };
  const pauseVacuum = () => {
    const now = viewRef.current?.vacuum();
    setVacuum.mutate({ ...vacuum, ...(now ? toVacuum(now.x, now.z) : {}), mode: "paused" });
  };
  const dockVacuum = () => setVacuum.mutate(DOCK);
  useEffect(() => {
    if (INSPECT_MODE || vacuum.mode !== "cleaning") return;
    const t = window.setTimeout(() => {
      dockVacuum();
      say(`${vacuumRoomLabel(vacuum.room)}掃好了，掃拖機回去充電`);
    }, 150_000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vacuum.mode, vacuum.room]);
  const vacuumText = `${VACUUM_MODE_LABEL[vacuum.mode]}${
    vacuum.mode === "cleaning" ? ` · ${vacuumRoomLabel(vacuum.room)}` : ""}`;

  const fitness = useStable(state.data?.fitness ?? { tuan: 0, shu: 0 });
  const recordWorkout = useMutation({
    mutationKey: ["home", "fitness"],
    mutationFn: (count: number) => api.recordWorkout({ count }),
    onError: () => say("鍛煉紀錄尚未確認，無需刷新，稍後再試一次。"),
    onSettled: settleState,
  });

  /* ---- starting and ending things ---- */

  /** Change the shared activity. It takes everyone away from what they were busy with. */
  const goActivity = (id: ActivityId, line = activityOf(id).say) => {
    let text = line;
    const inTheTub = acting === "spa" && (doing === null || saved === "spa");
    const fromShower = doing?.kind === "shower";
    begin(null, id === "spa");
    once.choose();
    setSolo({});
    if (id === "spa" && !inTheTub) {
      /* Entering the bath: the clothes they took off go in the basket
         now (unless the shower already counted them), so the pile grows
         while they soak, not only afterwards. */
      if (!fromShower) nextBath();
      text = countBathClothes() ? `脫衣放髒衣籃，現在 ${dirtyCount + 2} 件，一起泡 SPA` : "一起泡 SPA，熱水咕嚕咕嚕";
    } else if (id !== "spa" && inTheTub) {
      const bedtime = clock.hour >= 20 || clock.hour < 7;
      if (bedtime) putOnPajamas(); // in the daytime they put their day clothes back on
      /* The used towels join the clothes in the basket; an auto-routine
         SPA never passed an entry button, so its clothes count here too. */
      text = `洗完澡換上${bedtime ? "睡衣" : "乾淨衣服"}，用過的毛巾扔髒衣籃，現在 ${dirtyCount + finishBathLaundry()} 件`;
    }
    saveActivity(id);
    say(text);
  };
  const choose = (id: ActivityId, line?: string) => {
    goActivity(id, line);
    closePanel();
  };
  const watchTv = () => {
    unlockHomeAudio();
    const episode = tvEpisode(tvFilm, clock.dateKey);
    goActivity("sofa", `一起看《${TV_CHANNELS[tvFilm]?.show}》第 ${episode.episode} 集`);
    setDoing({ kind: "tv" });
    setTvPlaying(tvSeconds < TV_EPISODE_SECONDS);
  };
  const startWellness = (mode: "foot" | "cupping" | "guasha" | "acupuncture") => {
    goActivity("wellness", mode === "foot"
      ? `去沙發泡腳：${footTemp}水${herbPack === "無" ? "" : `加${herbPack}藥包`}`
      : mode === "guasha" ? "小團去大床趴好，小鼠抹上油幫他刮痧"
      : mode === "acupuncture" ? "小團去大床趴好，小鼠消毒穴位，慢慢扎針"
      : `小團去大床趴好，小鼠幫他拔 ${cupCount} 個罐`);
    setDoing({ kind: mode, min: 0 });
  };
  const sitRoundSofa = (mode: "phone" | "book") => {
    begin({ kind: "roundSofa", mode, fast: false, cat: true });
    bump({ mood: 6 });
    say(`兩人去圓沙發靠著${mode === "book" ? "看書" : "坐"}，libie 趴旁邊`);
  };
  const weights = () => `小團 ${weightOf("tuan", fitness.tuan).toFixed(1)}kg · 小鼠 ${weightOf("shu", fitness.shu).toFixed(1)}kg`;
  const startFitness = (mode: FitnessMode) => {
    setFitnessMode(mode);
    const level = intensity === 1 ? "輕鬆" : intensity === 2 ? "標準" : "高強度";
    goActivity("workout", mode === "scale" ? weights() : `${level}${mode === "dumbbell" ? "舉啞鈴" : "搖呼啦圈"}，身材慢慢變 fit`);
    if (mode !== "scale") recordWorkout.mutate(intensity);
  };
  const startCook = (dish: Dish | null, step = 0) => {
    begin({ kind: "cook", dish, step });
    say(step === 0 && dish ? `今天做${dish.name}：${dish.prep}` : COOK_STEPS[step]?.say(dish) ?? "");
    if (COOK_STEPS[step]?.id === "eat") { once.refs.ateAt = Date.now(); bump({ hunger: 48, mood: 12 }); }
  };
  const recipeDish = (name: string, detail: string): Dish => ({
      id: `recipe-${name}`,
      name,
      prep: detail ? `按菜譜備菜：${detail}` : `洗好${name}的食材`,
      chop: "按菜譜切配，備菜裝碗",
      cook: detail ? `按菜譜煮：${detail}` : `${name}下鍋煮，香氣四溢`,
    });
  /** What the week's menu says for today, or one of their usual dishes. */
  const dishToday = (): Dish => {
    const planned = syncData.data?.recipes.find((r) => WEEK[r.dayIndex] === clock.weekday && r.dish);
    return planned ? recipeDish(planned.dish, planned.detail) : DISHES[clock.dayIndex % DISHES.length]!;
  };
  const takeOut = (how: "eat" | "drink") => {
    begin({ kind: "snack", how, got: false });
    closePanel();
  };
  const setShower = (stage: ShowerStage) => {
    begin({ kind: "shower", stage });
    if (stage === "undress") say(`脫衣放髒衣籃，裹浴巾，現在 ${dirtyCount + countBathClothes()} 件`);
    else if (stage === "scrub") say(`淋浴沖水搓泡泡，髒衣籃 ${dirtyCount + countBathClothes()} 件`);
    else {
      const used = countBathTowels();
      say(used ? `擦乾身體，用過的毛巾扔髒衣籃（現在 ${dirtyCount + used} 件），拿新毛巾裹好` : "擦乾身體，裹好新毛巾");
    }
  };
  const careForLibie = (id: CatCare, by: Who | null) => {
    const care = LIBIE_CARE.find((c) => c.id === id)!;
    if (out) begin(null);
    stayHome();
    setWalk((w) => (by ? { ...w, [by]: undefined } : {}));
    setOwn((o) => (by ? { ...o, [by]: undefined } : {}));
    setMoment(null);
    setLibieComes(false);
    setCatBy(by);
    if (by) endSolo(by);
    else setSolo({});
    bumpLibie(care.does);
    if (id === "pet") bump({ mood: 12 });
    setLibieAction(id); // a short break; afterwards they go on with what they were doing
    unlockHomeAudio();
    if (id === "feed") showLibieBubble("hungry");
    else if (id === "pet") { showLibieBubble("affection"); window.setTimeout(() => playPurr(2.6), 1200); }
    else if (id === "knead" || id === "brush") showLibieBubble("purr");
    else if (id === "come") showLibieBubble("greet");
    else if (id === "wand" || id === "tunnel") showLibieBubble("play");
    say(care.say);
  };

  /* ---- sound: the home is only heard after a tap, as phones require ---- */
  const unlockHomeAudio = () => {
    unlockAudio();
    if (audioReady()) setAudioUnlocked(true);
  };
  useEffect(() => {
    const onTap = () => unlockHomeAudio();
    window.addEventListener("pointerdown", onTap);
    return () => window.removeEventListener("pointerdown", onTap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPhoneEvent = (event: PhoneEvent) => {
    if (event.kind === "ringing") {
      setCallState({ phase: "ringing", video: !!event.video });
      if (doing?.kind === "tv" && tvPlaying) { setTvPlaying(false); persistTv(tvFilm, tvSeconds); }
    }
    else if (event.kind === "talking") setCallState({ phase: "talking", video: !!event.video });
    else if (event.kind === "photo") {
      setCallState({ phase: "photo", video: true });
      window.setTimeout(() => setCallState(null), 3600);
    } else if (event.kind === "ended") setCallState(null);
    const ownerName = NAME[controlWho];
    const text = event.kind === "ringing" ? `${event.caller ?? ownerName}正在呼叫${event.callee ?? event.name}，${event.callee ?? event.name}的手機響了`
      : event.kind === "talking" ? `${ownerName}開免提，兩人一起聽`
      : event.kind === "voice-play" ? `${ownerName}點開語音，另一人湊近一起聽`
      : event.kind === "voice-send" ? `${ownerName}發了語音，另一人在旁邊聽`
      : event.kind === "photo" ? `${ownerName}舉起手機，兩人拍照，茄子！`
      : "通話結束，兩人相視一笑";
    if (phoneReactionTimer.current) window.clearTimeout(phoneReactionTimer.current);
    setPhoneReaction({ text, ringing: event.kind === "ringing", id: Date.now() });
    if (event.kind !== "ringing" && event.kind !== "talking") {
      phoneReactionTimer.current = window.setTimeout(() => setPhoneReaction(null), 4500);
    }
  };

  const showLibieBubble = (kind: MeowKind, withSound = true) => {
    if (withSound) {
      unlockHomeAudio();
      if (kind === "purr") playPurr(3.2, true);
      else playMeow(kind);
    }
    if (libieBubbleTimer.current) window.clearTimeout(libieBubbleTimer.current);
    setLibieBubble({ text: `libie：${MEOW_MEANING[kind]}`, id: Date.now() });
    libieBubbleTimer.current = window.setTimeout(() => setLibieBubble(null), 5200);
  };

  /* libie comes looking for them herself now and then, meowing for play. */
  useEffect(() => {
    if (!audioUnlocked || INSPECT_MODE) return;
    const t = window.setInterval(() => {
      if (libieAction || libieComes || moment || bubble || out || panel !== null || doing?.kind === "outing" || lifeRef.current.resolved === "sleep") return;
      const kind: MeowKind = Math.random() < 0.5 ? "play" : "affection";
      showLibieBubble(kind);
      setLibieComes(true);
    }, 95_000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioUnlocked, libieAction, libieComes, moment, bubble, out, panel, doing]);

  /* ---- the shared TV: today's episode, progress, sound ---- */
  const saveTv = useMutation({
    mutationFn: (args: { channel: number; date: string; seconds: number }) => api.setTvState(args),
    onError: () => say("電視進度尚未確認，稍後再按一次。"),
  });
  const persistTv = (channel: number, seconds: number) => {
    const args = { channel, date: clock.dateKey, seconds: Math.round(seconds) };
    tvSavedRef.current = JSON.stringify(args);
    setTvProgress((all) => ({ ...all, [channel]: { date: args.date, seconds: args.seconds } }));
    saveTv.mutate(args);
  };
  /* Adopt what the other phone left on the TV; a new day starts a new episode. */
  useEffect(() => {
    const tv = state.data?.tv;
    if (!tv) return;
    setTvProgress((all) => {
      const next = { ...all };
      for (const row of tv.progress) {
        if (JSON.stringify({ channel: row.channel, date: row.date, seconds: row.seconds }) === tvSavedRef.current) continue;
        next[row.channel] = { date: row.date, seconds: row.seconds };
      }
      return next;
    });
    if (JSON.stringify({ channel: tv.channel, date: tv.date, seconds: tv.seconds }) === tvSavedRef.current) return;
    if (tv.date !== clock.dateKey) {
      if (tvFilm !== tv.channel) setTvFilm(tv.channel);
      if (tvSeconds !== 0) setTvSeconds(0);
      return;
    }
    if (doing?.kind === "tv" && tvPlaying) return; // mid-episode here; do not yank it
    setTvFilm(tv.channel);
    setTvSeconds(tv.seconds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data?.tv, clock.dateKey]);
  /* The 30-minute episode clock. */
  useEffect(() => {
    if (doing?.kind !== "tv" || !tvPlaying) return;
    const t = window.setInterval(() => {
      setTvSeconds((sec) => {
        const next = Math.min(TV_EPISODE_SECONDS, sec + 1);
        if (next >= TV_EPISODE_SECONDS) {
          setTvPlaying(false);
          persistTv(tvFilm, next);
          say("這一集播完了，明天更新下一集");
        } else if (next % 10 === 0) persistTv(tvFilm, next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doing?.kind, tvPlaying, tvFilm, clock.dateKey]);
  /* Channel sound: dialogue, music and effects; changing channel restarts it. */
  useEffect(() => {
    if (doing?.kind !== "tv" || !tvPlaying || !audioUnlocked) return;
    const handle = startTvAudio(tvFilm, tvEpisode(tvFilm, clock.dateKey).lines, tvVolume / 100);
    tvAudioRef.current = handle;
    return () => { handle.stop(); if (tvAudioRef.current === handle) tvAudioRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doing?.kind, tvPlaying, tvFilm, audioUnlocked]);
  useEffect(() => {
    store("home-tv-volume", String(tvVolume));
    tvAudioRef.current?.setVolume(tvVolume / 100);
  }, [tvVolume]);
  /* Their own voices join in, in time with the faces: big laughs, sobs,
     a short cute 「啊！」 at the scary parts, heartbeats at the sweet ones. */
  useEffect(() => {
    if (doing?.kind !== "tv" || !tvPlaying || !audioUnlocked || tvVolume === 0) return;
    const mood = TV_CHANNELS[tvFilm]?.mood;
    const kind: ReactionSound | null =
      mood === "laugh" ? "laugh" : mood === "cry" ? "cry" : mood === "scared" ? "scared"
      : mood === "love" || mood === "star" ? "love" : mood === "moved" ? "moved"
      : mood === "excited" ? "excited" : mood === "smile" ? "smile" : null;
    if (!kind) return;
    const every = kind === "laugh" ? 4760 : kind === "scared" ? 5880 : kind === "love" ? 3400 : 5200;
    const first = window.setTimeout(() => playReaction(kind, Math.min(0.8, tvVolume / 100)), 1400);
    const t = window.setInterval(() => playReaction(kind, Math.min(0.8, tvVolume / 100)), every);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, [doing?.kind, tvPlaying, tvFilm, audioUnlocked, tvVolume]);
  const tuneTv = (i: number) => {
    unlockHomeAudio();
    const channel = ((i % TV_CHANNELS.length) + TV_CHANNELS.length) % TV_CHANNELS.length;
    const episode = tvEpisode(channel, clock.dateKey);
    persistTv(tvFilm, tvSeconds); // the channel we leave keeps its place
    const kept = tvProgress[channel];
    const resume = kept && kept.date === clock.dateKey ? kept.seconds : 0;
    setTvFilm(channel);
    setTvSeconds(resume);
    setTvPlaying(resume < TV_EPISODE_SECONDS);
    persistTv(channel, resume);
    say(resume > 0
      ? `${TV_CHANNELS[channel]?.name}《${TV_CHANNELS[channel]?.show}》第 ${episode.episode} 集，從剛才看到的地方續播`
      : `${TV_CHANNELS[channel]?.name}《${TV_CHANNELS[channel]?.show}》第 ${episode.episode} 集：${episode.title}`);
  };
  const seekTv = (seconds: number) => {
    const next = Math.max(0, Math.min(TV_EPISODE_SECONDS, Math.round(seconds)));
    setTvSeconds(next);
    persistTv(tvFilm, next);
  };

  /* ---- going out ---- */
  const isWorkday = !["Sat", "Sun"].includes(clock.weekday);
  // 小團 IT: A$100,000/year, 5 days a week, 8 hours a day -> A$384.6/workday
  // 小鼠 clinic nurse: A$45/hour, 3 days a week (Mon/Tue/Fri), 8 hours -> A$360/day
  const tuanDaily = isWorkday ? Math.round((100000 / 260) * 10) / 10 : 0;
  const shuDaily = ["Mon", "Tue", "Fri"].includes(clock.weekday) ? 45 * 8 : 0;
  const dailyWage = Math.round((tuanDaily + shuDaily) * 10) / 10;
  // Same Adelaide clock as the time on screen, so wages/wake-up roll over
  // at Adelaide midnight even on a device set to another timezone.
  const wageClaimed = wageDay === clock.dateKey;
  /* ---- vehicles: buy at the 車行, park at the front door, drive out ---- */
  const buyVehicle = (modelId: string) => {
    const model = vehicleModel(modelId);
    if (!model) return;
    if (!spend(model.price, `買${model.name}`, "車行", "小團小鼠")) return;
    const vehicle: OwnedVehicle = {
      uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      modelId, color: carColors[modelId] ?? model.colors[0]!, plate: newPlate(),
      energy: 100, clean: 100, boughtAt: Date.now(),
    };
    setGarage((g) => ({ owned: [...g.owned, vehicle], activeUid: vehicle.uid }));
    const step = PLACE_ACTS.carshop.findIndex((a) => a.step === "pay");
    if (step >= 0) doThere("carshop", step, true);
    say(pickLine("buy-vehicle", [
      `${model.name}買好啦！車牌 ${vehicle.plate}，停在家門口車位，出門地圖選${driveVerb(vehicle)}就能開`,
      `簽約完成，${model.name}是小團小鼠的啦，車牌 ${vehicle.plate}，已經停在家門口`,
      `${model.name}到手！以後出門不用走路啦，記得加油充電和洗車哦`,
    ]));
  };
  const serviceVehicle = (kind: "energy" | "wash") => {
    const v = activeVehicle;
    if (!v) { say("還沒有車，先在車行挑一輛買回家"); return; }
    const model = vehicleModel(v.modelId)!;
    const price = kind === "wash" ? 18 : model.kind === "car" ? 38 : 22;
    const label = kind === "wash" ? `洗車：${model.name}` : model.kind === "car" ? `加油：${model.name}` : `充電：${model.name}`;
    if (!spend(price, label, "車行", "小團小鼠")) return;
    setGarage((g) => ({
      ...g,
      owned: g.owned.map((x) => x.uid === v.uid
        ? { ...x, ...(kind === "wash" ? { clean: 100 } : { energy: 100 }) } : x),
    }));
    const step = PLACE_ACTS.carshop.findIndex((a) => a.step === "service");
    if (step >= 0) doThere("carshop", step, true);
    say(kind === "wash"
      ? pickLine("wash-car", ["洗得亮晶晶，泡沫沖掉像新車一樣", "洗車完成，車身閃閃發亮", "乾乾淨淨，libie 都想坐上去"])
      : model.kind === "car"
        ? pickLine("fuel-car", ["油加滿啦，跑長途也不怕", "加滿油，油表滿格出發", "油箱滿滿，安心開"])
        : pickLine("charge-car", ["電充滿啦，續航滿格", "充電完成，拔下充電槍出發", "電量 100%，安安靜靜地開"]));
  };
  /** Leave for a place by the chosen transport. Driving shows the
      vehicle arriving and parking with both seated; the bus too. */
  /** One full drive, seen end to end: walk to the vehicle, doors open,
      sit down, seatbelts on (baby in the child seat), drive past trees,
      lamps and houses with follow/inside views, park, get out. */
  const driveTrip = (
    shape: string, color: string, kind: string,
    from: [number, number], to: [number, number], arrive: () => void, destName: string,
  ) => {
    const baby = pregnancy.stage === "born";
    const bus = shape === "bus";
    setDriving(true);
    setDriveView("follow");
    try { window.dispatchEvent(new CustomEvent("drive-view", { detail: "follow" })); } catch { /* ignore */ }
    unlockAudio();
    playDrive(kind as Parameters<typeof playDrive>[0]);
    closePanel();
    try {
      window.dispatchEvent(new CustomEvent("drive-depart", {
        detail: { shape, color, baby, at: from },
      }));
    } catch { /* ignore */ }
    const boardMs = bus ? 4800 : 2600;
    say(bus
      ? `巴士來啦，停在路邊，車門打開，小團小鼠上車${baby ? "，小鼠抱著小小团" : ""}，坐好系安全帶`
      : pickLine("drive-board", [
        "走到車邊，小團開駕駛門，小鼠開副駕門，準備上車",
        "兩個人走到車邊，車門打開，上車坐穩",
      ]));
    window.setTimeout(() => say(bus
      ? "坐穩啦，巴士開動，靠窗看路上風景"
      : `上車啦，關門系安全帶${baby ? "，小小团坐後座兒童安全座椅，卡扣扣緊" : ""}，小團握方向盤出發去${destName}`), boardMs + 700);
    window.setTimeout(() => say(pickLine("drive-road", [
      "路上風景一排排過去：樹、路燈、房子，方向盤輕輕轉彎",
      "車開得穩穩的，路邊花草和房子往後退，快到了",
    ])), boardMs + 3200);
    const switchMs = bus ? 10900 : 8700;
    window.setTimeout(() => {
      arrive();
      try {
        window.dispatchEvent(new CustomEvent("drive-arrive", {
          detail: { shape, color, baby, at: to },
        }));
      } catch { /* ignore */ }
      say(`到${destName}啦，停好車，車門打開，下車${baby ? "，抱小小团下車" : ""}`);
    }, switchMs);
    window.setTimeout(() => {
      setDriving(false);
      setDriveView("follow");
      try { window.dispatchEvent(new CustomEvent("drive-view", { detail: "follow" })); } catch { /* ignore */ }
    }, switchMs + 7200);
  };
  const carSpotHere = () => parkingOf(out && doing?.kind === "outing" ? doing.place : "home");
  const depart = (place: PlaceId, transport: "walk" | "vehicle" | "bus", dest?: Destination) => {
    setPendingDest(null);
    setTravelPicker(false);
    if (driving) { say("正在開車路上呢，到了再選下一個地方"); return; }
    const placeName = dest?.place ?? OUTINGS.find((o) => o.id === place)?.at ?? "外面";
    if (transport === "vehicle") {
      const v = activeVehicle;
      if (!v) { say("還沒有車哦，先去車行買車，或者選走路、坐車"); setPendingDest(place); return; }
      const model = vehicleModel(v.modelId)!;
      if (pregnancy.stage === "born" && model.kind !== "ebike" && !babyItems.ids.includes("baby-carseat")) {
        say("車後座還沒有兒童安全座椅哦，先去母嬰店買一個裝好，小小团坐進去系好再開車", "babyshop");
        setPendingDest(place);
        return;
      }
      if (model.kind === "ebike" && pregnancy.stage === "born") {
        say("電瓶車不載寶寶哦，寶寶要坐汽車或小電車的兒童座椅，換個交通方式吧");
        setPendingDest(place);
        return;
      }
      if (v.energy < tripEnergy(v)) {
        say(`${model.name}${energyLabel(v)}只剩 ${Math.round(v.energy)}%，先去車行${model.kind === "car" ? "加油" : "充電"}再出發`);
        setPendingDest(place);
        return;
      }
      setGarage((g) => ({
        ...g,
        owned: g.owned.map((x) => x.uid === v.uid
          ? { ...x, energy: Math.max(0, x.energy - tripEnergy(v)), clean: Math.max(0, x.clean - 4) } : x),
      }));
      setArrival("vehicle");
      store("home-arrival", "vehicle");
      driveTrip(model.shape, v.color, model.kind, carSpotHere(), parkingOf(place),
        () => goOut(place, dest), placeName);
      return;
    }
    if (transport === "bus") {
      if (!spend(6, `坐車去${placeName}車費`, "巴士站", "小團小鼠")) return;
      setArrival("bus");
      store("home-arrival", "bus");
      driveTrip("bus", "#7fb3b0", "bus", carSpotHere(), parkingOf(place),
        () => goOut(place, dest), placeName);
      return;
    }
    setArrival("walk");
    store("home-arrival", "walk");
    goOut(place, dest);
    say(pickLine("walk-out", [
      `手牽手走路去${placeName}，慢慢逛過去`,
      `走路去${placeName}，當散步運動啦`,
      `步行出發去${placeName}，路上聊聊天`,
    ]));
  };
  /** Travel: pick a destination, roll this visit, pay the fee, go. */
  const goTravel = (dest: Destination, transport: "walk" | "vehicle" | "bus") => {
    if (money < dest.fee) { say(`去${dest.label}旅費要 $${dest.fee}，錢包只剩 $${money}`); return; }
    const visit = rollVisit(dest);
    setTravelVisit({ visit });
    depart(dest.id, transport, dest);
  };
  const travelAct = (dest: Destination, activityId: string) => {
    const activity = dest.activities.find((a) => a.id === activityId);
    if (!activity) return;
    const step = PLACE_ACTS[dest.id].findIndex((a) => a.step === activity.step);
    if (step >= 0) doThere(dest.id, step, true);
    bump({ mood: activity.mood, energy: activity.energy });
    say(pickLine(`travel-${dest.id}-${activity.id}`, activity.lines));
  };
  const buyTravelFood = (dest: Destination, foodId: string) => {
    const food = dest.foods.find((f) => f.id === foodId);
    if (!food) return;
    if (!spend(food.price, `${dest.place}${food.name}`, dest.place, "小團小鼠")) return;
    const step = PLACE_ACTS[dest.id].findIndex((a) => a.step === "stall");
    if (step >= 0) doThere(dest.id, step, true);
    bump({ hunger: 16, mood: 8 });
    say(pickLine("travel-food", [
      `${food.name}好好吃，${food.note}，兩個人分著吃`,
      `買了${food.name}，${food.note}，邊走邊吃`,
      `${food.name}到手，${food.note}，小鼠先吃第一口`,
    ]));
  };
  const buySouvenir = (dest: Destination, itemId: string) => {
    const item = dest.souvenirs.find((x) => x.id === itemId);
    if (!item) return;
    const special = travelVisit.visit?.specialId === itemId;
    const price = special ? Math.round(item.price * 0.7) : item.price;
    if (!spend(price, `紀念品：${item.name}`, dest.place, "小團小鼠")) return;
    setSouvenirs((all) => ({
      items: [{ id: `${Date.now()}`, name: item.name, from: dest.place, price, color: item.color, at: Date.now() }, ...all.items].slice(0, 60),
    }));
    const step = PLACE_ACTS[dest.id].findIndex((a) => a.step === "stall");
    if (step >= 0) doThere(dest.id, step, true);
    bump({ mood: 10 });
    say(pickLine("souvenir", [
      `${item.name}買好啦${special ? "，今日特價真划算" : ""}，帶回家放紀念品架，${item.note}`,
      `紀念品 ${item.name} 入手，${item.note}，回家擺出來`,
      `把${item.name}裝好帶回家，${item.note}，以後看見就想起這次旅行`,
    ]));
  };

  /* ---- back garden: plant, water, harvest by hand, sell, hens ---- */
  const gardenStep = (name: string) => {
    const step = PLACE_ACTS.garden.findIndex((a) => a.step === name);
    if (step >= 0) doThere("garden", step, true);
  };
  const sowPlot = (index: number) => {
    const crop = cropById(seedPick);
    if (!crop) return;
    if (!spend(crop.seedPrice, `${crop.name}種子`, "後花園", "小團小鼠")) return;
    setGardenState((g) => ({
      plots: g.plots.map((p, i) => i === index
        ? { crop: crop.id, plantedAt: Date.now(), wateredAt: Date.now(), fertilized: false } : p),
    }));
    gardenStep("plant");
    say(pickLine("sow", [
      `菜畦${index + 1}鬆土播種${crop.name}，澆一點水，慢慢發芽`,
      `${crop.name}種子播下去啦，${crop.blurb}，等它長大`,
      `蹲下把${crop.name}種好，土蓋輕輕的，澆水完成`,
    ]));
  };
  const sowAllEmpty = () => {
    const empty = gardenState.plots.map((p, i) => (p.crop ? -1 : i)).filter((i) => i >= 0);
    if (!empty.length) return;
    const seeds = seededPlots();
    const cost = empty.reduce((sum, i) => sum + (cropById(seeds[i]?.crop ?? "")?.seedPrice ?? 0), 0);
    if (!spend(cost, "六畦種子", "後花園", "小團小鼠")) return;
    setGardenState((g) => ({ plots: g.plots.map((p, i) => (p.crop ? p : seeds[i]!)) }));
    gardenStep("plant");
    say("六畦都播種啦：番茄、青菜、胡蘿蔔、草莓、向日葵、薰衣草，菜苗立刻冒出來");
  };
  const tendPlot = (index: number, kind: "water" | "fertilize") => {
    if (kind === "fertilize" && !spend(9, "有機肥料", "後花園", "小團小鼠")) return;
    setGardenState((g) => ({
      plots: g.plots.map((p, i) => i === index
        ? { ...p, ...(kind === "water" ? { wateredAt: Date.now() } : { fertilized: true }) } : p),
    }));
    gardenStep("water");
    const crop = cropById(gardenState.plots[index]?.crop ?? "");
    say(kind === "water"
      ? pickLine("water-plot", [
        `提著澆水壺給${crop?.name ?? "菜"}澆水，土濕潤潤的`,
        `一畦一畦澆水，${crop?.name ?? "菜"}喝飽啦，長得快`,
        `澆水完成，水珠在葉子上亮晶晶`,
      ])
      : pickLine("fertilize-plot", [
        `撒一點有機肥，${crop?.name ?? "菜"}會長得更壯`,
        `施肥完成，過幾天就開花結果啦`,
        `肥料拌進土裡，營養跟上`,
      ]));
  };
  const harvestPlot = (index: number) => {
    const plot = gardenState.plots[index];
    const crop = plot?.crop ? cropById(plot.crop) : undefined;
    if (!plot || !crop || plotStage(plot) < 5) { say("還沒成熟呢，再等等，澆水施肥能快一點"); return; }
    setGardenState((g) => ({ plots: g.plots.map((p, i) => i === index ? emptyPlot() : p) }));
    setBasket((b) => ({
      items: [{ id: `${Date.now()}`, crop: crop.id, name: crop.name, kind: crop.kind, at: Date.now() }, ...b.items].slice(0, 40),
    }));
    gardenStep("harvest");
    bump({ mood: 12 });
    say(pickLine("harvest", [
      `親手摘下${crop.name}放進籃子，${crop.blurb}，菜畦空出來可以再種`,
      `收穫${crop.name}啦！自己種的摘下來最有成就感，提回廚房`,
      `蹲下摘${crop.name}，一顆顆放好進籃子，新鮮水靈`,
    ]));
  };
  const useBasketItem = (item: BasketItem) => {
    setBasket((b) => ({ items: b.items.filter((x) => x.id !== item.id) }));
    if (item.kind === "fruit") {
      bump({ hunger: 14, mood: 10 });
      say(pickLine("eat-fruit", [
        `${item.name}洗一洗直接吃，甜到心裡，自己種的就是不一樣`,
        `摘下來的新鮮${item.name}，兩個人分著吃，汁水好多`,
        `${item.name}入口清甜，libie 在旁邊聞了聞`,
      ]));
    } else if (item.kind === "flower") {
      bump({ mood: 14 });
      say(pickLine("vase-flower", [
        `${item.name}剪下來插花瓶，放在餐桌上，家裡香香的`,
        `${item.name}插瓶啦，小鼠看了好開心`,
        `花瓶換上自家種的${item.name}，客廳都亮起來了`,
      ]));
    } else {
      setFridgeStock((st) => ({ ...st, ingredient: st.ingredient + 2, fruit: st.fruit + (item.kind === "egg" ? 0 : 1) }));
      bump({ mood: 8 });
      say(item.kind === "egg"
        ? pickLine("cook-egg", ["自家雞蛋放進冰箱，明天煎荷包蛋", "雞蛋收好啦，做蛋糕或者炒飯都香"])
        : pickLine("cook-veg", [
          `${item.name}提回廚房放冰箱，今晚就炒來吃`,
          `自家種的${item.name}進廚房啦，做菜肯定香`,
          `${item.name}洗乾淨備好，晚餐加一道自家菜`,
        ]));
    }
  };
  const sellBasketItem = (item: BasketItem) => {
    const customer = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)]!;
    const value = sellValue(item);
    const haggled = Math.random() < 0.55;
    const finalPrice = haggled ? Math.max(3, Math.round(value * 0.92)) : value;
    gardenStep("sell");
    showSpeech(customer.name, pickLine("customer-hello", customer.lines), 1.05, "#7a6a4a", "happy", 0.98);
    window.setTimeout(() => {
      if (haggled) showSpeech(customer.name, pickLine("haggle", HAGGLE_LINES), 1.05, "#7a6a4a", "happy", 0.98);
    }, 2600);
    window.setTimeout(() => {
      setBasket((b) => ({ items: b.items.filter((x) => x.id !== item.id) }));
      const balance = earn(finalPrice, `賣${item.name}`, "後花園小攤", "小團小鼠");
      showSpeech("小鼠", pickLine("sell-done", SELL_LINES), 1.25, "#c9859b", "happy", 1.0);
      say(`${customer.name}買了${item.name}（新鮮度 ${freshness(item)}%），${haggled ? "討價還價後" : ""}賣了 $${finalPrice}，錢進錢包，餘額 ${moneyText(balance)}，流水看得到`);
      bump({ mood: 10 });
    }, haggled ? 5200 : 2800);
  };
  const buyChicken = (kind: "chick" | "hen") => {
    const price = kind === "chick" ? 45 : 85;
    if (!spend(price, kind === "chick" ? "買小雞" : "買母雞", "後花園雞舍", "小團小鼠")) return;
    setChickens((c) => ({ ...c, count: Math.min(6, c.count + 1), fedAt: Date.now(), eggAt: c.eggAt || Date.now() }));
    gardenStep("chickens");
    unlockAudio();
    playCluck();
    say(kind === "chick"
      ? pickLine("buy-chick", ["小雞買回來啦，毛茸茸跟著母雞跑，libie 好奇地看著不嚇它", "小雞入住雞舍，啾啾叫，餵食餵水照顧好"])
      : pickLine("buy-hen", ["母雞買回來啦，在園子走動啄食咯咯叫，明天去雞窩撿蛋", "母雞安家雞舍，餵飽了就下蛋，雞蛋做菜賣錢都可以"]));
  };
  const feedChickens = () => {
    if (chickens.count === 0) { say("還沒有雞，先買小雞或母雞回來養"); return; }
    if (!spend(12, "雞飼料", "後花園雞舍", "小團小鼠")) return;
    setChickens((c) => ({ ...c, fedAt: Date.now() }));
    gardenStep("chickens");
    unlockAudio();
    playCluck();
    say(pickLine("feed-chickens", [
      "撒飼料餵雞，母雞圍過來啄食咯咯叫，再添滿水碗",
      "餵食餵水完成，雞吃得香，下蛋也勤快",
      "雞飼料倒進食槽，libie 在旁邊看，不嚇雞",
    ]));
  };
  const collectEggs = () => {
    const ready = eggsReady(chickens);
    if (ready <= 0) { say(chickens.count === 0 ? "還沒有雞，先買母雞回來養" : "雞窩還沒有蛋，餵飽母雞等等再來撿"); return; }
    setChickens((c) => ({ ...c, eggs: 0, eggAt: Date.now() }));
    setBasket((b) => ({
      items: [
        ...Array.from({ length: ready }, (_, i) => ({
          id: `${Date.now()}-egg-${i}`, crop: "egg", name: "雞蛋", kind: "egg" as const, at: Date.now(),
        })),
        ...b.items,
      ].slice(0, 40),
    }));
    gardenStep("chickens");
    unlockAudio();
    playCluck();
    say(pickLine("collect-eggs", [
      `去雞窩撿了 ${ready} 個雞蛋，輕輕放進籃子，做菜吃或賣錢都可以`,
      `撿蛋啦，${ready} 個還溫溫的，母雞咯咯叫像在邀功`,
      `雞窩裡 ${ready} 個雞蛋收好啦，自家雞下的最香`,
    ]));
  };
  const claimWage = () => {
    if (!isWorkday) return say("週末休息，不用上班，沒有工資");
    if (wageClaimed) return say("今日工資已經到帳啦");
    let balance = money;
    if (tuanDaily > 0) { balance = Math.round((balance + tuanDaily) * 10) / 10; recordLedger(tuanDaily, "小團工資", "IT公司", "小團", balance); }
    if (shuDaily > 0) { balance = Math.round((balance + shuDaily) * 10) / 10; recordLedger(shuDaily, "小鼠工資", "診所", "小鼠", balance); }
    setMoney(balance);
    setWageDay(clock.dateKey);
    store("home-wage-day", clock.dateKey);
    say(`工資到帳 $${dailyWage}`);
  };
  /* Travel / outing check-in spots: the photo lands in the current
     person's own album straight away, with place and time. */
  /* Every place they go out to can be checked in with a photo: the couple
     posing in front of that place, saved to the album for WeChat/XHS. */
  const CHECKIN: Partial<Record<PlaceId, Record<string, { kind: PhotoKind; label: string; place: string }>>> = {
    it: { main: { kind: "couple", label: "IT 公司打卡", place: "IT公司" } },
    clinic: { main: { kind: "couple", label: "診所打卡", place: "診所" } },
    tcm: {
      main: { kind: "couple", label: "中醫院打卡", place: "中醫院" },
      consult: { kind: "couple", label: "陳醫師把脈打卡", place: "中醫院" },
    },
    market: { main: { kind: "couple", label: "超市買菜打卡", place: "超市" } },
    clothing: {
      main: { kind: "couple", label: "衣服店打卡", place: "衣服店" },
      mirror: { kind: "couple", label: "試衣鏡前新裝打卡", place: "衣服店" },
    },
    jewelry: {
      main: { kind: "couple", label: "首飾店打卡", place: "首飾店" },
      try: { kind: "couple", label: "試戴首飾打卡", place: "首飾店" },
    },
    estate: {
      main: { kind: "couple", label: "地產商看房打卡", place: "地產商" },
      tourLiving: { kind: "couple", label: "樣板房客廳打卡", place: "樣板房" },
    },
    gym: { main: { kind: "couple", label: "健身房打卡", place: "健身房" } },
    hospital: {
      main: { kind: "couple", label: "醫院婦產科打卡", place: "醫院" },
      ultrasound: { kind: "couple", label: "B超看寶寶打卡", place: "醫院B超室" },
      nursery: { kind: "couple", label: "嬰兒房看寶寶打卡", place: "嬰兒房" },
    },
    travel: {
      main: { kind: "beach", label: "海邊打卡合照", place: "海邊" },
      lighthouse: { kind: "sunset", label: "燈塔打卡", place: "海邊燈塔" },
      campfire: { kind: "sunset", label: "營火之夜", place: "海邊營地" },
    },
    play: { main: { kind: "couple", label: "公園電影院打卡", place: "公園" } },
    pool: { main: { kind: "beach", label: "游泳池打卡", place: "游泳池" } },
    mountain: { main: { kind: "couple", label: "山裡露營地打卡", place: "山裡露營地" } },
    onsen: { main: { kind: "couple", label: "溫泉旅館打卡", place: "溫泉旅館" } },
    oldtown: { main: { kind: "couple", label: "水鄉古鎮打卡", place: "水鄉古鎮" } },
    city: { main: { kind: "couple", label: "市中心廣場打卡", place: "市中心" } },
    farm: { main: { kind: "couple", label: "鄉村農場打卡", place: "鄉村農場" } },
    island: { main: { kind: "couple", label: "小島碼頭打卡", place: "小島" } },
    carshop: { main: { kind: "couple", label: "車行看車打卡", place: "車行" } },
    garden: { main: { kind: "garden", label: "後花園打卡", place: "後花園" } },
    babyshop: {
      main: { kind: "couple", label: "母嬰店打卡", place: "母嬰店" },
      maternity: { kind: "couple", label: "試穿孕婦裝打卡", place: "母嬰店" },
      baby: { kind: "couple", label: "挑嬰兒用品打卡", place: "母嬰店" },
    },
  };
  /* Check-in photos are manual: tap 拍照打卡, they raise a phone and pose,
     shutter + flash, and only then the photo lands in the album. */
  const [photoFlash, setPhotoFlash] = useState(false);
  const manualCheckin = () => {
    if (doing?.kind !== "outing") { say("先去一個地點，再點拍照打卡哦"); return; }
    const place = doing.place;
    const step = PLACE_ACTS[place][doing.step]?.step ?? "main";
    const spot = CHECKIN[place]?.[step] ?? CHECKIN[place]?.main ?? {
      kind: "couple" as PhotoKind,
      label: `${OUTINGS.find((o) => o.id === place)?.label ?? "外面"}打卡`,
      place: OUTINGS.find((o) => o.id === place)?.label ?? "外面",
    };
    unlockAudio();
    try { window.dispatchEvent(new CustomEvent("photo-pose")); } catch { /* ignore */ }
    say(`${NAME[controlWho]}舉起手機，兩個人擺好姿勢，茄子——`);
    window.setTimeout(() => {
      playShutter();
      setPhotoFlash(true);
      window.setTimeout(() => setPhotoFlash(false), 280);
      savePhoto(controlWho, spot.kind, spot.label, spot.place);
      appendJournal({
        place: spot.place,
        label: spot.label,
        caption: `${NAME[controlWho]}在${spot.place}拍下${spot.label}`,
        mood: moodFromClock(clock.hour, clock.time, weather.rain),
        who: NAME[controlWho],
      });
      say(`咔嚓！拍照打卡完成，照片已存入${NAME[controlWho]}手機相冊：${spot.place} · ${spot.label}`);
    }, 1500);
  };
  const goOut = (place: PlaceId, dest?: Destination) => {
    const destination = dest ?? destinationById(place);
    if (destination && money < destination.fee) return say(`去${destination.label}旅費要 $${destination.fee}，錢包只剩 $${money}`);
    begin({ kind: "outing", place, step: 0 });
    // At the clinic the view is on 小鼠, who works there; 小團 helps her.
    requestFollow(place === "clinic" ? "shu" : undefined);
    if (place === "it") {
      bump({ energy: -18, mood: 6 });
      if (wageClaimed || !isWorkday) say("上班啦：小團寫代碼，小鼠在旁邊一起看");
      else claimWage();
    } else if (place === "clinic") {
      say("一起去診所：小鼠照顧病人，小團幫忙（上班日小團在 IT 公司）");
    } else if (place === "clothing") {
      say("到衣服店啦：今日新款上架，休閒T恤、牛仔、正裝、晚裝，買完存衣櫃");
    } else if (place === "jewelry") {
      say("到首飾店啦：今日新款上架，項鏈、耳環、戒指、手錶，買完存衣櫃配衣服");
    } else if (place === "babyshop") {
      say("到母嬰店啦：孕婦裝、嬰兒衣服、奶瓶奶粉、尿布、嬰兒車、嬰兒床、玩具，今日新款上架，買完帶回家");
    } else if (place === "estate") {
      say("到地產商啦：看房源、預約進樣板房參觀，喜歡就簽約買房");
    } else if (place === "hospital") {
      say(pregnancy.stage === "born"
        ? "到醫院啦：去嬰兒房看寶寶，護士照顧得很好"
        : pregnancy.stage === "pregnant"
          ? `到醫院啦：小鼠懷孕 ${pregnancy.weeks} 週，產檢、B超、上課都可以`
          : "到醫院啦：婦產科掛號候診，旁邊好多懷孕的媽媽");
    } else if (place === "tcm") {
      say("到中醫院啦：候診區等護士喊名字，陳醫師在診室把脈，抓藥部抓藥付錢");
    } else if (place === "market") {
      say(MARKET_STEPS[0]!.say);
    } else if (place === "pool") {
      bump({ clean: 25, mood: 18, energy: -10 });
      say("游泳池游水，清爽開心");
    } else if (place === "gym") {
      bump({ energy: -14, mood: 12, hunger: -10 });
      say("健身房：先跑步機熱身");
    } else if (destination) {
      const visit = travelVisit.visit?.dest === destination.id ? travelVisit.visit : rollVisit(destination);
      if (travelVisit.visit?.dest !== destination.id) setTravelVisit({ visit });
      setMoney(Math.max(0, money - destination.fee));
      recordLedger(-destination.fee, `去${destination.label}旅遊旅費`, destination.place, "小團小鼠", Math.max(0, money - destination.fee));
      bump({ mood: 30, energy: -8 });
      say(`${pickLine(`arrive-${destination.id}`, destination.arrive)}。今天天氣：${visit.weather}，還遇到了${visit.person}`);
      window.setTimeout(() => showSpeech(visit.person, visit.personLine, 1.02, "#7a6a4a", "happy", 0.98), 2400);
    } else if (place === "carshop") {
      say(activeVehicle
        ? `到車行啦：${vehicleName(activeVehicle)}車牌 ${activeVehicle.plate}，${energyLabel(activeVehicle)} ${Math.round(activeVehicle.energy)}%，清潔 ${Math.round(activeVehicle.clean)}%，可以加油充電洗車，也可以再看新車`
        : "到車行啦：轎車、SUV、掀背車、小電車、電瓶車都有，挑一輛買回家停家門口");
    } else if (place === "upstairs") {
      const occ = rentalRef.current.rooms.filter((r) => r.status === "occupied").length;
      say(`上外樓梯到二樓出租層啦：五間房、兩間衛浴、客廳、廚房、洗衣區，獨立出入口${occ > 0 ? `，${occ} 間已租出，租客在二樓生活` : "，還沒有租客，去發布出租吧"}`);
    } else if (place === "garden") {
      const ready = gardenState.plots.filter((p) => plotStage(p) >= 5).length;
      say(`到後花園啦：菜畦、花圃、雞舍${ready > 0 ? `，有 ${ready} 畦成熟可以親手摘` : ""}${chickens.count > 0 ? `，${chickens.count} 隻雞在園子走動` : ""}，libie 在花邊玩`);
      if (chickens.count > 0) { unlockAudio(); playCluck(); }
    } else {
      bump({ mood: 24 });
      say("去玩：公園電影院放鬆");
    }
    /* Fans only in public places — never at home, and never where the
       two of them work （診所 / IT公司 / 中醫院 / 醫院）. The fan walks
       over in 3D, chats, signs, selfies, then posts @ them on 小紅書. */
    const FAN_PUBLIC: PlaceId[] = ["market", "clothing", "jewelry", "babyshop", "pool", "gym", "travel", "play", "estate", "mountain", "onsen", "oldtown", "city", "farm", "island", "carshop"];
    if (FAN_PUBLIC.includes(place)) {
      for (const who of ["tuan", "shu"] as const) {
        if (isInfluencer(who)) {
          say(`${NAME[who]}是網紅（粉絲 ${formatCount(followerCount(who))}），在外面可能被粉絲認出來打招呼`);
          break;
        }
      }
    }
    if (place === "market" || place === "gym") openPanel(place);
    else if (place === "estate" || place === "hospital" || place === "clothing" || place === "jewelry" || place === "tcm" || place === "babyshop" || place === "carshop" || place === "garden" || place === "upstairs" || isDestination(place)) openPanel("outing");
    else closePanel();
  };
  /** On a working day each of them is somewhere else, so there is no one thing to name. */
  const awayFor = (place: PlaceId, step: number) =>
    PLACE_ACTS[place][step]?.label ?? "在外面";
  /** Something else in the place they are in; the first one is what they came for. */
  const doThere = (place: PlaceId, step: number, _keepTry = false, pendingTry?: Partial<Record<Person, WornCombo>>) => {
    const act = PLACE_ACTS[place][step];
    if (!act) return;
    if (place === "market") return marketGo(Math.max(0, MARKET_STEPS.findIndex((m) => m.label === act.step)));
    if (place === "gym" && GYM_STEPS.some((g) => g.label === act.step)) return gymUse(GYM_STEPS.findIndex((g) => g.label === act.step));
    if (act.step === "tcm") return void (closePanel(), goTcm(0));
    if (act.step === "tcmHerbs") return void (closePanel(), goTcm(2));
    begin({ kind: "outing", place, step });
    requestFollow(place === "clinic" && step === 0 ? "shu" : undefined);
    closePanel();
    say(act.toast);
    /* Shop sequences run themselves: change behind the curtain, then come
       out to the mirror wearing it; sit and try the shoes, then stand and
       walk a few steps. The next one begins when this one is done. Any
       other tap cancels the sequence. */
    const there = (run: () => void) => { once.refs.there = run; };
    const then = (run: () => void) => { once.refs.follow = run; };
    const goStep = (name: string) => {
      const i = PLACE_ACTS[place].findIndex((a) => a.step === name);
      if (i >= 0) doThere(place, i, true);
    };
    if (place === "clothing" && act.step === "fitting") {
      there(() => setTryOn((all) => pendingTry ? { ...all, ...pendingTry } : {
        tuan: { dress: "shop-suit-black", shoes: "tuan-leather" },
        shu: { dress: "shop-gown-red", shoes: "shop-heels-silver", jewelry: "jewel-necklace-gold" },
      }));
      then(() => goStep("mirror"));
    } else if (place === "clothing" && act.step === "shoes") {
      there(() => setTryOn((all) => pendingTry ? { ...all, ...pendingTry } : {
        tuan: { ...(tryOn.tuan ?? wornCombo.tuan), shoes: "shop-sneakers-color" },
        shu: { ...(tryOn.shu ?? wornCombo.shu), shoes: "shop-heels-silver" },
      }));
      then(() => goStep("shoeWalk"));
    } else if (place === "estate" && act.step === "tourLiving") {
      then(() => goStep("tourKitchen"));
    } else if (place === "estate" && act.step === "tourKitchen") {
      then(() => goStep("tourDining"));
    } else if (place === "estate" && act.step === "tourDining") {
      // two-storey villa: ground bedrooms first, then up the stairs
      const l = getSelectedListing();
      then(() => goStep(floorsOf(l) >= 2
        ? (bedroomsOf(l) > 2 ? "tourBed3" : "tourUp1")
        : "tourBed1"));
    } else if (place === "estate" && act.step.startsWith("tourBed")) {
      // walk every real bedroom of this layout, then the bathroom
      const l = getSelectedListing();
      const n = Number(act.step.slice("tourBed".length)) || 1;
      then(() => {
        if (floorsOf(l) >= 2) goStep(n === 3 && bedroomsOf(l) > 3 ? "tourBed4" : "tourUp1");
        else goStep(n < bedroomsOf(l) ? `tourBed${n + 1}` : "tourBath");
      });
    } else if (place === "estate" && act.step === "tourUp1") {
      then(() => goStep("tourUp2"));
    } else if (place === "estate" && act.step === "tourUp2") {
      then(() => goStep("tourBath"));
    } else if (place === "jewelry" && act.step === "try") {
      there(() => setTryOn((all) => pendingTry ? { ...all, ...pendingTry } : {
        tuan: { ...(tryOn.tuan ?? wornCombo.tuan), jewelry: "jewel-watch-leather" },
        shu: { ...(tryOn.shu ?? wornCombo.shu), jewelry: "jewel-necklace-gold" },
      }));
    }
  };
  const goHome = () => {
    closePanel();
    if (driving) { say("正在開車路上呢，到了再回家"); return; }
    const babyLine = pregnancy.stage === "born"
      ? (yuesao.hiredId
        ? `小小团在家裡，月嫂${yuesaoById(yuesao.hiredId)?.name ?? ""}照看著，在嬰兒床睡得香香的`
        : "小小团在客廳嬰兒床裡睡得香香的，一直都在家等你們")
      : "";
    const arriveHome = () => {
      if (workday) { goActivity("sofa", "今天先回家，窩在沙發休息"); }
      else begin(null);
      setArrival("walk"); // the next way begins on foot again
      store("home-arrival", "walk");
      if (babyLine) window.setTimeout(() => say(`回到家啦，libie 在門口迎接。${babyLine}`), 7600);
    };
    if (arrival === "vehicle" && activeVehicle && out) {
      const model = vehicleModel(activeVehicle.modelId)!;
      driveTrip(model.shape, activeVehicle.color, model.kind, carSpotHere(), parkingOf("home"), arriveHome, "家");
      return;
    }
    if (arrival === "bus" && out) {
      driveTrip("bus", "#7fb3b0", "bus", carSpotHere(), parkingOf("home"), arriveHome, "家");
      return;
    }
    arriveHome();
    say(babyLine ? `回家囉。${babyLine}` : "回家囉");
  };
  const marketGo = (step: number) => {
    closePanel();
    const at = doing?.kind === "outing" && doing.place === "market" ? doing.step : null;
    if (step > MARKET_HOME) return begin(null);
    begin({ kind: "outing", place: "market", step });
    requestFollow();
    if (step === MARKET_HOME - 1 && at !== step) {
      setMoney((m) => Math.max(0, m - 65));
      recordLedger(-65, "超市買菜結帳", "超市", "小團小鼠", Math.max(0, money - 65));
    }
    if (step === MARKET_HOME) setFridgeStock({ leftover: 2, fruit: 4, yogurt: 3, drink: 5, ingredient: 4 });
    const byCar = arrival === "vehicle" && activeVehicle && vehicleKind(activeVehicle) !== "ebike";
    if (step === MARKET_HOME - 1 && byCar) {
      say(pickLine("trunk-load", [
        "結帳完推購物車到車邊，打開後備箱，菜一袋袋放進車裡，關好後備箱",
        "推車到停車位，後備箱打開，蔬菜水果肉類一袋袋碼好",
        "買好的東西放進後備箱，推車還回去，上車回家",
      ]));
      window.setTimeout(() => {
        try { window.dispatchEvent(new CustomEvent("trunk-open", { detail: true })); } catch { /* ignore */ }
      }, 600);
      window.setTimeout(() => {
        try { window.dispatchEvent(new CustomEvent("trunk-open", { detail: false })); } catch { /* ignore */ }
      }, 4200);
    } else if (step === MARKET_HOME && byCar) {
      say(pickLine("trunk-home", [
        "開車到家，打開後備箱把菜拿出來，搬進廚房放冰箱和櫃子",
        "停好車開後備箱，一袋袋提進廚房，食材歸位冰箱補滿",
        "後備箱的菜搬進屋啦，冰箱櫃子都放好，今晚做大餐",
      ]));
      window.setTimeout(() => {
        try { window.dispatchEvent(new CustomEvent("trunk-open", { detail: true })); } catch { /* ignore */ }
      }, 800);
      window.setTimeout(() => {
        try { window.dispatchEvent(new CustomEvent("trunk-open", { detail: false })); } catch { /* ignore */ }
      }, 4600);
    } else if (step === MARKET_HOME && arrival !== "vehicle") {
      say(pickLine("carry-home", [
        "手提袋子走回家，食材放進冰箱補貨完成",
        "提著購物袋回家，菜放冰箱、乾貨放櫃子",
      ]));
    } else {
      say(MARKET_STEPS[step]!.say);
    }
  };
  const gymUse = (step: number) => {
    closePanel();
    begin({ kind: "outing", place: "gym", step });
    requestFollow();
    say(GYM_STEPS[step]!.say);
    recordWorkout.mutate(1);
  };

  /* ---- the Chinese medicine room: one patient after the other ---- */
  const tcmThere = doing?.kind === "outing" && doing.place === "clinic" && (PLACE_ACTS.clinic[doing.step]?.step ?? "").startsWith("tcm");
  const tcmTreating = tcmThere && doing.kind === "outing" && PLACE_ACTS.clinic[doing.step]?.step === "tcmTreat";
  const patient = TCM_PATIENTS[tcmPatient]!;
  const patientVisit = tcmVisit(patient, tcmVisits[patient.name] ?? 0);
  const patientGrams = patientVisit.herbs.reduce((a, h) => a + h.grams, 0);
  const tcmLine = (stage: number) => [
    `陳醫師給${patient.name}把脈，${patientVisit.pulse}，是${patientVisit.constitution}。`,
    `按體質開${patientVisit.formula}，藥材和份量都和別人不一樣。`,
    `藥師小青抓藥，${patientVisit.herbs.map((h) => `${h.name}${h.grams}克`).join("，")}。`,
    `銅秤稱藥，一副共${patientGrams}克，稱得準準的。`,
    `包成${patient.packet}，寫上名字和煎法。`,
    `${patient.name}的藥包好了，記得按時煎藥。`,
  ][stage]!;
  /** Which corner of the room a stage happens in. */
  const tcmStep = (stage: number) => Math.max(0, PLACE_ACTS.clinic.findIndex((a) => a.step === (stage < 2 ? "tcm" : "tcmHerbs")));
  const goTcm = (stage: number, who = tcmPatient) => {
    setTcmPatient(who);
    setTcmStage(stage);
    unlockHomeAudio();
    begin({ kind: "outing", place: "clinic", step: tcmStep(stage) });
    requestFollow("shu");
  };
  /** Says it aloud too, once the stage has changed. */
  const saidTcm = useRef("");
  useEffect(() => {
    const key = tcmThere && !tcmTreating ? `${tcmPatient}.${tcmStage}` : "";
    if (key === saidTcm.current) return;
    saidTcm.current = key;
    if (!key) return;
    speak(tcmLine(tcmStage), { pitch: tcmStage >= 2 && tcmStage <= 4 ? 1.25 : 0.8, emotion: "calm" });
    say(tcmLine(tcmStage));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tcmThere, tcmTreating, tcmPatient, tcmStage]);

  /* ---- what is going on, and when it is over ---- */
  const sweatAt = footTemp === "很熱" ? 9 : footTemp === "熱" ? 12 : 15;
  const soaking = doing?.kind === "foot" || doing?.kind === "cupping" || doing?.kind === "guasha" || doing?.kind === "acupuncture" ? doing : null;
  const soakTotal = soaking?.kind === "foot" ? 15 : soaking?.kind === "acupuncture" ? 12 : soaking?.kind === "guasha" ? 8 : 10;
  const soakDone = soaking !== null && soaking.min >= soakTotal;
  const soakKind = soaking && !soakDone && !moment && !libieAction ? soaking.kind : null;
  useEffect(() => {
    if (!soakKind || !settled) return;
    const t = setInterval(
      () => setDoing((d) => (d?.kind === soakKind ? { ...d, min: d.min + 1 } : d)),
      700,
    );
    return () => clearInterval(t);
  }, [soakKind, settled]);
  useEffect(() => {
    if (!soakDone) return;
    bump({ energy: 10, mood: 10 });
    say(soaking?.kind === "foot" ? "泡腳完成，出汗啦" : soaking?.kind === "guasha" ? "刮痧完成，紅紫痧痕都出來了" : soaking?.kind === "acupuncture" ? "針灸完成，慢慢起針" : "拔罐完成，留下圓印");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soakDone]);

  /** Name, state and way to stop of what they are busy with. Machines tell their own state below. */
  const doingText = ((): { label: string; detail: string; end: string } | null => {
    switch (doing?.kind) {
      case "cook":
        return doing.dish
          ? { label: `做${doing.dish.name}`, detail: `${doing.step + 1}/${COOK_STEPS.length} ${COOK_STEPS[doing.step]?.label ?? ""}`, end: "結束" }
          : { label: "洗碗", detail: "", end: "結束" };
      case "tv": return { label: "看電視", detail: `${TV_CHANNELS[tvFilm]?.name ?? "酷播"} · 第 ${tvEpisode(tvFilm, clock.dateKey).episode} 集${tvPlaying ? "" : " · 暫停"}`, end: "關電視" };
      case "roundSofa": return { label: "坐圓沙發", detail: doing.mode === "phone" ? "刷手機" : "看書", end: "起來" };
      case "foot": return { label: "泡腳", detail: soakDone ? "泡好了" : `${doing.min}/15 分`, end: "結束" };
      case "cupping": return { label: "拔罐", detail: soakDone ? "拔好了" : `${doing.min}/10 分`, end: "結束" };
      case "guasha": return { label: "刮痧", detail: soakDone ? "刮好了" : `${doing.min}/8 分`, end: "結束" };
      case "acupuncture": return { label: "針灸", detail: soakDone ? "扎好了" : `${doing.min}/12 分`, end: "結束" };
      case "groom": return { label: "洗漱護膚", detail: GROOM_STEPS.find((s) => s.id === doing.mode)?.label ?? "", end: "結束" };
      case "toilet": return { label: "上廁所", detail: TOILET_STEPS.find((s) => s.id === doing.stage)?.label ?? "", end: "結束" };
      case "shower": return { label: "洗澡", detail: SHOWER_LABEL[doing.stage], end: "結束" };
      case "nap": return { label: "小睡", detail: "睡一下就起來", end: "起床" };
      case "snack": return { label: "吃點東西", detail: doing.got ? "坐在餐桌旁" : "去冰箱拿", end: "結束" };
      case "outing":
        return doing.place === "market"
          ? { label: "超市", detail: `${doing.step + 1}/${MARKET_STEPS.length} ${MARKET_STEPS[doing.step]?.label ?? ""}`, end: out ? "回家" : "結束" }
          : doing.place === "gym"
            ? { label: "健身房", detail: (GYM_STEPS[doing.step] ?? PLACE_ACTS.gym[doing.step])?.label ?? "", end: "回家" }
            : tcmTreating ? { label: patient.name, detail: patientVisit.treatment.split("（")[0]!, end: "回家" }
            : tcmThere ? { label: patient.name, detail: `${tcmStage + 1}/${TCM_STAGES.length} ${TCM_STAGES[tcmStage]}`, end: "回家" }
            : { label: OUTINGS.find((o) => o.id === doing.place)?.at ?? "", detail: awayFor(doing.place, doing.step), end: "回家" };
      default: return null;
    }
  })();
  const bedtime = clock.hour >= 20 || clock.hour < 7;
  const finishBath = () => {
    /* Skipping straight to dressing still leaves the clothes and the
       used towels; whatever is not in the basket yet goes in now. */
    const inBasket = dirtyCount + finishBathLaundry();
    begin(null);
    if (bedtime) putOnPajamas(); // in the daytime they put their day clothes back on
    bump({ clean: 35, mood: 10 });
    say(`洗得香香的，換上${bedtime ? "睡衣" : "乾淨衣服"}，髒衣籃現在 ${inBasket} 件`);
  };
  const endDoing = () => {
    if (!doing) return;
    if (out) return goHome();
    if (panel === "tv" || panel === "soak") closePanel();
    if (doing.kind === "shower" && doing.stage !== "undress") return finishBath();
    if (doing.kind === "tv") { setTvPlaying(false); persistTv(tvFilm, tvSeconds); stopSpeech(); }
    if (doing.kind === "drink") {
      if (cupReady) bump({ energy: 12, mood: 6 });
      setMaking(null);
      if (teaNext) { setTeaNext(null); setKettle(null); }
    }
    if (doing.kind === "groom" || doing.kind === "toilet") bump({ clean: 6 });
    begin(null);
    const line =
      doing.kind === "cook" ? (doing.dish && doing.step < COOK_STEPS.length - 1 ? `${doing.dish.name}先不做了` : "碗筷收拾好了")
      : doing.kind === "tv" ? "電視關了"
      : doing.kind === "roundSofa" ? "起來啦，圓沙發慢慢停下來"
      : doing.kind === "foot" ? "擦乾腳，舒服多了"
      : doing.kind === "cupping" ? "罐取下了，圓印慢慢消退"
      : doing.kind === "guasha" ? "刮痧結束，痧痕慢慢消退，多喝溫水"
      : doing.kind === "acupuncture" ? "針都起出來了，按住針孔休息一下"
      : doing.kind === "groom" ? "護膚完成，兩人閃閃發亮"
      : doing.kind === "toilet" ? "洗好手出來了"
      : doing.kind === "nap" ? "睡醒啦，精神好多了"
      : doing.kind === "drink" && making ? (cupReady ? "喝完啦" : "先不喝了")
      : null;
    if (line) say(line);
  };
  /* ---- the next step of what takes several ---- */
  const loadWasher = () => {
    if (!laundryFree) return;
    if (dirtyCount < 1) return say("髒衣籃是空的，沒有要洗的");
    begin({ kind: "laundry" });
    setLaundry("open");
    say(dirtyCount > LAUNDRY_LOAD ? `拿 ${LAUNDRY_LOAD} 件來洗，籃裡還剩 ${dirtyCount - LAUNDRY_LOAD} 件` : `把髒衣籃 ${dirtyCount} 件衣服拿來了`);
  };
  const washClothes = () => {
    begin({ kind: "laundry" });
    setLaundry("washing");
    setLaundryMin(0);
    if (dirtyCount > 0) changeDirty.mutate({ delta: -Math.min(LAUNDRY_LOAD, dirtyCount) });
    say("關門，滾筒轉起來，泡沫冒出來");
  };
  const hangClothes = () => { begin({ kind: "laundry" }); setLaundry("hanging"); say("把衣服晾到陽台晾衣架上"); };
  const dryClothes = () => { begin({ kind: "laundry" }); setLaundry("drying"); setLaundryMin(0); say("衣服隨風擺動，慢慢晾乾"); };
  const laundryNext: { label: string; run: () => void; after?: number } | null =
    laundry === "open" ? { label: "關門開洗", run: washClothes, after: 6 }
    : laundry === "done" ? { label: "去晾", run: hangClothes }
    : laundry === "hanging" ? { label: "晾好了", run: dryClothes, after: 11 }
    : null;
  const doLaundry = () => {
    if (laundryFree) loadWasher();
    else if (laundryNext) laundryNext.run();
    else say(laundryText[laundry]);
  };
  const takeFood = () => {
    setMicrowave("off");
    bump({ hunger: 42, mood: 8 });
    goActivity("eat", "取餐開吃，飽腹恢復");
  };
  const heatFood = () => {
    if (microwave === "done") return takeFood();
    if (microwave === "on") return say("還在加熱，等一下下");
    begin({ kind: "microwave" });
    setMicrowave("on");
    say("把飯放進微波爐加熱");
  };
  /** `after`: seconds until it goes on by itself, counted from when they are there. */
  const nextStep = ((): { label: string; run: () => void; after?: number } | null => {
    switch (doing?.kind) {
      case "cook": {
        const next = doing.dish && COOK_STEPS[doing.step + 1];
        return next ? { label: next.label, run: () => startCook(doing.dish, doing.step + 1), after: COOK_SECONDS[doing.step] } : null;
      }
      case "groom":
        return doing.mode === "toner" ? { label: "面霜", run: () => groom("cream"), after: 9 } : doing.mode === "cream" ? { label: "面膜", run: () => groom("mask"), after: 9 } : null;
      case "toilet":
        return doing.stage === "sit" ? { label: "擦擦", run: () => begin({ kind: "toilet", stage: "wipe" }), after: 14 }
          : doing.stage === "wipe" ? { label: "沖水", run: () => begin({ kind: "toilet", stage: "flush" }), after: 5 }
          : doing.stage === "flush" ? { label: "洗手", run: () => begin({ kind: "toilet", stage: "wash" }), after: 4 } : null;
      case "shower":
        return doing.stage === "undress" ? { label: "沖澡", run: () => setShower("scrub"), after: 5 }
          : doing.stage === "scrub" ? { label: "擦乾", run: () => setShower("dry"), after: 22 }
          : { label: bedtime ? "換睡衣" : "穿好衣服", run: finishBath, after: 8 };
      case "laundry": return laundryNext;
      case "microwave": return microwave === "done" ? { label: "拿去吃", run: takeFood } : null;
      case "outing":
        if (tcmTreating) return { label: TCM_STAGES[2], run: () => goTcm(2) };
        if (tcmThere) return tcmStage < TCM_STAGES.length - 1 ? { label: TCM_STAGES[tcmStage + 1]!, run: () => goTcm(tcmStage + 1) } : { label: "再來一副", run: () => goTcm(0) };
        if (doing.place !== "market") return null;
        return out ? { label: MARKET_STEPS[doing.step + 1]!.label, run: () => marketGo(doing.step + 1), after: once.outOver ? 1.2 : doing.step === 0 ? MARKET_FIRST : 150 } : null;
      default: return null;
    }
  })();
  const groom = (mode: (typeof GROOM_STEPS)[number]["id"]) => {
    begin({ kind: "groom", mode });
    say(GROOM_STEPS.find((g) => g.id === mode)!.say);
  };
  const stepRef = useRef(nextStep);
  stepRef.current = nextStep;
  const stepKey = nextStep?.after ? `${doing?.kind} ${nextStep.label} ${nextStep.after}` : "";
  useEffect(() => {
    // What they do on their own meanwhile, or a moment with each other, comes first.
    if (INSPECT_MODE || !stepKey || !settled || moment || libieAction) return;
    const t = window.setTimeout(() => stepRef.current?.run(), (stepRef.current?.after ?? 10) * 1000);
    return () => window.clearTimeout(t);
  }, [stepKey, settled, moment, libieAction]);

  /* Short things end by themselves a moment after they are finished, once
     their sheet is closed, so nobody stands at the washer or the basin
     for the rest of the day. */
  const over = settled && !moment && !libieAction && (
    soakDone || (doing?.kind === "groom" && nextStep === null) || doing?.kind === "nap" || doing?.kind === "roundSofa" || (doing?.kind === "snack" && doing.got) ||
    (doing?.kind === "toilet" && doing.stage === "wash") ||
    (doing?.kind === "cook" && doing.step === COOK_STEPS.length - 1) ||
    (doing?.kind === "laundry" && laundry !== "open" && laundry !== "hanging") ||
    (doing?.kind === "microwave" && microwave !== "on") ||
    (doing?.kind === "drink" && !brewing && !kettleHeating) ||
    (doing?.kind === "outing" && !out));
  /** Over by itself: they are told what suits next. */
  const finishDoing = () => {
    const news = doingText && !out ? { label: doingText.label, uses: usesAfter(doing?.kind ?? "") } : null;
    endDoing();
    if (news) once.setDone(news);
  };
  const endRef = useRef(finishDoing);
  endRef.current = finishDoing;
  const overUnwatched = over && panel !== "soak";
  const lingers = doing?.kind === "nap" ? 45_000 : doing?.kind === "roundSofa" ? Number(LASTS.roundSofa) * 1000 : 9000;
  useEffect(() => {
    if (!overUnwatched || INSPECT_MODE) return;
    const t = window.setTimeout(() => endRef.current(), lingers);
    return () => window.clearTimeout(t);
  }, [overUnwatched, lingers]);
  useEffect(() => {
    // Whatever they took out of the fridge is eaten at the table.
    if (doing?.kind !== "snack" || doing.got || !settled) return;
    const t = window.setTimeout(() => setDoing((d) => (d?.kind === "snack" ? { ...d, got: true } : d)), 2600);
    return () => window.clearTimeout(t);
  }, [doing, settled]);
  useEffect(() => {
    // A moment with libie lasts ten seconds from when they are there, longer while the sheet is open.
    if (!libieAction || !settled) return;
    const t = window.setTimeout(() => setLibieAction(null), 10_000);
    return () => window.clearTimeout(t);
  }, [libieAction, settled, panel]);
  useEffect(() => {
    if (!libieComes) return;
    const t = window.setTimeout(() => setLibieComes(false), 16_000);
    return () => window.clearTimeout(t);
  }, [libieComes]);
  useEffect(() => {
    // A hug is a hug from when they are really there.
    if (!moment || !settled) return;
    const t = window.setTimeout(() => setMoment(null), COUPLE[moment].seconds * 1000);
    return () => window.clearTimeout(t);
  }, [moment, settled]);
  useEffect(() => {
    // Someone sent to a bare piece of floor, a door or a window goes back to what they were doing after a while.
    const timers = (["tuan", "shu"] as const).map((who) => {
      const to = walk[who];
      const stays = to === undefined || (typeof to === "string" && !/^(door|window):/.test(to));
      return stays ? 0 : window.setTimeout(() => leaveWalk(who), typeof to === "string" ? 22_000 : 120_000);
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [walk]);

  /* ---- time passing ---- */
  const lifeRef = useRef({ stats, sick, resolved: acting, doing });
  lifeRef.current = { stats, sick, resolved: acting, doing };
  useEffect(() => {
    if (INSPECT_MODE) return; // frozen frame: no stat decay timer
    const timer = window.setInterval(() => {
      const { stats: st, sick: ill, resolved: activity, doing: busy } = lifeRef.current;
      // Sleeping rests, eating fills and bathing cleans; the rest wears off.
      const now = busy === null ? activity : null;
      const next = {
        energy: percent(st.energy + (now === "sleep" ? 6 : -2)),
        hunger: percent(st.hunger + (now === "eat" ? 8 : -3)),
        clean: percent(st.clean + (now === "spa" ? 8 : -1)),
        mood: percent(st.mood + (now === "sofa" || now === "cat" || now === "balcony" || busy?.kind === "tv" ? 2 : -1)),
      };
      setStats(next);
      if (st.energy >= 35 && next.energy < 35) say("睏了，喝杯咖啡或小睡一下", "nap");
      if (st.hunger >= 35 && next.hunger < 35) say("餓了，吃點東西吧", "snack");
      if (!ill && now !== "sleep" && next.energy < 30 && Math.random() < 0.25) {
        setSick(true);
        say("有點不舒服，喝杯養生茶休息一下", "medicine");
      }
      setLibieStats((cat) => ({
        hunger: percent(cat.hunger - 3),
        mood: percent(cat.mood - 1),
        coat: percent(cat.coat - 1),
        litter: percent(cat.litter - 4),
      }));
    }, 45000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const wakeUp = (who: Who) => {
    // Up means out of bed too, even at night: whoever got up sits down on the sofa.
    if (doing?.kind === "nap") begin(null);
    if (resolved === "sleep" && doing === null) {
      if (saved === "sleep" && routine.activity !== "sleep") saveActivity("auto");
      else setSolo((all) => ({ ...all, [who]: "sofa" }));
    }
    say(`${NAME[who]}起床啦，${NAME[who === "tuan" ? "shu" : "tuan"]}手機收到通知`, "greet");
  };
  const wakeRef = useRef(wakeUp);
  wakeRef.current = wakeUp;
  useEffect(() => {
    // 7am wake-up phone notification, once a day (never in inspect
    // mode: its timers and notices would hold the capture unsettled)
    if (INSPECT_MODE || clock.hour !== 7) return;
    const key = `home-wake-${clock.dateKey}`;
    if (readStored(key)) return;
    store(key, "1");
    wakeRef.current("shu");
    const t = setTimeout(() => wakeRef.current("tuan"), 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock.hour]);
  useEffect(() => {
    // wages land automatically after 17:00 on a workday (frozen in
    // inspect mode, like every other non-essential timer/notice)
    if (!INSPECT_MODE && clock.hour >= 17 && dailyWage > 0 && !wageClaimed) claimWage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock.hour, dailyWage, wageClaimed]);

  const dayPart = useRef(routine.label);
  useEffect(() => {
    if (dayPart.current === routine.label) return;
    dayPart.current = routine.label;
    once.newPart();
    // The day moves on: nobody stays out, on the round chair or where they were sent. Work in hand is finished first.
    setWalk({});
    setOwn({});
    setSolo({});
    if (doing && ["outing", "roundSofa", "tv"].includes(doing.kind)) begin(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routine.label]);

  /* ---- where everyone is ---- */
  /* Looking into the fridge or the wardrobe: whoever is operated goes there, and comes back when the sheet is closed. */
  /* Office and clinic during working hours count as out too: the way home shows there as well. */
  const atWork = workday && doing === null && !solo[controlWho] && !own[controlWho] && !libieAction && isOfficeDay(clock.weekday);
  const errand: SpotId | null =
    panel === "npc" && npcId && (out || atWork) ? `visitor:${npcId}` as SpotId
    : out || atWork || doing?.kind === "cupping" ? null
    : panel === "snack" ? `fridge.${controlWho}` as SpotId : panel === "clothes" ? `wardrobe.${controlWho}` as SpotId : null;
  const going: typeof walk = errand ? { ...walk, [controlWho]: errand } : walk;
  const since = useSince(doing, once, settled);
  const situation: Situation = {
    activity: acting, finished: once.baseDone && !once.resting && doing === null, jobs: once.jobs, over: once.outside,
    workday: workday ? { tuan: isOfficeDay(clock.weekday) ? "office" : "desk", shu: isOfficeDay(clock.weekday) ? "clinic" : "sofa" } : null,
    doing, solo, catCare: libieAction, walk: going,
    hour: clock.hour,
    beat: INSPECT_MODE ? 0 : Math.max(0, Math.floor((Date.now() - since.at) / 28000)),
    tv: tvPlaying,
    gaming: pcMode === "game",
    /* Meals follow the clock: breakfast (07:00-09:00) is always milk
       and bread; lunch/dinner take that weekday's dish from the weekly
       recipe board (dayIndex Monday=0), falling back to the daily
       rotation only when the board has nothing for the day. */
    dish: clock.hour >= 7 && clock.hour < 9
      ? "牛奶麵包"
      : syncData.data?.recipes[({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 } as Record<string, number>)[clock.weekday] ?? 0]?.dish
        || DISHES[clock.dayIndex % DISHES.length]!.id,
    fitness: fitnessMode, intensity,
    drink: making ? { variant: CUP[making.kind], ready: cupReady } : null,
    kettleOn: kettleHeating,
    microwaveOn: microwave === "on" && heaterThere,
    fridgeOpen: panel === "snack" && !out,
    laundry,
    sweating: soaking?.kind === "foot" && soaking.min >= sweatAt,
    soakDone, cupCount, cupPart, dirtyCount,
    litterClean: libieStats.litter >= 80,
  };
  /** What they do by the tables, and over it what a tap asked of one of them or of both for a while. */
  const scene = useStable<Scene3D>(((): Scene3D => {
    const base = sceneFor(situation);
    const next: Scene3D = { ...base, again };
    if (libieComes && !libieAction) next.cat = sceneFor({ ...situation, doing: null, solo: {}, catCare: "come" }).cat;
    if (doing?.kind === "outing" && doing.place === "gym" && !GYM_STEPS[doing.step] && next.tuan.spot.startsWith("gym/") && !next.tuan.spot.startsWith("gym/rest")) {
      const act = PLACE_ACTS.gym[doing.step];
      if (act) for (const who of ["tuan", "shu"] as const) next[who] = { spot: `gym/${act.step}.${who}` as SpotId, ...act[who], action: act[who].action ?? null };
    }
    if (libieAction && catBy) {
      const mate = other(catBy);
      const doer = CAT_DOER[libieAction];
      const does = base[doer ?? catBy];
      next[catBy] = { ...does, spot: does.spot.replace(/^cat\.\w+$/, `cat.${catBy}`) as SpotId, ...(libieAction === "come" && { action: "callCat" as const }) };
      next[mate] = sceneFor({ ...situation, catCare: null })[mate];
    }
    for (const who of ["tuan", "shu"] as const) {
      const mine = own[who];
      if (mine) next[who] = mine.scene;
    }
    if (moment) {
      const { action } = COUPLE[moment];
      const [a, b] = [base.tuan, base.shu];
      const beside = a.spot.slice(0, a.spot.lastIndexOf(".")) === b.spot.slice(0, b.spot.lastIndexOf("."));
      if (moment === "talk" && beside && !walk.tuan && !walk.shu) {
        next.tuan = { ...a, action };
        next.shu = { ...b, action };
      } else {
        next.tuan = { spot: "mate.tuan", action, needs: "mate" };
        next.shu = { spot: "mate.shu", action, needs: "mate" };
      }
    } else if (panel === "phone") {
      const me = next[controlWho];
      if (LIGHT.has(me.action) && !me.effects?.zzz && !["spa", "swim", "prone", "sleep"].includes(me.pose ?? "") && !/^(spa|bed)\./.test(me.spot)) next[controlWho] = { ...me, action: "phone" };
    }
    return next;
  })());
  const drink = useStable(making ? { kind: making.kind, phase: making.phase } : null);

  /* Arrived: the 3D home reports each of them; without a report 30 s are
     enough for the longest way at home, errands included, and 150 s for one through the town.
     Someone who went elsewhere is not waited for. */
  const [arrived, setArrived] = useState<Partial<Record<Who, SpotId>>>({});
  const places = `${scene.tuan.spot} ${scene.shu.spot}`;
  const [waitedFor, setWaitedFor] = useState("");
  const areas = `${placeOf(scene.tuan.spot) ?? ""} ${placeOf(scene.shu.spot) ?? ""}`;
  const cameFrom = useRef(areas);
  useEffect(() => {
    if (INSPECT_MODE) return;
    const t = window.setTimeout(() => setWaitedFor(places), areas === cameFrom.current ? 30_000 : 150_000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places]);
  const there = waitedFor === places ||
    (["tuan", "shu"] as const).every((who) => (!moment && Boolean(solo[who] || going[who] || own[who])) || arrived[who] === scene[who].spot);
  useEffect(() => {
    setSettled(there);
    if (there) cameFrom.current = areas;
  }, [there, areas]);
  const ownThere = (["tuan", "shu"] as const).filter((who) => own[who]?.seconds && arrived[who] === own[who]!.scene.spot).join();
  useEffect(() => {
    if (!ownThere) return;
    const timers = (ownThere.split(",") as Who[]).map((who) => window.setTimeout(() => leaveWalk(who), (own[who]?.seconds ?? 10) * 1000));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownThere]);
  useOnceFlow(once, {
    frozen: INSPECT_MODE, resolved, auto: saved === "auto", doing, free: doing === null && !moment && !libieAction, moment: moment !== null, settled, since, solo,
    at: { tuan: arrived.tuan === scene.tuan.spot, shu: arrived.shu === scene.shu.spot }, office: workday && doing === null && isOfficeDay(clock.weekday),
    me: controlWho, panel, hasNext: nextStep !== null, label: doingText?.label ?? "", endSolo, say,
    cook: () => startCook(dishToday()), dishes: () => startCook(null, COOK_STEPS.length - 1), goOn: (at, step) => setDoing({ kind: "outing", place: at, step }),
    leaveBath: () => { // out of the water, dressed again; what they took off is in the basket
      if (once.chosen) finishBathLaundry();
      if (bedtime) putOnPajamas();
      say(`洗得香香的，換上${bedtime ? "睡衣" : "乾淨衣服"}`);
    },
  });

  /* The place the operated character is in, for the title and what can be
     done there. It stands still while that sheet is open: the buttons
     must not change under the finger because someone walks by a door. */
  const heading = walk[controlWho];
  const bound: Here | null = Array.isArray(heading) ? roomAt(heading[0], heading[1]) : roomOfSpot(heading ?? scene[controlWho].spot);
  const roomNow: Here =
    bound !== null && !HOME_ROOMS.some((r) => r.id === bound) ? bound // out: the last room at home says nothing
    : sceneRoom && sceneRoom.who === controlWho && sceneRoom.room !== "out" ? sceneRoom.room : bound ?? "livingRoom";
  const hereRef = useRef({ who: controlWho, room: roomNow });
  if (panel !== "do" || hereRef.current.who !== controlWho) hereRef.current = { who: controlWho, room: roomNow };
  const here = hereRef.current.room;
  const homeRoom = HOME_ROOMS.find((r) => r.id === here)?.id ?? null; // null when out
  const place = homeRoom === null ? (here as PlaceId) : null;
  const hereLabel = homeRoom ? ROOM_LABEL[homeRoom] : OUTINGS.find((o) => o.id === here)?.at ?? "外面";

  /* ---- everything that can be started, by its name in interact.ts ---- */
  const plain = doing === null && libieAction === null;
  /** Both of them; the whole of it from the start. */
  const all = (run: () => void) => () => { run(); closePanel(); };
  const screen = (mode: typeof pcMode, line: string, page?: PanelId) => () => {
    setPcMode(mode);
    goActivity("work", line);
    if (page) openPanel(page);
    else closePanel();
  };
  const couple = (id: CoupleId) => () => {
    stepAway("tuan");
    stepAway("shu");
    setMoment(id);
    bump({ mood: 8 });
    say(COUPLE[id].line);
    closePanel();
  };
  /** Tapped at libie, or by one alone: the other is left in peace. */
  const care = (id: CatCare) => (t?: TapTarget) => { careForLibie(id, t || onlyOne ? controlWho : null); closePanel(); };
  const takePicture = () => {
    closePanel();
    unlockHomeAudio();
    onPhoneEvent({ kind: "photo", name: "相機" });
    window.setTimeout(() => { playShutter(); savePhoto(controlWho, "couple", "小團小鼠合照"); }, 1400);
    say("茄子！合照存進相冊了");
  };
  const callHome = () => {
    closePanel();
    const mate = NAME[other(controlWho)];
    setCallState({ phase: "talking", video: false });
    window.setTimeout(() => setCallState(null), 9000);
    say(`打給${mate}：下班一起吃飯呀`);
  };
  /** Which step of cooking belongs to the piece that was tapped. */
  const COOK_AT: Record<string, number> = { "kitchen-run": 0, "chopping-board": 1, island: 1, pan: 2, pot: 2, "rice-cooker": 3 };
  const takeMedicine = () => {
    makeDrink("wellness-tea", "紅棗枸杞菊花養生茶");
    setSick(false);
    bump({ energy: 15, mood: 10 });
    say("喝養生茶吃藥，舒服多了");
    closePanel();
  };
  const deepSleep = () => {
    setStats((st) => ({ ...st, energy: 100 }));
    setSick(false);
    choose("sleep", "深睡一夜，精神滿格");
  };
  const standUp = () => {
    closePanel();
    if (solo[controlWho] || own[controlWho] || walk[controlWho]) { endSolo(controlWho); leaveWalk(controlWho); }
    else if (doing) endDoing();
    else if (saved !== "auto") goActivity("auto");
    else goAlone(controlWho, "sofa");
  };
  const chair = (patch: Partial<Extract<Doing, { kind: "roundSofa" }>>, line: string) => () => {
    if (doing?.kind === "roundSofa") begin({ ...doing, ...patch });
    say(line);
    closePanel();
  };
  const babySection = () => {
    if (pregnancy.stage !== "born") return null;
    const acts: [string, string][] = [["hug", "抱抱"], ["feed", "餵奶"], ["nappy", "換尿布"], ["sleep", "哄睡"], ["play", "逗笑"], ["bath", "洗澡"], ["song", "唱歌"], ["photo", "拍照"], ["stroll", "推車散步"]];
    return (
      <section aria-label="和小小团互動" className="mt-4">
        <h3 className="text-base font-semibold">和{babyName.name}互動</h3>
        <p className="mt-1 text-sm text-dim">小小团在家裡：白天在客廳嬰兒床，晚上在主臥。點寶寶也有圓按鈕。親密度 {babyBond.bond}，陪玩 {babyBond.plays} 次。</p>
        <p className="mt-1 text-sm">用品庫存：尿布 {babySupplies.nappy} · 奶粉 {babySupplies.formula} · 濕巾 {babySupplies.wipes} · 寶寶衣服 {babySupplies.clothes}
          {(babySupplies.nappy <= 3 || babySupplies.formula <= 3 || babySupplies.wipes <= 3 || babySupplies.clothes <= 3)
            ? " —— 有用品快用完了！" : ""}</p>
        <div className="mt-2">
          <button type="button" className="press rounded-full bg-tile px-4 py-2 text-sm font-medium" onClick={() => { closePanel(); depart("babyshop", "walk"); }}>去母嬰店買寶寶用品</button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {acts.map(([id, label]) => (
            <button key={id} type="button" className="press rounded-full bg-tile px-4 py-2 text-sm font-medium" onClick={() => babyPlay(id)}>{label}</button>
          ))}
        </div>
      </section>
    );
  };
  const babyPlay = (kind: string) => {
    if (pregnancy.stage !== "born") { say("寶寶還沒出生，先好好養胎"); return; }
    if (place) { say("回家再陪寶寶玩"); return; }
    closePanel();
    const hour = localNow().hour;
    const day = hour >= 7 && hour < 22;
    const mood = (m: string) => window.dispatchEvent(new CustomEvent("baby-mood", { detail: m }));
    const heldFlag = (on: boolean) => { try { on ? localStorage.setItem("home-held-baby", "1") : localStorage.removeItem("home-held-baby"); } catch { /* ignore */ } };
    const spots = day ? { tuan: "sofa.tuan" as const, shu: "sofa.shu" as const } : { tuan: "bed.tuan" as const, shu: "bed.shu" as const };
    const lines: Record<string, [string[], string[], string]> = {
      hug: [["小小团，媽媽抱抱，貼著胸口最安心", "來，抱緊緊，寶寶身上奶香奶香的"], ["爸爸也抱一下，小小团小小一團好軟", "托著頭托著屁股，這樣抱最穩"], "awake"],
      feed: [["慢慢喝，喝完拍拍嗝", "小小团餓了吧？媽媽餵你"], ["爸爸在旁邊看著，喝得好香", "小小团小嘴巴一動一動的，好可愛"], "awake"],
      nappy: [["給小小团換乾淨尿布，清清爽爽", "小屁股擦乾淨，舒服了"], ["爸爸遞尿布，媽媽手好巧", "換好了，不哭不鬧真乖"], "awake"],
      sleep: [["噓，睡吧，媽媽在旁邊", "搖一搖，眼睛閉上了"], ["爸爸輕輕拍，睡得好香", "放回嬰兒床，蓋好小被子"], "sleep"],
      play: [["逗逗小小团，笑一個給媽媽看", "小小团小手揮揮，是不是認得媽媽"], ["爸爸做鬼臉，小小团笑了", "咯咯笑出聲了，真好聽"], "awake"],
      bath: [["小小团，水溫剛剛好，慢慢洗", "小腳丫踢水，好開心"], ["爸爸扶著，媽媽洗頭髮", "洗香香了，擦乾包好"], "awake"],
      song: [["小星星，一閃一閃亮晶晶", "媽媽唱歌，小小团聽得入神"], ["爸爸也哼兩句，跑調了", "聽著歌，眼睛慢慢眯起來"], "sleep"],
      photo: [["看鏡頭，小小团第一張全家福", "笑一個，這張要洗出來"], ["爸爸抱著，媽媽拍", "拍好了，存進相冊"], "awake"],
      stroll: [["小小团坐推車，媽媽推你散步看風景", "推車輪子轉轉，小小团揮揮手"], ["爸爸在旁邊走，推車好穩", "小小团看花看樹，眼睛亮亮的"], "awake"],
    };
    const entry = lines[kind] ?? lines.hug!;
    const seq = ++babySeq.current;
    if (kind === "sleep") { try { localStorage.removeItem("home-stroller"); } catch { /* ignore */ } }
    const shuAction = ({ hug: "holdBaby", feed: "holdBaby", nappy: "holdBaby", sleep: "holdBaby", play: "wave", bath: "holdBaby", song: "holdBaby", photo: "holdBaby", stroll: "push" } as const)[kind as "hug"] ?? "holdBaby";
    const tuanAction = ({ hug: "talk", feed: "talk", nappy: "carry", sleep: "talk", play: "cheer", bath: "carry", song: "talk", photo: "wave", stroll: "talk" } as const)[kind as "hug"] ?? "talk";
    /* The whole flow, continuous and bound to where she really is:
       walk to the crib, bend and reach in; the 3D side only starts
       the lift once she is beside the crib, and publishes each phase
       (crib/lift/arms/stroller/lower) for the next step to wait on.
       Carry to the sofa/bed (or into the stroller) for the
       interaction, then carry back and put her down in the crib. */
    const cribShu = day ? "crib.shu" as const : "cribNight.shu" as const;
    const cribTuan = day ? "crib.tuan" as const : "cribNight.tuan" as const;
    const phase = () => { try { return localStorage.getItem("home-baby-phase") ?? "crib"; } catch { return "crib"; } };
    const waitPhase = (want: string, then: () => void, capMs = 30000) => {
      const t0 = Date.now();
      const check = () => {
        if (babySeq.current !== seq) return;
        if (phase() === want || Date.now() - t0 > capMs) { then(); return; }
        window.setTimeout(check, 400);
      };
      check();
    };
    const toCrib = (action: "pickUp" | "holdBaby" | "putDown", label: string, seconds = 30) =>
      setOwn((all) => ({ ...all, shu: { label, scene: { spot: cribShu, pose: "stand" as const, action }, seconds } }));
    const returnToCrib = () => {
      toCrib("holdBaby", "抱小小团回嬰兒床", 30);
      // the lower only starts once she is beside the crib again
      window.setTimeout(() => {
        if (babySeq.current !== seq) return;
        heldFlag(false);
        toCrib("putDown", "放小小团進嬰兒床", 8);
      }, 2500);
    };
    setOwn((all) => ({ ...all,
      shu: { label: "去嬰兒床抱小小团", scene: { spot: cribShu, pose: "stand" as const, action: "pickUp" as const }, seconds: 40 },
      tuan: { label: "陪小小团", scene: { spot: cribTuan, pose: "stand" as const, action: "talk" as const }, seconds: 40 },
    }));
    heldFlag(true); // the lift itself waits until she reaches the crib
    waitPhase("arms", () => {
      if (kind === "stroll") {
        setOwn((all) => ({ ...all,
          shu: { label: "抱小小团去推車", scene: { spot: "entry.shu" as const, pose: "stand" as const, action: "holdBaby" as const }, seconds: 30 },
          tuan: { label: "陪散步", scene: { spot: "entry.tuan" as const, pose: "stand" as const, action: "talk" as const }, seconds: 30 },
        }));
        window.setTimeout(() => {
          if (babySeq.current !== seq) return;
          try { localStorage.setItem("home-stroller", "1"); } catch { /* ignore */ }
          waitPhase("stroller", () => {
            setOwn((all) => ({ ...all,
              shu: { label: "推小小团散步", scene: { spot: "entry.shu" as const, pose: "stand" as const, action: "push" as const }, seconds: 16 },
              tuan: { label: "陪散步", scene: { spot: "entry.tuan" as const, pose: "stand" as const, action: "talk" as const }, seconds: 16 },
            }));
            window.setTimeout(() => {
              if (babySeq.current !== seq) return;
              setOwn((all) => ({ ...all,
                shu: { label: "推回客廳", scene: { spot: "sofa.shu" as const, pose: "stand" as const, action: "push" as const }, seconds: 16 },
                tuan: { label: "陪散步", scene: { spot: "sofa.tuan" as const, pose: "stand" as const, action: "talk" as const }, seconds: 16 },
              }));
            }, 9000);
            window.setTimeout(() => {
              if (babySeq.current !== seq) return;
              try { localStorage.removeItem("home-stroller"); } catch { /* ignore */ }
              waitPhase("arms", returnToCrib);
            }, 18000);
          });
        }, 5000);
        return;
      }
      setOwn((all) => ({ ...all,
        shu: { label: "陪小小团", scene: { spot: spots.shu, pose: "stand" as const, action: shuAction }, seconds: 30 },
        tuan: { label: "陪小小团", scene: { spot: spots.tuan, pose: "stand" as const, action: tuanAction }, seconds: 30 },
      }));
      window.setTimeout(() => { if (babySeq.current === seq) returnToCrib(); }, 12000);
    });
    if (kind === "photo") window.setTimeout(() => { playShutter(); savePhoto("shu", "couple", "小小团全家福", "家裡客廳"); }, 2600);
    mood(entry[2]);
    if (kind === "play" || kind === "hug") window.setTimeout(() => playBabyCoo(0.5), 2500);
    if (kind === "song") showSpeech("小鼠", "小星星，一閃一閃亮晶晶，滿天都是小星星", 1.25, "#b34f68", "affection", 0.9);
    else showSpeech("小鼠", pickLine(`baby-${kind}-shu`, entry[0]), 1.25, "#b34f68", "affection");
    window.setTimeout(() => showSpeech("小團", pickLine(`baby-${kind}-tuan`, entry[1]), 0.85, "#2c5f6e", "affection"), 4200);
    const use: Partial<typeof babySupplies> = kind === "nappy" ? { nappy: 1, wipes: 1 }
      : kind === "feed" ? { formula: 1 } : kind === "bath" ? { wipes: 1, clothes: 1 } : {};
    if (Object.keys(use).length) {
      const next = { ...babySupplies };
      for (const k of Object.keys(use) as (keyof typeof next)[]) next[k] = Math.max(0, next[k] - (use[k] ?? 0));
      setBabySupplies(next);
      const NAMES = { nappy: "尿布", formula: "奶粉", wipes: "濕巾", clothes: "寶寶衣服" } as const;
      const low = (Object.keys(use) as (keyof typeof next)[]).filter((k) => next[k] <= 3);
      if (low.length) {
        const what = low.map((k) => `${NAMES[k]}剩 ${next[k]}`).join("、");
        window.setTimeout(() => say(`寶寶用品快用完了：${what}，去母嬰店補貨吧`, "babyshop"), 6000);
        const hired = yuesaoById(yuesao.hiredId);
        if (hired) window.setTimeout(() => showSpeech(`月嫂${hired.name}`, `提醒一下，${what}，記得去母嬰店買哦`, 1.02, "#41603b", "calm"), 9000);
      }
    }
    setBabyBond((b) => ({ bond: Math.min(100, b.bond + 2), plays: b.plays + 1 }));
    bump({ mood: 3 });
    say(`陪小小团玩了一會，親密度 ${Math.min(100, babyBond.bond + 2)}`);
  };
  const RUN: Record<DeedId, (t?: TapTarget) => void> = {
    sofaOne: () => goAlone(controlWho, "sofa"), sofa: () => choose("sofa"),
    tv: () => { closePanel(); watchTv(); }, remote: () => openPanel("tv"),
    phoneOne: () => goAlone(controlWho, "phone"), phone: () => choose("phone"),
    bookOne: () => goAlone(controlWho, "book"), book: all(() => sitRoundSofa("book")), roundSofa: all(() => sitRoundSofa("phone")),
    chairBook: chair({ mode: "book" }, "靠著圓沙發一起看書"), chairPhone: chair({ mode: "phone" }, "靠著圓沙發一起刷手機"),
    spin: chair({ fast: true }, "圓沙發轉快一點，抓穩啦"), slow: chair({ fast: false }, "圓沙發慢慢轉"),
    chairCat: () => { bumpLibie({ mood: 10 }); chair({ cat: true }, "libie 跳上圓沙發趴旁邊")(); }, chairNoCat: chair({ cat: false }, "libie 跳下沙發去玩了"),
    up: standUp, stop: standUp,
    balconyOne: () => goAlone(controlWho, "balcony"), balcony: () => choose("balcony"),
    nap: all(() => { begin({ kind: "nap" }); bump({ energy: 40 }); say("小睡一下，恢復精力"); }),
    sleepOne: () => goAlone(controlWho, "sleep"), sleep: deepSleep, wake: all(() => wakeUp(controlWho)),
    work: screen("work", "兩人去客房書桌並排工作"), game: screen("game", "一起打英雄聯盟"),
    deals: screen("deals", "電腦打開了：本週特價遊戲", "deals"), web: screen("browser", "電腦打開了，上網看看", "web"),
    workOne: () => { setPcMode("work"); goAlone(controlWho, "work"); },
    cookToday: all(() => startCook(dishToday())), cookOne: () => goAlone(controlWho, "cook"), dish: () => openPanel("dish"),
    cookStep: all(() => { if (doing?.kind === "cook") startCook(doing.dish, bubbleItem.current ? COOK_AT[bubbleItem.current] ?? doing.step : doing.step); }),
    eatOne: () => goAlone(controlWho, "eat"), eat: () => { bump({ hunger: 45, mood: 8 }); choose("eat"); },
    heat: all(heatFood), dishes: all(() => startCook(null, COOK_STEPS.length - 1)),
    snack: () => openPanel("snack"), drink: () => openPanel("drink"),
    latte: all(() => makeCoffee("latte")), americano: all(() => makeCoffee("americano")), plainMilktea: all(() => makeMilktea(false)), pearl: all(() => makeMilktea(true)), sweetness: () => openPanel("drink"),
    coffee: all(() => makeCoffee(coffeeType)), milktea: all(() => makeMilktea(true)), tea: all(() => makeTea("tea")), wellnessTea: all(() => makeTea("wellness-tea")),
    brushOne: () => goAlone(controlWho, "groom"), brush: all(() => groom("brush")), washFace: all(() => groom("wash")), washHands: all(() => groom("hands")), skin: all(() => groom("toner")),
    toiletOne: () => goAlone(controlWho, "toilet"), toilet: all(() => { begin({ kind: "toilet", stage: "sit" }); say(TOILET_STEPS[0]!.say); }),
    showerOne: () => goAlone(controlWho, "shower"), shower: all(() => setShower("undress")), spaOne: () => goAlone(controlWho, "spa"), spa: () => choose("spa"),
    clothes: () => openPanel("clothes"),
    dumbbellOne: () => goAlone(controlWho, "dumbbell"), dumbbell: all(() => startFitness("dumbbell")), hoopOne: () => goAlone(controlWho, "hoop"), hoop: all(() => startFitness("hoop")),
    scaleOne: () => { goAlone(controlWho, "scale"); say(`${weights()}，一共鍛煉了 ${fitness[controlWho]} 次`); }, scale: all(() => startFitness("scale")),
    foot: all(() => startWellness("foot")), cupping: all(() => startWellness("cupping")), guasha: all(() => startWellness("guasha")), acupuncture: all(() => startWellness("acupuncture")),
    laundry: all(doLaundry),
    sweep: all(() => {
      const near = VACUUM_ROOMS.find((r) => r.room === homeRoom);
      if (vacuum.mode === "paused" || !near) { setVacuum.mutate({ ...vacuum, mode: "cleaning" }); say("掃拖機開始打掃"); }
      else sweep(near);
    }),
    pause: all(() => { pauseVacuum(); say("掃拖機停下來等你"); }), dock: all(() => { setSteer(false); dockVacuum(); say("掃拖機回去充電"); }),
    sweepRoom: () => openPanel("sweep"), steer: all(() => { setSteer(true); say("點地板，掃拖機就跟著去"); }),
    water: all(() => goTo({ to: "item:planter-1.use", label: "澆花", icon: "can", line: "給陽台的花草澆澆水", scene: { action: "waterPlant" }, seconds: 11 })),
    restock: all(() => { setFridgeStock({ leftover: 2, fruit: 3, yogurt: 2, drink: 4, ingredient: 3 }); sendTo(`fridge.${controlWho}` as SpotId, "補貨完成，冰箱滿啦"); }),
    calendar: () => openPhone("calendar"), recipes: () => openPhone("recipes"),
    hug: couple("hug"), holdHands: couple("holdHands"), talk: couple("talk"), highFive: couple("highFive"), photo: takePicture, call: callHome, goHome,
    pet: care("pet"), comb: care("brush"), wand: care("wand"), feed: care("feed"), scoop: care("scoop"), come: care("come"), tunnel: care("tunnel"), scratch: care("scratch"), knead: care("knead"),
    babyHug: () => babyPlay("hug"), babyFeed: () => babyPlay("feed"), babyNappy: () => babyPlay("nappy"), babySleep: () => babyPlay("sleep"),
    babyPlay: () => babyPlay("play"), babyBath: () => babyPlay("bath"), babySong: () => babyPlay("song"), babyPhoto: () => babyPlay("photo"), babyStroll: () => babyPlay("stroll"),
    chat: (t) => { if (t?.kind === "visitor") { setNpcId(t.id); openPanel("npc"); } },
    treat: (t) => { if (t?.kind === "visitor") goTcm(0, Math.max(0, TCM_PATIENTS.findIndex((p) => patientId(p.name) === t.id))); closePanel(); },
    nurse: () => doThere("clinic", 0),
  };

  /* ---- taps ---- */
  /** The piece the open bubble, or the last tap, belongs to. */
  const bubbleItem = useRef<string | null>(null);
  const sceneOf = (who: Who): ActorScene => scene[who];
  const areaOf = (who: Who): string | null => (going[who] ? null : placeOf(sceneOf(who).spot));
  const nowFor = (me: Who): Moment => ({
    me, switched: me !== controlWho,
    together: areaOf("tuan") === areaOf("shu"),
    out: areaOf(me) as PlaceId | null,
    asleep: !walk[me] && Boolean(sceneOf(me).effects?.zzz),
    tiedUp: /^(cupping|shower|towel|toilet|flush|spa)\./.test(sceneOf(me).spot) && !walk[me],
    on: walk[me] ? "" : String(sceneOf(me).spot),
    tvOn: doing?.kind === "tv",
    cooking: doing?.kind === "cook" && doing.dish !== null,
    chair: doing?.kind === "roundSofa" ? { fast: doing.fast, cat: doing.cat, mode: doing.mode } : null,
    vacuum: vacuum.mode, cat: libieStats, patients: PATIENT_IDS,
    babyLabel: pregnancy.stage === "born"
      ? `小小团 · ${babyAgeLabel(babyAgeNow(pregnancy))} · ${babyStage(babyAgeNow(pregnancy)).label}階段`
      : undefined,
    next: once.done && doing?.kind === (out ? "outing" : undefined) ? once.done.uses : undefined,
  });
  /** At the hospital these have an outcome of their own. */
  const HOSPITAL: Readonly<Record<string, () => void>> = {
    test: pregnancyTest, ultrasound: doUltrasound, checkup: doCheckup, class: doParentClass, delivery: doDelivery, ward: stayWardNight, discharge: dischargeHome,
  };
  const run = (use: Use, target: TapTarget) => {
    setBubble(null);
    if (isStep(use)) {
      if (place) ((place === "hospital" && HOSPITAL[use.step]) || (() => doThere(place, PLACE_ACTS[place].findIndex((a) => a.step === use.step))))();
    } else if (isVisit(use)) goTo(use);
    else RUN[use.deed](target);
  };
  const onTarget = (t: TapTarget, at: ScreenPoint) => {
    const open = bubble !== null || panel !== null;
    closePanel();
    bubbleItem.current = t.kind === "item" ? t.id : null;
    const line = "line" in t && typeof t.line === "string" ? t.line : "";
    if (t.kind === "floor") {
      if (steer) return driveVacuum(t.x, t.z);
      return open ? undefined : sendTo([t.x, t.z]);
    }
    if (t.kind === "thing") {
      const step = t.step ? PLACE_ACTS[t.place].findIndex((a) => a.step === t.step) : -1;
      if (step >= 0) return doThere(t.place, step);
      return line ? say(line) : undefined;
    }
    if (bubble && sameTarget(bubble.target, t)) return; // the same thing again: only shut
    if (t.kind === "person" && t.who !== controlWho) requestFollow(t.who);
    if (t.kind === "cat") {
      unlockHomeAudio();
      if (Math.random() < 0.5) playMeow("greet");
      else playPurr(2.4, true);
    }
    const answer = usesOf(t, nowFor(t.kind === "person" ? t.who : controlWho));
    if (!answer) {
      const word = line || ("label" in t ? t.label : "");
      return word ? say(word) : undefined;
    }
    const only = answer.uses[0];
    if (answer.uses.length === 1 && only && !answer.ask) return run(only, t);
    setBubble({ target: t, title: answer.title, uses: answer.uses, at, nonce: (bubble?.nonce ?? 0) + 1 });
  };
  /** For the check tools and for hosts whose view only knows the old callbacks. */
  const fingerRef = useRef<ScreenPoint>({ x: 0, y: 0 });
  const oldTap = useRef(0);
  const tapped = (t: TapTarget) => {
    oldTap.current = performance.now();
    onTarget(t, fingerRef.current);
  };
  const piece = (id: string, label = "", line = "") => tapped({ kind: "item", id, label, line });
  const pointOf = (t: TapTarget, fallback: ScreenPoint | null) => (): ScreenPoint | null => {
    const view = viewRef.current as (HomeViewControls & { project?: (t: TapTarget) => ScreenPoint | null }) | null;
    return view?.project ? view.project(t) : fallback;
  };

  /** Heads that a bubble must leave in view. */
  const facesBut = (who: Who | null): ScreenPoint[] => (["tuan", "shu"] as const).flatMap((w) => (w === who ? [] : pointOf({ kind: "person", who: w }, null)() ?? []));

  /* ---- everything that is going on now, machines included ---- */
  const running: (NowDoing & { key: string })[] = [];
  const stopLaundry = () => {
    setLaundry("idle");
    if (doing?.kind === "laundry") begin(null);
    say(laundry === "open" ? "衣服放回髒衣籃了" : "衣服收好了");
  };
  const press = (s: { label: string; run: () => void } | null) => (s ? { label: s.label, onClick: s.run } : undefined);
  if (moment) running.push({ key: "moment", label: DEEDS[moment][0], end: { label: "好了", onClick: () => setMoment(null) } });
  if (libieAction) running.push({ key: "libie", label: LIBIE_CARE.find((c) => c.id === libieAction)!.label, end: { label: "好了", onClick: () => setLibieAction(null) } });
  const mine = (who: Who) => {
    const id = solo[who];
    if (own[who]) running.push({ key: `own-${who}`, label: NAME[who], detail: own[who]!.label, end: { label: "好了", onClick: () => leaveWalk(who) } });
    else if (id) running.push({ key: `solo-${who}`, label: NAME[who], detail: SOLO[id].label, end: { label: "結束", onClick: () => endSolo(who) } });
  };
  mine(controlWho);
  /* Done: said so, and two or three things that suit next. */
  const then = once.done?.uses
    .filter((u) => (isStep(u) ? `${place}/${u.step}` !== once.acts?.tuan : bedtime || isVisit(u) || u.deed !== "sleep"))
    .slice(0, out ? 2 : 3)
    .map((u) => ({ ...faceOf(u), onClick: () => run(u, { kind: "person", who: controlWho, label: NAME[controlWho] } as TapTarget) }));
  if (once.done && !doingText && !running.length) running.push({ key: "done", label: once.done.label, detail: "做好了", then });
  if (doingText) {
    const ready = once.outOver && !once.refs.follow && !nextStep;
    running.push({
      key: "doing", label: doingText.label, detail: [doingText.detail, ready && "做好了"].filter(Boolean).join(" · "), then: out ? then : undefined, next: press(nextStep), end: { label: doingText.end, onClick: endDoing },
      onOpen: doing?.kind === "tv" ? () => openPanel("tv") : soaking ? () => openPanel("soak") : tcmThere ? () => openPanel("patient")
        : doing?.kind === "cook" && doing.dish ? () => openPanel("dish")
        : doing?.kind === "roundSofa" ? () => openPanel("roundSofa")
        : doing?.kind === "groom" ? () => openPanel("groom")
        : doing?.kind === "toilet" ? () => openPanel("toilet")
        : doing?.kind === "shower" ? () => openPanel("shower")
        : doing?.kind === "laundry" ? () => openPanel("laundry")
        : doing?.kind === "microwave" ? () => openPanel("microwave")
        : doing?.kind === "drink" ? () => openPanel("drink")
        : doing?.kind === "snack" ? () => openPanel("snack")
        : doing?.kind === "outing" && doing.place === "market" ? () => openPanel("market")
        : doing?.kind === "outing" && doing.place === "gym" ? () => openPanel("gym")
        : doing?.kind === "outing" ? () => openPanel("outing") : undefined,
    });
  } else if (atWork) {
    running.push({ key: "work", label: "上班中", end: { label: "回家", onClick: goHome } });
  } else if (saved !== "auto" && plain && !once.baseDone) {
    running.push({ key: "activity", label: saved === "work" && pcMode !== "work" ? DEEDS[pcMode === "browser" ? "web" : pcMode][0] : activityOf(saved).label, end: { label: "結束", onClick: () => goActivity("auto") } });
  }
  mine(other(controlWho));
  if (making) {
    running.push({
      key: "drink", label: making.label, detail: brewText(),
      end: { label: cupReady ? "喝完了" : "不做了", onClick: () => (doing?.kind === "drink" ? endDoing() : setMaking(null)) },
    });
  }
  if (kettle !== null) {
    running.push({
      key: "kettle", label: "燒水", detail: kettleReady ? "水開了" : teaNext ? `好了就泡${teaNext.label}` : "",
      end: { label: "關掉", onClick: () => { setKettle(null); setTeaNext(null); if (doing?.kind === "drink" && !making) begin(null); } },
    });
  }
  if (microwave !== "off") {
    running.push({
      key: "microwave", label: "微波爐", detail: microwave === "on" ? "加熱中" : "熱好了", next: microwave === "done" ? { label: "拿去吃", onClick: takeFood } : undefined,
      end: { label: "關掉", onClick: () => { setMicrowave("off"); if (doing?.kind === "microwave") begin(null); } },
    });
  }
  if (!laundryFree) running.push({ key: "laundry", label: "洗衣機", detail: laundryText[laundry], next: press(laundryNext), end: { label: "結束", onClick: stopLaundry } });
  if (vacuum.mode !== "docked") running.push({ key: "vacuum", label: "掃拖機", detail: vacuumText, end: { label: "回充", onClick: dockVacuum } });
  for (const who of ["tuan", "shu"] as const) {
    const spot = walk[who];
    if (!spot || own[who]) continue;
    const room = Array.isArray(spot) ? roomAt(spot[0], spot[1]) : null;
    running.push({ key: `walk-${who}`, label: NAME[who], detail: room ? `在${ROOM_LABEL[room]}走走` : "在旁邊待一會", end: { label: "回去", onClick: () => leaveWalk(who) } });
  }
  /* One line of it over the buttons: the first that is about them, or a machine that waits for them. */
  const loud = running.filter((r) => !r.key.startsWith("walk-"));
  const first = loud.find((r) => r.key !== "laundry" && r.key !== "vacuum") ?? loud.find((r) => r.next) ?? loud[0];
  const nowText =
    doingText ? `${doingText.label}${doingText.detail ? ` · ${doingText.detail}` : ""}`
    : resolved === "sleep" && routine.activity === "sleep" ? "睡覺時間 · 兩人同床睡覺"
    : once.resting ? "在家休息" : once.baseDone ? `${activityOf(resolved).label} · 做好了`
    : saved === "auto" || !manualFresh ? routine.label
    : activityOf(saved).label;
  /* The first screen always says what they are doing now, even when
     nothing is running: the current activity in one line. */
  const now: NowDoing | null =
    steer ? { label: "帶掃拖機走", detail: "點地板它就去", end: { label: "好了", onClick: () => setSteer(false) } }
    : focus === "all" ? { label: "點一個房間去看看" }
    : first ? { ...first, more: loud.length - 1 }
    : { label: "現在活動", detail: nowText, onOpen: () => openPanel("status") };
  const mood: MoodId =
    sick ? "sick"
    : resolved === "sleep" && plain ? "asleep"
    : stats.energy < 35 ? "tired"
    : stats.hunger < 35 ? "hungry"
    : "good";

  const navigate = (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    const url = /^https?:\/\//i.test(value)
      ? value
      : /^[^\s]+\.[^\s]{2,}(\/.*)?$/.test(value)
        ? `https://${value}`
        : `https://www.bing.com/search?q=${encodeURIComponent(value)}`;
    setBrowserUrl(url);
    setAddress(url);
    setHistory((prev) => [...prev.slice(0, historyIndex + 1), url]);
    setHistoryIndex((i) => i + 1);
  };
  const goHistory = (delta: number) => {
    const next = historyIndex + delta;
    const url = history[next];
    if (!url) return;
    setHistoryIndex(next);
    setBrowserUrl(url);
    setAddress(url);
  };
  const doNotice = (n: Notice) => {
    setNotice(null);
    if (n.act !== "greet") setNotices((list) => list.map((q) => (q.id === n.id ? { ...q, act: undefined } : q)));
    if (n.act === "greet") greetBack(n.id);
    else if (n.act === "laundry") { closePanel(); if (laundry === "done") hangClothes(); }
    else if (n.act === "heat") { closePanel(); if (microwave === "done") takeFood(); }
    else if (n.act === "medicine") takeMedicine();
    else if (n.act === "babyshop") { closePanel(); depart("babyshop", "walk"); }
    else if (n.act) RUN[n.act]();
  };

  /* ---------------- the pages of the sheet ---------------- */

  const actTiles = (acts: Act[]) => acts.map((a) => <Tile key={a.label} label={a.label} sub={a.sub} on={a.on} onClick={a.run} />);
  const intensityTiles = (prefix: string) =>
    ([[1, "輕鬆"], [2, "標準"], [3, "高強度"]] as const).map(([level, label]) => (
      <Tile key={level} label={`${prefix}${label}`} on={intensity === level} onClick={() => setIntensity(level)} />
    ));
  const wageLabel = !isWorkday ? "週末沒有工資" : wageClaimed ? "工資已到帳" : `領今日工資 $${dailyWage}`;
  const showSale = (item: string) => {
    setSelectedSale(item);
    openPanel("sale");
  };
  const hint = (text: string) => <p className="mb-2.5 text-[14px] text-dim">{text}</p>;

  const shopSection = () => {
    const daily = dailyNewArrivals();
    return (
    <>
        {out && doing?.kind === "outing" && (doing.place === "clothing" || doing.place === "jewelry") && (
          <Section title={doing.place === "clothing" ? "衣服店貨架" : "首飾店櫃檯"}>
            <p className="mb-2 text-sm text-dim">今日新款（{daily.dateLabel}上新，每天款式顏色都不同）排在最前面。{doing.place === "clothing" ? "先試穿試鞋，喜歡再買；" : "先試戴照鏡，喜歡再買；"}買完存進衣櫃，扣錢包錢並顯示餘額。錢包 ${money}</p>
            <div className="grid grid-cols-2 gap-2">
              {[...(doing.place === "clothing" ? daily.clothing : daily.jewelry),
                ...(doing.place === "clothing" ? CLOTHING_SHOP : JEWELRY_SHOP)].map((item) => {
                const owned = ownedItems.ids.includes(item.id);
                const isNew = item.id.startsWith("daily-");
                const tryLabel = doing.place === "jewelry" ? "試戴" : item.slot === "shoes" ? "試鞋" : "試穿";
                return (
                  <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
                    <span aria-hidden="true" className="mb-1 block h-8 rounded-lg" style={{ background: item.color }} />
                    {isNew && (
                      <span className="mb-1 inline-block rounded-full bg-coral-soft px-2 py-0.5 text-[12px] font-bold text-coral">今日新款</span>
                    )}
                    <span className="block text-sm font-semibold">{item.name}</span>
                    <span className="block text-[13px] text-dim">
                      {item.category} · {item.person === "both" ? "小團小鼠都能穿" : `${NAME[item.person]}的`} · {owned ? "已在衣櫃" : `$${item.price}`}
                    </span>
                    <span className="mt-1.5 flex gap-1.5">
                      <button type="button" aria-label={`${tryLabel}${item.name}`}
                        onClick={() => tryItem(item)}
                        className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">
                        {tryLabel}
                      </button>
                      <button type="button" disabled={owned}
                        aria-label={owned ? `${item.name}已在衣櫃` : `買${item.name}，${item.price} 元`}
                        onClick={() => buyItem(item)}
                        className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50">
                        {owned ? "已買" : "買"}
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          </Section>
        )}
    </>
    );
  };
  const suppliesSection = () => (
    <>
        {out && doing?.kind === "outing" && doing.place === "market" && (
          <Section title="超市買生活用品">
            <p className="mb-2 text-sm text-dim">用完的在這裡補充，扣錢包錢並顯示餘額。錢包 ${money}</p>
            <div className="grid grid-cols-2 gap-2">
              {SUPPLIES.map((supply) => {
                const level = supplies[supply.id] ?? 0;
                return (
                  <button key={supply.id} type="button"
                    aria-label={`買${supply.name}，${supply.price} 元，現在剩 ${level}%`}
                    onClick={() => buySupply(supply.id)}
                    className="rounded-2xl bg-tile px-3 py-2.5 text-left">
                    <span className="block text-sm font-semibold">{supply.name} ${supply.price}</span>
                    <span className="block text-[13px] text-dim">{level <= 0 ? "用完了，快補充" : `還剩 ${level}%`} · 買完補到 100%</span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}
    </>
  );
  const estateSection = () => (
    <>
        {out && doing?.kind === "outing" && doing.place === "estate" && (
          <Section title="地產商房源">
            <p className="mb-2 text-sm text-dim">
              不同樓盤有公寓單位、別墅、平層。預約看房進樣板房參觀客廳、廚房、睡房、浴室；喜歡就買，扣錢包並記入錢包明細。
              現在住所：{residenceName}。錢包 {moneyText(money)}
            </p>
            <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="房源類型篩選">
              {(["全部", ...LISTING_TYPES] as const).map((type) => {
                const count = type === "全部" ? LISTINGS.length : LISTINGS.filter((x) => x.type === type).length;
                return (
                  <button key={type} type="button" aria-label={`看${type}房源，${count} 間`}
                    aria-pressed={estateFilter === type}
                    onClick={() => setEstateFilter(type)}
                    className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ${estateFilter === type ? "bg-sage text-white" : "bg-tile text-ink"}`}>
                    {type}（{count}）
                  </button>
                );
              })}
            </div>
            <div className="grid gap-2">
              {LISTINGS.filter((x) => estateFilter === "全部" || x.type === estateFilter).map((listing) => {
                const owned = residence.owned.includes(listing.id);
                const current = residence.current === listing.id;
                return (
                  <div key={listing.id} className="flex gap-3 rounded-2xl bg-tile px-3 py-2.5">
                    <svg viewBox="0 0 96 72" className="h-[72px] w-24 shrink-0 rounded-lg" role="img"
                      aria-label={`${listing.name}房子預覽`}>
                      <rect width="96" height="72" fill="#dff0f5" />
                      <rect y="56" width="96" height="16" fill="#a8c3a0" />
                      <rect x="24" y="30" width="48" height="28" fill={listing.color} />
                      <polygon points="18,32 48,12 78,32" fill={listing.roof} />
                      <rect x="43" y="42" width="10" height="16" fill="#8a5a3c" />
                      <rect x="29" y="38" width="9" height="9" fill="#cfe6ec" />
                      <rect x="58" y="38" width="9" height="9" fill="#cfe6ec" />
                      <circle cx="84" cy="40" r="9" fill="#61805a" />
                      <rect x="82" y="46" width="4" height="12" fill="#8a5a3c" />
                    </svg>
                    <div className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">
                        {listing.name}
                        {owned && <span className="ml-1.5 rounded-full bg-sage-soft px-2 py-0.5 text-[12px] font-bold text-sage-deep">{current ? "現在住所" : "已買"}</span>}
                      </span>
                      <span className="block text-[13px] text-dim">
                        {listing.development} · {listing.type} · {listing.style} · {listing.place} · {listing.layout} · {listing.area}㎡ · 售價 {moneyText(listing.price)}
                      </span>
                      <span className="block text-[13px] text-dim">{listing.features}</span>
                      <span className="mt-1.5 flex gap-1.5">
                        <button type="button" aria-label={`預約看房${listing.name}`}
                          onClick={() => tourListing(listing)}
                          className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">
                          預約看房
                        </button>
                        {owned ? (
                          <button type="button" disabled={current}
                            aria-label={current ? `${listing.name}是現在住所` : `搬進${listing.name}`}
                            onClick={() => moveIn(listing.id)}
                            className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50">
                            {current ? "住這裡" : "搬進去"}
                          </button>
                        ) : (
                          <button type="button"
                            aria-label={`買房${listing.name}，${listing.price} 元`}
                            onClick={() => buyHouse(listing)}
                            className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white">
                            買房 {moneyText(listing.price)}
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
              {residence.current !== "home" && (
                <button type="button" aria-label="搬回小團小鼠的小家" onClick={() => moveIn("home")}
                  className="min-h-11 rounded-full bg-tile px-3 text-sm font-semibold">
                  切換住所：搬回小團 &amp; 小鼠的小家
                </button>
              )}
            </div>
          </Section>
        )}
    </>
  );
  const hospitalSection = () => {
    const months = babyAgeNow(pregnancy);
    const stage = babyStage(months);
    return (
    <>
      {out && doing?.kind === "outing" && doing.place === "hospital" && (
        <Section title="醫院婦產科">
          {pregnancy.stage === "none" && (
            <p className="mb-2 text-sm text-dim">
              候診區有其他懷孕的媽媽和家人。驗孕隨機成功或沒成功：兩條線開心抱抱，一條線小團會安慰小鼠，可以再試。
              {pregnancy.lastTest === "negative" && `上次驗孕一條線沒懷上（已驗 ${pregnancy.testAttempts} 次），肚子沒有變化，慢慢來。`}
              {pregnancy.lastTest === "positive" && "上次驗孕兩條線成功啦。"}
            </p>
          )}
          {pregnancy.stage === "pregnant" && (
            <>
              <p className="mb-1 text-sm">
                小鼠懷孕 <span className="font-bold">{pregnancy.weeks} 週</span>
                {pregnancy.genderRevealed ? ` · ${genderLabel(pregnancy.gender)}` : " · B超揭曉性別"}
                {` · 產檢 ${pregnancy.checkups} 次`}
                {pregnancy.classDone ? " · 已上課" : ""}
              </p>
              <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-tile" role="progressbar"
                aria-label={`懷孕進度 ${pregnancy.weeks} 週`} aria-valuenow={pregnancy.weeks} aria-valuemin={0} aria-valuemax={40}>
                <div className="h-full rounded-full bg-[#e8a0a8]" style={{ width: `${Math.min(100, pregnancy.weeks / 40 * 100)}%` }} />
              </div>
              <p className="mb-2 text-[13px] text-dim">{bellyStageLabel(pregnancy.weeks)} · {weekNote(pregnancy.weeks)}。衣服跟著肚子，生產後肚子恢復。</p>
            </>
          )}
          {pregnancy.stage === "born" && (
            <p className="mb-2 text-sm">
              小小团現在 <span className="text-base font-black text-[#a83a5a]">{babyAgeLabel(months)}</span>
              <span className="font-bold"> · {stage.label}階段</span>：{genderLabel(pregnancy.gender)}，
              性格「{personalityById(pregnancy.personality).label}」——{personalityById(pregnancy.personality).desc}。
              {stage.line}。照顧方式：{stage.care}。小鼠小團保持現在的樣子，只有寶寶長大：現實 1 小時長 1 個月：幼兒園、小學、中學、大學畢業、工作、結婚成家，約 11 天到 22 歲畢業，兩邊同步同一個年齡。
              {babyItems.ids.length > 0 && `家裡有母嬰店買的：${babyItems.ids.map((id) => babyItemById(id)?.name).filter(Boolean).join("、")}。`}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-label="驗孕隨機結果" disabled={testWaiting} onClick={pregnancyTest}
              className="min-h-11 rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white disabled:opacity-60">
              {testWaiting ? "等驗孕結果…" : "驗孕（隨機）"}</button>
            <button type="button" aria-label="B超醫生說結果" onClick={doUltrasound}
              className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">B超醫生說結果</button>
            <button type="button" aria-label="產檢推進週數" onClick={doCheckup}
              className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">產檢（週數+8）</button>
            <button type="button" aria-label="上課老師講課學照顧寶寶" onClick={doParentClass}
              className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">上課老師講課</button>
            <button type="button" aria-label="去產房生產" onClick={doDelivery}
              className="min-h-11 rounded-full bg-[#a03a4a] px-3 text-sm font-bold text-white">產房生產</button>
            {pregnancy.stage === "born" ? (
              <button type="button" aria-label={`照顧寶寶，${stage.care}`} onClick={careBaby}
                className="min-h-11 rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white">照顧寶寶（長大一個月）</button>
            ) : (
              <button type="button" aria-label="去嬰兒房看寶寶" onClick={() => hospitalStep("nursery")}
                className="min-h-11 rounded-full bg-tile px-3 text-sm font-semibold">嬰兒房看寶寶</button>
            )}
          </div>
          {pregnancy.stage === "born" && months >= 48 && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" aria-label="慶祝小小团人生大事，全家對話慶祝"
                onClick={() => {
                  const hit = BABY_MILESTONES.filter((m) => months >= m.months).pop();
                  if (!hit) return;
                  say(`全家慶祝小小团${hit.title}：${hit.reply}。小鼠小團不變老，一直陪著她長大。`);
                  window.setTimeout(() => showSpeech("小小团", hit.line, 1.5, "#a83a5a", "happy"), 1000);
                  window.setTimeout(() => showSpeech("小鼠", "我們的小小团，慢慢長大，慢慢幸福。", 1.35, "#b04468", "affection"), 5000);
                }}
                className="min-h-11 rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">慶祝人生大事</button>
              <button type="button" aria-label="去二樓看看小小团成家後的生活" disabled={months < 300}
                onClick={() => { setPanel(null); goOut("upstairs"); }}
                className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep disabled:opacity-50">
                {months >= 300 ? "去二樓看她成家" : "成家後住二樓"}</button>
            </div>
          )}
          {pregnancy.stage === "born" && months >= 216 && (
            <div className="mt-3 rounded-2xl bg-tile p-3">
              <p className="mb-1 text-sm font-bold">小小团的戀愛（女生有自己的意願，不強迫）</p>
              {romance.stage === "none" && (
                <>
                  <p className="mb-2 text-sm">認識一位女生，慢慢相處：</p>
                  <div className="grid grid-cols-2 gap-2">
                    {GIRLS.filter((g) => !romance.rejectedIds.includes(g.id)).map((g) => (
                      <button key={g.id} type="button" aria-label={`認識${g.name}，${g.job}，${g.personality}`}
                        onClick={() => meetGirl(g.id)}
                        className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">
                        {g.name} · {g.job}</button>
                    ))}
                  </div>
                  {romance.rejectedIds.length > 0 && <p className="mt-2 text-sm">被禮貌拒絕過也沒關係，爸媽陪著，再認識別人。</p>}
                </>
              )}
              {romanceGirl && romance.stage !== "none" && (
                <>
                  <p className="mb-2 text-sm">
                    {romance.stage === "married" ? `已和${romanceGirl.name}結婚成家，住二樓。`
                      : romance.stage === "dating" ? `和${romanceGirl.name}戀愛中（${romanceGirl.personality}）`
                      : `正在認識${romanceGirl.name}（${romanceGirl.age} 歲，${romanceGirl.job}，${romanceGirl.personality}）`}
                    {romance.stage !== "married" && ` · 好感度 ${romance.affection}/100 · 約會 ${romance.dates} 次`}
                  </p>
                  {romance.stage !== "married" && (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        <button type="button" aria-label="約會去公園" onClick={() => romanceDate("play", "公園")} className="min-h-11 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">約會·公園</button>
                        <button type="button" aria-label="約會去後花園" onClick={() => romanceDate("garden", "後花園")} className="min-h-11 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">約會·後花園</button>
                        <button type="button" aria-label="約會去超市買菜做飯" onClick={() => romanceDate("market", "超市")} className="min-h-11 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">約會·超市</button>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {GIFTS.map((gift) => (
                          <button key={gift.id} type="button" aria-label={`送${romanceGirl.name}${gift.name}，${gift.cost} 元`}
                            onClick={() => romanceGift(gift.id)}
                            className="min-h-11 rounded-full bg-tile px-2 text-sm font-semibold">送{gift.name} ${gift.cost}</button>
                        ))}
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {TALK_OPTIONS.map((o) => (
                          <button key={o.id} type="button" aria-label={`說話：${o.label}`} onClick={() => romanceTalk(o.id, o.line)}
                            className="min-h-11 rounded-full bg-tile px-2 text-sm font-semibold">{o.label}</button>
                        ))}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" aria-label="帶她回家見家長" onClick={meetParents}
                          className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">見家長</button>
                        {romance.stage === "knowing" ? (
                          <button type="button" aria-label={`向${romanceGirl.name}表白，她可以答應或拒絕`} onClick={confess}
                            className="min-h-11 rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">表白</button>
                        ) : (
                          <button type="button" aria-label={`向${romanceGirl.name}求婚，她可以答應或拒絕`} onClick={propose}
                            className="min-h-11 rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">求婚</button>
                        )}
                      </div>
                    </>
                  )}
                  {romance.stage === "married" && romance.grandchildBornAt === 0 && (
                    <button type="button" aria-label="迎接孫輩，小小团和伴侶的孩子出生" onClick={welcomeGrandchild}
                      className="min-h-11 w-full rounded-full bg-[#a83a5a] px-3 text-sm font-bold text-white">{romance.grandchildDueAt ? "孫輩出生啦" : "伴侶懷孕，迎接孫輩"}</button>
                  )}
                  {romance.grandchildBornAt > 0 && (
                    <>
                      <p className="mb-2 text-sm">孫輩{romance.grandchildName} {babyAgeLabel(grandchildMonths(romance))}，也會長大；小鼠小团是爺爺奶奶。</p>
                      <button type="button" aria-label="爺爺奶奶抱孫照顧" onClick={holdGrandchild}
                        className="min-h-11 w-full rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white">爺爺奶奶抱孫</button>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {pregnancy.stage === "born" && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" aria-label="住院一晚，產後病房陪床，護士查房送餐" onClick={stayWardNight}
                className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">住院一晚（陪床）</button>
              <button type="button" aria-label="第二天抱寶寶出院回家" onClick={dischargeHome}
                className="min-h-11 rounded-full bg-[#a03a4a] px-3 text-sm font-bold text-white">抱寶寶出院回家</button>
            </div>
          )}
        </Section>
      )}
    </>
    );
  };
  /* 招月嫂: candidates interview at home — read the résumé, ask
     questions, hire the one they like; she then looks after 小鼠 and
     the baby at home for a daily wage, and can be let go. */
  const yuesaoSection = () => {
    if (pregnancy.stage !== "born" && pregnancy.stage !== "pregnant") return null;
    const hired = yuesaoById(yuesao.hiredId);
    const interviewing = yuesaoById(yuesao.interviewId);
    return (
      <Section title="招月嫂 · 面試選人">
        {hired ? (
          <>
            <p className="mb-2 text-sm">
              <span className="font-bold">{hired.name}</span> 正在家裡照顧小鼠和寶寶：做月子餐、抱寶寶哄睡、換尿布、洗澡。
              {hired.age} 歲，{hired.years} 年經驗，{hired.personality}，工資 ${hired.wage}/天（每天從錢包扣）。
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-label={`讓${hired.name}說說今天照顧得怎麼樣`}
                onClick={() => yuesaoSays(hired, pickLine(`ys-work-${hired.id}`, hired.workLines))}
                className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">聽{hired.name}匯報</button>
              <button type="button" aria-label={`辭退月嫂${hired.name}，換人面試`} onClick={fireYuesao}
                className="min-h-11 rounded-full bg-coral-soft px-3 text-sm font-semibold text-coral">辭退換人</button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-2 text-sm text-dim">
              坐月子招個月嫂幫忙：點「請她來面試」，候選人來家裡客廳，小團小鼠看簡歷、提問，再選人錄用。工資按天從錢包扣，可以辭退換人。
            </p>
            <div className="grid gap-2">
              {YUESAO_CANDIDATES.map((c) => {
                const isInterviewing = interviewing?.id === c.id;
                const asked = yuesaoAsked[c.id] ?? [];
                return (
                  <div key={c.id} className="rounded-2xl bg-tile px-3 py-2.5">
                    <span className="block text-sm font-semibold">
                      {c.name} · {c.age} 歲 · {c.years} 年經驗 · 帶過 {c.babies} 個寶寶 · ${c.wage}/天
                    </span>
                    <span className="block text-[13px] text-dim">{c.personality}。{c.resume}</span>
                    <span className="mt-1 block text-[13px]">擅長：{c.skills.join("、")}</span>
                    {!isInterviewing ? (
                      <button type="button" aria-label={`請${c.name}來家裡面試`} onClick={() => startInterview(c)}
                        className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white">請她來面試</button>
                    ) : (
                      <>
                        <p className="mt-1.5 text-[13px] font-semibold text-sage-deep">{c.name}在客廳面試中，小團小鼠提問：</p>
                        <div className="mt-1 grid gap-1.5">
                          {YUESAO_QUESTIONS.map((q, qi) => (
                            <button key={q} type="button" aria-label={`問${c.name}：${q}`} onClick={() => askYuesao(c, qi)}
                              className={`min-h-11 rounded-full px-3 text-left text-sm ${asked.includes(qi) ? "bg-sage-soft text-sage-deep" : "bg-white"}`}>
                              {asked.includes(qi) ? "✓ " : ""}{q}
                            </button>
                          ))}
                        </div>
                        <div className="mt-1.5 flex gap-1.5">
                          <button type="button" aria-label={`錄用${c.name}做月嫂，工資每天 ${c.wage} 元`} onClick={() => hireYuesao(c)}
                            className="min-h-11 flex-1 rounded-full bg-[#a03a4a] px-2 text-sm font-bold text-white">錄用{c.name}</button>
                          <button type="button" aria-label={`結束${c.name}的面試，再看看其他人`} onClick={endInterview}
                            className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold">再看看其他人</button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Section>
    );
  };
  /* 二樓出租層: list a room, interview applicants at home, sign,
     collect rent every two weeks, end a lease and list again. */
  const rentalSection = () => {
    const occupied = rental.rooms.filter((r) => r.status === "occupied").length;
    const fortnightIncome = rental.rooms.reduce((sum, r, i) =>
      sum + (r.status === "occupied" ? RENTAL_ROOMS[i]!.rent : 0), 0);
    return (
      <Section title="二樓出租層 · 外樓梯獨立出入口">
        <p className="mb-2 text-sm text-dim">
          二樓有 5 房、2 衛浴、1 客廳、1 廚房和洗衣區，家具齊全。租客從外置樓梯獨立出入口上下樓，不經過一樓主人家。
          發布出租後申請人來申請，請來家裡面試，小團小鼠提問選人，簽約後租客搬入二樓生活，租金每兩星期收一次進錢包。
          {occupied > 0 ? ` 現在 ${occupied} 間已租出，每兩星期租金收入 $${fortnightIncome}。` : ""}
        </p>
        <div className="mb-2 flex flex-wrap gap-2">
          <button type="button" aria-label="上外樓梯去二樓出租層看看"
            onClick={() => { closePanel(); goOut("upstairs"); }}
            className="min-h-11 rounded-full bg-sage px-4 text-sm font-bold text-white">上二樓看看</button>
          <button type="button" aria-label="打開錢包看租金賬本"
            onClick={() => openPanel("wallet")}
            className="min-h-11 rounded-full bg-tile px-4 text-sm font-semibold">錢包賬本</button>
        </div>
        <div className="grid gap-2">
          {RENTAL_ROOMS.map((room, idx) => {
            const state = rental.rooms[idx]!;
            const tenant = tenantById(state.tenantId);
            const applicants = applicantsFor(rental, idx);
            const interviewing = rental.interviewRoom === idx ? tenantById(rental.interviewId) : null;
            const rentDue = state.status === "occupied" && Date.now() >= state.nextRentAt;
            return (
              <div key={room.id} className="rounded-2xl bg-tile px-3 py-2.5">
                <span className="block text-sm font-semibold">
                  二樓{room.name} · ${room.rent}/兩星期
                  {state.status === "occupied" && tenant ? ` · 已租給${tenant.name}` : state.status === "listed" ? " · 出租中，接受申請" : " · 空房"}
                </span>
                <span className="block text-[13px] text-dim">{room.detail}。押金 ${room.rent}，共用客廳、廚房、衛浴和洗衣區。</span>
                {state.status === "empty" && (
                  <button type="button" aria-label={`發布出租二樓${room.name}，租金每兩星期 ${room.rent} 元`}
                    onClick={() => listRoom(idx)}
                    className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white">發布出租</button>
                )}
                {state.status === "listed" && (
                  <>
                    <p className="mt-1.5 text-[13px] font-semibold text-sage-deep">申請人（{applicants.length} 位），請來家裡面試再選：</p>
                    <div className="mt-1 grid gap-1.5">
                      {applicants.map((c) => {
                        const isInterviewing = interviewing?.id === c.id;
                        const asked = tenantAsked[c.id] ?? [];
                        return (
                          <div key={c.id} className="rounded-xl bg-white px-3 py-2">
                            <span className="block text-sm font-semibold">
                              {c.name} · {c.age} 歲 · {c.job} · 週收入 ${c.income}
                            </span>
                            <span className="block text-[13px] text-dim">{c.personality}。{c.habits}</span>
                            {!isInterviewing ? (
                              <button type="button" aria-label={`請${c.name}來家裡面試二樓${room.name}`}
                                onClick={() => startTenantInterview(idx, c)}
                                className="mt-1.5 min-h-11 w-full rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">請他來面試</button>
                            ) : (
                              <>
                                <p className="mt-1.5 text-[13px] font-semibold text-sage-deep">{c.name}在客廳面試中，小團小鼠提問：</p>
                                <div className="mt-1 grid gap-1.5">
                                  {TENANT_QUESTIONS.map((q, qi) => (
                                    <button key={q} type="button" aria-label={`問${c.name}：${q}`}
                                      onClick={() => askTenant(c, qi)}
                                      className={`min-h-11 rounded-full px-3 text-left text-sm ${asked.includes(qi) ? "bg-sage-soft text-sage-deep" : "bg-tile"}`}>
                                      {asked.includes(qi) ? "✓ " : ""}{q}
                                    </button>
                                  ))}
                                </div>
                                <div className="mt-1.5 flex gap-1.5">
                                  <button type="button" aria-label={`和${c.name}簽租約，二樓${room.name}租金每兩星期 ${room.rent} 元`}
                                    onClick={() => signLease(idx, c)}
                                    className="min-h-11 flex-1 rounded-full bg-[#a03a4a] px-2 text-sm font-bold text-white">簽租約 · {c.name}搬入</button>
                                  <button type="button" aria-label={`結束${c.name}的面試，再看看其他申請人`}
                                    onClick={endTenantInterview}
                                    className="min-h-11 flex-1 rounded-full bg-tile px-2 text-sm font-semibold">再看看其他人</button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <button type="button" aria-label={`取消出租二樓${room.name}`}
                      onClick={() => unlistRoom(idx)}
                      className="mt-1.5 min-h-11 w-full rounded-full bg-white px-2 text-sm font-semibold">先不租了</button>
                  </>
                )}
                {state.status === "occupied" && tenant && (
                  <>
                    <p className="mt-1 text-[13px]">
                      租客{tenant.name}（{tenant.job}）住在二樓{room.name}，{rentDateText(state.signedAt)}簽約。
                      {rentDue ? "租金到期啦，可以收租。" : `下次收租 ${rentDateText(state.nextRentAt)}，每兩星期一次，自動進錢包。`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button type="button" aria-label={`收二樓${room.name}租金 ${room.rent} 元`}
                        onClick={() => collectRent(idx)}
                        className={`min-h-11 flex-1 rounded-full px-2 text-sm font-bold ${rentDue ? "bg-sage text-white" : "bg-white"}`}>
                        {rentDue ? `收租 $${room.rent}` : `下次收租 ${rentDateText(state.nextRentAt)}`}
                      </button>
                      <button type="button" aria-label={`聽租客${tenant.name}說說二樓生活`}
                        onClick={() => tenantSays(tenant, pickLine(`tenant-life-${tenant.id}`, tenant.lines))}
                        className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">聽{tenant.name}說說</button>
                      <button type="button" aria-label={`租客${tenant.name}退租，退還押金，${room.name}空出再出租`}
                        onClick={() => endLease(idx)}
                        className="min-h-11 flex-1 rounded-full bg-coral-soft px-2 text-sm font-semibold text-coral">退租換人</button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </Section>
    );
  };
  const babyshopSection = () => {
    const daily = dailyBabyNewArrivals();
    return (
    <>
      {out && doing?.kind === "outing" && doing.place === "babyshop" && (
        <Section title="母嬰店貨架">
          <p className="mb-2 text-sm text-dim">
            今日新款（{daily.dateLabel}上新，每天不同）排最前。孕婦裝試穿買完進衣櫃；嬰兒用品拿貨結帳扣錢包，帶回家寶寶能用。錢包 ${money}
          </p>
          <h3 className="mb-1.5 text-sm font-bold">孕婦裝（小鼠穿，肚子大也舒服）</h3>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {[...daily.maternity, ...MATERNITY_SHOP].map((item) => {
              const owned = ownedItems.ids.includes(item.id);
              const isNew = item.id.startsWith("daily-");
              return (
                <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
                  <span aria-hidden="true" className="mb-1 block h-8 rounded-lg" style={{ background: item.color }} />
                  {isNew && <span className="mb-1 inline-block rounded-full bg-coral-soft px-2 py-0.5 text-[12px] font-bold text-coral">今日新款</span>}
                  <span className="block text-sm font-semibold">{item.name}</span>
                  <span className="block text-[13px] text-dim">{item.category} · {owned ? "已在衣櫃" : `$${item.price}`}</span>
                  <span className="mt-1.5 flex gap-1.5">
                    <button type="button" aria-label={`試穿${item.name}`} onClick={() => tryItem(item)}
                      className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">試穿</button>
                    <button type="button" disabled={owned} aria-label={owned ? `${item.name}已在衣櫃` : `買${item.name}，${item.price} 元`}
                      onClick={() => buyItem(item)}
                      className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50">
                      {owned ? "已買" : "買"}</button>
                  </span>
                </div>
              );
            })}
          </div>
          <h3 className="mb-1.5 text-sm font-bold">嬰兒用品（帶回家寶寶用）</h3>
          <div className="grid grid-cols-2 gap-2">
            {[...daily.baby, ...BABY_SHOP].map((item) => {
              const owned = babyItems.ids.includes(item.id);
              const isNew = item.id.startsWith("daily-");
              return (
                <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
                  <span aria-hidden="true" className="mb-1 block h-8 rounded-lg" style={{ background: item.color }} />
                  {isNew && <span className="mb-1 inline-block rounded-full bg-coral-soft px-2 py-0.5 text-[12px] font-bold text-coral">今日新款</span>}
                  <span className="block text-sm font-semibold">{item.name}</span>
                  <span className="block text-[13px] text-dim">{item.category} · {owned ? "已帶回家" : `$${item.price}`} · {item.use}</span>
                  <button type="button" disabled={owned}
                    aria-label={owned ? `${item.name}已帶回家` : `拿貨結帳${item.name}，${item.price} 元`}
                    onClick={() => buyBabyItem(item)}
                    className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50">
                    {owned ? "已在家裡" : "拿貨結帳帶回家"}</button>
                </div>
              );
            })}
          </div>
        </Section>
      )}
    </>
    );
  };
  /* Map: tap a pin, then choose how to get there. */
  const MAP_PINS: { place: PlaceId | "home"; label: string; x: number; y: number; color: string }[] = [
    { place: "home", label: "家", x: 50, y: 52, color: "#b34f38" },
    { place: "garden", label: "後花園", x: 50, y: 38, color: "#61805a" },
    { place: "clinic", label: "診所", x: 30, y: 34, color: "#33707f" },
    { place: "it", label: "公司", x: 70, y: 30, color: "#5b7fa6" },
    { place: "market", label: "超市", x: 24, y: 56, color: "#94661a" },
    { place: "hospital", label: "醫院", x: 76, y: 52, color: "#b04468" },
    { place: "tcm", label: "中醫院", x: 38, y: 20, color: "#41603b" },
    { place: "babyshop", label: "母嬰店", x: 62, y: 68, color: "#d27f86" },
    { place: "clothing", label: "衣服店", x: 16, y: 38, color: "#a06225" },
    { place: "jewelry", label: "首飾店", x: 84, y: 38, color: "#8a6d3b" },
    { place: "carshop", label: "車行", x: 84, y: 68, color: "#2c4a6e" },
    { place: "estate", label: "地產商", x: 16, y: 72, color: "#6b5a92" },
    { place: "play", label: "公園", x: 34, y: 72, color: "#5c9463" },
    { place: "pool", label: "游泳池", x: 66, y: 84, color: "#3fa7c9" },
    { place: "gym", label: "健身房", x: 48, y: 86, color: "#ad4b34" },
    { place: "travel", label: "海邊", x: 88, y: 88, color: "#33707f" },
  ];
  const mapSection = () => (
    <Section title="地圖 · 點地點出發">
      <div className="relative overflow-hidden rounded-3xl" style={{ background: "#e9f2df", aspectRatio: "4 / 3.1" }}>
        <svg viewBox="0 0 400 310" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M0 210 Q110 180 200 205 T400 190 V310 H0Z" fill="#bfe0ea" />
          <path d="M0 226 Q110 198 200 222 T400 208" stroke="#eaf7fc" strokeWidth="5" fill="none" />
          <ellipse cx="70" cy="70" rx="58" ry="40" fill="#cfe3c2" />
          <ellipse cx="330" cy="60" rx="64" ry="42" fill="#cfe3c2" />
          <ellipse cx="200" cy="272" rx="90" ry="34" fill="#f2ddae" />
          <g stroke="#ffffff" strokeWidth="13" strokeLinecap="round">
            <path d="M200 310 V20" /><path d="M10 160 H390" /><path d="M60 310 L200 160 L340 20" />
            <path d="M340 310 L200 160 L60 20" />
          </g>
          <g stroke="#e8dcc4" strokeWidth="2.4" strokeDasharray="9 8">
            <path d="M200 310 V20" /><path d="M10 160 H390" />
          </g>
          <circle cx="200" cy="160" r="17" fill="#fdf6ec" stroke="#e3cda8" strokeWidth="3" />
        </svg>
        {MAP_PINS.map((pin) => (
          <button key={pin.label} type="button"
            aria-label={`地圖去${pin.label}`}
            onClick={() => {
              if (pin.place === "home") { setPendingDest(null); goHome(); }
              else setPendingDest(pin.place);
            }}
            className="absolute flex min-h-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}>
            <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold text-white shadow"
              style={{ background: pin.color }}>
              {pin.label.slice(0, 1)}
            </span>
            <span className="mt-0.5 rounded-full bg-white/90 px-1.5 text-[11px] font-semibold text-ink">{pin.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="旅遊目的地">
        {DESTINATIONS.map((dest) => (
          <button key={dest.id} type="button" aria-label={`旅遊去${dest.label}，旅費 ${dest.fee} 元`}
            onClick={() => setPendingDest(dest.id)}
            className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">
            {dest.label} ${dest.fee}
          </button>
        ))}
      </div>
      {pendingDest && (() => {
        const dest = destinationById(pendingDest);
        const name = dest ? `${dest.label}（${dest.place}）` : OUTINGS.find((o) => o.id === pendingDest)?.label ?? "外面";
        const v = activeVehicle;
        const babyBorn = pregnancy.stage === "born";
        const ebikeBlocked = !!v && vehicleKind(v) === "ebike" && babyBorn;
        return (
          <div className="mt-2 rounded-2xl bg-sage-soft px-3 py-2.5">
            <p className="mb-1.5 text-sm font-semibold">
              去{name}{dest ? ` · 旅費 $${dest.fee} · ${dest.blurb}` : ""}，選交通方式：
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-label={`走路去${name}`}
                onClick={() => dest ? goTravel(dest, "walk") : depart(pendingDest, "walk")}
                className="min-h-11 rounded-full bg-white px-3.5 text-sm font-semibold">走路</button>
              <button type="button" aria-label={`坐車去${name}，車費 6 元`}
                onClick={() => dest ? goTravel(dest, "bus") : depart(pendingDest, "bus")}
                className="min-h-11 rounded-full bg-white px-3.5 text-sm font-semibold">坐車 $6</button>
              {v ? (
                <button type="button" disabled={ebikeBlocked}
                  aria-label={ebikeBlocked ? "電瓶車不載寶寶" : `${driveVerb(v)}去${name}`}
                  onClick={() => dest ? goTravel(dest, "vehicle") : depart(pendingDest, "vehicle")}
                  className="min-h-11 rounded-full bg-sage px-3.5 text-sm font-bold text-white disabled:opacity-50">
                  {driveVerb(v)}（{vehicleName(v)}）
                </button>
              ) : (
                <button type="button" aria-label="先去車行買車"
                  onClick={() => { setPendingDest(null); goOut("carshop"); }}
                  className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">開車（先去車行買車）</button>
              )}
              <button type="button" aria-label="取消出發" onClick={() => setPendingDest(null)}
                className="min-h-11 rounded-full bg-white/70 px-3.5 text-sm">取消</button>
            </div>
            {ebikeBlocked && <p className="mt-1 text-[13px] text-coral">電瓶車不載寶寶，寶寶要坐汽車或小電車的兒童座椅。</p>}
            {v && <p className="mt-1 text-[13px] text-dim">{vehicleName(v)} {energyLabel(v)} {Math.round(v.energy)}% · 清潔 {Math.round(v.clean)}% · 停在家門口</p>}
          </div>
        );
      })()}
    </Section>
  );
  const travelSection = () => {
    if (!out || doing?.kind !== "outing" || !isDestination(doing.place)) return null;
    const dest = destinationById(doing.place)!;
    const visit = travelVisit.visit?.dest === dest.id ? travelVisit.visit : null;
    const activities = visit
      ? dest.activities.filter((a) => visit.activityIds.includes(a.id))
      : dest.activities;
    const foods = visit ? dest.foods.filter((f) => visit.foodIds.includes(f.id)) : dest.foods;
    const souvenirsHere = visit ? dest.souvenirs.filter((x) => visit.souvenirIds.includes(x.id)) : dest.souvenirs;
    return (
      <Section title={`${dest.place} · 今天的旅行`}>
        <p className="mb-2 text-sm text-dim">
          {visit ? `今天天氣：${visit.weather}。遇到${visit.person}。` : ""}{dest.blurb}。每次來天氣、活動、遇到的人和攤位都不同。錢包 ${money}
        </p>
        <h3 className="mb-1.5 text-sm font-bold">今天可以玩</h3>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {activities.map((activity) => (
            <button key={activity.id} type="button" aria-label={activity.label}
              onClick={() => travelAct(dest, activity.id)}
              className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep">
              {activity.label}
            </button>
          ))}
          <button type="button" aria-label="拍照打卡" onClick={manualCheckin}
            className="min-h-11 rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white">拍照打卡</button>
        </div>
        <h3 className="mb-1.5 text-sm font-bold">小吃攤 · 今天賣</h3>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {foods.map((food) => (
            <button key={food.id} type="button" aria-label={`買${food.name}，${food.price} 元`}
              onClick={() => buyTravelFood(dest, food.id)}
              className="rounded-2xl bg-tile px-3 py-2.5 text-left">
              <span aria-hidden="true" className="mb-1 block h-6 rounded-lg" style={{ background: food.color }} />
              <span className="block text-sm font-semibold">{food.name} ${food.price}</span>
              <span className="block text-[13px] text-dim">{food.note}</span>
            </button>
          ))}
        </div>
        <h3 className="mb-1.5 text-sm font-bold">紀念品 · 帶回家</h3>
        <div className="grid grid-cols-2 gap-2">
          {souvenirsHere.map((item) => {
            const special = visit?.specialId === item.id;
            const price = special ? Math.round(item.price * 0.7) : item.price;
            return (
              <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
                <span aria-hidden="true" className="mb-1 block h-6 rounded-lg" style={{ background: item.color }} />
                {special && <span className="mb-1 inline-block rounded-full bg-coral-soft px-2 py-0.5 text-[12px] font-bold text-coral">今日特價</span>}
                <span className="block text-sm font-semibold">{item.name} ${price}{special ? `（原 $${item.price}）` : ""}</span>
                <span className="block text-[13px] text-dim">{item.note}</span>
                <button type="button" aria-label={`買紀念品${item.name}，${price} 元`}
                  onClick={() => buySouvenir(dest, item.id)}
                  className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white">
                  買回家
                </button>
              </div>
            );
          })}
        </div>
        {souvenirs.items.length > 0 && (
          <p className="mt-2 text-[13px] text-dim">
            紀念品收藏（{souvenirs.items.length}）：{souvenirs.items.slice(0, 8).map((x) => `${x.name}（${x.from}）`).join("、")}
          </p>
        )}
      </Section>
    );
  };
  const carshopSection = () => {
    if (!out || doing?.kind !== "outing" || doing.place !== "carshop") return null;
    return (
      <Section title="車行 · 看車買車">
        <p className="mb-2 text-sm text-dim">
          選顏色買車，結帳扣錢包，車停在家門口車位；出門地圖選開車、開小電車或騎電瓶車。
          寶寶坐汽車和小電車的兒童座椅，電瓶車不載寶寶。錢包 {moneyText(money)}
        </p>
        <div className="grid gap-2">
          {VEHICLE_MODELS.map((model) => {
            const color = carColors[model.id] ?? model.colors[0]!;
            const owned = garage.owned.filter((v) => v.modelId === model.id);
            return (
              <div key={model.id} className="rounded-2xl bg-tile px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="flex h-12 w-20 shrink-0 items-end justify-center rounded-xl" style={{ background: color }}>
                    <span className="mb-1 flex gap-4">
                      <span className="h-3.5 w-3.5 rounded-full bg-[#26262c]" />
                      <span className="h-3.5 w-3.5 rounded-full bg-[#26262c]" />
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">
                      {model.name} · {moneyText(model.price)}
                      {owned.length > 0 && <span className="ml-1.5 rounded-full bg-sage-soft px-2 py-0.5 text-[12px] font-bold text-sage-deep">已有 {owned.length} 輛</span>}
                    </span>
                    <span className="block text-[13px] text-dim">{model.blurb} · {model.seats} 座</span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`${model.name}顏色`}>
                  {model.colors.map((c) => (
                    <button key={c} type="button" aria-label={`${model.name}選這個顏色`} aria-pressed={color === c}
                      onClick={() => setCarColors((all) => ({ ...all, [model.id]: c }))}
                      className={`h-11 w-11 rounded-full border-2 ${color === c ? "border-sage-deep" : "border-white"}`}
                      style={{ background: c }} />
                  ))}
                  <button type="button" aria-label={`買${model.name}，${model.price} 元`}
                    onClick={() => buyVehicle(model.id)}
                    className="min-h-11 flex-1 rounded-full bg-sage px-3 text-sm font-bold text-white">
                    買{model.name} {moneyText(model.price)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {garage.owned.length > 0 && (
          <>
            <h3 className="mb-1.5 mt-3 text-sm font-bold">我們的車（停在家門口）</h3>
            <div className="grid gap-2">
              {garage.owned.map((v) => {
                const model = vehicleModel(v.modelId)!;
                const active = activeVehicle?.uid === v.uid;
                return (
                  <div key={v.uid} className="rounded-2xl bg-tile px-3 py-2.5">
                    <span className="block text-sm font-semibold">
                      <span aria-hidden="true" className="mr-1.5 inline-block h-3.5 w-3.5 rounded-full align-middle" style={{ background: v.color }} />
                      {model.name} · 車牌 {v.plate}{active ? " · 現在開這輛" : ""}
                    </span>
                    <span className="block text-[13px] text-dim">
                      {energyLabel(v)} {Math.round(v.energy)}% · 清潔 {Math.round(v.clean)}%
                      {v.energy < 25 ? ` · ${energyLabel(v)}低，快${model.kind === "car" ? "加油" : "充電"}` : ""}
                      {v.clean < 45 ? " · 有點髒，該洗車啦" : ""}
                    </span>
                    <span className="mt-1.5 flex gap-1.5">
                      {!active && (
                        <button type="button" aria-label={`改開${model.name}`}
                          onClick={() => { setGarage((g) => ({ ...g, activeUid: v.uid })); say(`改開${model.name}啦，停在家門口`); }}
                          className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">開這輛</button>
                      )}
                      <button type="button" aria-label={`${model.kind === "car" ? "加油" : "充電"}${model.name}`}
                        onClick={() => { setGarage((g) => ({ ...g, activeUid: v.uid })); window.setTimeout(() => serviceVehicle("energy"), 0); }}
                        className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold">
                        {model.kind === "car" ? "加油 $38" : "充電 $22"}
                      </button>
                      <button type="button" aria-label={`洗車${model.name}`}
                        onClick={() => { setGarage((g) => ({ ...g, activeUid: v.uid })); window.setTimeout(() => serviceVehicle("wash"), 0); }}
                        className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold">洗車 $18</button>
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Section>
    );
  };
  const gardenSection = () => {
    if (!out || doing?.kind !== "outing" || doing.place !== "garden") return null;
    const eggs = eggsReady(chickens);
    return (
      <Section title="後花園 · 種植收穫養雞">
        <p className="mb-2 text-sm text-dim">
          菜畦種菜種花，澆水施肥隨天數長大，成熟了親手摘進籃子：做菜吃、果子直接吃、花插瓶，或擺攤賣錢。
          libie 在花園玩，不嚇雞。錢包 {moneyText(money)}
        </p>
        {(gardenState.plots.some((p) => !p.crop) || chickens.count === 0) && (
          <div className="mb-2 flex flex-wrap gap-1.5 rounded-2xl bg-sage-soft px-3 py-2.5" role="group" aria-label="後花園快速開始">
            <span className="w-full text-sm font-bold text-sage-deep">後花園還空著，點一下立刻有菜苗和雞：</span>
            {gardenState.plots.some((p) => !p.crop) && (
              <button type="button" aria-label="一鍵播種空菜畦，菜苗立刻出現" onClick={sowAllEmpty}
                className="min-h-11 rounded-full bg-sage px-4 text-sm font-bold text-white">一鍵播種六畦</button>
            )}
            {chickens.count === 0 && (
              <>
                <button type="button" aria-label="買母雞，85 元，立刻進雞舍" onClick={() => buyChicken("hen")}
                  className="min-h-11 rounded-full bg-[#e8a541] px-4 text-sm font-bold text-white">買母雞 $85</button>
                <button type="button" aria-label="買小雞，45 元，立刻進雞舍" onClick={() => buyChicken("chick")}
                  className="min-h-11 rounded-full bg-white px-4 text-sm font-bold text-sage-deep">買小雞 $45</button>
              </>
            )}
          </div>
        )}
        <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="選種子">
          {CROPS.map((crop) => (
            <button key={crop.id} type="button" aria-label={`選${crop.name}種子，${crop.seedPrice} 元`} aria-pressed={seedPick === crop.id}
              onClick={() => setSeedPick(crop.id)}
              className={`min-h-11 rounded-full px-3 text-sm font-semibold ${seedPick === crop.id ? "bg-sage text-white" : "bg-tile"}`}>
              {crop.name} ${crop.seedPrice}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {gardenState.plots.map((plot, i) => {
            const crop = plot.crop ? cropById(plot.crop) : undefined;
            const stage = plotStage(plot);
            return (
              <div key={i} className="rounded-2xl bg-tile px-3 py-2.5">
                <span aria-hidden="true" className="mb-1 block h-7 rounded-lg"
                  style={{ background: crop ? `linear-gradient(90deg, ${crop.leaf}, ${stage >= 4 ? crop.fruit : crop.leaf})` : "#b9a888" }} />
                <span className="block text-sm font-semibold">菜畦{i + 1} · {crop ? crop.name : "空地"}</span>
                <span className="block text-[13px] text-dim">{STAGE_LABEL[stage]} · {stageHint(plot)}</span>
                <span className="mt-1.5 flex gap-1.5">
                  {!crop ? (
                    <button type="button" aria-label={`菜畦${i + 1}鬆土播種${cropById(seedPick)?.name ?? ""}`}
                      onClick={() => sowPlot(i)}
                      className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-bold text-white">
                      種{cropById(seedPick)?.name}
                    </button>
                  ) : stage >= 5 ? (
                    <button type="button" aria-label={`親手摘菜畦${i + 1}的${crop.name}`}
                      onClick={() => harvestPlot(i)}
                      className="min-h-11 flex-1 rounded-full bg-[#c94f72] px-2 text-sm font-bold text-white">
                      親手摘{crop.name}
                    </button>
                  ) : (
                    <>
                      <button type="button" aria-label={`給菜畦${i + 1}澆水`} onClick={() => tendPlot(i, "water")}
                        className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">澆水</button>
                      <button type="button" aria-label={`給菜畦${i + 1}施肥，9 元`} onClick={() => tendPlot(i, "fertilize")}
                        className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold">施肥 $9</button>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <h3 className="mb-1.5 mt-3 text-sm font-bold">雞舍（{chickens.count} 隻雞{eggs > 0 ? ` · 雞窩有 ${eggs} 個蛋` : ""}）</h3>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-label="買小雞，45 元" onClick={() => buyChicken("chick")}
            className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">買小雞 $45</button>
          <button type="button" aria-label="買母雞，85 元" onClick={() => buyChicken("hen")}
            className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">買母雞 $85</button>
          <button type="button" aria-label="餵雞餵水，12 元" onClick={feedChickens}
            className="min-h-11 rounded-full bg-sage-soft px-3.5 text-sm font-semibold text-sage-deep">餵食餵水 $12</button>
          <button type="button" aria-label="去雞窩撿蛋" onClick={collectEggs}
            className="min-h-11 rounded-full bg-[#e8a541] px-3.5 text-sm font-bold text-white">撿蛋{eggs > 0 ? `（${eggs}）` : ""}</button>
        </div>
        <h3 className="mb-1.5 mt-3 text-sm font-bold">籃子（{basket.items.length}）· 自己摘的</h3>
        {basket.items.length === 0 ? (
          <p className="text-[13px] text-dim">籃子空空的，種點東西，成熟了親手摘，或者去雞窩撿蛋。</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {basket.items.map((item) => (
              <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
                <span className="block text-sm font-semibold">{item.name}</span>
                <span className="block text-[13px] text-dim">
                  新鮮度 {freshness(item)}% · 能賣 ${sellValue(item)}
                </span>
                <span className="mt-1.5 flex gap-1.5">
                  <button type="button"
                    aria-label={item.kind === "fruit" ? `吃${item.name}` : item.kind === "flower" ? `${item.name}插花瓶` : `${item.name}拿回廚房`}
                    onClick={() => useBasketItem(item)}
                    className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep">
                    {item.kind === "fruit" ? "直接吃" : item.kind === "flower" ? "插花瓶" : "回廚房"}
                  </button>
                  <button type="button" aria-label={`擺攤賣${item.name}`}
                    onClick={() => sellBasketItem(item)}
                    className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-bold text-white">賣</button>
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>
    );
  };
  type Act = { label: string; sub?: string; on?: boolean; run: () => void };
  const ACT = {
    tv: { label: "電視", run: () => openPanel("tv") },
    roundSofa: { label: "圓沙發", run: () => openPanel("roundSofa") },
    phone: { label: "手機", run: () => openPhone() },
    computer: { label: "電腦", run: () => openPanel("pc") },
    wardrobe: { label: "衣櫃", run: () => openPanel("wardrobe") },
    groom: { label: "洗漱護膚", run: () => openPanel("groom") },
    toilet: { label: "上廁所", run: () => openPanel("toilet") },
    shower: { label: "洗澡", run: () => openPanel("shower") },
    fridge: { label: "冰箱", run: () => openPanel("fridge") },
    calendar: { label: "日曆", run: () => openPanel("calendar") },
    recipes: { label: "菜譜", run: () => openPanel("recipes") },
    cook: { label: "做飯", run: () => openPanel("cook") },
    microwave: { label: "微波爐", run: () => openPanel("microwave") },
    outing: { label: "出門", run: () => openPanel("outing") },
    wellness: { label: "養生套餐", run: () => openPanel("wellness") },
    foot: { label: "泡腳", run: () => startWellness("foot") },
    cupping: { label: "拔罐", run: () => startWellness("cupping") },
    guasha: { label: "刮痧", run: () => startWellness("guasha") },
    acupuncture: { label: "針灸", run: () => startWellness("acupuncture") },
    dumbbell: { label: "啞鈴", run: () => startFitness("dumbbell") },
    hoop: { label: "呼啦圈", run: () => startFitness("hoop") },
    scale: { label: "量體重", run: () => startFitness("scale") },
    vacuum: { label: "掃拖機", run: () => openPanel("vacuum") },
    laundry: { label: "洗衣機", run: () => openPanel("laundry") },
  } satisfies Record<string, Act>;
  const [selectedSale, setSelectedSale] = useState<string | null>(null);
  const [consoleTab, setConsoleTab] = useState<"life" | "fun" | "wellness" | "fitness" | "home" | "view">("life");
  /** The sheet that belongs to what is going on now, if it has one. */
  const doingPanel: PanelId | null = doing?.kind === "outing"
    ? doing.place === "market" ? "market" : doing.place === "gym" ? "gym" : "outing"
    : doing ? DOING_PANEL[doing.kind] : null;
  const tcmSection = () => (
    <>
        <Section title="中醫院">
          <p className="text-sm text-dim">獨立的中醫院：候診區等護士喊名字，進中醫診室把脈，拿藥方在候診區等抓藥，付錢進小團小鼠錢包。療程：初診 → 複診好轉（體質改善、藥方調整）→ 鞏固複診 → 完全好結案，病人道謝離開、從名單除掉，新病人補上候診。</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="中醫院候診名單">
            {tcmWaiting.map((pt, i) => {
              const done = tcmVisits[pt.name] ?? 0;
              return (
                <button key={pt.name} type="button" aria-label={`病人${pt.name}，${tcmVisit(pt, done).constitution}，療程${tcmCourseStage(done)}`}
                  onClick={() => { setTcmPatient(i); setTcmStage(0); }}
                  className={`min-h-11 rounded-full px-3 text-sm ${i === Math.min(tcmPatient, tcmWaiting.length - 1) ? "bg-sage text-white" : "bg-tile text-ink"}`}>
                  {pt.name} · {tcmCourseStage(done)}
                </button>
              );
            })}
          </div>
          {tcmRoster.cured.length > 0 && (
            <p className="mt-1.5 text-[13px] text-sage-deep">已完全好結案：{tcmRoster.cured.join("、")}（道謝離開，名單已更新）</p>
          )}
          {(() => {
            const pt = tcmWaiting[Math.min(tcmPatient, tcmWaiting.length - 1)] ?? TCM_PATIENTS[0]!;
            const done = tcmVisits[pt.name] ?? 0;
            const visit = tcmVisit(pt, done);
            const total = visit.herbs.reduce((a, h) => a + h.grams, 0);
            const stageLines = [
              `${pt.name}在候診區坐著等，叫號牌顯示下一位。`,
              `護士阿玲喊：「請${pt.name}進中醫診室！」${pt.name}站起來走進去。`,
              `陳醫師把脈：${pt.name}手放桌上脈枕，陳醫師三指搭手腕。${visit.pulse}，是${visit.constitution}。${visit.better ?? ""}`,
              `按體質開「${visit.formula}」，治療：${visit.treatment}。${done > 0 ? "和初診的藥方不一樣，已經調整過。" : "和別的病人不一樣。"}`,
              `${pt.name}拿著藥方回候診區坐著等，藥師小青在抓藥部幫忙抓藥材。`,
              `抓藥部抓藥稱藥：${visit.herbs.map((h) => `${h.name}${h.grams}克`).join("、")}，一副共${total}克，包成${pt.packet}。`,
              done + 1 >= TCM_COURSE_VISITS
                ? `${pt.name}付診金和藥錢 $${pt.fee} 取藥，收入 +$${pt.fee} 進小團小鼠錢包。陳醫師說完全好了，${pt.name}道謝離開，結案從候診名單除掉，新病人補上。`
                : `${pt.name}付診金和藥錢 $${pt.fee} 取藥，收入 +$${pt.fee} 進小團小鼠錢包，餘額變成 $${Math.round((tcmStage >= 6 ? money : money + pt.fee) * 10) / 10}。下次複診再看脈，體質會更好。`,
            ];
            return (
            <div className="rounded-2xl bg-tile p-3">
              <p className="text-base font-semibold text-ink">{pt.name}：{visit.constitution}（療程：{tcmCourseStage(done)}，第 {Math.min(done + 1, TCM_COURSE_VISITS)}/{TCM_COURSE_VISITS} 次）</p>
              <ol className="mt-1 flex flex-wrap gap-1" aria-label="病人療程階段">
                {["初診", "複診好轉", "鞏固複診", "完全好結案"].map((stage, i) => (
                  <li key={stage} aria-current={i === Math.min(done, 3) ? "step" : undefined}
                    className={`rounded-full px-2 py-1 text-xs ${i === Math.min(done, 3) ? "bg-sage font-semibold text-white" : i < done ? "bg-sage-soft text-sage-deep" : "bg-white text-dim"}`}>
                    {stage}
                  </li>
                ))}
              </ol>
              <p className="text-sm text-dim">症狀：{visit.symptoms}。{visit.pulse}。</p>
              {visit.better && <p className="text-sm text-sage-deep">陳醫師：{visit.better}</p>}
              <p className="text-sm text-ink">藥方：{visit.formula}；治療：{visit.treatment}；診金藥費 ${pt.fee}</p>
              <div className="mt-2 flex flex-wrap gap-2" aria-label="藥材和份量">
                {visit.herbs.map((h) => (
                  <span key={h.name} className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-sm text-ink">
                    <span aria-hidden="true" className="inline-block rounded-full" style={{ width: 8 + h.grams / 3, height: 8 + h.grams / 3, background: h.color }} />
                    {h.name} {h.grams}克
                  </span>
                ))}
              </div>
              <ol className="mt-3 flex flex-wrap gap-1" aria-label="中醫院看診流程">
                {TCM_STAGES.map((stage, i) => (
                  <li key={stage} aria-current={i === tcmStage ? "step" : undefined}
                    className={`rounded-full px-2 py-1 text-xs ${i === tcmStage ? "bg-sage font-semibold text-white" : i < tcmStage ? "bg-sage-soft text-sage-deep" : "bg-white text-dim"}`}>
                    {i + 1}. {stage}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-sm text-dim" role="status">{stageLines[tcmStage]}</p>
              {tcmStage >= 5 && (
                <div aria-hidden="true" className="mt-2 flex h-14 w-24 items-center justify-center rounded-md text-sm font-semibold text-ink shadow" style={{ background: pt.packetColor }}>
                  {pt.name} · {visit.formula}
                </div>
              )}
              <p className="mt-2 text-sm text-dim">小團小鼠錢包餘額 ${money}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="min-h-11 flex-1 rounded-full bg-sage px-3 text-sm font-semibold text-white"
                  aria-label={tcmStage >= 6 ? `${pt.name}下次複診` : `中醫院下一步：${TCM_STAGES[tcmStage + 1]}`}
                  onClick={() => {
                    unlockAudio();
                    if (tcmStage >= 6) { setTcmStage(0); say(`${pt.name}下次複診會再好轉，體質改善、藥方跟著調整`); return; }
                    const next = tcmStage + 1;
                    if (next === 6) {
                      earn(pt.fee, `${pt.name}診金和藥錢`, "中醫院", "小鼠");
                      const doneNow = done + 1;
                      setTcmVisits((v) => ({ ...v, [pt.name]: doneNow }));
                      if (doneNow >= TCM_COURSE_VISITS) {
                        // fully cured: discharged off the list, new patient joins
                        const remaining = tcmRoster.names.filter((n) => n !== pt.name);
                        let cured = [...tcmRoster.cured, pt.name];
                        let joining = TCM_POOL.find((x) => !remaining.includes(x.name) && !cured.includes(x.name));
                        if (!joining) {
                          // everyone has been cured once: a fresh round joins
                          cured = [pt.name];
                          joining = TCM_POOL.find((x) => !remaining.includes(x.name) && x.name !== pt.name);
                          if (joining) setTcmVisits((v) => ({ ...v, [joining!.name]: 0 }));
                        }
                        const names = joining ? [...remaining, joining.name] : remaining;
                        setTcmRoster({ names, cured });
                        setTcmPatient(joining ? names.length - 1 : 0);
                        setTcmStage(0);
                        const line = `${pt.name}完全好了！付診金和藥錢 $${pt.fee}，道謝離開中醫院，結案從候診名單除掉。${joining ? `新病人${joining.name}加入候診名單，護士阿玲喊名字啦。` : ""}`;
                        speak(line, { pitch: 1.1, emotion: "calm" });
                        say(line);
                        return;
                      }
                    }
                    setTcmStage(next);
                    speak(stageLines[next]!, { pitch: next === 1 || next === 4 || next === 5 ? 1.2 : 0.85, emotion: "calm" });
                    say(stageLines[next]!);
                  }}>
                  {tcmStage >= 6 ? "下一位病人" : `下一步：${TCM_STAGES[tcmStage + 1]}`}
                </button>
                <button type="button" className="min-h-11 rounded-full bg-white px-3 text-sm text-ink" aria-label="去中醫院"
                  onClick={() => goOut("tcm")}>去中醫院</button>
              </div>
            </div>
            );
          })()}
        </Section>    </>
  );
  const isOn = (id: DeedId): boolean =>
    CARE[id] ? libieAction === CARE[id]
    : id === "tv" ? doing?.kind === "tv" : id === "book" ? doing?.kind === "roundSofa" : id === "foot" || id === "cupping" || id === "guasha" || id === "acupuncture" ? doing?.kind === id
    : id === "cookToday" ? doing?.kind === "cook" && doing.dish !== null : id === "dishes" ? doing?.kind === "cook" && doing.dish === null
    : id === "toilet" || id === "shower" || id === "nap" ? doing?.kind === id : id === "laundry" ? !laundryFree : id === "sweep" ? vacuum.mode === "cleaning"
    : id === "game" || id === "work" ? plain && saved === "work" && (pcMode === "game") === (id === "game")
    : id === "dumbbell" || id === "hoop" || id === "scale" ? plain && saved === "workout" && fitnessMode === id
    : plain && saved === id;
  const take = (item: keyof typeof fridgeStock) => setFridgeStock((st) => ({ ...st, [item]: Math.max(0, st[item] - 1) }));
  const left = (item: keyof typeof fridgeStock) => ({ sub: `剩 ${fridgeStock[item]}`, disabled: fridgeStock[item] <= 0 });
  const canClaim = isWorkday && !wageClaimed;

  const pages: Record<PanelId, () => { title: string; note?: string; aside?: ReactNode; tall?: boolean; back?: () => void; body: ReactNode }> = {
    do: () => {
      if (place) {
        return {
          title: `在${hereLabel}`,
          note: place === "clinic" ? undefined : "也可以直接點人和東西",
          aside: place === "clinic" ? <Segments label="種類" options={[["care", "看病"], ["break", "歇會"]] as const} value={clinicPart} onChange={setClinicPart} /> : undefined,
          body: (
            <Picks>
              {PLACE_ACTS[place].flatMap((act, i) => (act.step === "entry" || ["testHappy", "testSad", "ultrasoundResult", "classPractice"].includes(act.step) || ((place === "market" || place === "gym") && act.step === "main") || act.step === "回家補貨"
                || (place === "clinic" && CLINIC_BREAK.has(act.step) !== (clinicPart === "break")) ? [] : [
                <Pick key={act.step} icon={PLACE_ICON[act.label] ?? "star"} label={SHORT[act.label] ?? act.label.slice(0, 5)} aria={act.label} tint={place === "clinic" ? "body" : place === "market" ? "food" : "home"}
                  on={doing?.kind === "outing" && (place === "market" ? MARKET_STEPS[doing.step]?.label === act.step : place === "gym" ? (GYM_STEPS[doing.step]?.label ?? PLACE_ACTS.gym[doing.step]?.step) === act.step : doing.step === i)}
                  onClick={() => doThere(place, i)} />,
              ]))}
            </Picks>
          ),
        };
      }
      const list = WISHES.find((w) => w.id === wish) ?? WISHES[0]!;
      return {
        title: "想做什麼",
        aside: (
          <Segments label="誰去做" options={[["both", "一起"], ["one", `只有${NAME[controlWho]}`]] as const} value={onlyOne ? "one" : "both"} onChange={(v) => setOnlyOne(v === "one")} />
        ),
        body: (
          <>
            <Tabs label="種類" value={list.id} onChange={setWish} items={WISHES.map((w) => [w.id, w.label] as const)} />
            <div className="mb-2">
              <Grid cols={2}>
                <Tile label="冰箱" sub="食物" onClick={() => openPanel("fridge")} />
                <Tile label="冰箱日曆" sub="兩人行程" onClick={() => openPanel("calendar")} />
                <Tile label="一周菜譜" sub="小團同步" onClick={() => openPanel("recipes")} />
                <Tile label="特價遊戲" sub="AUD 價格" onClick={() => openPanel("deals")} />
              </Grid>
            </div>
            <div className="min-h-[170px]">
              <Picks>
                {list.wishes.flatMap(([both, one]) => {
                  const id = onlyOne ? one : both;
                  if (!id) return [];
                  const face = faceOf({ deed: id });
                  return [<Pick key={id} icon={DEEDS[both][1]} label={onlyOne ? face.label : DEEDS[both][0]} tint={face.tint} on={onlyOne ? false : isOn(both)} onClick={() => RUN[id]()} />];
                })}
              </Picks>
              {list.id === "body" && (
                <div className="mt-2"><SettingRow label="運動強度">
                  <Segments label="運動強度" options={[[1, "輕鬆"], [2, "標準"], [3, "高強度"]] as const} value={intensity} onChange={setIntensity} />
                </SettingRow></div>
              )}
              {list.id === "cat" && (
                <p className="mt-3 text-center text-[13px] text-dim">
                  {libieStats.hunger < 35 ? "libie 餓了，圍著食碗喵喵叫" : libieStats.litter < 35 ? "貓砂盆該鏟了" : libieStats.coat < 40 ? "長毛有點打結，要梳梳"
                    : libieStats.mood < 40 ? "libie 想玩，逗逗牠吧" : "libie 尾巴搖搖，心情不錯"}
                </p>
              )}
            </div>
          </>
        ),
      };
    },

    outing: () => ({
      title: "去哪裡",
      note: `錢包 ${moneyText(money)} · 點地圖選地點和交通方式，旅遊有海邊山裡溫泉古鎮城市農場島嶼`,
      tall: out,
      body: (
        <>
          <Picks>
            {OUTINGS.map((o) => (
              <Pick key={o.id} icon={PLACE_ICON[o.label] ?? "door"} label={o.label}
                sub={o.id === "travel" ? "選目的地" : o.id === "carshop" ? (activeVehicle ? vehicleName(activeVehicle) : "買車") : o.id === "garden" ? "種菜養雞" : o.id === "upstairs" ? "5房出租" : undefined}
                tint={PLACE_TINT[o.id]}
                on={out && doing?.kind === "outing" && doing.place === o.id}
                onClick={() => o.id === "travel" ? setTravelPicker((v) => !v) : goOut(o.id)} />
            ))}
          </Picks>
          <div className="mt-2 grid gap-1.5">
            {(out || atWork) && <MainButton label="回小屋" onClick={goHome} />}
            <ListRow label={wageLabel} detail={`錢包 ${moneyText(money)}`}
              action={canClaim ? { label: "領工資", onClick: claimWage } : undefined} />
          </div>
          {out && doing?.kind === "outing" && NPC_CONTACTS.some((x) => x.id.startsWith(`npc-${doing.place}-`)) && (
            <div className="mt-3">
              <p className="mb-1.5 text-[13px] font-semibold text-dim">這裡的人，點名字打招呼、加微信好友</p>
              <div className="flex flex-wrap gap-1.5">
                {NPC_CONTACTS.filter((x) => x.id.startsWith(`npc-${doing.place}-`)).map((x) => (
                  <button key={x.id} type="button" aria-label={`和${x.name}聊天`}
                    onClick={() => { setNpcId(x.id); openPanel("npc"); }}
                    className="min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">
                    {x.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {mapSection()}
          {travelPicker && (
            <Section title="去旅遊 · 選目的地（每次天氣活動都不同）">
              <div className="grid grid-cols-2 gap-2">
                {DESTINATIONS.map((dest) => (
                  <button key={dest.id} type="button" aria-label={`去${dest.label}旅遊，旅費 ${dest.fee} 元`}
                    onClick={() => setPendingDest(dest.id)}
                    className="rounded-2xl bg-tile px-3 py-2.5 text-left">
                    <span className="block text-sm font-semibold">{dest.label} · 旅費 ${dest.fee}</span>
                    <span className="block text-[13px] text-dim">{dest.blurb}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[13px] text-dim">選好目的地在地圖下方選走路、坐車或開車；拍照打卡、買紀念品帶回家。</p>
            </Section>
          )}
          {travelSection()}
          {carshopSection()}
          {gardenSection()}
          {shopSection()}
          {suppliesSection()}
          {estateSection()}
          {hospitalSection()}
          {out && doing?.kind === "outing" && doing.place === "upstairs" && rentalSection()}
          {yuesaoSection()}{babySection()}
          {babyshopSection()}
          {out && doing?.kind === "outing" && doing.place === "tcm" && tcmSection()}
        </>
      ),
    }),

    rental: () => ({
      title: "二樓出租",
      note: `錢包 ${moneyText(money)} · 租金每兩星期收一次`,
      tall: true,
      body: <>{rentalSection()}</>,
    }),

    status: () => ({
      title: MOOD_LABEL[mood],
      note: nowText,
      body: (
        <>
          {sick && <div className="mb-2"><MainButton label="喝茶吃藥，休息一下" onClick={takeMedicine} /></div>}
          <MeterRow label="精力" value={stats.energy} color="#e0b341" help={{ label: "小睡", onClick: () => RUN.nap() }} />
          <MeterRow label="飽腹" value={stats.hunger} color="#d98452" help={{ label: "吃飯", onClick: () => RUN.eat() }} />
          <MeterRow label="清潔" value={stats.clean} color="#5a9fbb" help={{ label: "洗澡", onClick: () => RUN.shower() }} />
          <MeterRow label="心情" value={stats.mood} color="#d3829b" help={{ label: "摸 libie", onClick: () => RUN.pet() }} />
          <div className="mt-2 grid gap-1.5">
            <ListRow label={`錢包 $${money}`} detail={!isWorkday ? "週末沒有工資" : wageClaimed ? "今天的工資到帳了" : `今天的工資 $${dailyWage}`}
              action={canClaim ? { label: "領工資", onClick: claimWage } : undefined} />
            {running.map((r) => (
              <ListRow key={r.key} label={r.label} detail={r.detail} action={r.end && { label: r.end.label, tone: "end", aria: `${r.end.label}：${r.label}`, onClick: r.end.onClick }} />
            ))}
          </div>
          <div className="mt-3">
            <Grid cols={4}>
              <Tile label="喝咖啡" onClick={() => { makeCoffee("latte"); closePanel(); }} />
              <Tile label="深睡" onClick={() => { setStats((st) => ({ ...st, energy: 100 })); setSick(false); choose("sleep", "深睡一夜，精神滿格"); }} />
              <Tile label="小團起床" onClick={() => wakeUp("tuan")} />
              <Tile label="小鼠起床" onClick={() => wakeUp("shu")} />
              <Tile label="錢包明細" onClick={() => openPanel("wallet")} />
              <Tile label="更多" onClick={() => openPanel("more")} />
              <Tile label="控制台" onClick={() => openPanel("console")} />
              <Tile label="看家裡" onClick={() => openPanel("rooms")} />
            </Grid>
            <p className="mt-2 text-[13px] text-dim">現在住所：{residenceName}{residence.owned.length > 0 ? `（名下 ${residence.owned.length} 間房，去地產商切換住所）` : ""}</p>
            <p className="mt-1 text-[13px] text-dim">
              {activeVehicle
                ? `座駕：${vehicleName(activeVehicle)} 車牌 ${activeVehicle.plate} · ${energyLabel(activeVehicle)} ${Math.round(activeVehicle.energy)}% · 清潔 ${Math.round(activeVehicle.clean)}%，停在家門口`
                : "還沒有車，去車行買轎車、SUV、小電車或電瓶車"}
              {souvenirs.items.length > 0 ? ` · 紀念品收藏 ${souvenirs.items.length} 件` : ""}
              {` · 後花園 ${gardenState.plots.filter((p) => p.crop).length}/6 畦種著，籃子 ${basket.items.length} 件，雞 ${chickens.count} 隻`}
            </p>
            <WeatherAndJournal rain={weather.rain} golden={weather.golden} onToggleRain={weather.toggleRain} />
          </div>
        </>
      ),
    }),

    more: () => {
      const items: [string, () => void][] = [
        ["libie", () => openPanel("libie")],
        ["出門", () => openPanel("outing")],
        ["看家裡", () => openPanel("rooms")],
        ["日曆", () => openPanel("calendar")],
        ["菜譜", () => openPanel("recipes")],
        ["電腦", () => openPanel("pc")],
        ["手機", () => openPhone()],
        ["電視", () => RUN.tv()],
        ["掃拖機", () => openPanel("vacuum")],
        ["洗衣機", () => openPanel("laundry")],
        ["衣櫃", () => openPanel("wardrobe")],
        ["換衣服", () => openPanel("clothes")],
        ["冰箱", () => openPanel("fridge")],
        ["微波爐", () => openPanel("microwave")],
        ["養生", () => openPanel("wellness")],
        ["健身", () => openPanel("fitness")],
        ["圓沙發", () => openPanel("roundSofa")],
        ["待售", () => openPanel("sale")],
        ["二樓出租", () => openPanel("rental")],
        ["錢包", () => openPanel("wallet")],
        ["通知", () => openPanel("notices")],
        ["控制台", () => openPanel("console")],
      ];
      return {
        title: "更多",
        body: (
          <Grid cols={5}>
            {items.map(([label, run]) => (
              <Tile key={label} label={label} onClick={run}
                aria={label === "通知" ? `通知中心，${notices.length} 則` : label === "控制台" ? "eclipse 控制台" : label} />
            ))}
          </Grid>
        ),
      };
    },

    rooms: () => ({
      title: "看家裡",
      tall: true,
      aside: (
        <div className="flex shrink-0" role="group" aria-label="轉動和縮放">
          {([["left", "向左轉", () => viewRef.current?.rotate(30)], ["right", "向右轉", () => viewRef.current?.rotate(-30)],
            ["plus", "放大", () => viewRef.current?.zoom(1.25)], ["minus", "縮小", () => viewRef.current?.zoom(0.8)]] as const).map(([icon, name, run]) => (
            <button key={name} type="button" aria-label={name} onClick={run}
              className="flex h-11 w-11 items-center justify-center rounded-full text-sage-deep active:bg-tile">
              <Icon name={icon} />
            </button>
          ))}
        </div>
      ),
      body: (
        <>
          <Section title="看家裡">
            <Grid cols={4}>
              <Tile label="全屋" on={focus === "all"} onClick={() => { closePanel(); lookAt("all"); }} />
              {HOME_ROOMS.map((r) => (
                <Tile key={r.id} label={r.label} on={focus === r.id} onClick={() => { closePanel(); lookAt(r.id as Focus3D); }} />
              ))}
              <Tile label={`回${NAME[controlWho]}`} tone="main" onClick={() => { closePanel(); requestFollow(); }} />
            </Grid>
          </Section>
          {tcmSection()}
        </>
      ),
    }),

    phone: () => ({


      title: phoneApp === "wechat" && chat ? contactById(chat.id)?.name ?? "微信" : phoneApp ? APP_LABEL[phoneApp] : "手機",
      note: phoneApp === "wechat" && chat ? contactById(chat.id)?.role : undefined,
      tall: phoneApp !== null,
      back: phoneApp ? () => {
        if (phoneApp === "wechat" && chat) setChat(null);
        else if (!phoneBack.current?.()) setPhoneApp(phoneApp === "album" ? "camera" : null);
      } : undefined,
      aside: phoneApp === "wechat" && chat ? <CallButtons chat={chat} onChat={setChat} /> : phoneApp === null ? (
        <button type="button" aria-label="設置" onClick={() => setPhoneApp("settings")} className="press flex h-11 w-11 items-center justify-center rounded-full text-dim active:bg-tile">
          <Icon name="settings" />
        </button>
      ) : undefined,
      body: (
        <PhonePage key={controlWho} owner={controlWho}
          onEarn={(amount, label) => { earn(amount, label, "小紅書", NAME[controlWho]); say(`收入 +$${amount}（${label}），已進小團小鼠錢包，錢包明細看得到`); }}
          app={phoneApp} onApp={setPhoneApp} chat={chat} onChat={setChat} back={phoneBack} onPhoneEvent={onPhoneEvent} notices={notices.filter((n) => n.act).length}
          slots={{
            calendar: (
              <Suspense fallback={<PanelLoading />}>
                <CalendarPanel
                  data={syncData.data}
                  onRefresh={(person) => refreshCalendar.mutate(person)}
                  refreshing={refreshCalendar.isPending}
                  onAdd={(args) => addCalendarEvent.mutate(args)}
                  onDelete={(id) => deleteCalendarEvent.mutate(id)}
                />
              </Suspense>
            ),
            recipes: (
              <Suspense fallback={<PanelLoading />}>
                <RecipesPanel
                  data={syncData.data}
                  onRefresh={() => refreshRecipes.mutate()}
                  refreshing={refreshRecipes.isPending}
                  onSaveDay={(dayIndex, dishName, detail) => setRecipeDay.mutate({ dayIndex, dish: dishName, detail })}
                  onCook={(name, detail) => { closePanel(); startCook(recipeDish(name, detail)); }}
                />
              </Suspense>
            ),
            notices: notices.length === 0 ? <p className="py-10 text-center text-[14px] text-dim">暫時沒有通知，狀態變化會出現在這裡</p> : (
              <div className="grid gap-1.5">
                {notices.map((n) => (
                  <ListRow key={n.id} label={n.text} lead={<span className="shrink-0 text-[13px] text-dim tabular-nums">{n.time}</span>}
                    action={n.act && { label: NOTICE_ACT[n.act], onClick: () => doNotice(n) }} />
                ))}
                <div className="mt-2"><MainButton tone="plain" label="清空通知" onClick={() => setNotices([])} /></div>
              </div>
            ),
          }}
        />
      ),
    }),

    dish: () => {
      const cook = (dish: Dish) => { closePanel(); startCook(dish); };
      const week = syncData.data?.recipes.filter((r) => r.dish) ?? [];
      return {
        title: doing?.kind === "cook" ? "換一道菜" : "今天煮什麼",
        body: (
          <>
            <Picks>{DISHES.map((d) => <Pick key={d.id} icon={DISH_ICON[d.id] ?? "cook"} label={d.name} tint="food" on={doing?.kind === "cook" && doing.dish?.id === d.id} onClick={() => cook(d)} />)}</Picks>
            {week.length > 0 && (
              <div className="mt-3"><Section title="這週菜譜">
                <div className="grid gap-1.5">
                  {week.map((r) => (
                    <ListRow key={r.dayIndex} label={r.dish} lead={<span className="w-7 shrink-0 text-[13px] text-dim">{WEEK[r.dayIndex] === clock.weekday ? "今天" : `週${"一二三四五六日"[r.dayIndex]}`}</span>}
                      action={{ label: "煮", tone: WEEK[r.dayIndex] === clock.weekday ? "main" : "soft", aria: `煮${r.dish}`, onClick: () => cook(recipeDish(r.dish, r.detail)) }} />
                  ))}
                </div>
              </Section></div>
            )}
          </>
        ),
      };
    },

    drink: () => ({
      title: "泡一杯",
      body: (
        <>
          <Picks>
            <Pick icon="latte" label="拿鐵" tint="food" onClick={() => { makeCoffee("latte"); closePanel(); }} />
            <Pick icon="coffee" label="美式" tint="food" onClick={() => { makeCoffee("americano"); closePanel(); }} />
            <Pick icon="milktea" label="奶茶" tint="food" onClick={() => { makeMilktea(false); closePanel(); }} />
            <Pick icon="milktea" label="珍珠奶茶" tint="food" onClick={() => { makeMilktea(true); closePanel(); }} />
            <Pick icon="tea" label="熱茶" tint="food" onClick={() => RUN.tea()} />
            <Pick icon="wellnessTea" label="養生茶" tint="food" onClick={() => RUN.wellnessTea()} />
          </Picks>
          <div className="mt-2"><SettingRow label="奶茶甜度">
            <Segments label="奶茶甜度" options={[["無糖", "無糖"], ["半糖", "半糖"], ["全糖", "全糖"]] as const} value={sweetness} onChange={setSweetness} />
          </SettingRow></div>

          {(making || kettle !== null) && (
            <div className="mt-3 rounded-[18px] bg-tile px-3.5 py-3">
              <Progress value={making ? making.phase : kettle ?? 0} />
              <p className="mt-2 text-[14px]" role="status">{making ? brewText() : kettleReady ? "水開啦，自動跳停" : "燒水中，水開了會自動跳停"}</p>
              <div className="mt-2 flex gap-2">
                {cupReady && <Tile label="喝完了" tone="main" onClick={() => (doing?.kind === "drink" ? endDoing() : setMaking(null))} />}
                {making && !cupReady && <Tile label="不做了" tone="end" onClick={() => setMaking(null)} />}
                {kettleReady && !making && <Tile label="泡養生茶" tone="main" onClick={() => makeDrink("wellness-tea", "紅棗枸杞菊花養生茶")} />}
              </div>
            </div>
          )}
        </>
      ),
    }),

    wallet: () => {
      const income = ledger.entries.filter((e) => e.amount > 0).reduce((a, e) => a + e.amount, 0);
      const expense = ledger.entries.filter((e) => e.amount < 0).reduce((a, e) => a - e.amount, 0);
      return {
        title: "錢包",
        note: `餘額 ${moneyText(money)}`,
        tall: true,
        body: (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-tile px-2 py-2.5">
                <span className="block text-[12px] text-dim">餘額</span>
                <span className="block text-base font-bold">{moneyText(money)}</span>
              </div>
              <div className="rounded-2xl bg-tile px-2 py-2.5">
                <span className="block text-[12px] text-dim">總收入</span>
                <span className="block text-base font-bold text-sage-deep">{signedMoneyText(income)}</span>
              </div>
              <div className="rounded-2xl bg-tile px-2 py-2.5">
                <span className="block text-[12px] text-dim">總支出</span>
                <span className="block text-base font-bold text-coral">{signedMoneyText(-expense)}</span>
              </div>
            </div>
            <p className="mb-2 text-sm text-dim">現在住所：{residenceName}。工資、中醫院收入、小紅書廣告、買衣服首飾、超市、旅遊、買房，每筆都在這裡。</p>
            {ledger.entries.length === 0 ? (
              <p className="rounded-2xl bg-tile px-3 py-3 text-sm text-dim">還沒有明細：領工資、買東西、去旅遊之後，每筆收入支出都會記在這裡。</p>
            ) : (
              <div className="grid gap-1.5">
                {ledger.entries.map((e) => (
                  <div key={e.id} className="flex items-baseline gap-2 rounded-[14px] bg-tile px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{e.label}</span>
                      <span className="block text-[12px] text-dim">{e.when} · {e.place} · {e.who}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className={`block text-[14px] font-bold tabular-nums ${e.amount >= 0 ? "text-sage-deep" : "text-coral"}`}>
                        {signedMoneyText(e.amount)}
                      </span>
                      <span className="block text-[12px] text-dim tabular-nums">餘額 {moneyText(e.balance)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ),
      };
    },

    notices: () => ({
      title: "通知中心",
      note: notices.length > 0 ? `${notices.length} 則` : undefined,
      body: notices.length === 0 ? hint("暫時沒有通知，狀態變化會出現在這裡") : (
        <div className="grid gap-2">
          {notices.map((n) => {
            const text = (
              <>
                <span className="shrink-0 text-[13px] text-dim tabular-nums">{n.time}</span>
                <span className="min-w-0 flex-1 text-[14px] leading-snug">{n.text}</span>
              </>
            );
            return n.act === "greet" ? (
              <div key={n.id} className="flex min-h-12 items-center gap-2.5 rounded-[14px] bg-tile pl-3">
                {text}
                <button type="button" onClick={() => greetBack(n.id)} className="min-h-12 rounded-[14px] bg-sage px-3.5 text-[14px] font-semibold text-white">回早安</button>
              </div>
            ) : (
              <p key={n.id} className="flex min-h-10 items-center gap-2.5 px-3">{text}</p>
            );
          })}
          <Tile label="清空通知" onClick={() => setNotices([])} />
        </div>
      ),
    }),

    console: () => ({
      title: "eclipse 控制台",
      body: (
        <>
          <div role="tablist" aria-label="Eclipse 分類" className="mb-3 flex gap-1.5 overflow-x-auto">
            {([["life", "生活起居"], ["fun", "娛樂"], ["wellness", "養生"], ["fitness", "健身"], ["home", "家務"], ["view", "視角"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={consoleTab === id} onClick={() => setConsoleTab(id)}
                className="shrink-0 rounded-full bg-tile px-3.5 text-[14px] font-semibold aria-selected:bg-sage aria-selected:text-white">
                {label}
              </button>
            ))}
          </div>
          <Grid cols={4}>
            {consoleTab === "life" && actTiles([
              { label: "窩沙發", run: () => RUN.sofa() }, { label: "刷手機", run: () => RUN.phone() },
              { label: "睡覺", run: () => RUN.sleep() }, { label: "吃飯", run: () => RUN.eat() },
              { label: "工作", run: () => RUN.work() }, { ...ACT.wardrobe, label: "衣櫃換衣服" },
              ACT.groom, ACT.toilet, ACT.shower,
              { label: "人物狀態", run: () => openPanel("status") },
              { ...ACT.fridge, label: "冰箱食物" }, ACT.calendar, ACT.recipes,
              { ...ACT.cook, label: "做飯流程" }, ACT.microwave, ACT.outing,
              { label: "通知中心", run: () => openPanel("notices") }, { label: "待售", run: () => openPanel("sale") },
              { label: "錢包", run: () => openPanel("wallet") }, { label: "看家裡", run: () => openPanel("rooms") },
            ])}
            {consoleTab === "fun" && actTiles([
              { ...ACT.tv, label: "電視頻道" }, { ...ACT.computer, label: "打折遊戲" },
              { label: "上網", run: () => openPanel("web") }, ACT.roundSofa, { ...ACT.phone, label: "手機微信" },
            ])}
            {consoleTab === "wellness" && actTiles([
              ACT.wellness, ACT.foot, ACT.cupping, ACT.guasha, ACT.acupuncture,
              { label: "養生茶", run: () => { makeTea("wellness-tea"); closePanel(); } },
              { label: "燒水泡飲品", run: () => openPanel("drink") },
            ])}
            {consoleTab === "fitness" && (
              <>
                {actTiles([ACT.dumbbell, ACT.hoop, ACT.scale])}
                {intensityTiles("強度·")}
              </>
            )}
            {consoleTab === "home" && actTiles([
              ACT.vacuum, { label: "掃哪間", run: () => openPanel("sweep") },
              { ...ACT.laundry, label: "洗衣機" }, { ...ACT.wardrobe, label: "衣櫃" },
              { label: "換衣服", run: () => openPanel("clothes") },
            ])}
            {consoleTab === "view" && actTiles(
              ([["all", "全屋"], ["master", "主人房"], ["livingRoom", "客廳"], ["kitchen", "廚房"], ["leisure", "休閒室"]] as [Focus3D, string][])
                .map(([id, label]) => ({ label, on: focus === id, run: () => { closePanel(); lookAt(id); } })),
            )}
          </Grid>
          {setActivity.isPending && <p role="status" className="mt-2 text-center text-[13px] text-dim">保存中…</p>}
        </>
      ),
    }),

    cook: () => {
      if (doing?.kind !== "cook") return pages.dish();
      const step = COOK_STEPS[doing.step] ?? COOK_STEPS[0]!;
      const last = doing.step >= COOK_STEPS.length - 1;
      return {
        title: doing.dish?.name ?? "洗碗",
        note: doing.dish ? `第 ${doing.step + 1}/${COOK_STEPS.length} 步` : undefined,
        body: (
          <>
            <Progress value={(doing.step + 1) / COOK_STEPS.length} />
            <p className="mt-3 text-[18px] font-bold">{step.label}</p>
            <p className="mt-0.5 mb-3 text-[14px] text-dim">{step.say(doing.dish)}</p>
            <Tile wide tone="main" label={last ? (doing.dish ? "吃完收拾" : "洗好了") : "下一步"} onClick={() => {
              if (last) {
                endDoing();
                return;
              }
              const next = { ...doing, step: doing.step + 1 };
              begin(next);
              if (COOK_STEPS[next.step]?.id === "eat") bump({ hunger: 48, mood: 12 });
            }} />
          </>
        ),
      };
    },

    fridge: () => {
      return {
        title: "冰箱",
        body: (
          <>
            <Section>
              <Grid>
                <Tile label="隔夜飯" {...left("leftover")} onClick={() => { take("leftover"); openPanel("microwave"); say("隔夜飯拿去微波爐熱"); }} />
                <Tile label="水果" {...left("fruit")} onClick={() => { take("fruit"); bump({ hunger: 18, mood: 6 }); takeOut("eat"); say("吃水果，清爽"); }} />
                <Tile label="酸奶" {...left("yogurt")} onClick={() => { take("yogurt"); bump({ hunger: 15 }); takeOut("drink"); say("喝酸奶"); }} />
                <Tile label="飲料" {...left("drink")} onClick={() => { take("drink"); bump({ energy: 12, mood: 5 }); takeOut("drink"); say("喝飲料提神"); }} />
                <Tile label="食材做飯" {...left("ingredient")} onClick={() => { take("ingredient"); choose("cook", "拿食材一起做飯"); }} />
                <Tile label="補貨" onClick={() => { setFridgeStock({ leftover: 2, fruit: 3, yogurt: 2, drink: 4, ingredient: 3 }); say("補貨完成，冰箱滿啦"); }} />
              </Grid>
            </Section>
            <Section title="冰箱門上">
              <Grid cols={2}>
                <Tile label="兩人行程日曆" onClick={() => openPanel("calendar")} />
                <Tile label="一周菜譜" onClick={() => openPanel("recipes")} />
              </Grid>
            </Section>
          </>
        ),
      };
    },

    microwave: () => ({
      title: "微波爐",
      body: (
        <>
          {hint(microwave === "on" ? (heaterThere ? "轉盤轉動，加熱中…" : "走去微波爐…") : microwave === "done" ? "叮！熱好了，取餐吃" : "放食物進去加熱")}
          <Grid cols={2}>
            <Tile label={microwave === "on" ? "加熱中…" : "放食物加熱"} tone={microwave === "done" ? "plain" : "main"} disabled={microwave === "on"}
              onClick={() => { begin({ kind: "microwave" }); setMicrowave("on"); }} />
            <Tile label="取餐吃" tone={microwave === "done" ? "main" : "plain"} disabled={microwave !== "done"}
              onClick={() => { setMicrowave("off"); bump({ hunger: 42, mood: 8 }); choose("eat", "取餐開吃，飽腹恢復"); }} />
          </Grid>
        </>
      ),
    }),

    pc: () => ({
      title: "電腦",
      tall: true,
      body: (
        <>
          <div className="mb-3">
            <Grid cols={4}>
              {([["deals", "打折遊戲"], ["work", "工作"], ["game", "英雄聯盟"], ["browser", "瀏覽器"]] as const).map(([id, label]) => (
                <Tile key={id} label={label} on={pcMode === id} onClick={() => setPcMode(id)} />
              ))}
            </Grid>
          </div>
          {pcMode === "deals" ? (
            <Suspense fallback={<PanelLoading />}>
              <GameDealsPanel
                data={syncData.data}
                onRefresh={() => refreshGameDeals.mutate()}
                refreshing={refreshGameDeals.isPending}
                onMarkOwned={(appId, owned) => markGameOwned.mutate({ appId, owned })}
              />
            </Suspense>
          ) : pcMode === "browser" ? (
            <>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  navigate(address);
                }}
              >
                <input
                  aria-label="地址欄或搜索欄"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="搜索或輸入網址"
                  className="field min-w-0 flex-1"
                />
                <button type="submit" className="shrink-0 rounded-[14px] bg-sage px-4 text-[14px] font-semibold text-white">前往</button>
              </form>
              <div className="my-2 grid grid-cols-4 gap-2">
                <Tile icon="prev" label="" aria="瀏覽器後退" disabled={historyIndex <= 0} onClick={() => goHistory(-1)} />
                <Tile icon="next" label="" aria="瀏覽器前進" disabled={historyIndex >= history.length - 1} onClick={() => goHistory(1)} />
                <Tile icon="refresh" label="" aria="瀏覽器刷新" onClick={() => setFrameKey((k) => k + 1)} />
                <a
                  href={browserUrl ?? "https://www.bing.com"}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-12 items-center justify-center rounded-[14px] bg-tile text-[13px] font-semibold"
                >
                  新分頁
                </a>
              </div>
              {browserUrl ? (
                <iframe
                  key={`${browserUrl}-${frameKey}`}
                  title="接管的電腦瀏覽器"
                  src={browserUrl}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                  className="h-[40dvh] w-full rounded-[14px] bg-white"
                />
              ) : (
                <Grid>
                  {[
                    ["維基百科", "https://zh.wikipedia.org"],
                    ["OpenStreetMap", "https://www.openstreetmap.org"],
                    ["Example", "https://example.com"],
                  ].map(([label, url]) => <Tile key={url} label={label ?? ""} onClick={() => navigate(url ?? "")} />)}
                </Grid>
              )}
              <p className="mt-2 text-[13px] text-dim">有些網站不許嵌入顯示，畫面空白時用「新分頁」打開。</p>
            </>
          ) : (
            <ScreenCanvas kind="pc" film={tvFilm} playing pcMode={pcMode} />
          )}
        </>
      ),
    }),

    roundSofa: () => {
      if (doing?.kind !== "roundSofa") return { title: "圓沙發", body: <Tile wide tone="main" label="坐下" onClick={() => sitRoundSofa("phone")} /> };
      const set = (patch: Partial<typeof doing>, text: string) => { begin({ ...doing, ...patch }); say(text); };
      return {
        title: "主人房圓沙發",
        body: (
          <>
            {hint(`兩人並排靠著坐，沙發${doing.fast ? "轉快一點" : "慢慢轉"}${doing.cat ? "，libie 趴在旁邊" : ""}`)}
            <Grid cols={4}>
              <Tile label="刷手機" on={doing.mode === "phone"} onClick={() => set({ mode: "phone" }, "靠著圓沙發刷自己的手機")} />
              <Tile label="看書" on={doing.mode === "book"} onClick={() => set({ mode: "book" }, "靠著圓沙發一起看書")} />
              <Tile label="轉快點" on={doing.fast} onClick={() => set({ fast: !doing.fast }, doing.fast ? "圓沙發慢慢轉" : "圓沙發轉快一點，抓穩啦")} />
              <Tile label="libie" on={doing.cat} onClick={() => { if (!doing.cat) bumpLibie({ mood: 10 }); set({ cat: !doing.cat }, doing.cat ? "libie 跳下沙發去玩了" : "libie 跳上圓沙發趴旁邊"); }} />
            </Grid>
            <div className="mt-2"><Tile wide tone="end" label="起來" onClick={endDoing} /></div>
          </>
        ),
      };
    },

    wellness: () => {
      if (soaking) {
        const foot = soaking.kind === "foot";
        return {
          title: foot ? "泡腳" : soaking.kind === "guasha" ? "刮痧" : soaking.kind === "acupuncture" ? "針灸" : "拔罐",
          note: soakDone ? (foot ? "泡好了，出汗啦" : soaking.kind === "guasha" ? "刮好了，出痧了" : soaking.kind === "acupuncture" ? "扎好了，留針中" : "拔好了，留下圓印") : onTheWay ? "走過去…" : `${soaking.min}/${soakTotal} 分`,
          body: (
            <>
              <Progress value={soaking.min / soakTotal} />
              <p className="my-3 text-[14px]">
                {foot
                  ? soaking.min >= sweatAt ? "泡出汗啦，臉紅紅的" : "熱氣騰騰，慢慢泡"
                  : soaking.kind === "guasha"
                    ? soakDone ? "刮好了，紅紫痧痕慢慢顯出來，多喝溫水" : "刮痧板一下一下往下刮，紅紫痧痕慢慢顯出來"
                    : soaking.kind === "acupuncture"
                      ? soakDone ? "針都扎好了，留針休息，穴位有酸脹感" : "找準穴位，慢慢扎針，輕輕捻轉"
                      : soakDone ? "罐取下了，每個罐印顏色不同，看看身體在說什麼" : "罐子一個個吸住，皮膚被吸起來，顏色慢慢變深"}
              </p>
              {soaking.kind === "cupping" && (
                <ul className="mb-3 space-y-1.5" aria-label="罐印顏色代表的問題">
                  {CUP_MARKS.slice(0, cupCount).map((mark, i) => (
                    <li key={mark.name} className="flex items-center gap-2.5 rounded-[10px] bg-tile px-3 py-2 text-[14px]">
                      <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-white shadow" style={{ background: mark.color }} />
                      <span className="font-semibold">第 {i + 1} 個罐 · {mark.name}</span>
                      <span className="text-dim">{mark.meaning}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Tile wide tone={soakDone ? "main" : "end"} label={soakDone ? "好了" : "結束"} onClick={endDoing} />
              <p className="mt-2 text-[13px] text-dim">計時為加速演示</p>
            </>
          ),
        };
      }
      return {
        title: "養生套餐",
        body: (
          <>
            <Section title="泡腳：水溫和藥包">
              <Grid>
                {(["溫熱", "熱", "很熱"] as const).map((temp) => (
                  <Tile key={temp} label={temp} on={footTemp === temp} onClick={() => setFootTemp(temp)} />
                ))}
                {(["無", "艾草", "生薑"] as const).map((herb) => (
                  <Tile key={herb} label={herb === "無" ? "不加藥包" : herb} on={herbPack === herb} onClick={() => setHerbPack(herb)} />
                ))}
              </Grid>
              <div className="mt-2"><Tile wide tone="main" label="泡腳 15 分鐘" onClick={() => startWellness("foot")} /></div>
            </Section>
            <Section title="拔罐：部位和個數">
              <Grid cols={4}>
                {CUP_PARTS.map((part) => <Tile key={part.id} label={part.label} on={cupPart === part.id} onClick={() => setCupPart(part.id)} />)}
              </Grid>
              <div className="mt-2">
                <Grid>
                  {([3, 5, 7] as const).map((n) => <Tile key={n} label={`${n} 個罐`} on={cupCount === n} onClick={() => setCupCount(n)} />)}
                </Grid>
              </div>
              <div className="mt-2"><Tile wide tone="main" label="開始拔罐" onClick={() => startWellness("cupping")} /></div>
            </Section>
            <Section title="刮痧和針灸">
              <Grid>
                <Tile label="刮痧" sub="出痧排毒" onClick={() => startWellness("guasha")} />
                <Tile label="針灸" sub="穴位扎針" onClick={() => startWellness("acupuncture")} />
              </Grid>
              <p className="mt-2 text-[13px] leading-snug text-dim">
                刮痧：紅紫痧痕越深，淤堵越重。針灸穴位：大椎、肺俞、心俞、膈俞、腎俞，扎針後留針休息。
              </p>
            </Section>
            <Section title="養生茶">
              <Tile wide label="先燒水，泡紅棗枸杞菊花茶" onClick={() => { makeTea("wellness-tea"); closePanel(); }} />
            </Section>
          </>
        ),
      };
    },

    fitness: () => ({
      title: "健身",
      body: (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2">
            {(["tuan", "shu"] as const).map((who) => (
              <p key={who} className="rounded-[14px] bg-sage-soft px-3 py-2 text-[14px]">
                <span className="font-semibold">{NAME[who]}</span>
                <span className="ml-2 text-dim tabular-nums">{`${fitness[who]} 次 · ${weightOf(who, fitness[who]).toFixed(1)}kg`}</span>
              </p>
            ))}
          </div>
          <Section><Grid>{actTiles([ACT.dumbbell, ACT.hoop, ACT.scale])}</Grid></Section>
          <Section title="強度"><Grid>{intensityTiles("")}</Grid></Section>
        </>
      ),
    }),

    groom: () => ({
      title: "洗漱護膚",
      note: "兩人站在雙洗手台前",
      body: (
        <>
          <Grid>
            {GROOM_STEPS.map((step) => (
              <Tile key={step.id} label={step.label} on={doing?.kind === "groom" && doing.mode === step.id}
                onClick={() => { begin({ kind: "groom", mode: step.id }); say(step.say); }} />
            ))}
          </Grid>
          {doing?.kind === "groom" && <div className="mt-2"><Tile wide tone="main" label="完成" onClick={endDoing} /></div>}
        </>
      ),
    }),

    toilet: () => ({
      title: "上廁所",
      body: (
        <>
          {hint(doing?.kind === "toilet" ? TOILET_STEPS.find((s) => s.id === doing.stage)?.say ?? "" : "雙馬桶並排，一起坐也可以")}
          <Grid cols={4}>
            {TOILET_STEPS.map((step) => (
              <Tile key={step.id} label={step.label} on={doing?.kind === "toilet" && doing.stage === step.id}
                onClick={() => begin({ kind: "toilet", stage: step.id })} />
            ))}
          </Grid>
          {doing?.kind === "toilet" && <div className="mt-2"><Tile wide tone={doing.stage === "wash" ? "main" : "end"} label={doing.stage === "wash" ? "好了" : "結束"} onClick={endDoing} /></div>}
        </>
      ),
    }),

    shower: () => {
      const stage = doing?.kind === "shower" ? doing.stage : null;
      return {
        title: "洗澡",
        note: stage ? SHOWER_LABEL[stage] : `髒衣籃 ${dirtyCount} 件`,
        body: (
          <Grid>
            <Tile label="脫衣服" on={stage === "undress"} onClick={() => setShower("undress")} />
            <Tile label="淋浴擦身" on={stage === "scrub"} onClick={() => setShower("scrub")} />
            <Tile label="擦乾身體" on={stage === "dry"} onClick={() => setShower("dry")} />
            <Tile label="SPA 泡澡" onClick={() => choose("spa")} />
            <Tile label="換睡衣" tone={stage === "dry" ? "main" : "plain"} onClick={() => { finishBath(); closePanel(); }} />
          </Grid>
        ),
      };
    },

    wardrobe: () => ({
      title: "衣櫃",
      note: `髒衣籃 ${dirtyCount} 件（堆疊上限 24 件${dirtyCount > 16 ? "，已堆滿溢出" : ""}）· 錢包 $${money}`,
      tall: true,
      body: (
        <>
          {(["shu", "tuan"] as const).map((person) => (
            <Section key={person} title={`${NAME[person]}的衣櫃 · 現在穿：${comboLabel(wornCombo[person])}`}>
              {(["dress", "outer", "top", "bottom", "shoes", "jewelry", "under"] as Slot[]).map((slot) => {
                const items = itemsFor(person, ownedItems.ids).filter((x) => x.slot === slot);
                if (!items.length) return null;
                return (
                  <div key={slot} className="mb-2">
                    <p className="mb-1 text-[13px] font-semibold text-dim">{SLOT_LABEL[slot]}（可疊穿）</p>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${NAME[person]}${SLOT_LABEL[slot]}`}>
                      {items.map((item) => (
                        <button key={item.id} type="button"
                          aria-label={`${NAME[person]}穿${item.name}`}
                          aria-pressed={wornCombo[person][slot] === item.id}
                          onClick={() => wearItem(person, item)}
                          className={`flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm ${wornCombo[person][slot] === item.id ? "bg-sage font-semibold text-white" : "bg-tile text-ink"}`}>
                          <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full border border-black/10" style={{ background: item.color }} />
                          {item.name}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              <Tile label="自動換" on={!handPickedDistinct(person) && !lookActive[person]} onClick={() => { setLookActive((all) => ({ ...all, [person]: false })); setOutfit.mutate({ person, outfit: "auto" }); }} />
            </Section>
          ))}
          <Section title="生活用品用量">
            {SUPPLIES.map((supply) => {
              const level = supplies[supply.id] ?? 0;
              return (
                <div key={supply.id} className="mb-2 flex items-center gap-2">
                  <span className="w-24 shrink-0 text-sm">{supply.name}</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-tile" role="img" aria-label={`${supply.name}剩 ${level}%`}>
                    <span className="block h-full rounded-full" style={{ width: `${level}%`, background: level <= 0 ? "#b34f38" : level <= 20 ? "#e08a4c" : "#61805a" }} />
                  </span>
                  <span className="w-16 shrink-0 text-sm text-dim">{level <= 0 ? "用完了" : `${level}%`}</span>
                  <button type="button" aria-label={`${supply.use}，用${supply.name}`} onClick={() => useSupply(supply.id)}
                    className="min-h-11 shrink-0 rounded-full bg-tile px-3 text-sm font-semibold">{supply.use}</button>
                </div>
              );
            })}
            <p className="text-sm text-dim">用量減少到用完會提醒，去超市買補充。</p>
            <Tile wide tone="main" label="去超市買生活用品" onClick={() => goOut("market")} />
          </Section>
        </>
      ),
    }),

    laundry: () => {
      const total = laundryTotal;
      return {
        title: "洗衣機",
        note: laundryFree ? undefined : `髒衣籃 ${dirtyCount} 件（堆疊上限 24 件）`,
        body: (
          <>
            {hint(laundryFree && dirtyCount > 16 ? `髒衣籃 ${dirtyCount} 件（堆疊上限 24 件），堆滿溢出來了，先洗一機（${LAUNDRY_LOAD} 件）` : laundryFree && dirtyCount < LAUNDRY_LOAD ? `髒衣籃 ${dirtyCount} 件，滿 ${LAUNDRY_LOAD} 件再洗` : laundryText[laundry])}
            {laundryRunning && <div className="mb-3"><Progress value={Math.min(1, laundryMin / total)} /></div>}
            {laundryFree && (
              <Grid cols={2}>
                {/* One washer load is 8 pieces; anything past that stays in
                    the basket for the next load instead of being capped away. */}
                <Tile tone="main" label="衣服放進去" disabled={dirtyCount < LAUNDRY_LOAD}
                  onClick={() => {
                    begin({ kind: "laundry" });
                    setLaundry("open");
                    say(dirtyCount > LAUNDRY_LOAD ? `拿 ${LAUNDRY_LOAD} 件來洗，籃裡還剩 ${dirtyCount - LAUNDRY_LOAD} 件` : `把髒衣籃 ${dirtyCount} 件衣服拿來了`);
                  }} />
                <Tile label="打開衣櫃" onClick={() => { setLaundry("idle"); openPanel("wardrobe"); }} />
              </Grid>
            )}
            {laundry === "open" && (
              <Grid cols={2}>
                <Tile tone="main" label="關門開始洗"
                  onClick={() => {
                    begin({ kind: "laundry" });
                    setLaundry("washing");
                    setLaundryMin(0);
                    if (dirtyCount > 0) changeDirty.mutate({ delta: -Math.min(LAUNDRY_LOAD, dirtyCount) });
                    say("關門，滾筒轉起來，泡沫冒出來");
                  }} />
                <Tile label="先不洗" onClick={stopLaundry} />
              </Grid>
            )}
            {laundry === "done" && (
              <Tile wide tone="main" label="晾到陽台"
                onClick={() => { begin({ kind: "laundry" }); setLaundry("hanging"); say("把衣服晾到陽台晾衣架上"); }} />            )}
            {laundry === "hanging" && (
              <Tile wide tone="main" label="開始晾乾"
                onClick={() => { begin({ kind: "laundry" }); setLaundry("drying"); setLaundryMin(0); say("衣服隨風擺動，慢慢晾乾"); }} />
            )}
            {laundryRunning && <p className="text-[13px] text-dim">關掉這頁也會繼續，好了會通知。計時為加速演示。</p>}
          </>
        ),
      };
    },
    vacuum: () => ({
      title: "掃拖機",
      note: vacuumText,
      body: (
        <>
          <Section>
            <Grid>
              <Tile label="開始清掃" tone={vacuum.mode === "cleaning" ? "plain" : "main"} onClick={() => setVacuum.mutate({ ...vacuum, mode: "cleaning" })} />
              <Tile label="暫停" on={vacuum.mode === "paused"} onClick={pauseVacuum} />
              <Tile label="回充" on={vacuum.mode === "docked"} onClick={dockVacuum} />
            </Grid>
          </Section>
          <Section title="選房間清掃">
            <Grid>
              {VACUUM_ROOMS.map((r) => (
                <Tile key={r.id} label={ROOM_LABEL[r.room]} on={vacuum.room === r.id && vacuum.mode === "cleaning"} onClick={() => sweep(r)} />
              ))}
            </Grid>
          </Section>
          <Section title="方向遙控">
            <Grid cols={4}>
              <Tile icon="prev" label="" aria="掃拖機向左" onClick={() => driveVacuum(-0.9, 0)} />
              <Tile icon="up" label="" aria="掃拖機向前" onClick={() => driveVacuum(0, -0.9)} />
              <Tile icon="down" label="" aria="掃拖機向後" onClick={() => driveVacuum(0, 0.9)} />
              <Tile icon="next" label="" aria="掃拖機向右" onClick={() => driveVacuum(0.9, 0)} />
            </Grid>
          </Section>
        </>
      ),
    }),

    libie: () => ({
      title: "libie",
      note: "英長金漸層",
      body: (
        <>
          <div className="mb-2 grid grid-cols-2 gap-x-5 gap-y-2">
            <Meter label="飽腹" value={libieStats.hunger} color="#d98452" />
            <Meter label="心情" value={libieStats.mood} color="#d3829b" />
            <Meter label="長毛" value={libieStats.coat} color="#c9a24a" />
            <Meter label="貓砂" value={libieStats.litter} color="#8aa780" />
          </div>
          {hint(
            libieStats.hunger < 35 ? "libie 餓了，圍著食碗喵喵叫"
            : libieStats.litter < 35 ? "貓砂盆該鏟了"
            : libieStats.coat < 40 ? "長毛有點打結，要梳梳"
            : libieStats.mood < 40 ? "libie 想玩，逗逗牠吧"
            : "libie 尾巴搖搖，心情不錯",
          )}
          <Grid cols={4}>
            {LIBIE_CARE.map((care) => (
              <Tile key={care.id} label={care.label} on={libieAction === care.id} onClick={() => careForLibie(care.id, null)} />
            ))}
          </Grid>
        </>
      ),
    }),

    sale: () => ({
      title: "待售物品",
      note: "放在休閒室角落",
      body: (
        <div className="grid gap-2">
          {SALE_ITEMS.map((item) => <Tile key={item} wide label={item} on={selectedSale === item} onClick={() => showSale(item)} />)}
        </div>
      ),
    }),

    snack: () => ({
      title: "冰箱",
      body: (
        <>
        <Picks>
          <Pick icon="fruit" label="水果" tint="food" {...left("fruit")} onClick={() => { take("fruit"); bump({ hunger: 18, mood: 6 }); takeOut("eat"); say("吃水果，清爽"); }} />
          <Pick icon="yogurt" label="酸奶" tint="food" {...left("yogurt")} onClick={() => { take("yogurt"); bump({ hunger: 15 }); takeOut("drink"); say("喝酸奶"); }} />
          <Pick icon="drink" label="飲料" tint="food" {...left("drink")} onClick={() => { take("drink"); bump({ energy: 12, mood: 5 }); takeOut("drink"); say("喝飲料提神"); }} />
          <Pick icon="leftover" label="隔夜飯" tint="food" {...left("leftover")} onClick={() => { take("leftover"); closePanel(); heatFood(); say("隔夜飯拿去微波爐熱"); }} />
          <Pick icon="cook" label="一起下廚" tint="food" {...left("ingredient")} onClick={() => { take("ingredient"); choose("cook", "拿食材一起做飯"); }} />
          <Pick icon="restock" label="補貨" tint="home" onClick={() => RUN.restock()} />
        </Picks>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Tile label="冰箱日曆" onClick={() => openPanel("calendar")} />
          <Tile label="一周菜譜" onClick={() => openPanel("recipes")} />
        </div>
        </>
      ),
    }),

    clothes: () => ({
      title: "換衣服",
      note: `髒衣籃 ${dirtyCount} 件`,
      aside: <Segments label="誰換衣服" options={[["tuan", "小團"], ["shu", "小鼠"]] as const} value={controlWho} onChange={(who) => requestFollow(who)} />,
      body: (
        <>
          <Picks>
            {OUTFITS.map((outfit) => (
              <Pick key={outfit.id} icon={OUTFIT_ICON[outfit.id]} label={outfit.label} dot={outfit[controlWho]} on={worn[controlWho] === outfit.id}
                onClick={() => {
                  const person = controlWho;
                  setOutfit.mutate({ person, outfit: outfit.id });
                  if (worn[person] === outfit.id) {
                    say(`${NAME[person]}已經穿著${outfit.label}`);
                  } else {
                    changeDirty.mutate({ delta: 1 });
                    say(`${NAME[person]}換上${outfit.label}，髒衣籃現在 ${dirtyCount + 1} 件`);
                  }
                }} />
            ))}
            <Pick icon="autoOutfit" label="自動換" on={!handPickedDistinct(controlWho)} onClick={() => setOutfit.mutate({ person: controlWho, outfit: "auto" })} />
          </Picks>
          <p className="mt-3 text-center text-[13px] text-dim">{handPickedDistinct(controlWho) ? "自己選的，這個時段都穿這套" : "跟著時段自動換"}</p>
          <div className="mt-2"><Tile wide label="打開衣櫃（疊穿 · 生活用品）" onClick={() => openPanel("wardrobe")} /></div>
        </>
      ),
    }),

    sweep: () => ({
      title: "掃哪間",
      note: vacuumText,
      body: (
        <>
        <Picks>
          {VACUUM_ROOMS.map((r) => (
            <Pick key={r.id} icon={r.icon} label={ROOM_LABEL[r.room]} on={vacuum.room === r.id && vacuum.mode === "cleaning"} onClick={() => { sweep(r); closePanel(); }} />
          ))}
        </Picks>
        <div className="mt-2"><Tile wide label="掃拖機控制（暫停 · 回充 · 遙控）" onClick={() => openPanel("vacuum")} /></div>
        </>
      ),
    }),

    tv: () => {
      const ch = TV_CHANNELS[tvFilm] ?? TV_CHANNELS[0]!;
      const episode = tvEpisode(tvFilm, clock.dateKey);
      const segment = Math.min(5, Math.floor(tvSeconds / 300));
      const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
      const together = {
        laugh: "兩人一起笑倒，拍腿抱肚子",
        cry: "小團遞紙巾，抱抱小鼠",
        scared: "小團抱著小鼠，幫她遮眼睛",
        love: "靠肩牽手，心跳砰砰",
        star: "靠肩牽手，一起追星心動",
        moved: "小團遞紙巾，抱抱小鼠",
        excited: "緊張抓手，一起歡呼",
        smile: "並排坐著，開心看",
        calm: "靠在一起，放鬆看",
        focus: "專心看，緊張時抓手",
      }[ch.mood];
      const round = "press flex h-14 w-14 items-center justify-center rounded-full bg-tile active:bg-line";
      return {
        title: ch.name,
        note: `《${ch.show}》第 ${episode.episode} 集${tvPlaying ? "" : " · 暫停"}`,
        tall: true,
        body: (
          <>
            <ScreenCanvas kind="tv" film={tvFilm} playing={tvPlaying} pcMode={pcMode === "deals" ? "game" : pcMode} />
            <div className="mt-2 flex items-center gap-2">
              <span className="w-10 text-[13px] text-dim tabular-nums">{mmss(tvSeconds)}</span>
              <input
                type="range" min={0} max={TV_EPISODE_SECONDS} step={5} value={tvSeconds}
                aria-label="電視播放進度" className="tv-volume min-w-0 flex-1"
                onChange={(e) => seekTv(Number(e.target.value))}
              />
              <span className="w-10 text-right text-[13px] text-dim tabular-nums">30:00</span>
            </div>
            <div className="mt-1 flex items-center justify-center gap-5">
              <button type="button" aria-label="上一台" className={round} onClick={() => tuneTv(tvFilm - 1)}><Icon name="prev" /></button>
              <button type="button" aria-label={tvPlaying ? "暫停電視" : "播放電視"}
                className="press flex h-16 w-16 items-center justify-center rounded-full bg-sage text-white active:bg-sage-deep"
                onClick={() => {
                  unlockHomeAudio();
                  if (tvPlaying) persistTv(tvFilm, tvSeconds);
                  if (!tvPlaying && tvSeconds >= TV_EPISODE_SECONDS) seekTv(0);
                  setTvPlaying((v) => !v);
                }}><Icon name={tvPlaying ? "pause" : "play"} size={28} /></button>
              <button type="button" aria-label="下一台" className={round} onClick={() => tuneTv(tvFilm + 1)}><Icon name="next" /></button>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <span className="shrink-0 text-[14px] font-semibold">音量</span>
              <input
                type="range" min={0} max={100} step={5} value={tvVolume}
                aria-label="電視音量" className="tv-volume min-w-0 flex-1"
                onChange={(e) => { unlockHomeAudio(); setTvVolume(Number(e.target.value)); }}
              />
              <span className="w-10 shrink-0 text-right text-[13px] text-dim tabular-nums">{tvVolume === 0 ? "靜音" : `${tvVolume}%`}</span>
            </div>
            <div className="mt-2 rounded-[18px] bg-tile px-3.5 py-2.5 text-[14px] leading-snug">
              <p className="font-semibold">《{episode.title}》<span className="font-normal text-dim">{episode.dateLabel}更新</span></p>
              <p className="mt-0.5 text-dim">{episode.synopsis}</p>
              <p className="mt-1 text-sage-deep">
                {tvSeconds >= TV_EPISODE_SECONDS ? `播完了，明天更新第 ${episode.episode + 1} 集` : `第 ${segment + 1} 幕：${episode.segments[segment]} · ${together}`}
              </p>
            </div>
            <div className="mt-4"><Section title="所有頻道">
              <div className="grid gap-1.5">
                {TV_CHANNELS.map((c, i) => (
                  <button key={c.name} type="button" aria-pressed={tvFilm === i} onClick={() => tuneTv(i)}
                    aria-label={`第 ${i + 1} 台 ${c.name}，${c.show}第 ${tvEpisode(i, clock.dateKey).episode} 集`}
                    className="flex h-12 items-center gap-3 rounded-[18px] bg-tile px-3.5 text-left text-[14px] active:bg-line aria-pressed:bg-sage-soft aria-pressed:text-sage-deep">
                    <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                    <span className="shrink-0 font-semibold">{c.name}</span>
                    <span className="min-w-0 flex-1 truncate text-dim">《{c.show}》第 {tvEpisode(i, clock.dateKey).episode} 集</span>
                    {tvFilm === i && <Icon name="play" size={16} />}
                  </button>
                ))}
              </div>
            </Section></div>
          </>
        ),
      };
    },

    deals: () => ({
      title: "本週特價遊戲",
      tall: true,
      body: (
        <Suspense fallback={<PanelLoading />}>
          <GameDealsPanel
            data={syncData.data}
            onRefresh={() => refreshGameDeals.mutate()}
            refreshing={refreshGameDeals.isPending}
            onMarkOwned={(appId, owned) => markGameOwned.mutate({ appId, owned })}
          />
        </Suspense>
      ),
    }),

    web: () => ({
      title: "上網",
      tall: true,
      body: (
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              navigate(address);
            }}
          >
            <input
              aria-label="地址欄或搜索欄"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="搜索或輸入網址"
              className="field min-w-0 flex-1"
            />
            <button type="submit" className="press shrink-0 rounded-full bg-sage px-5 text-[14px] font-semibold text-white">前往</button>
          </form>
          {browserUrl ? (
            <>
              <div className="my-2 flex items-center justify-between gap-2">
                <span className="flex gap-1">
                  {([["prev", "瀏覽器後退", historyIndex <= 0, () => goHistory(-1)], ["next", "瀏覽器前進", historyIndex >= history.length - 1, () => goHistory(1)],
                    ["refresh", "瀏覽器刷新", false, () => setFrameKey((k) => k + 1)]] as const).map(([icon, name, off, go]) => (
                    <button key={name} type="button" aria-label={name} disabled={off} onClick={go} className="press flex h-11 w-11 items-center justify-center rounded-full bg-tile disabled:opacity-40"><Icon name={icon} size={20} /></button>
                  ))}
                </span>
                <a href={browserUrl} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-1.5 rounded-full bg-tile px-4 text-[14px] font-semibold"><Icon name="external" size={18} />新分頁打開</a>
              </div>
              <iframe
                key={`${browserUrl}-${frameKey}`}
                title="接管的電腦瀏覽器"
                src={browserUrl}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                className="h-[46dvh] w-full rounded-[18px] bg-white"
              />
              <p className="mt-2 text-[13px] text-dim">有些網站不許嵌入顯示，畫面空白時用「新分頁打開」。</p>
            </>
          ) : (
            <div className="mt-3 grid gap-1.5">
              {([["維基百科", "https://zh.wikipedia.org"], ["OpenStreetMap", "https://www.openstreetmap.org"], ["Example", "https://example.com"]] as const).map(([label, url]) => (
                <ListRow key={url} label={label} action={{ label: "打開", tone: "soft", aria: `打開${label}`, onClick: () => navigate(url) }} />
              ))}
            </div>
          )}
        </>
      ),
    }),

    soak: () => {
      const foot = soaking?.kind === "foot";
      return {
        title: foot ? "泡腳" : soaking?.kind === "guasha" ? "刮痧" : soaking?.kind === "acupuncture" ? "針灸" : "拔罐",
        note: !soaking ? undefined : soakDone ? "好了" : onTheWay ? "走過去…" : `${soaking.min}/${soakTotal} 分`,
        body: (
          <>
            <Progress value={(soaking?.min ?? 0) / soakTotal} />
            <p className="my-2 text-[14px] text-dim">
              {!soaking ? "這次做完了"
                : foot ? (soaking.min >= sweatAt ? "泡出汗啦，臉紅紅的" : "熱氣騰騰，慢慢泡")
                : soaking.kind === "guasha" ? (soakDone ? "刮好了，紅紫痧痕慢慢顯出來，多喝溫水。痧痕越深，淤堵越重" : "刮痧板一下一下往下刮，紅紫痧痕慢慢顯出來")
                : soaking.kind === "acupuncture" ? (soakDone ? "針都扎好了，留針休息，穴位有酸脹感" : "找準大椎、肺俞、心俞、膈俞、腎俞，慢慢扎針，輕輕捻轉")
                : soakDone ? "罐取下了，每個罐印顏色不同，看看身體在說什麼" : "罐子一個個吸住，皮膚被吸起來，顏色慢慢變深"}
            </p>
            {foot ? (
              <>
                <SettingRow label="水溫"><Segments label="水溫" options={[["溫熱", "溫熱"], ["熱", "熱"], ["很熱", "很熱"]] as const} value={footTemp} onChange={setFootTemp} /></SettingRow>
                <SettingRow label="藥包"><Segments label="藥包" options={[["無", "不加"], ["艾草", "艾草"], ["生薑", "生薑"]] as const} value={herbPack} onChange={setHerbPack} /></SettingRow>
              </>
            ) : (
              <SettingRow label="部位"><Segments label="部位" options={CUP_PARTS.map((p) => [p.id, p.label] as const)} value={cupPart} onChange={setCupPart} /></SettingRow>
            )}
            {(!soaking || soaking.kind === "cupping") && (
              <>
                <SettingRow label="個數"><Segments label="罐的個數" options={[[3, "3 個"], [5, "5 個"], [7, "7 個"]] as const} value={cupCount} onChange={setCupCount} /></SettingRow>
                {soakDone && (
                  <ul className="mt-2 grid gap-1.5" aria-label="罐印顏色代表的問題">
                    {CUP_MARKS.slice(0, cupCount).map((mark) => (
                      <li key={mark.name} className="flex min-h-11 items-center gap-2.5 rounded-[18px] bg-tile px-3 text-[14px]">
                        <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full border-2 border-white" style={{ background: mark.color }} />
                        <span className="font-semibold">{mark.name}</span>
                        <span className="text-dim">{mark.meaning}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        ),
      };
    },

    patient: () => ({
      title: `${patient.name} · ${patientVisit.constitution}`,
      note: `${tcmStage + 1}/${TCM_STAGES.length} ${TCM_STAGES[tcmStage]}`,
      body: (
        <div className="text-[14px] leading-relaxed">
          <p className="text-dim">症狀：{patientVisit.symptoms}。{patientVisit.pulse}。</p>
          <p className="mt-1"><span className="font-semibold">{patientVisit.formula}</span>，配合{patientVisit.treatment}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="藥材和份量">
            {patientVisit.herbs.map((h) => (
              <span key={h.name} className="flex h-8 items-center gap-1.5 rounded-full bg-tile px-3 text-[13px]">
                <span aria-hidden="true" className="inline-block rounded-full" style={{ width: 8 + h.grams / 3, height: 8 + h.grams / 3, background: h.color }} />
                {h.name} {h.grams} 克
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span aria-hidden="true" className="flex h-14 w-[92px] shrink-0 items-center justify-center rounded-[10px] text-[13px] font-semibold shadow-sm transition-opacity"
              style={{ background: patient.packetColor, opacity: tcmStage >= 4 ? 1 : 0.35 }}>{patientVisit.formula}</span>
            <p className="text-dim">{tcmLine(tcmStage)}</p>
          </div>
        </div>
      ),
    }),

    market: () => {
      if (doingPanel !== "market" || doing?.kind !== "outing") return pages.outing();
      const step = MARKET_STEPS[doing.step] ?? MARKET_STEPS[0]!;
      return {
        title: "超市買菜",
        note: `第 ${doing.step + 1}/${MARKET_STEPS.length} 步`,
        body: (
          <>
            <Progress value={(doing.step + 1) / MARKET_STEPS.length} />
            <p className="mt-3 text-[18px] font-bold">{step.label}</p>
            <p className="mt-0.5 mb-3 text-[14px] text-dim">{step.say}</p>
            <Tile wide tone="main" label={step.next} onClick={() => marketGo(doing.step + 1)} />
          </>
        ),
      };
    },

    gym: () => {
      if (doingPanel !== "gym" || doing?.kind !== "outing") return pages.outing();
      return {
        title: "健身房",
        note: `已鍛煉 ${fitness[controlWho]} 次`,
        body: (
          <>
            {hint("每練一項，體重下降、身形變 fit")}
            <Grid cols={4}>
              {GYM_STEPS.map((step, i) => <Tile key={step.label} label={step.label} on={doing.step === i} onClick={() => gymUse(i)} />)}
            </Grid>
            <div className="mt-2"><Tile wide label="回小屋" onClick={goHome} /></div>
          </>
        ),
      };
    },

    calendar: () => ({
      title: "冰箱日曆",
      note: "兩人真實行程",
      tall: true,
      body: (
        <Suspense fallback={<PanelLoading />}>
          <CalendarPanel
            data={syncData.data}
            onRefresh={(person) => refreshCalendar.mutate(person)}
            refreshing={refreshCalendar.isPending}
            onAdd={(args) => addCalendarEvent.mutate(args)}
            onDelete={(id) => deleteCalendarEvent.mutate(id)}
          />
        </Suspense>
      ),
    }),

    recipes: () => ({
      title: "一周菜譜",
      note: "小團 同步",      tall: true,
      body: (
        <Suspense fallback={<PanelLoading />}>
          <RecipesPanel
            data={syncData.data}
            onRefresh={() => refreshRecipes.mutate()}
            refreshing={refreshRecipes.isPending}
            onSaveDay={(dayIndex, dishName, detail) => setRecipeDay.mutate({ dayIndex, dish: dishName, detail })}
            onCook={(name, detail) => { closePanel(); startCook(recipeDish(name, detail)); }}
          />
        </Suspense>
      ),
    }),

    npc: () => ({
      title: npcId ? contactById(npcId)?.name ?? "聊天" : "聊天",
      note: npcId ? contactById(npcId)?.role : undefined,
      tall: true,
      body: npcId ? (
        <div className="flex h-full min-h-0 flex-col">
          <NpcPanel id={npcId} owner={controlWho} onPhoneEvent={onPhoneEvent} onOpenWeChat={(id) => { setChat({ id }); setPhoneApp("wechat"); openPanel("phone"); }} />
        </div>
      ) : null,
    }),
  };

  const page = panel ? pages[panel]() : null;
  const following = focus === "follow";
  const seeHouse = () => {
    closePanel();
    if (focus === "all") requestFollow();
    else lookAt("all");
  };
  /* The view tells every tap once, by what was hit. The callbacks below it are for a view that does not know that yet. */
  const taps = { onTarget };

  return (
    <div className="home relative h-[100dvh] w-full overflow-hidden text-ink">
      <div className="absolute inset-0" onPointerUpCapture={(e) => { const box = e.currentTarget.getBoundingClientRect(); fingerRef.current = { x: e.clientX - box.left, y: e.clientY - box.top }; }}>
        <House3D
          {...taps}
          scene={scene}
          focus={focus}
          controlWho={controlWho}
          followNonce={followNonce}
          onFocusChange={setFocus}
          bottomInset={sheetHeight}
          viewRef={viewRef}
          onPersonTap={(who) => tapped({ kind: "person", who })}
          onRoomChange={(room) => setSceneRoom({ who: controlWho, room })}
          night={night}
          golden={weather.golden}
          rain={weather.rain}
          vacuum={vacuum}
          onVacuumClick={() => tapped({ kind: "vacuum" })}
          onSaleClick={(item) => piece("sale-", item, `待售：${item}`)}
          onGroundClick={(x, z) => tapped({ kind: "floor", x, z })}
          onItemTap={(id, label) => { if (performance.now() - oldTap.current > 100) piece(id, label); }}
          onArrive={(who, spot) => setArrived((prev) => (prev[who] === spot ? prev : { ...prev, [who]: spot }))}
          onInteract={(label, line) => {
            if (label.startsWith("npc:")) tapped({ kind: "visitor", id: label.slice(4) });
            else if (label === "libie") tapped({ kind: "cat" });
            else if (place) tapped({ kind: "thing", place, label, line } as TapTarget);
            else if (label === "小團" || label === "小鼠") tapped({ kind: "person", who: label === "小團" ? "tuan" : "shu" });
            else if (label === "冰箱日曆") openPanel("calendar");
            else if (label === "一周菜譜") openPanel("recipes");
            else if (label === "巨大冰箱") openPanel("fridge");
            else if (label === "微波爐") openPanel("microwave");
            else if (label === "淋浴" || label === "站立式淋浴") openPanel("shower");
            else if (label === "馬桶沖水") openPanel("toilet");
            else if (label === "衛浴鏡子") openPanel("groom");
            else if (label === "大圓真皮轉椅") openPanel("roundSofa");
            else if (label === "libie 食碗") careForLibie("feed", null);
            else if (label === "貓砂盆") careForLibie("scoop", null);
            else if (label === "貓隧道") careForLibie("tunnel", null);
            else if (label === "貓抓柱") careForLibie("scratch", null);
            else if (label === "正門") openPanel("outing");
            else if (itemOf(label)) piece(itemOf(label), label, line);
            else if (line !== label) say(line);
          }}
          onTvClick={() => piece("tv-stand")}
          onPcClick={() => piece("desk")}
          tvFilm={tvFilm}
          tvPlaying={tvPlaying}
          callState={callState}
          pcMode={pcMode === "deals" ? "browser" : pcMode}
          fitness={fitness}
          onFitnessClick={(mode) => piece(mode === "dumbbell" ? "dumbbell-rack" : mode === "hoop" ? "hoop-stand" : "scale")}
          onDrinkClick={() => piece("drinks-cart")}
          drink={drink}
          onWellnessClick={(kind) => piece(kind === "foot" ? "foot-basin-tuan" : "cupping-tray")}
          outfits={worn}
          looks={looks}
          onWardrobeClick={() => piece("wardrobe-tuan")}
          onLaundryClick={() => piece("washer")}
        />
      </div>

      <TopBar
        time={clock.time}
        date={clock.date}
        mood={mood}
        onMood={() => (panel === "status" ? closePanel() : openPanel("status"))}
        who={controlWho}
        following={following}
        onWho={(who) => { setBubble(null); requestFollow(who); }}
        house={!following}
        onHouse={seeHouse}
      />
      <VersionBadge />
      {dirtyCount >= 10 && panel !== "laundry" && (
        <button type="button" aria-label={`髒衣籃 ${dirtyCount} 件，堆滿了，打開洗衣機`}
          onClick={() => openPanel("laundry")}
          className="glass home-notice absolute left-3 z-20 flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold text-coral">
          {`髒衣籃 ${dirtyCount} 件 · 堆滿了`}
        </button>
      )}
      {photoFlash && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 bg-white" />}
      {doing?.kind === "outing" && (
        <button type="button" aria-label="拍照打卡" onClick={manualCheckin}
          className="glass absolute home-libie right-3 z-20 flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold text-ink">
          拍照打卡
        </button>
      )}
      {speechLine && (
        <p key={speechLine.id} role="status"
          className="libie-bubble glass pointer-events-none absolute home-libie left-1/2 z-20 w-max max-w-[86vw] -translate-x-1/2 rounded-2xl px-3.5 py-2 text-center text-[14px] font-semibold text-ink">
          <span style={{ color: speechLine.color }}>{speechLine.speaker}：</span>{speechLine.text}
        </p>
      )}
      {fanLine && (
        <p key={fanLine.id} role="status"
          className="libie-bubble glass pointer-events-none absolute home-libie left-1/2 z-20 w-max max-w-[86vw] -translate-x-1/2 rounded-2xl px-3.5 py-2 text-center text-[14px] font-semibold text-ink">
          <span className="text-[#ff2442]">{fanLine.speaker}：</span>{fanLine.text}
        </p>
      )}
      {libieBubble && (
        <Beside key={`cat-${libieBubble.id}`} at={pointOf({ kind: "cat" }, null)} faces={() => facesBut(null)} gap={32} tail>
          <p role="status" className="glass relative max-w-[62vw] rounded-[18px] bg-[#fffdf8] px-3 py-2 text-[13px] font-semibold">{libieBubble.text}</p>
        </Beside>
      )}
      {phoneReaction && (
        <Beside key={`call-${phoneReaction.id}`} at={pointOf({ kind: "person", who: controlWho }, null)} gap={34} tail bottom={Math.max(96, sheetHeight + 8)}>
          <p role="status" className="glass relative flex max-w-[62vw] items-center gap-2 rounded-[18px] bg-[#fffdf8] px-3 py-2 text-[13px] font-semibold">
            <span aria-hidden="true" className={phoneReaction.ringing ? "phone-ringing" : undefined}><Icon name="phoneCall" size={18} /></span>
            {phoneReaction.text}
          </p>
        </Beside>
      )}
      {bubble && (
        <ChoiceBubble
          key={`choice-${bubble.nonce}`}
          name={bubble.target.kind === "person" ? NAME[bubble.target.who] : "label" in bubble.target ? bubble.target.label || "選一個" : bubble.target.kind === "cat" ? "libie" : "選一個"}
          title={bubble.title}
          at={pointOf(bubble.target, bubble.at)}
          gap={bubble.target.kind === "person" || bubble.target.kind === "cat" ? 34 : 14}
          faces={() => facesBut(bubble.target.kind === "person" ? bubble.target.who : null)}
          onGone={() => setBubble(null)}
          choices={bubble.uses.map((use) => ({ ...faceOf(use), onClick: () => run(use, bubble.target) }))}
        />
      )}
      {driving && (
        <div className="absolute right-3 top-36 z-20 flex gap-1.5">
          {(["follow", "inside"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={driveView === v}
              className={`press min-h-11 rounded-full px-3 text-[13px] font-bold ${driveView === v ? "bg-sage text-white" : "glass text-ink"}`}
              onClick={() => { setDriveView(v); try { window.dispatchEvent(new CustomEvent("drive-view", { detail: v })); } catch { /* ignore */ } }}>
              {v === "follow" ? "跟車視角" : "車內視角"}
            </button>
          ))}
        </div>
      )}
      {notice && !phoneReaction && (
        <NoticeLine
          key={`notice-${notice.id}`}
          text={notice.text}
          action={notice.act ? { label: NOTICE_ACT[notice.act], onClick: () => doNotice(notice) } : undefined}
        />
      )}
      {panel && page ? (
        <Sheet
          id={panel === "phone" ? `phone-${phoneApp ?? "home"}${phoneApp === "wechat" && chat ? "-chat" : ""}` : panel}
          title={page.title}
          note={page.note}
          aside={page.aside}
          tall={page.tall}
          onClose={closePanel}
          onBack={page.back}
          onHeight={setSheetHeight}
        >
          {page.body}
        </Sheet>
      ) : (
        <BottomBar
          now={now}
          items={[
            { icon: "do", label: "做事", onClick: () => openPanel("do") },
            { icon: "door", label: "出門", onClick: () => openPanel("outing") },
            { icon: "phone", label: "手機", phone: true, onClick: () => openPhone() },
          ]}
        />
      )}
    </div>
  );
}
