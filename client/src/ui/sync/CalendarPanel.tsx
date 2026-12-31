/* ------------------------------------------------------------------ */
/* Fridge calendar panel, sync cards & manual event form.             */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import {
  CALENDAR_SOURCES, CARD_CLS, MonthGrid, PERSON_COLOR, PERSON_LABEL, SMALL_BTN, SOURCE_LABEL,
  dayKey, dayLabel, metaFor, syncTimeLabel, timeLabel, type CalendarEvent, type SyncPanelData,
} from "./syncShared";

type CalFields = { title: Record<string, unknown>; location: Record<string, unknown> };

function CalendarSyncCards(p: {
  data: SyncPanelData | undefined;
  viewerPerson: "tuan" | "shu" | null;
  refreshing: boolean;
  onRefresh: (person: "tuan" | "shu") => void;
}) {
  return (
    <div className="mt-4 grid gap-2">
      <p className="text-[13px] font-semibold text-dim">同步</p>
      {(["shu", "tuan"] as const).map((person) => {
        const overall = metaFor(p.data?.meta ?? [], `calendar:${person}`);
        const syncing = overall?.status === "syncing";
        const staleSync = overall?.status === "stale";
        const statusMsg = syncing ? overall.message
          : staleSync ? "上次同步未完成，再按一次同步"
            : `${syncTimeLabel(overall?.syncedAt)}${overall?.message ? ` · ${overall.message}` : ""}`;
        const hasMissing = CALENDAR_SOURCES[person].some(
          (src) => metaFor(p.data?.meta ?? [], `calendar:${person}:${src.id}`)?.status === "not_connected",
        );
        return (
          <div key={person} className={CARD_CLS}>
            <div className="flex items-center gap-2">
              <span className="rounded-full px-2.5 py-0.5 text-[13px] font-semibold text-white" style={{ background: PERSON_COLOR[person] }}>
                {PERSON_LABEL[person]}
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{statusMsg}</span>
              {!p.data || p.viewerPerson === "shu" || p.viewerPerson === person ? (
                <button
                  type="button"
                  aria-label={`同步${PERSON_LABEL[person]}日曆`}
                  disabled={!p.data || p.refreshing || syncing}
                  onClick={() => p.onRefresh(person)}
                  className={SMALL_BTN}
                >
                  {syncing || p.refreshing ? "同步中…" : "立即同步"}
                </button>
              ) : (
                <span className="shrink-0 px-2 text-[13px] text-dim">{`由${PERSON_LABEL[person]}同步`}</span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {CALENDAR_SOURCES[person].map((source) => {
                const sm = metaFor(p.data?.meta ?? [], `calendar:${person}:${source.id}`);
                const st = sm?.status ?? "never";
                const text = st === "ok" ? `${source.label} 已同步`
                  : st === "syncing" ? `${source.label} 同步中…`
                    : st === "not_connected" ? `${source.label} 需要授權`
                      : st === "error" ? `${source.label} 同步失敗` : `${source.label} 未同步`;
                const cls = st === "ok" ? "bg-sage-soft text-sage-deep"
                  : st === "not_connected" || st === "error" ? "bg-coral-soft text-coral" : "bg-white text-dim";
                return (
                  <span key={source.id} title={sm?.message || "按立即同步，無法連接的來源會在此提示需要授權"} className={`rounded-full px-2.5 py-0.5 text-[13px] ${cls}`}>
                    {text}
                  </span>
                );
              })}
            </div>
            {hasMissing && (
              <p className="mt-1.5 text-[13px] text-coral">
                有來源無法連接：需要在手機或帳戶授權日曆存取，授權後按立即同步即可定期更新。
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CalendarDayList(p: {
  days: readonly string[];
  events: readonly CalendarEvent[];
  viewerPerson: "tuan" | "shu" | null;
  onDelete: (id: string) => void;
}) {
  return (
    <>
      {p.days.map((day) => (
        <div key={day} className="mb-2.5">
          <p className="text-[13px] font-semibold text-dim">{dayLabel(day)}</p>
          <div className="mt-1.5 grid gap-2">
            {p.events.filter((ev) => dayKey(ev) === day).map((ev) => (
              <div key={ev.id} className="flex min-h-[52px] items-center gap-2.5 rounded-[18px] bg-tile py-1 pl-3.5 pr-1">
                <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-semibold text-white" style={{ background: PERSON_COLOR[ev.person] }}>
                  {PERSON_LABEL[ev.person]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{ev.title}</span>
                  <span className="block truncate text-[13px] text-dim">
                    {timeLabel(ev)}{ev.location ? ` · ${ev.location}` : ""}{` · ${SOURCE_LABEL[ev.source] ?? ev.source}`}
                  </span>
                </span>
                {ev.source === "manual" && p.viewerPerson === ev.person && (
                  <button
                    type="button"
                    aria-label={`刪除事項：${ev.title}`}
                    onClick={() => p.onDelete(ev.id)}
                    className="press shrink-0 rounded-full bg-coral-soft px-4 text-[13px] font-semibold text-coral"
                  >
                    刪除
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function AddCalendarForm(p: {
  viewerPerson: "tuan" | "shu";
  fields: CalFields;
  onAdd: (args: { person: "tuan" | "shu"; title: string; start: string; location: string }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [location, setLocation] = useState("");
  const [formError, setFormError] = useState("");

  const submit = () => {
    if (!title.trim()) { setFormError("請先填寫事項名稱"); return; }
    if (!when) { setFormError("請先選擇日期時間"); return; }
    p.onAdd({ person: p.viewerPerson, title: title.trim(), start: new Date(when).toISOString(), location: location.trim() });
    p.onCancel();
  };

  return (
    <form className="mt-2 grid gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <p className="text-[13px] font-semibold text-dim">{`加一件${PERSON_LABEL[p.viewerPerson]}的事`}</p>
      <input
        aria-label="事項名"
        {...p.fields.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="例如：與小團吃晚飯"
        className="field w-full min-w-0"
      />
      <input aria-label="日期時間" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="field w-full min-w-0" />
      <input
        aria-label="地點（可選）"
        {...p.fields.location}
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="地點（可選）"
        className="field w-full min-w-0"
      />
      {formError && <p role="status" className="text-[13px] text-coral">{formError}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={p.onCancel} className="press h-11 flex-1 rounded-full bg-tile text-[14px] font-semibold">取消</button>
        <button type="submit" className="press h-11 flex-1 rounded-full bg-sage text-[14px] font-semibold text-white">加進日曆</button>
      </div>
    </form>
  );
}

export function CalendarPanel({
  data, fields, onRefresh, refreshing, onAdd, onDelete,
}: {
  data: SyncPanelData | undefined;
  fields: CalFields;
  onRefresh: (person: "tuan" | "shu") => void;
  refreshing: boolean;
  onAdd: (args: { person: "tuan" | "shu"; title: string; start: string; location: string }) => void;
  onDelete: (id: string) => void;
}) {
  const viewerPerson = data?.viewerPerson ?? null;
  const events = data?.events ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const days = [...new Set(events.map(dayKey))].sort().filter((d) => !picked || d === picked);

  return (
    <>
      <MonthGrid events={events} picked={picked} onPick={setPicked} />
      <div className="mt-3">
        {!data ? (
          <p className="py-6 text-center text-[14px] text-dim">正在讀取日曆…</p>
        ) : events.length === 0 ? (
          <p className="py-6 text-center text-[14px] text-dim">
            未來兩星期暫時沒有同步到事項。
            {viewerPerson && <><br />按下面的「立即同步」取得真實日曆，或自己加一件。</>}
          </p>
        ) : (
          <CalendarDayList days={days} events={events} viewerPerson={viewerPerson} onDelete={onDelete} />
        )}
      </div>
      {viewerPerson && !adding && (
        <button type="button" onClick={() => setAdding(true)} className="press mt-1 h-11 w-full rounded-full bg-sage-soft text-[14px] font-semibold text-sage-deep">
          加一件事
        </button>
      )}
      {viewerPerson && adding && <AddCalendarForm viewerPerson={viewerPerson} fields={fields} onAdd={onAdd} onCancel={() => setAdding(false)} />}
      <CalendarSyncCards data={data} viewerPerson={viewerPerson} refreshing={refreshing} onRefresh={onRefresh} />
    </>
  );
}
