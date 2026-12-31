/* ------------------------------------------------------------------ */
/* Shared sync types, date/time formatters & MonthGrid for SyncPanels */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import { cx, Icon } from "../../HomeUI";

export interface CalendarEvent {
  id: string;
  person: "tuan" | "shu";
  title: string;
  startAt: number;
  endAt?: number | null;
  allDay?: boolean;
  location?: string | null;
  source: string;
}

export interface SyncMeta {
  key: string;
  status: string;
  message?: string | null;
  syncedAt?: number | null;
}

export interface RecipeItem {
  dayIndex: number;
  dish: string;
  detail: string;
  updatedBy: string;
}

export interface Deal {
  appId: number;
  name: string;
  discountPercent: number;
  originalPriceCents: number;
  finalPriceCents: number;
  currency: string;
  image: string | null;
  imageUrl?: string | null;
  storeUrl: string;
  discountExpiration?: number | null;
  coop: boolean;
  multiplayer: boolean;
}

export interface SyncPanelData {
  viewerPerson?: "tuan" | "shu" | null;
  events: CalendarEvent[];
  meta: SyncMeta[];
  recipes: RecipeItem[];
  deals: Deal[];
  ownedAppIds: number[];
}

export const PERSON_LABEL = { tuan: "小團", shu: "小鼠" } as const;
export const PERSON_COLOR = { tuan: "#5b7fa6", shu: "#e58aa5" } as const;

export const CALENDAR_SOURCES: Record<"tuan" | "shu", { id: string; label: string }[]> = {
  tuan: [
    { id: "google_calendar", label: "Google 日曆" },
    { id: "device_calendar", label: "手機自帶日曆" },
    { id: "samsung_calendar", label: "三星日曆" },
  ],
  shu: [
    { id: "google_calendar", label: "Google 日曆" },
    { id: "device_calendar", label: "手機日曆" },
  ],
};

export const SOURCE_LABEL: Record<string, string> = {
  google: "Google", google_calendar: "Google", phone: "手機", samsung: "三星",
  device_calendar: "手機", samsung_calendar: "三星", outlook_calendar: "Outlook", manual: "手動加",
};

export const CARD_CLS = "rounded-[18px] bg-tile px-3.5 py-2.5";
export const SMALL_BTN = "press shrink-0 rounded-full bg-sage px-4 text-[13px] font-semibold text-white disabled:opacity-50";
export const QUIET_BTN = "press shrink-0 rounded-full bg-white px-4 text-[13px] font-semibold text-sage-deep disabled:opacity-50";

export function metaFor(meta: readonly SyncMeta[], key: string): SyncMeta | undefined {
  return meta.find((m) => m.key === key);
}

export function syncTimeLabel(ms: number | null | undefined): string {
  if (!ms) return "尚未同步";
  const fmt = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Australia/Adelaide", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  return `上次同步 ${fmt.format(new Date(ms))}`;
}

export function dayKey(event: CalendarEvent): string {
  if (event.allDay) return new Date(event.startAt).toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date(event.startAt));
}

export function dayLabel(key: string): string {
  const fmtCa = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" });
  const today = fmtCa.format(new Date());
  const tomorrow = fmtCa.format(new Date(Date.now() + 86400000));
  const text = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "UTC", month: "numeric", day: "numeric", weekday: "short",
  }).format(new Date(`${key}T12:00:00Z`));
  if (key === today) return `今日 · ${text}`;
  if (key === tomorrow) return `明日 · ${text}`;
  return text;
}

export function timeLabel(event: CalendarEvent): string {
  if (event.allDay) return "全日";
  const fmt = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Australia/Adelaide", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const start = fmt.format(new Date(event.startAt));
  return event.endAt ? `${start}–${fmt.format(new Date(event.endAt))}` : start;
}

/** The month with a dot for every day that has something on it. */
export function MonthGrid({
  events, picked, onPick,
}: { events: readonly CalendarEvent[]; picked: string | null; onPick: (day: string | null) => void }) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date());
  const [year, month] = today.split("-").map(Number) as [number, number, number];
  const [step, setStep] = useState(0);
  const first = new Date(Date.UTC(year, month - 1 + step, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(year, month + step, 0)).getUTCDate();
  const key = (d: number) => `${first.toISOString().slice(0, 8)}${String(d).padStart(2, "0")}`;
  const on = new Map<string, Set<"tuan" | "shu">>();
  for (const e of events) {
    const k = dayKey(e);
    if (!on.has(k)) on.set(k, new Set());
    on.get(k)!.add(e.person);
  }
  const turn = "press flex h-11 w-11 items-center justify-center rounded-full active:bg-white";
  return (
    <div className="rounded-[18px] bg-tile px-2 pb-2">
      <div className="flex items-center">
        <button type="button" aria-label="上個月" onClick={() => setStep(step - 1)} className={turn}><Icon name="prev" size={18} /></button>
        <p className="flex-1 text-center text-[15px] font-bold">{`${first.getUTCFullYear()} 年 ${first.getUTCMonth() + 1} 月`}</p>
        <button type="button" aria-label="下個月" onClick={() => setStep(step + 1)} className={turn}><Icon name="next" size={18} /></button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {["一", "二", "三", "四", "五", "六", "日"].map((d) => <span key={d} className="pb-1 text-[12px] font-semibold text-dim">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const k = key(i + 1);
          const who = on.get(k);
          return (
            <button
              key={k}
              type="button"
              disabled={!who}
              aria-label={`${first.getUTCMonth() + 1} 月 ${i + 1} 日${who ? "，有事項" : ""}`}
              aria-pressed={picked === k}
              onClick={() => onPick(picked === k ? null : k)}
              className="group flex h-11 flex-col items-center justify-center"
            >
              <span className={cx(
                "flex h-8 w-8 items-center justify-center rounded-full text-[14px] leading-none group-aria-pressed:bg-sage group-aria-pressed:text-white",
                k === today && "bg-white font-bold text-sage-deep",
                who && "font-semibold",
              )}>
                {i + 1}
              </span>
              <span aria-hidden="true" className="mt-0.5 flex h-1.5 gap-0.5">
                {who && [...who].map((p) => <span key={p} className="h-1.5 w-1.5 rounded-full" style={{ background: PERSON_COLOR[p] }} />)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
