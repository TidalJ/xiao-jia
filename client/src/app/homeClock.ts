/* ------------------------------------------------------------------ */
/* Adelaide home clock, daily routine timetable, and outfit slot rules */
/* extracted from App.tsx so time logic stays pure and testable.       */
/* ------------------------------------------------------------------ */

import type { OutfitId } from "../House3D";
import type { ActivityId, Resolved } from "../scenes";

export const HOME_TIME_ZONE = "Australia/Adelaide";
export const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_OUTFITS: OutfitId[] = ["home", "outing", "sport", "formal"];
export const SLEEP_GRACE_MS = 10 * 60000;

const DAY_PARTS = [7, 9, 17, 18, 20, 22, 23];

export interface HomeClock {
  hour: number;
  weekday: string;
  time: string;
  date: string;
  dateKey: string;
  dayIndex: number;
}

export function localNow(): HomeClock {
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
  const weekdayMap: Record<string, string> = {
    "週一": "Mon", "週二": "Tue", "週三": "Wed", "週四": "Thu", "週五": "Fri", "週六": "Sat", "週日": "Sun",
    "周一": "Mon", "周二": "Tue", "周三": "Wed", "周四": "Thu", "周五": "Fri", "周六": "Sat", "周日": "Sun",
  };
  const hour = Number(get("hour")) % 24;
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  return {
    hour,
    weekday: weekdayMap[get("weekday")] ?? get("weekday"),
    time: `${String(hour).padStart(2, "0")}:${get("minute")}`,
    date: `${month}/${day} ${get("weekday")}`,
    dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    dayIndex: Math.floor(Date.UTC(year, month - 1, day) / 86400000),
  };
}

export const isOfficeDay = (weekday: string): boolean => ["Mon", "Tue", "Fri"].includes(weekday);
export const isDeskDay = (weekday: string): boolean => ["Wed", "Thu"].includes(weekday);

/** Australian public holidays (fixed dates); holidays follow the real
    calendar, so nobody is 上班中 on New Year's Day. */
const AU_HOLIDAYS = new Set(["01-01", "01-26", "04-25", "12-25", "12-26"]);
export const isHoliday = (dateKey?: string): boolean => !!dateKey && AU_HOLIDAYS.has(dateKey.slice(5));

export function routineFor(hour: number, weekday: string, dateKey?: string): { activity: Resolved; label: string } {
  const holiday = isHoliday(dateKey);
  const works = !holiday && (isOfficeDay(weekday) || isDeskDay(weekday));
  if (hour >= 23 || hour < 7) return { activity: "sleep", label: "睡覺時間" };
  if (hour < 9) return { activity: "eat", label: works ? "起床早餐牛奶麵包，準備上班" : "週末慢慢吃早餐牛奶麵包" };
  if (hour < 17) {
    if (holiday) return { activity: "sofa", label: "假期休息，在家陪小小團和 libie" };
    if (isOfficeDay(weekday)) return { activity: "work", label: "上班 9-5：小團 IT 公司 · 小鼠診所" };
    if (isDeskDay(weekday)) return { activity: "work", label: "小團居家辦公 coding 開會 · 小鼠休息" };
    return { activity: "sofa", label: "週末休息" };
  }
  if (hour < 18) return { activity: "cook", label: works && isOfficeDay(weekday) ? "下班回家，做晚飯" : "一起做晚飯" };
  if (hour < 20) return { activity: "eat", label: "晚飯時間" };
  if (hour < 22) return { activity: "sofa", label: "晚上放鬆" };
  return { activity: "spa", label: "睡前泡澡" };
}

export function choiceEnds(time: string, id: ActivityId): number {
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

export function autoOutfitFor(hour: number, dailyDayOutfit: OutfitId): OutfitId {
  if (hour >= 22 || hour < 7) return "pajamas";
  if (hour >= 17) return "home";
  return dailyDayOutfit;
}

export function outfitSlotKey(dateKey: string, hour: number): string {
  if (hour >= 22) return `${dateKey} night`;
  if (hour >= 7) return `${dateKey} day`;
  const [y = 1970, m = 1, d = 1] = dateKey.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  const prevKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-${String(prev.getUTCDate()).padStart(2, "0")}`;
  return `${prevKey} night`;
}

export function outfitSlotKeyAt(epochMs: number): string {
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

export const msSince17 = (time: string): number => {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return ((h - 17) * 60 + m + 1) * 60000;
};
