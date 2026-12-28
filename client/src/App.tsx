import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { markStage } from "./perf";
import { setFailureNoticeText, useSpaceViewer } from "@hatch/space-sdk/client";
import {
  House3D, INSPECT_MODE, OUTFITS, TV_CHANNELS, weightOf,
  type DrinkKind, type Focus3D, type HomeViewControls, type OutfitId, type PcMode, type VacuumRoom, type VacuumState,
} from "./House3D";
import { HOME_ROOMS, ROOM_LABEL, roomAt, roomBox, toOldPlan, type Point, type RoomId } from "./plan";
import {
  COOK_STEPS, CUP_MARKS, CUP_PARTS, DISHES, GROOM_STEPS, GYM_STEPS, MARKET_HOME, MARKET_STEPS, NAME, OUTINGS, SHOWER_LABEL, SOLO,
  TOILET_STEPS, activityOf, other, roomOfSpot, sceneFor,
  type ActivityId, type CupPart, type Dish, type Doing, type FitnessMode, type Resolved, type Situation, type SoloId,
} from "./scenes";
import type { DrinkVariant, PersonAction } from "./parts/characters/types";
import { PLACE_ACTS } from "./placeActs";
import { expectPlaces } from "./places";
import type { ActorScene, CatCare, PlaceId, Scene3D, ShowerStage, SpotId, TapTarget, Who } from "./sceneTypes";
import {
  APP_LABEL, Beside, BottomBar, ChoiceBubble, Icon, ListRow, MOOD_LABEL, MainButton, MeterRow, NoticeLine, PhonePage, Pick, Picks, Progress,
  ScreenCanvas, Section, Segments, SettingRow, Sheet, Tabs, TopBar, VersionBadge,
  type AnyIcon, type MoodId, type NowDoing, type PhoneApp, type ScreenPoint,
} from "./HomeUI";
import { PLACE_ICON } from "./buttonIcons";
import { CARE, DEEDS, WISHES, faceOf, isVisit, itemOf, usesOf, type DeedId, type Moment, type Tint, type Use, type Visit } from "./interact";
import { CallButtons, NpcPanel, type OpenChat, type PhoneEvent } from "./WeChat";
import { TV_EPISODE_SECONDS, tvEpisode } from "./tv";
import {
  MEOW_MEANING, audioReady, playMeow, playPurr, playReaction, playShutter, speak, startTvAudio, stopSpeech, unlockAudio,
  type MeowKind, type ReactionSound, type TvAudioHandle,
} from "./sound";
import { savePhoto } from "./photos";
import { NPC_CONTACTS, contactById } from "./social";
import { TCM_PATIENTS, TCM_STAGES } from "./tcm";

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
  | "do" | "outing" | "phone" | "status"
  | "dish" | "drink" | "snack" | "clothes" | "sweep" | "tv" | "deals" | "web" | "soak" | "npc" | "patient";

type Laundry = Situation["laundry"];
const LAUNDRY_LOAD = 8;
/** Who does it when both look after libie; alone, either of them does the same. */
const CAT_DOER: Partial<Record<CatCare, Who>> = { brush: "shu", wand: "shu", feed: "shu", scoop: "tuan" };
/** Names too long for a round button. */
const SHORT: Record<string, string> = { 拔罐刮痧針灸: "拔罐針灸", 抓藥稱藥包藥: "抓藥" };
/** What one does in the clinic between patients. */
const CLINIC_BREAK = new Set(["bed", "wait", "rest", "water", "wash", "read"]);

/** What the button on a notice does. */
type NoticeAct = "greet" | "laundry" | "heat" | "nap" | "snack" | "medicine";
const NOTICE_ACT: Record<NoticeAct, string> = { greet: "回早安", laundry: "去晾", heat: "拿去吃", nap: "小睡", snack: "吃點東西", medicine: "喝茶吃藥" };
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
const MARKET_SECONDS = [6, 17, 20, 11];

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
  if (hour < 9) return { activity: "eat", label: works ? "起床早餐，準備上班" : "週末慢慢吃早餐" };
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

/* A chosen activity holds until the day moves on to its next part, and
   for an hour at least; then the two follow the time of day again. */
const DAY_PARTS = [7, 9, 17, 18, 20, 22, 23];
function choiceEnds(time: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const now = h * 60 + m;
  const next = [...DAY_PARTS, ...DAY_PARTS.map((b) => b + 24)].find((b) => b * 60 - now >= 60)!;
  return Date.now() + (next * 60 - now) * 60000;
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
const PLACE_TINT: Record<PlaceId, Tint> = { it: "home", clinic: "body", market: "food", pool: "wash", gym: "love", travel: "wash", play: "cat" };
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
    refetchInterval: 60_000,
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
    const stale =
      syncData.data.deals.length === 0 ||
      !gamesMeta?.syncedAt ||
      Date.now() - gamesMeta.syncedAt > 12 * 60 * 60 * 1000;
    if (stale) refreshGameDeals.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncData.data]);
  const [clock, setClock] = useState(localNow);
  useEffect(() => {
    if (INSPECT_MODE) return; // frozen frame: the clock label never ticks
    const t = setInterval(() => setClock(localNow()), 20000);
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
  const [controlWho, setControlWho] = useState<Who>("shu");
  const [focus, setFocus] = useState<Focus3D>("follow");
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
  const [doing, setDoing] = useState<Doing | null>(null);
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
  const [wageDay, setWageDay] = useState(() => readStored("home-wage-day") ?? "");
  const [fridgeStock, setFridgeStock] = useKept("home-fridge", { leftover: 2, fruit: 3, yogurt: 2, drink: 4, ingredient: 3 });
  const [tvFilm, setTvFilm] = useState(0);
  const [tcmPatient, setTcmPatient] = useState(0);
  const [tcmStage, setTcmStage] = useState(0);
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
  const tvAudioRef = useRef<TvAudioHandle | null>(null);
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
  const resolved: Resolved = saved === "auto" ? routine.activity : saved;
  /** An ordinary working day by the timetable. */
  const workday = saved === "auto" && resolved === "work";
  workHours.current = workday;
  const night = clock.hour >= 19 || clock.hour < 7;
  const out = doing?.kind === "outing" && !(doing.place === "market" && doing.step === MARKET_HOME);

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
  const saveActivity = (id: ActivityId) => {
    knownActivity.current = id;
    storeChoice(id, choiceEnds(clock.time));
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
    if (INSPECT_MODE || !state.data || state.data.activity === "auto") return;
    const { activity: id, updated_at: at } = state.data;
    const kept = readChoice();
    if (!kept || kept.id !== id) return storeChoice(id, choiceEnds(clock.time));
    if (Date.now() < kept.until) return;
    const touched = at === null ? 0 : Date.parse(at);
    // The server puts the same time on the clothes it lays out in the morning: that is nobody's choice.
    const byClothes = Object.values(state.data.outfitSetAt).some((t) => Math.abs(t - touched) < 1000);
    const fresh = !byClothes && Date.now() - touched < 600_000; // the other phone may just have chosen it again
    if (fresh) storeChoice(id, choiceEnds(clock.time));
    else saveActivity("auto");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data?.activity, clock.time]);

  /* Doing something at home on a working day is a break: afterwards they rest on the sofa,
     instead of being back at the office the moment the dishes are done. */
  const stayHome = () => {
    if (workday && isOfficeDay(clock.weekday)) saveActivity("sofa");
  };

  /* The single way to change what they are busy with: whatever was going
     on ends, nobody stays pinned to an old walk spot, machines go on. */
  const begin = (next: Doing | null, sameBath = false) => {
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
    return resolved === "sleep" ? "pajamas" : resolved === "workout" && fitnessMode !== "scale" ? "sport" : null;
  };
  const wearing = (who: Who): OutfitId => (handPickedDistinct(who) ? null : suitFor(who)) ?? outfits[who];
  const worn = useStable({ tuan: wearing("tuan"), shu: wearing("shu") });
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
    const inTheTub = resolved === "spa" && (doing === null || saved === "spa");
    const fromShower = doing?.kind === "shower";
    begin(null, id === "spa");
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
    if (COOK_STEPS[step]?.id === "eat") bump({ hunger: 48, mood: 12 });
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
    const text = event.kind === "ringing" ? `${event.name}來電`
      : event.kind === "talking" ? "開免提，我也要聽"
      : event.kind === "voice-play" ? "小團點開語音，小鼠湊近一起聽"
      : event.kind === "voice-send" ? "小鼠發了語音，小團在旁邊聽"
      : event.kind === "photo" ? "兩人舉起手機拍照，茄子！"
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
  const claimWage = () => {
    if (!isWorkday) return say("週末休息，不用上班，沒有工資");
    if (wageClaimed) return say("今日工資已經到帳啦");
    setMoney((m) => Math.round((m + dailyWage) * 10) / 10);
    setWageDay(clock.dateKey);
    store("home-wage-day", clock.dateKey);
    say(`工資到帳 $${dailyWage}`);
  };
  const goOut = (place: PlaceId) => {
    if (place === "travel" && money < 120) return say(`旅費要 $120，錢包只剩 $${money}`);
    begin({ kind: "outing", place, step: 0 });
    // At the clinic the view is on 小鼠, who works there; 小團 helps her.
    requestFollow(place === "clinic" ? "shu" : undefined);
    if (place === "it") {
      bump({ energy: -18, mood: 6 });
      if (wageClaimed || !isWorkday) say("上班啦：小團寫代碼，小鼠在旁邊一起看");
      else claimWage();
    } else if (place === "clinic") {
      say("一起去診所：小鼠照顧病人，小團幫忙");
    } else if (place === "market") {
      say(MARKET_STEPS[0]!.say);
    } else if (place === "pool") {
      bump({ clean: 25, mood: 18, energy: -10 });
      say("游泳池游水，清爽開心");
    } else if (place === "gym") {
      bump({ energy: -14, mood: 12, hunger: -10 });
      say("健身房：先跑步機熱身");
    } else if (place === "travel") {
      setMoney((m) => Math.max(0, m - 120));
      bump({ mood: 30, energy: -8 });
      say("去海邊旅遊，看燈塔、打卡拍照");
    } else {
      bump({ mood: 24 });
      say("去玩：公園電影院放鬆");
    }
    closePanel();
  };
  /** On a working day each of them is somewhere else, so there is no one thing to name. */
  const awayFor = (place: PlaceId, step: number) =>
    PLACE_ACTS[place][step]?.label ?? "在外面";
  /** Something else in the place they are in; the first one is what they came for. */
  const doThere = (place: PlaceId, step: number) => {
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
  };
  const goHome = () => {
    closePanel();
    // During working hours home means a break: the timetable would send them straight back.
    if (workday) return goActivity("sofa", "今天先回家，窩在沙發休息");
    begin(null);
    say("回到家啦");
  };
  const marketGo = (step: number) => {
    closePanel();
    const at = doing?.kind === "outing" && doing.place === "market" ? doing.step : null;
    if (step > MARKET_HOME) return begin(null);
    begin({ kind: "outing", place: "market", step });
    requestFollow();
    if (step === MARKET_HOME - 1 && at !== step) setMoney((m) => Math.max(0, m - 65));
    if (step === MARKET_HOME) setFridgeStock({ leftover: 2, fruit: 4, yogurt: 3, drink: 5, ingredient: 4 });
    say(MARKET_STEPS[step]!.say);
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
  const patientGrams = patient.herbs.reduce((a, h) => a + h.grams, 0);
  const tcmLine = (stage: number) => [
    `陳醫師給${patient.name}把脈，${patient.pulse}，是${patient.constitution}。`,
    `按體質開${patient.formula}，藥材和份量都和別人不一樣。`,
    `藥師小青抓藥，${patient.herbs.map((h) => `${h.name}${h.grams}克`).join("，")}。`,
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
            : tcmTreating ? { label: patient.name, detail: patient.treatment.split("（")[0]!, end: "回家" }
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
        return out ? { label: MARKET_STEPS[doing.step + 1]!.label, run: () => marketGo(doing.step + 1), after: MARKET_SECONDS[doing.step] } : null;
      default: return null;
    }
  })();
  const groom = (mode: (typeof GROOM_STEPS)[number]["id"]) => {
    begin({ kind: "groom", mode });
    say(GROOM_STEPS.find((g) => g.id === mode)!.say);
  };
  const stepRef = useRef(nextStep);
  stepRef.current = nextStep;
  const stepKey = nextStep?.after ? `${doing?.kind} ${nextStep.label}` : "";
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
    soakDone || (doing?.kind === "groom" && nextStep === null) || doing?.kind === "nap" || (doing?.kind === "snack" && doing.got) ||
    (doing?.kind === "toilet" && doing.stage === "wash") ||
    (doing?.kind === "cook" && doing.step === COOK_STEPS.length - 1) ||
    (doing?.kind === "laundry" && laundry !== "open" && laundry !== "hanging") ||
    (doing?.kind === "microwave" && microwave !== "on") ||
    (doing?.kind === "drink" && !brewing && !kettleHeating) ||
    (doing?.kind === "outing" && !out));
  const endRef = useRef(endDoing);
  endRef.current = endDoing;
  const overUnwatched = over && panel !== "soak";
  const lingers = doing?.kind === "nap" ? 45_000 : 9000;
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
  useEffect(() => {
    if (INSPECT_MODE) return;
    const timers = (["tuan", "shu"] as const).map((who) => {
      const id = solo[who];
      const ends = id && SOLO[id].ends;
      return ends ? window.setTimeout(() => endSolo(who, id), ends * 1000) : 0;
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [solo]);

  /* ---- time passing ---- */
  const lifeRef = useRef({ stats, sick, resolved, doing });
  lifeRef.current = { stats, sick, resolved, doing };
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
    : panel === "snack" ? `fridge.${controlWho}` : panel === "clothes" ? `wardrobe.${controlWho}` : null;
  const going: typeof walk = errand ? { ...walk, [controlWho]: errand } : walk;
  const situation: Situation = {
    activity: resolved,
    workday: workday ? { tuan: isOfficeDay(clock.weekday) ? "office" : "desk", shu: isOfficeDay(clock.weekday) ? "clinic" : "sofa" } : null,
    doing, solo, catCare: libieAction, walk: going,
    hour: clock.hour,
    beat: INSPECT_MODE ? 0 : Math.floor(Date.now() / 28000),
    tv: tvPlaying,
    gaming: pcMode === "game",
    dish: DISHES[clock.dayIndex % DISHES.length]!.id,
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
     enough for the longest way, errands included. Someone who went elsewhere is not waited for. */
  const [arrived, setArrived] = useState<Partial<Record<Who, SpotId>>>({});
  const places = `${scene.tuan.spot} ${scene.shu.spot}`;
  const [waitedFor, setWaitedFor] = useState("");
  useEffect(() => {
    if (INSPECT_MODE) return;
    const t = window.setTimeout(() => setWaitedFor(places), 30_000);
    return () => window.clearTimeout(t);
  }, [places]);
  const there = waitedFor === places ||
    (["tuan", "shu"] as const).every((who) => (!moment && Boolean(solo[who] || going[who] || own[who])) || arrived[who] === scene[who].spot);
  useEffect(() => setSettled(there), [there]);
  const ownThere = (["tuan", "shu"] as const).filter((who) => own[who]?.seconds && arrived[who] === own[who]!.scene.spot).join();
  useEffect(() => {
    if (!ownThere) return;
    const timers = (ownThere.split(",") as Who[]).map((who) => window.setTimeout(() => leaveWalk(who), (own[who]?.seconds ?? 10) * 1000));
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownThere]);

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
    window.setTimeout(() => { playShutter(); savePhoto("couple", "小團小鼠合照"); }, 1400);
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
    restock: all(() => { setFridgeStock({ leftover: 2, fruit: 3, yogurt: 2, drink: 4, ingredient: 3 }); sendTo(`fridge.${controlWho}`, "補貨完成，冰箱滿啦"); }),
    calendar: () => openPhone("calendar"), recipes: () => openPhone("recipes"),
    hug: couple("hug"), holdHands: couple("holdHands"), talk: couple("talk"), highFive: couple("highFive"), photo: takePicture, call: callHome, goHome,
    pet: care("pet"), comb: care("brush"), wand: care("wand"), feed: care("feed"), scoop: care("scoop"), come: care("come"), tunnel: care("tunnel"), scratch: care("scratch"), knead: care("knead"),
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
  });
  const run = (use: Use, target: TapTarget) => {
    setBubble(null);
    if (isVisit(use)) goTo(use);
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
  if (doingText) {
    running.push({
      key: "doing", label: doingText.label, detail: doingText.detail, next: press(nextStep), end: { label: doingText.end, onClick: endDoing },
      onOpen: doing?.kind === "tv" ? () => openPanel("tv") : soaking ? () => openPanel("soak") : tcmThere ? () => openPanel("patient")
        : doing?.kind === "cook" && doing.dish ? () => openPanel("dish") : undefined,
    });
  } else if (atWork) {
    running.push({ key: "work", label: "上班中", end: { label: "回家", onClick: goHome } });
  } else if (saved !== "auto" && plain) {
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
  const now: NowDoing | null =
    steer ? { label: "帶掃拖機走", detail: "點地板它就去", end: { label: "好了", onClick: () => setSteer(false) } }
    : focus === "all" ? { label: "點一個房間去看看" }
    : first ? { ...first, more: loud.length - 1 } : null;

  const nowText =
    doingText ? `${doingText.label}${doingText.detail ? ` · ${doingText.detail}` : ""}`
    : saved === "auto" ? routine.label
    : activityOf(saved).label;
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
    else if (n.act) RUN[n.act]();
  };

  /* ---------------- the pages of the sheet ---------------- */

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
              {PLACE_ACTS[place].flatMap((act, i) => (act.step === "entry" || ((place === "market" || place === "gym") && act.step === "main") || act.step === "回家補貨"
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
      body: (
        <Picks>
          {OUTINGS.map((o) => (
            <Pick key={o.id} icon={PLACE_ICON[o.label] ?? "door"} label={o.label} sub={o.id === "travel" ? "$120" : undefined} tint={PLACE_TINT[o.id]}
              on={out && doing?.kind === "outing" && doing.place === o.id} onClick={() => goOut(o.id)} />
          ))}
        </Picks>
      ),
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
        <PhonePage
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
        </>
      ),
    }),

    snack: () => ({
      title: "冰箱",
      body: (
        <Picks>
          <Pick icon="fruit" label="水果" tint="food" {...left("fruit")} onClick={() => { take("fruit"); bump({ hunger: 18, mood: 6 }); takeOut("eat"); say("吃水果，清爽"); }} />
          <Pick icon="yogurt" label="酸奶" tint="food" {...left("yogurt")} onClick={() => { take("yogurt"); bump({ hunger: 15 }); takeOut("drink"); say("喝酸奶"); }} />
          <Pick icon="drink" label="飲料" tint="food" {...left("drink")} onClick={() => { take("drink"); bump({ energy: 12, mood: 5 }); takeOut("drink"); say("喝飲料提神"); }} />
          <Pick icon="leftover" label="隔夜飯" tint="food" {...left("leftover")} onClick={() => { take("leftover"); closePanel(); heatFood(); say("隔夜飯拿去微波爐熱"); }} />
          <Pick icon="cook" label="一起下廚" tint="food" {...left("ingredient")} onClick={() => { take("ingredient"); choose("cook", "拿食材一起做飯"); }} />
          <Pick icon="restock" label="補貨" tint="home" onClick={() => RUN.restock()} />
        </Picks>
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
        </>
      ),
    }),

    sweep: () => ({
      title: "掃哪間",
      note: vacuumText,
      body: (
        <Picks>
          {VACUUM_ROOMS.map((r) => (
            <Pick key={r.id} icon={r.icon} label={ROOM_LABEL[r.room]} on={vacuum.room === r.id && vacuum.mode === "cleaning"} onClick={() => { sweep(r); closePanel(); }} />
          ))}
        </Picks>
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
      title: `${patient.name} · ${patient.constitution}`,
      note: `${tcmStage + 1}/${TCM_STAGES.length} ${TCM_STAGES[tcmStage]}`,
      body: (
        <div className="text-[14px] leading-relaxed">
          <p className="text-dim">症狀：{patient.symptoms}。{patient.pulse}。</p>
          <p className="mt-1"><span className="font-semibold">{patient.formula}</span>，配合{patient.treatment}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="藥材和份量">
            {patient.herbs.map((h) => (
              <span key={h.name} className="flex h-8 items-center gap-1.5 rounded-full bg-tile px-3 text-[13px]">
                <span aria-hidden="true" className="inline-block rounded-full" style={{ width: 8 + h.grams / 3, height: 8 + h.grams / 3, background: h.color }} />
                {h.name} {h.grams} 克
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span aria-hidden="true" className="flex h-14 w-[92px] shrink-0 items-center justify-center rounded-[10px] text-[13px] font-semibold shadow-sm transition-opacity"
              style={{ background: patient.packetColor, opacity: tcmStage >= 4 ? 1 : 0.35 }}>{patient.formula}</span>
            <p className="text-dim">{tcmLine(tcmStage)}</p>
          </div>
        </div>
      ),
    }),

    npc: () => ({
      title: npcId ? contactById(npcId)?.name ?? "聊天" : "聊天",
      note: npcId ? contactById(npcId)?.role : undefined,
      tall: true,
      body: npcId ? (
        <div className="flex h-full min-h-0 flex-col">
          <NpcPanel id={npcId} onPhoneEvent={onPhoneEvent} />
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
