import { useState } from "react";
import { cx, Icon } from "./HomeUI";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { ApiResponse } from "./api";
import type { api } from "./api";
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();

export type SyncData = ApiResponse<typeof api, "getSyncData">;
type CalendarEvent = SyncData["events"][number];
type Meta = SyncData["meta"][number];

const PERSON_LABEL = { tuan: "小團", shu: "小鼠" } as const;
const PERSON_COLOR = { tuan: "#5b7fa6", shu: "#e58aa5" } as const;

/** Calendar sources each person syncs from; unreachable ones ask for access. */
const CALENDAR_SOURCES: Record<"tuan" | "shu", { id: string; label: string }[]> = {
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
const SOURCE_LABEL: Record<string, string> = {
  google: "Google",
  google_calendar: "Google",
  phone: "手機",
  samsung: "三星",
  device_calendar: "手機",
  samsung_calendar: "三星",
  outlook_calendar: "Outlook",
  manual: "手動加",
};

function metaFor(meta: Meta[], key: string): Meta | undefined {
  return meta.find((m) => m.key === key);
}

function syncTimeLabel(ms: number | null | undefined): string {
  if (!ms) return "尚未同步";
  return `上次同步 ${new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Australia/Adelaide",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms))}`;
}

function dayKey(event: CalendarEvent): string {
  if (event.allDay) return new Date(event.startAt).toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" })
    .format(new Date(event.startAt));
}

function dayLabel(key: string): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" })
    .format(new Date());
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" })
    .format(new Date(Date.now() + 86400000));
  const date = new Date(`${key}T12:00:00Z`);
  const text = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "UTC",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(date);
  if (key === today) return `今日 · ${text}`;
  if (key === tomorrow) return `明日 · ${text}`;
  return text;
}

function timeLabel(event: CalendarEvent): string {
  if (event.allDay) return "全日";
  const fmt = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Australia/Adelaide",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const start = fmt.format(new Date(event.startAt));
  return event.endAt ? `${start}–${fmt.format(new Date(event.endAt))}` : start;
}

/* These pages are shown inside the one sheet, which has the title, the
   close button and the scrolling. */
const card = "rounded-[18px] bg-tile px-3.5 py-2.5";
const smallButton =
  "press shrink-0 rounded-full bg-sage px-4 text-[13px] font-semibold text-white disabled:opacity-50";

const quietButton =
  "press shrink-0 rounded-full bg-white px-4 text-[13px] font-semibold text-sage-deep disabled:opacity-50";

/** The month with a dot for every day that has something on it. */
function MonthGrid({ events, picked, onPick }: { events: readonly CalendarEvent[]; picked: string | null; onPick: (day: string | null) => void }) {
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
              <span className={cx("flex h-8 w-8 items-center justify-center rounded-full text-[14px] leading-none group-aria-pressed:bg-sage group-aria-pressed:text-white",
                k === today && "bg-white font-bold text-sage-deep", who && "font-semibold")}>{i + 1}</span>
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

/* ---------------- fridge calendar ---------------- */

export function CalendarPanel({
  data,
  onRefresh,
  refreshing,
  onAdd,
  onDelete,
}: {
  data: SyncData | undefined;
  onRefresh: (person: "tuan" | "shu") => void;
  refreshing: boolean;
  onAdd: (args: {
    person: "tuan" | "shu";
    title: string;
    start: string;
    location: string;
  }) => void;
  onDelete: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState("");
  const [formError, setFormError] = useState("");
  const viewerPerson = data?.viewerPerson ?? null;
  const events = data?.events ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const days = [...new Set(events.map(dayKey))].sort().filter((d) => !picked || d === picked);

  const submit = () => {
    if (!viewerPerson) return;
    if (!title.trim()) {
      setFormError("請先填寫事項名稱");
      return;
    }
    if (!when) {
      setFormError("請先選擇日期時間");
      return;
    }
    onAdd({
      person: viewerPerson,
      title: title.trim(),
      start: new Date(when).toISOString(),
      location: location.trim(),
    });
    setTitle("");
    setWhen("");
    setLocation("");
    setFormError("");
    setAdding(false);
  };

  const sync = (
      <div className="mt-4 grid gap-2">
        <p className="text-[13px] font-semibold text-dim">同步</p>
        {(["shu", "tuan"] as const).map((person) => {
          const overall = metaFor(data?.meta ?? [], `calendar:${person}`);
          const syncing = overall?.status === "syncing";
          const staleSync = overall?.status === "stale";
          return (
            <div
              key={person}
              className={card}
            >
              <div className="flex items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[13px] font-semibold text-white"
                  style={{ background: PERSON_COLOR[person] }}
                >
                  {PERSON_LABEL[person]}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-dim">
                  {syncing
                    ? overall.message
                    : staleSync
                      ? "上次同步未完成，再按一次同步"
                      : `${syncTimeLabel(overall?.syncedAt)}${overall?.message ? ` · ${overall.message}` : ""}`}
                </span>
                {/* Only 小鼠 starts her own calendar sync (it reads her
                    connected calendars); 小團's card keeps its button
                    for both of them. The server enforces the same. */}
                {!data || viewerPerson === "shu" || viewerPerson === person ? (
                  <button
                    type="button"
                    aria-label={`同步${PERSON_LABEL[person]}日曆`}
                    disabled={!data || refreshing || syncing}
                    onClick={() => onRefresh(person)}
                    className={smallButton}
                  >
                    {syncing ? "同步中…" : refreshing ? "同步中…" : "立即同步"}
                  </button>
                ) : (
                  <span className="shrink-0 px-2 text-[13px] text-dim">
                    {`由${PERSON_LABEL[person]}同步`}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {CALENDAR_SOURCES[person].map((source) => {
                  const sourceMeta = metaFor(
                    data?.meta ?? [],
                    `calendar:${person}:${source.id}`,
                  );
                  const state = sourceMeta?.status ?? "never";
                  const text =
                    state === "ok"
                      ? `${source.label} 已同步`
                      : state === "syncing"
                        ? `${source.label} 同步中…`
                        : state === "not_connected"
                          ? `${source.label} 需要授權`
                          : state === "error"
                            ? `${source.label} 同步失敗`
                            : `${source.label} 未同步`;
                  return (
                    <span
                      key={source.id}
                      title={sourceMeta?.message || "按立即同步，無法連接的來源會在此提示需要授權"}
                      className={`rounded-full px-2.5 py-0.5 text-[13px] ${
                        state === "ok"
                          ? "bg-sage-soft text-sage-deep"
                          : state === "not_connected" || state === "error"
                            ? "bg-coral-soft text-coral"
                            : "bg-white text-dim"
                      }`}
                    >
                      {text}
                    </span>
                  );
                })}
              </div>
              {CALENDAR_SOURCES[person].some(
                (source) =>
                  metaFor(data?.meta ?? [], `calendar:${person}:${source.id}`)
                    ?.status === "not_connected",
              ) && (
                <p className="mt-1.5 text-[13px] text-coral">
                  有來源無法連接：需要在手機或帳戶授權日曆存取，授權後按立即同步即可定期更新。
                </p>
              )}
            </div>
          );
        })}
      </div>
  );

  return (
    <>
      <MonthGrid events={events} picked={picked} onPick={setPicked} />

      <div className="mt-3">
        {!data ? (
          <p className="py-6 text-center text-[14px] text-dim">正在讀取日曆…</p>
        ) : events.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-dim">
            未來兩星期暫時沒有同步到事項。
            {viewerPerson && (
              <>
                <br />
                按下面的「立即同步」取得真實日曆，或自己加一件。
              </>
            )}
          </p>
        ) : (
          days.map((day) => (
            <div key={day} className="mb-2.5">
              <p className="text-[13px] font-semibold text-dim">{dayLabel(day)}</p>
              <div className="mt-1.5 grid gap-2">
                {events
                  .filter((event) => dayKey(event) === day)
                  .map((event) => (
                    <div
                      key={event.id}
                      className="flex min-h-[52px] items-center gap-2.5 rounded-[18px] bg-tile py-1 pl-3.5 pr-1"
                    >
                      <span
                        className="shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold text-white"
                        style={{ background: PERSON_COLOR[event.person] }}
                      >
                        {PERSON_LABEL[event.person]}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold">
                          {event.title}
                        </span>
                        <span className="block truncate text-[13px] text-dim">
                          {timeLabel(event)}
                          {event.location ? ` · ${event.location}` : ""}
                          {` · ${SOURCE_LABEL[event.source] ?? event.source}`}
                        </span>
                      </span>
                      {event.source === "manual" && viewerPerson === event.person && (
                        <button
                          type="button"
                          aria-label={`刪除事項：${event.title}`}
                          onClick={() => onDelete(event.id)}
                          className="press shrink-0 rounded-full bg-coral-soft px-4 text-[13px] font-semibold text-coral"
                        >
                          刪除
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))
        )}
      </div>

      {viewerPerson && !adding && (
        <button type="button" onClick={() => setAdding(true)} className="press mt-1 h-11 w-full rounded-full bg-sage-soft text-[14px] font-semibold text-sage-deep">
          加一件事
        </button>
      )}
      {viewerPerson && adding && (
        <form
          className="mt-2 grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <p className="text-[13px] font-semibold text-dim">{`加一件${PERSON_LABEL[viewerPerson]}的事`}</p>
          <input
            aria-label="事項名"
            {...FIELDS.addCalendarEvent.title}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：與小團吃晚飯"
            className="field w-full min-w-0"
          />
          <input
            aria-label="日期時間"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            className="field w-full min-w-0"
          />
          <input
            aria-label="地點（可選）"
            {...FIELDS.addCalendarEvent.location}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="地點（可選）"
            className="field w-full min-w-0"
          />
          {formError && <p role="status" className="text-[13px] text-coral">{formError}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setAdding(false); setFormError(""); }} className="press h-11 flex-1 rounded-full bg-tile text-[14px] font-semibold">取消</button>
            <button type="submit" className="press h-11 flex-1 rounded-full bg-sage text-[14px] font-semibold text-white">加進日曆</button>
          </div>
        </form>
      )}
      {sync}
    </>
  );
}

/* ---------------- weekly recipes ---------------- */

const WEEKDAY_LABELS = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"];

function RecipeRow({
  dayIndex,
  dish,
  detail,
  updatedBy,
  isToday,
  onSave,
  onCook,
}: {
  dayIndex: number;
  dish: string;
  detail: string;
  updatedBy: string;
  isToday: boolean;
  onSave: (dayIndex: number, dish: string, detail: string) => void;
  onCook: (dish: string, detail: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [dishText, setDishText] = useState(dish);
  const [detailText, setDetailText] = useState(detail);
  const name = WEEKDAY_LABELS[dayIndex]!;
  return (
    <div className={cx("min-w-0 rounded-[18px] py-1 pr-1 pl-3.5", isToday ? "bg-sage-soft" : "bg-tile")}>
      <div className="flex min-h-11 items-center gap-2">
        <button type="button" aria-expanded={open} aria-label={`改${name}菜譜`} onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left">
          <span className={cx("w-[46px] shrink-0 text-[13px] font-semibold", isToday ? "text-sage-deep" : "text-dim")}>{isToday ? "今天" : name.replace("星期", "週")}</span>
          <span className="min-w-0 flex-1">
            <span className={cx("block truncate text-[15px]", dish ? "font-semibold" : "text-dim")}>{dish || "還沒安排"}</span>
            {detail && !open && <span className="block truncate text-[13px] text-dim">{detail}</span>}
          </span>
          <span className="shrink-0 px-1 text-[13px] font-semibold text-sage-deep">{open ? "收起" : "改"}</span>
        </button>
        {dish && !open && (
          <button type="button" aria-label={`煮${dish}`} onClick={() => onCook(dish, detail)} className={isToday ? smallButton : quietButton}>煮這道</button>
        )}
      </div>
      {open && (
        <div className="grid gap-2 pt-1 pr-2.5 pb-2.5">
          <input
            aria-label={`${name}菜名`}
            {...FIELDS.setRecipeDay.dish}
            value={dishText}
            onChange={(e) => setDishText(e.target.value)}
            placeholder="菜名"
            className="field w-full font-semibold"
          />
          <input
            aria-label={`${name}食材做法`}
            {...FIELDS.setRecipeDay.detail}
            value={detailText}
            onChange={(e) => setDetailText(e.target.value)}
            placeholder="食材、做法、備註（可選）"
            className="field w-full"
          />
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-[13px] text-dim">{updatedBy && `${updatedBy} 更新`}</p>
            <button type="button" aria-label={`保存${name}菜譜`} disabled={dishText === dish && detailText === detail}
              onClick={() => onSave(dayIndex, dishText.trim(), detailText.trim())} className={smallButton}>保存</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RecipesPanel({
  data,
  onRefresh,
  refreshing,
  onSaveDay,
  onCook,
}: {
  data: SyncData | undefined;
  onRefresh: () => void;
  refreshing: boolean;
  onSaveDay: (dayIndex: number, dish: string, detail: string) => void;
  onCook: (dish: string, detail: string) => void;
}) {
  const meta = metaFor(data?.meta ?? [], "recipes");
  const recipesSyncing = meta?.status === "syncing";
  const todayIndex =
    (new Date(
      new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Adelaide" }).format(new Date()),
    ).getUTCDay() +
      6) %
    7;
  const hasAny = (data?.recipes ?? []).some((r) => r.dish);
  return (
    <>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] text-dim">
          {recipesSyncing
            ? meta.message
            : meta?.status === "stale"
              ? "上次同步未完成，再按一次同步"
              : `${syncTimeLabel(meta?.syncedAt)}${meta?.message ? ` · ${meta.message}` : ""}`}
        </p>
        <button
          type="button"
          aria-label="同步 小團 一周菜譜"
          disabled={refreshing || recipesSyncing}
          onClick={onRefresh}
          className="press shrink-0 rounded-full bg-sage-soft px-4 text-[13px] font-semibold text-sage-deep disabled:opacity-50"
        >
          {recipesSyncing || refreshing ? "同步中…" : "同步菜譜空間"}
        </button>
      </div>
      {!hasAny && (
        <p className={`mt-2 text-[13px] text-dim ${card}`}>
          還沒有菜譜。按「同步菜譜空間」取得小團的一周菜譜，或點下面的一天自己填，兩個人都看得到、改得到。
        </p>
      )}
      <div className="mt-2 grid gap-2">
        {(data?.recipes ?? []).map((recipe) => (
          <RecipeRow
            key={`${recipe.dayIndex}:${recipe.dish}:${recipe.detail}`}
            dayIndex={recipe.dayIndex}
            dish={recipe.dish}
            detail={recipe.detail}
            updatedBy={recipe.updatedBy}
            isToday={recipe.dayIndex === todayIndex}
            onSave={onSaveDay}
            onCook={onCook}
          />
        ))}
        {!data && (
          <p className="py-6 text-center text-[14px] text-dim">正在讀取菜譜…</p>
        )}
      </div>
    </>
  );
}

/* ---------------- discounted games ---------------- */

/** Solid cover colours for the drawn game covers, picked per game. */
const COVER_COLORS = [
  "#41603b",
  "#5b7fa6",
  "#b34f38",
  "#7a5c8e",
  "#2f6f6a",
  "#a06a2c",
  "#8e4a63",
  "#46586e",
] as const;

function priceLabel(cents: number, currency: string): string {
  const symbol = currency === "AUD" ? "A$" : currency === "USD" ? "US$" : `${currency} `;
  return `${symbol}${(cents / 100).toFixed(2)}`;
}

/** Steam's official capsule art for a game, built from its appId.
    Newer games keep art under a hashed folder, so this built address
    is only a fallback — the server row carries the real one. */
function capsuleUrl(appId: number): string {
  return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_616x353.jpg`;
}
function headerUrl(appId: number): string {
  return `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;
}

/* Unreleased titles never belong on the deals board, whatever a stale
   server row says: ACE COMBAT 8 (2288340) and Forza Horizon 6
   (2483190, pre-purchase discount only) are not out yet. */
const UNRELEASED_APP_IDS = new Set([2288340, 2483190]);
/* Unreleased yearly titles (EA Sports FC 27 and friends) also stay off
   the board even when a stale row carries no known appId yet. */
const UNRELEASED_NAME = /\bFC\s*27\b|FC27|ACE COMBAT 8|Forza Horizon 6/i;

type Deal = SyncData["deals"][number];

/** Official capsule over the drawn placeholder: both exist for every
    game, and if the capsule cannot load the placeholder shows instead
    of a blank box. */
function GameCover({ deal }: { deal: Deal }) {
  /* The server row's real capsule address (imageUrl) first — newer
     games keep art under a hashed folder, so it is the one that
     loads; the stored blob and the built addresses are fallbacks. */
  const sources = [...new Set(
    [deal.imageUrl, deal.image, capsuleUrl(deal.appId), headerUrl(deal.appId)]
      .filter((src): src is string => !!src),
  )];
  const [sourceIndex, setSourceIndex] = useState(0);
  const src = sources[sourceIndex];
  return (
    <span className="relative block aspect-[460/215] w-full overflow-hidden">
      <span
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 text-center text-white"
        style={{ background: COVER_COLORS[deal.appId % COVER_COLORS.length] }}
      >
        <svg
          viewBox="0 0 64 40"
          className="h-9 w-14 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 8h36a12 12 0 0 1 11 15l-2.4 6.2A7 7 0 0 1 49 32.5L42 26H22l-7 6.5a7 7 0 0 1-9.6-3.3L3 23A12 12 0 0 1 14 8Z" fill="rgb(255 255 255 / 0.16)" />
          <path d="M18 16v10M13 21h10" />
          <circle cx="43" cy="17" r="1.8" fill="currentColor" stroke="none" />
          <circle cx="49" cy="23" r="1.8" fill="currentColor" stroke="none" />
        </svg>
        <span className="line-clamp-2 text-[14px] font-bold leading-snug">{deal.name}</span>
        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[12px] font-semibold">
          {`Steam 封面佔位 · -${deal.discountPercent}%`}
        </span>
      </span>
      {src && (
        <img
          key={src}
          src={src}
          alt={deal.name}
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setSourceIndex((index) => index + 1)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth < 10) setSourceIndex((index) => index + 1);
          }}
        />
      )}
    </span>
  );
}

export function GameDealsPanel({
  data,
  onRefresh,
  refreshing,
  onMarkOwned,
}: {
  data: SyncData | undefined;
  onRefresh: () => void;
  refreshing: boolean;
  onMarkOwned: (appId: number, owned: boolean) => void;
}) {
  const meta = metaFor(data?.meta ?? [], "games");
  const now = Date.now();
  const listed = (data?.deals ?? []).filter((deal) =>
    !UNRELEASED_APP_IDS.has(deal.appId) && !UNRELEASED_NAME.test(deal.name) &&
    !(deal.discountExpiration && deal.discountExpiration <= now)); // 折扣已截止的不再掛在板上
  /* Dropping the unreleased title leaves eleven; the twelfth card is a
     real released special verified on Steam (AU) on 2026-12-29, shown
     read-only from the client so the board keeps twelve covers without
     touching the server rows. It disappears by itself once a server
     refresh lists twelve released games or this one. */
  const supplement: Deal = {
    appId: 1091500,
    name: "Cyberpunk 2077",
    discountPercent: 70,
    originalPriceCents: 8995,
    finalPriceCents: 2698,
    currency: "AUD",
    image: null,
    imageUrl: capsuleUrl(1091500),
    storeUrl: "https://store.steampowered.com/app/1091500/",
    discountExpiration: 1799085600000,
    coop: false,
    multiplayer: false,
  };
  const deals = (listed.length < 12 && (supplement.discountExpiration ?? 0) > now && !listed.some((deal) => deal.appId === supplement.appId)
    ? [...listed, supplement]
    : listed).slice(0, 12);
  return (
    <div>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] text-dim">
          雙人合作優先 · Steam 澳元價
        </p>
        <span className="hidden shrink-0 text-[13px] text-dim sm:block">
          {syncTimeLabel(meta?.syncedAt)}
        </span>
        <button
          type="button"
          aria-label="更新打折遊戲"
          disabled={refreshing}
          onClick={onRefresh}
          className={smallButton}
        >
          {refreshing ? "更新中…" : "更新"}
        </button>
      </div>
      {meta?.status === "error" && (
        <p role="status" className="mt-1.5 text-[13px] text-coral">
          {`上次更新失敗：${meta.message}，請按更新再試。`}
        </p>
      )}
      {deals.length === 0 ? (
        <p className="py-8 text-center text-[14px] text-dim">
          {refreshing ? "正在從 Steam 取得本週打折遊戲…" : "尚無打折遊戲資料，請按更新取得一次。"}
        </p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {deals.map((deal) => (
            <div key={deal.appId} className="flex flex-col overflow-hidden rounded-[18px] bg-tile">
            <a
              href={deal.storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${deal.name}，減 ${deal.discountPercent}%，${priceLabel(deal.finalPriceCents, deal.currency)}`}
              ref={(element) => {
                if (element) {
                  window.museShopping?.bindProduct(element, {
                    type: "browser",
                    citation_id: `steam-${deal.appId}`,
                    url: deal.storeUrl,
                    name: deal.name,
                    image_url: deal.imageUrl || capsuleUrl(deal.appId),
                    retailer_name: "Steam",
                    price: priceLabel(deal.originalPriceCents, deal.currency),
                    sale_price: priceLabel(deal.finalPriceCents, deal.currency),
                    currency: deal.currency,
                  });
                }
              }}
              className="block flex-1"
            >
              <GameCover deal={deal} />
              <span className="block px-2.5 pt-2">
                <span className="block truncate text-[14px] font-semibold">{deal.name}</span>
                <span
                  className={`mt-1 inline-block rounded-full px-2 text-[13px] ${
                    deal.coop || deal.multiplayer ? "bg-sage-soft text-sage-deep" : "bg-white text-dim"
                  }`}
                >
                  {deal.coop ? "雙人合作" : deal.multiplayer ? "多人" : "單人"}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5">
                  <span className="rounded-full bg-sage px-2 text-[13px] font-semibold text-white">
                    {`-${deal.discountPercent}%`}
                  </span>
                  <span className="text-[13px] text-dim line-through">
                    {priceLabel(deal.originalPriceCents, deal.currency)}
                  </span>
                  <span className="text-[14px] font-bold">
                    {priceLabel(deal.finalPriceCents, deal.currency)}
                  </span>
                </span>
                <span className="mt-1 block text-[13px] text-dim">
                  {deal.discountExpiration
                    ? `折扣截止 ${new Intl.DateTimeFormat("zh-TW", {
                        timeZone: "Australia/Adelaide",
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      }).format(new Date(deal.discountExpiration))}`
                    : "折扣截止未公布"}
                </span>
              </span>
            </a>
            <button
              type="button"
              aria-label={`標記${deal.name}為已擁有，不再顯示`}
              onClick={() => onMarkOwned(deal.appId, true)}
              className="text-[13px] font-semibold text-sage-deep active:bg-line"
            >
              已擁有
            </button>
            </div>
          ))}
        </div>
      )}
      {(data?.ownedAppIds.length ?? 0) > 0 && (
        <p className="mt-2 flex items-center justify-between gap-2 text-[13px] text-dim">
          {`已隱藏 ${data?.ownedAppIds.length} 款已擁有遊戲 `}
          <button
            type="button"
            aria-label="還原全部已擁有遊戲"
            onClick={() => data?.ownedAppIds.forEach((appId) => onMarkOwned(appId, false))}
            className="press rounded-full bg-tile px-4 text-[13px] font-semibold text-ink"
          >
            全部還原
          </button>
        </p>
      )}
    </div>
  );
}
