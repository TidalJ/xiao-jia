import { useEffect, useState } from "react";
import { INSPECT_MODE } from "../House3D";
import { Icon, cx, type AnyIcon } from "./Controls";

export type WhoId = "tuan" | "shu";
export type MoodId = "good" | "tired" | "hungry" | "sick" | "asleep";

export const MOOD_LABEL: Record<MoodId, string> = {
  good: "精神不錯",
  tired: "有點睏",
  hungry: "肚子餓了",
  sick: "生病了，要休息",
  asleep: "睡著了",
};

const FACE: Record<MoodId, { back: string; eyes: string; mouth: string }> = {
  good: { back: "#f6e3b4", eyes: "M13.5 16v2.6M26.5 16v2.6", mouth: "M13 24c3.4 4.6 10.6 4.6 14 0" },
  tired: { back: "#dfe3ea", eyes: "M11 17.6h5M24 17.6h5", mouth: "M15.5 26.5h9" },
  hungry: { back: "#f5d3bd", eyes: "M13.5 16v2.6M26.5 16v2.6", mouth: "M16.8 26a3.2 2.8 0 1 0 6.4 0 3.2 2.8 0 1 0-6.4 0" },
  sick: { back: "#d9e6cf", eyes: "M11.4 15.6l4.2 2.2M28.6 15.6l-4.2 2.2", mouth: "M14 28c3-3.6 9-3.6 12 0" },
  asleep: { back: "#dcdff0", eyes: "M11 17c1.4 1.9 3.8 1.9 5.2 0M23.8 17c1.4 1.9 3.8 1.9 5.2 0", mouth: "M17 25.5c1.8 1.5 4.2 1.5 6 0" },
};

export function MoodFace({ mood, size = 40 }: { mood: MoodId; size?: number }) {
  const face = FACE[mood];
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="var(--color-ink)"
      strokeWidth={2.2}
      strokeLinecap="round"
      className="shrink-0"
    >
      <circle cx="20" cy="20" r="20" fill={face.back} stroke="none" />
      <path d={face.eyes} />
      <path d={face.mouth} />
    </svg>
  );
}

export function TopBar({ time, date, mood, onMood, who, following, onWho, house, onHouse, baby, onBaby }: {
  time: string;
  date: string;
  mood: MoodId;
  onMood: () => void;
  who: WhoId;
  following: boolean;
  onWho: (who: WhoId) => void;
  house: boolean | null;
  onHouse: () => void;
  baby?: boolean;
  onBaby?: () => void;
}) {
  return (
    <div className="home-top pointer-events-none absolute inset-x-0 z-20 flex items-center justify-between gap-2 px-3">
      <button
        type="button"
        aria-label={`狀態：${MOOD_LABEL[mood]}`}
        onClick={onMood}
        className="glass press pointer-events-auto flex h-12 shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-1.5 text-left leading-none"
      >
        <MoodFace mood={mood} size={32} />
        <span>
          <span className="block text-[15px] font-bold tabular-nums">{time}</span>
          <span className="mt-1 block text-[13px] whitespace-nowrap text-dim">{date}</span>
        </span>
      </button>
      <div className="flex gap-1.5">
        <div role="group" aria-label="跟著誰" className="glass pointer-events-auto flex h-12 rounded-full px-0.5">
          {([["tuan", "小團"], ["shu", "小鼠"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={following && who === id}
              onClick={() => onWho(id)}
              className="group h-12 min-w-11 px-0.5 text-[13px] font-semibold whitespace-nowrap text-dim aria-pressed:text-white"
            >
              <span className="flex h-10 items-center justify-center rounded-full px-2 transition-colors group-aria-pressed:bg-sage">
                {label}
              </span>
            </button>
          ))}
          {onBaby && (
            <button type="button" aria-pressed={!!baby} aria-label="跟著小小團" onClick={onBaby}
              className="group h-12 min-w-11 px-0.5 text-[13px] font-semibold whitespace-nowrap text-dim aria-pressed:text-white">
              <span className="flex h-10 items-center justify-center rounded-full px-2.5 transition-colors group-aria-pressed:bg-sage">小小團</span>
            </button>
          )}
        </div>
        {house !== null && (
          <button
            type="button"
            aria-label="看全屋"
            aria-pressed={house}
            onClick={onHouse}
            className="glass press pointer-events-auto flex h-12 items-center justify-center gap-1 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap aria-pressed:bg-sage! aria-pressed:text-white"
          >
            <Icon name="rooms" size={20} />
            看全屋
          </button>
        )}
      </div>
    </div>
  );
}

export const HOME_VERSION = "v140";
export const HOME_UPDATED = "2027-01-02 更新";

export function VersionBadge() {
  useEffect(() => {
    document.documentElement.dataset.homeVersion = HOME_VERSION;
    (window as unknown as Record<string, unknown>).__HOME_VERSION__ = HOME_VERSION;
  }, []);
  return (
    <p
      aria-label={`小家版本 ${HOME_VERSION}，${HOME_UPDATED}`}
      data-version={HOME_VERSION}
      className={INSPECT_MODE
        ? "home-version pointer-events-none absolute z-30 rounded-full bg-white/95 px-2 py-1 text-[13px] leading-none font-bold text-ink shadow"
        : "home-version pointer-events-none absolute z-10 text-[12px] leading-none font-semibold text-ink/55"}
    >
      {HOME_VERSION}
    </p>
  );
}

export interface NowDoing {
  label: string;
  detail?: string;
  onOpen?: () => void;
  next?: { label: string; onClick: () => void };
  end?: { label: string; onClick: () => void };
  then?: readonly { label: string; icon: AnyIcon; onClick: () => void }[];
  more?: number;
}

function NowLine({ now }: { now: NowDoing }) {
  const text = (
    <>
      <span aria-hidden="true" className="now-dot mr-2 h-2 w-2 shrink-0 rounded-full bg-sage" />
      <span className="max-w-[9rem] shrink-0 truncate text-[14px] font-semibold">{now.label}</span>
      {now.detail && <span className="ml-2 min-w-0 truncate text-[13px] text-dim">{now.detail}</span>}
      {!!now.more && (
        <span className="ml-1.5 shrink-0 rounded-full bg-tile px-1.5 text-[12px] leading-[18px] font-semibold text-dim">
          +{now.more}
        </span>
      )}
      {now.onOpen && <span className="ml-0.5 shrink-0 text-dim"><Icon name="up" size={16} /></span>}
    </>
  );
  return (
    <div className="glass now-in mx-auto mb-2 flex h-12 w-fit max-w-full items-center rounded-full p-0.5">
      {now.onOpen ? (
        <button type="button" aria-label={`看${now.label}`} onClick={now.onOpen}
          className="press flex h-11 min-w-0 items-center rounded-full pr-2 pl-3.5">{text}</button>
      ) : (
        <p className="flex h-11 min-w-0 items-center pr-2 pl-3.5">{text}</p>
      )}
      {now.next && (
        <button type="button" onClick={now.next.onClick}
          className="press h-11 shrink-0 rounded-full bg-sage px-4 text-[14px] font-semibold text-white active:bg-sage-deep">
          {now.next.label}
        </button>
      )}
      {now.end && (now.next ? (
        <button type="button" aria-label={`${now.end.label}：${now.label}`} onClick={now.end.onClick}
          className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-dim active:bg-tile">
          <Icon name="close" size={20} />
        </button>
      ) : (
        <button type="button" aria-label={`${now.end.label}：${now.label}`} onClick={now.end.onClick}
          className="press h-11 shrink-0 rounded-full bg-coral-soft px-4 text-[14px] font-semibold text-coral">
          {now.end.label}
        </button>
      ))}
    </div>
  );
}

function NextLine({ then }: { then: NonNullable<NowDoing["then"]> }) {
  return (
    <div role="group" aria-label="接下來" className="now-in mx-auto mb-1.5 flex w-fit max-w-full flex-wrap justify-center gap-1.5">
      {then.map((q) => (
        <button
          key={q.label}
          type="button"
          aria-label={`接下來：${q.label}`}
          onClick={q.onClick}
          className="glass press flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold active:bg-sage-soft"
        >
          <Icon name={q.icon} size={20} />{q.label}
        </button>
      ))}
    </div>
  );
}

export function BottomBar({ now, items }: {
  now: NowDoing | null;
  items: readonly { icon: AnyIcon; label: string; phone?: boolean; onClick: () => void }[];
}) {
  return (
    <div className="home-bottom pointer-events-none absolute inset-x-0 z-20 px-3 [&_button]:pointer-events-auto">
      {now?.then && now.then.length > 0 && <NextLine then={now.then} />}
      {now && <NowLine key={now.label} now={now} />}
      <nav aria-label="主選單" className="glass pointer-events-auto mx-auto flex h-16 w-full max-w-[320px] rounded-[26px] p-1.5">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            aria-label={item.label}
            className="press flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[13px] leading-[18px] font-semibold active:bg-sage-soft"
          >
            <span className="relative">
              <Icon name={item.icon} />
            </span>
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export function NoticeLine({ text, action, onClose }: { text: string; action?: { label: string; onClick: () => void }; onClose?: () => void }) {
  const [shrunk, setShrunk] = useState(false);
  useEffect(() => {
    setShrunk(false);
    const shrink = window.setTimeout(() => setShrunk(true), 6000);
    const close = onClose ? window.setTimeout(onClose, 16000) : 0;
    return () => { window.clearTimeout(shrink); if (close) window.clearTimeout(close); };
  }, [text, onClose]);
  return (
    <div className="pointer-events-none flex w-full justify-center px-2">
      <div role="status" className="glass notice-in flex min-h-11 max-w-[360px] items-center rounded-[22px] text-[14px] leading-[19px] font-medium">
        <span className={cx("notice-text min-w-0 py-2 pl-4", action ? "pr-2" : "pr-4", shrunk && "line-clamp-1")}>{text}</span>
        {onClose && (
          <button type="button" aria-label="關閉橫幅" onClick={onClose}
            className="press pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[18px] font-bold text-dim">
            ×
          </button>
        )}
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="press pointer-events-auto h-11 shrink-0 self-stretch rounded-full bg-sage px-4 font-semibold text-white"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}
