/* ------------------------------------------------------------------ */
/* Polaroid life journal: stores meaningful check-in moments and       */
/* milestones with time-of-day mood, weather, place, and caption.      */
/* ------------------------------------------------------------------ */

export type WeatherMood = "clear" | "golden" | "rain" | "night";

export interface JournalMemory {
  id: string;
  at: number;
  place: string;
  label: string;
  caption: string;
  mood: WeatherMood;
  who: string;
}

const STORAGE_KEY = "xiao-jia-life-journal-v1";
const MAX_MEMORIES = 120;

export function readJournal(): JournalMemory[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JournalMemory[]) : [];
  } catch {
    return [];
  }
}

export function appendJournal(entry: Omit<JournalMemory, "id" | "at">): JournalMemory[] {
  const next: JournalMemory = {
    ...entry,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: Date.now(),
  };
  const list = [next, ...readJournal()].slice(0, MAX_MEMORIES);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors on private browsing.
  }
  return list;
}

export function moodFromClock(hour: number, time: string | number, rain: boolean): WeatherMood {
  if (rain) return "rain";
  if (hour >= 19 || hour < 7) return "night";
  const minute = typeof time === "number" ? time : Number(time.split(":")[1]) || 0;
  const mins = hour * 60 + minute;
  if (mins >= 16 * 60 + 45 && mins < 19 * 60) return "golden";
  return "clear";
}
