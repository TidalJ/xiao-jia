import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { iconPath, type AnyIcon } from "./buttonIcons";
import { INSPECT_MODE, drawPcScreen, drawTvScreen, type PcMode } from "./House3D";
import { useAnimationPaused } from "./capture";
import { WeChatPage, type OpenChat, type PhoneEventHandler } from "./WeChat";
import { PhotoArt, allPhotos, deletePhoto, photoById, photoTime, savePhoto, type Photo, type PhotoKind } from "./photos";
import { OWNER_NAME, postMoment, useSocial, type PhoneOwner } from "./social";
import {
  BLOGGERS, FEED_NOTES, XHS_AD_LIKES, XHS_INFLUENCER_LIKES, bloggerById, currentOffer, formatCount,
  FAN_REPLIES, followerCount, loadXhs, recordAd, saveSocial, saveXhs, scaledLikes, seedNotices,
  type FanPost, type FeedNote, type XhsNote, type XhsNotice, type XhsSocial
} from "./xhs";
import { SONG_TITLES, playShutter, setMasterVolume, startMusic, unlockAudio, type MusicHandle } from "./sound";
import type { Tint } from "./interact";

export type { AnyIcon };

/* The interface over the 3D home. On top: how they are, who is in focus,
   the whole house. At the bottom: three buttons, and over them one line
   for what is going on. Choices appear beside the thing that was tapped,
   or in the one sheet. Everything here only draws; what a button does is
   decided in App.tsx. Sizes and colours are in theme.css; every button
   is at least 44px high (the base rule there). */

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

/* ---------------- icons ---------------- */

/* Simple closed shapes turn solid when they are switched on. */
const SOLID: readonly AnyIcon[] = ["star", "heart"];

/** A plain line picture in the colour of the text around it. */
export function Icon({ name, size = 24, filled }: { name: AnyIcon; size?: number; filled?: boolean }) {
  return (
    <svg
      aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={filled && SOLID.includes(name) ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={iconPath(name)} />
    </svg>
  );
}

/* ---------------- one look for every choice ---------------- */

/** A round picture with its word under it: the one kind of choice in bubbles, sheets and on the phone. */
export function Pick({ icon, label, sub, tint = "home", on, disabled, dot, badge, aria, onClick }: {
  icon: AnyIcon;
  label: string;
  /** A short second line: what is left, what it costs. */
  sub?: string;
  tint?: Tint;
  /** Chosen, or going on now. */
  on?: boolean;
  disabled?: boolean;
  /** Colour sample in place of the picture's own colour. */
  dot?: string;
  badge?: number;
  aria?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-label={aria ?? (badge ? `${label}，${badge} 則未讀` : sub ? `${label}，${sub}` : label)} aria-pressed={on} disabled={disabled} onClick={onClick}
      className="pick flex min-w-0 flex-col items-center rounded-[18px] pt-1 pb-1.5 disabled:opacity-40">
      <span className={cx("disc relative", `tint-${tint}`)} style={dot ? { background: dot, color: "#fff" } : undefined}>
        <Icon name={icon} size={26} />
        {!!badge && <Badge n={badge} />}
      </span>
      <span className="mt-1 text-[13px] leading-[18px] font-semibold whitespace-nowrap">{label}</span>
      {sub && <span className="text-[13px] leading-[16px] whitespace-nowrap text-dim">{sub}</span>}
    </button>
  );
}
export function Picks({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-4 gap-x-1 gap-y-2">{children}</div>;
}

const Badge = ({ n }: { n: number }) => (
  <span aria-hidden="true" className="absolute -top-1 -right-1.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#e0503f] px-1 text-[12px] leading-none font-bold text-white">
    {n > 99 ? "99" : n}
  </span>
);

/** The one thing to do on a page. */
export function MainButton({ label, tone = "main", disabled, onClick }: { label: string; tone?: "main" | "plain" | "end"; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cx(
        "press h-12 w-full rounded-full text-[15px] font-semibold disabled:opacity-45",
        tone === "main" ? "bg-sage text-white active:bg-sage-deep" : tone === "end" ? "bg-coral-soft text-coral" : "bg-tile",
      )}>
      {label}
    </button>
  );
}

/** A few settings side by side, one of them on. */
export function Segments<T extends string | number>({ label, options, value, onChange, grow }: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  /** As wide as the sheet. */
  grow?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={cx("segments relative flex h-11 shrink-0", grow && "w-full")}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={cx("group relative h-11 min-w-11 px-[3px] text-[13px] font-semibold text-dim aria-pressed:text-sage-deep", grow && "flex-1")}>
          <span className="flex h-[34px] items-center justify-center rounded-full px-3 whitespace-nowrap transition-colors group-aria-pressed:bg-white group-aria-pressed:shadow-[0_1px_4px_rgb(67_59_49/0.16)]">
            {name}
          </span>
        </button>
      ))}
    </div>
  );
}

/** One line of settings: its name on the left, the choices on the right. */
export function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3">
      <span className="shrink-0 text-[14px] font-semibold">{label}</span>
      {children}
    </div>
  );
}

/** Names to choose a page from, all of them in sight. */
export function Tabs({ label, items, value, onChange }: {
  label: string;
  items: readonly (readonly [id: string, name: string])[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="mb-2 flex justify-between">
      {items.map(([id, name]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}
          className="group h-11 min-w-11 flex-auto text-[15px] font-semibold text-dim aria-selected:text-sage-deep">
          <span className="mx-auto flex h-8 w-fit items-center rounded-full px-2.5 transition-colors group-aria-selected:bg-sage-soft">{name}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------- top ---------------- */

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
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" fill="none"
      stroke="var(--color-ink)" strokeWidth={2.2} strokeLinecap="round" className="shrink-0">
      <circle cx="20" cy="20" r="20" fill={face.back} stroke="none" />
      <path d={face.eyes} />
      <path d={face.mouth} />
    </svg>
  );
}

export function TopBar({ time, date, mood, onMood, who, following, onWho, house, onHouse }: {
  time: string;
  date: string;
  mood: MoodId;
  onMood: () => void;
  who: WhoId;
  /** The view is on that person; otherwise it roams the house. */
  following: boolean;
  onWho: (who: WhoId) => void;
  /** Null: not at home, there is no house to look at. */
  house: boolean | null;
  onHouse: () => void;
}) {
  return (
    <div className="home-top pointer-events-none absolute inset-x-0 z-20 flex items-center justify-between gap-2 px-3">
      <button type="button" aria-label={`狀態：${MOOD_LABEL[mood]}`} onClick={onMood}
        className="glass press pointer-events-auto flex h-12 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-left leading-none">
        <MoodFace mood={mood} size={36} />
        <span>
          <span className="block text-[15px] font-bold tabular-nums">{time}</span>
          <span className="mt-1 block text-[13px] whitespace-nowrap text-dim">{date}</span>
        </span>
      </button>
      <div className="flex gap-2">
        <div role="group" aria-label="跟著誰" className="glass pointer-events-auto flex h-12 rounded-full px-0.5">
          {([["tuan", "小團"], ["shu", "小鼠"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={following && who === id} onClick={() => onWho(id)}
              className="group h-12 min-w-14 px-0.5 text-[14px] font-semibold text-dim aria-pressed:text-white">
              <span className="flex h-10 items-center justify-center rounded-full px-3 transition-colors group-aria-pressed:bg-sage">{label}</span>
            </button>
          ))}
        </div>
        {house !== null && (
          <button type="button" aria-label="看全屋" aria-pressed={house} onClick={onHouse}
            className="glass press pointer-events-auto flex h-12 items-center justify-center gap-1.5 rounded-full px-3 text-[14px] font-semibold whitespace-nowrap aria-pressed:bg-sage! aria-pressed:text-white">
            <Icon name="rooms" size={20} />
            看全屋
          </button>
        )}
      </div>
    </div>
  );
}

/* The home belongs to 小鼠 and 小團 only, through 小團的
   collaborator entry — no public share link. The two of them can check
   at a glance that they opened the same version (small, under the clock;
   with the date in the phone's settings); bump it on every publish. */
export const HOME_VERSION = "v93";
export const HOME_UPDATED = "2026-12-30 更新";

export function VersionBadge() {
  useEffect(() => {
    document.documentElement.dataset.homeVersion = HOME_VERSION;
    (window as unknown as Record<string, unknown>).__HOME_VERSION__ = HOME_VERSION;
  }, []);
  return (
    <p aria-label={`小家版本 ${HOME_VERSION}，${HOME_UPDATED}`} data-version={HOME_VERSION}
      className={INSPECT_MODE
        ? "home-version pointer-events-none absolute z-30 rounded-full bg-white/95 px-2 py-1 text-[13px] leading-none font-bold text-ink shadow"
        : "home-version pointer-events-none absolute z-10 text-[12px] leading-none font-semibold text-ink/55"}>
      {HOME_VERSION}
    </p>
  );
}

/* ---------------- bottom ---------------- */

export interface NowDoing {
  label: string;
  detail?: string;
  /** A page with more about it. */
  onOpen?: () => void;
  /** The next step, if it has one. */
  next?: { label: string; onClick: () => void };
  end?: { label: string; onClick: () => void };
  /** It is done: two or three things that suit next. */
  then?: readonly { label: string; icon: AnyIcon; onClick: () => void }[];
  /** How many other things are going on. */
  more?: number;
}

/** What is going on now, in one line: its name, the next step, and the way out of it. */
function NowLine({ now }: { now: NowDoing }) {
  const text = (
    <>
      <span aria-hidden="true" className="now-dot mr-2 h-2 w-2 shrink-0 rounded-full bg-sage" />
      <span className="max-w-[9rem] shrink-0 truncate text-[14px] font-semibold">{now.label}</span>
      {now.detail && <span className="ml-2 min-w-0 truncate text-[13px] text-dim">{now.detail}</span>}
      {!!now.more && <span className="ml-1.5 shrink-0 rounded-full bg-tile px-1.5 text-[12px] leading-[18px] font-semibold text-dim">+{now.more}</span>}
      {now.onOpen && <span className="ml-0.5 shrink-0 text-dim"><Icon name="up" size={16} /></span>}
    </>
  );
  return (
    <div className="glass now-in mx-auto mb-2 flex h-12 w-fit max-w-full items-center rounded-full p-0.5">
      {now.onOpen
        ? <button type="button" aria-label={`看${now.label}`} onClick={now.onOpen} className="press flex h-11 min-w-0 items-center rounded-full pr-2 pl-3.5">{text}</button>
        : <p className="flex h-11 min-w-0 items-center pr-2 pl-3.5">{text}</p>}
      {now.next && (
        <button type="button" onClick={now.next.onClick}
          className="press h-11 shrink-0 rounded-full bg-sage px-4 text-[14px] font-semibold text-white active:bg-sage-deep">{now.next.label}</button>
      )}
      {now.end && (now.next ? (
        <button type="button" aria-label={`${now.end.label}：${now.label}`} onClick={now.end.onClick}
          className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-dim active:bg-tile"><Icon name="close" size={20} /></button>
      ) : (
        <button type="button" aria-label={`${now.end.label}：${now.label}`} onClick={now.end.onClick}
          className="press h-11 shrink-0 rounded-full bg-coral-soft px-4 text-[14px] font-semibold text-coral">{now.end.label}</button>
      ))}
    </div>
  );
}

/** What suits next, over the line that says it is done. */
function NextLine({ then }: { then: NonNullable<NowDoing["then"]> }) {
  return (
    <div role="group" aria-label="接下來" className="now-in mx-auto mb-1.5 flex w-fit max-w-full flex-wrap justify-center gap-1.5">
      {then.map((q) => (
        <button key={q.label} type="button" aria-label={`接下來：${q.label}`} onClick={q.onClick}
          className="glass press flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold active:bg-sage-soft">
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
  const social = useSocial();
  const unread = (Object.values(social.accounts.tuan.unread) as number[]).concat(Object.values(social.accounts.shu.unread)).reduce((a, b) => a + b, 0);
  return (
    <div className="home-bottom pointer-events-none absolute inset-x-0 z-20 px-3 [&_button]:pointer-events-auto">
      {now?.then && now.then.length > 0 && <NextLine then={now.then} />}
      {now && <NowLine key={now.label} now={now} />}
      <nav aria-label="主選單" className="glass pointer-events-auto mx-auto flex h-16 w-full max-w-[320px] rounded-[26px] p-1.5">
        {items.map((item) => (
          <button key={item.label} type="button" onClick={item.onClick}
            aria-label={item.phone && unread > 0 ? `${item.label}，${unread} 則新消息` : item.label}
            className="press flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[13px] leading-[18px] font-semibold active:bg-sage-soft">
            <span className="relative"><Icon name={item.icon} />{item.phone && unread > 0 && <span aria-hidden="true"><Badge n={unread} /></span>}</span>
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** One or two lines under the top row. Taps go through it to the home unless it has a button. */
export function NoticeLine({ text, action }: { text: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="home-notice pointer-events-none absolute inset-x-0 z-10 flex justify-center px-5">
      <div role="status" className="glass notice-in flex min-h-11 max-w-[360px] items-center rounded-[22px] text-[14px] leading-[19px] font-medium">
        <span className={cx("notice-text min-w-0 py-2 pl-4", action ? "pr-2" : "pr-4")}>{text}</span>
        {action && (
          <button type="button" onClick={action.onClick}
            className="press pointer-events-auto h-11 shrink-0 self-stretch rounded-full bg-sage px-4 font-semibold text-white">
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------------- beside the thing itself ---------------- */

export interface ScreenPoint { x: number; y: number }

/** Keeps its content over a thing in the 3D view while the view or the thing moves. */
export function Beside({ at, faces, gap = 12, top = 78, bottom = 96, onGone, className, tail, children }: {
  /** Where the top of the thing is on screen now; null when it is out of sight. */
  at: () => ScreenPoint | null;
  /** Tops of heads that must stay in view, their names included. */
  faces?: () => readonly ScreenPoint[];
  gap?: number;
  /** Kept free for the bars, px. */
  top?: number;
  bottom?: number;
  /** Out of sight for a while. */
  onGone?: () => void;
  className?: string;
  tail?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const tailRef = useRef<HTMLSpanElement>(null);
  const live = useRef({ at, onGone, faces });
  live.current = { at, onGone, faces };
  const paused = useAnimationPaused();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let lost = 0;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const place = () => {
      const box = el.parentElement!.getBoundingClientRect();
      const p = live.current.at();
      if (!p || p.x < -30 || p.x > box.width + 30 || p.y < -30 || p.y > box.height + 60) {
        if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
        if (++lost === 50) live.current.onGone?.();
        return;
      }
      lost = 0;
      const x = Math.min(box.width - w / 2 - 10, Math.max(w / 2 + 10, p.x));
      let over = p.y - gap - h;
      const near = live.current.faces?.() ?? [];
      for (let pass = 0; pass < 2; pass++) for (const f of near) {
        if (Math.abs(f.x - x) < w / 2 + 24 && over < f.y + 46 && over + h > f.y - 28) over = f.y - 30 - h;
      }
      const under = over < top;
      // with no room over it, a little below its top; always clear of the bars
      const below = p.y + gap + 34;
      let y = Math.min(box.height - bottom - h, Math.max(top, under ? below : over));
      // under its thing there may be somebody too: a little higher then, but not over the thing's own top
      if (under) for (const f of near) if (Math.abs(f.x - x) < w / 2 + 24 && y < f.y + 46 && y + h > f.y - 28) y = Math.max(p.y + 34, Math.min(y, f.y - 30 - h));
      // Only write what changed: identical style writes are still DOM
      // mutations, and they keep capture settle detection awake.
      if (el.style.visibility !== "visible") el.style.visibility = "visible";
      const transform = `translate3d(${(x - w / 2).toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (el.style.transform !== transform) el.style.transform = transform;
      const t = tailRef.current;
      if (t) {
        const left = `${Math.min(w - 26, Math.max(26, p.x - x + w / 2)).toFixed(1)}px`;
        if (t.style.left !== left) t.style.left = left;
        const display = under ? (y <= below ? "block" : "none") : y === over && over + h > p.y - gap - 60 ? "block" : "none";
        if (t.style.display !== display) t.style.display = display;
        const tailTop = under ? "-5px" : `${h - 6}px`;
        if (t.style.top !== tailTop) t.style.top = tailTop;
      }
    };
    const loop = () => { raf = requestAnimationFrame(loop); place(); };
    place();
    if (!INSPECT_MODE && !paused) raf = requestAnimationFrame(loop); // capture: one placement, no rAF loop keeping the page busy
    return () => cancelAnimationFrame(raf);
  }, [gap, top, bottom, paused]);
  return (
    <div ref={ref} className={cx("pointer-events-none absolute top-0 left-0 z-20", className)} style={{ visibility: "hidden" }}>
      <div className="pop-in relative">
        {tail && <span ref={tailRef} aria-hidden="true" className="absolute -ml-[6px] h-3 w-3 rotate-45 rounded-[3px] bg-[#fffdf8]" />}
        {children}
      </div>
    </div>
  );
}

/** Two to four round choices beside what was tapped. */
export function ChoiceBubble({ name, title, choices, at, faces, gap, onGone }: {
  name: string;
  gap?: number;
  faces?: () => readonly ScreenPoint[];
  title?: string;
  choices: readonly { icon: AnyIcon; label: string; tint: Tint; onClick: () => void }[];
  at: () => ScreenPoint | null;
  onGone: () => void;
}) {
  return (
    <Beside at={at} faces={faces} gap={gap} onGone={onGone} tail className="[&_button]:pointer-events-auto">
      <div role="group" aria-label={name} data-bubble className="glass pointer-events-auto relative rounded-[26px] bg-[#fffdf8] p-1.5">
        {title && <p className="pt-1 pb-0.5 text-center text-[13px] font-semibold text-dim">{title}</p>}
        <div className="flex">
          {choices.map((c) => (
            <div key={c.label} className="w-[68px] [&>button]:w-full"><Pick icon={c.icon} label={c.label} tint={c.tint} onClick={c.onClick} /></div>
          ))}
        </div>
      </div>
    </Beside>
  );
}

/* ---------------- sheet ---------------- */

/** The one sheet at the bottom. It never dims the home behind it, and it never leads to another one. */
export function Sheet({ id, title, note, aside, tall, onClose, onBack, onHeight, children }: {
  id: string;
  title: string;
  note?: string;
  /** Small control in the header, left of the close button. */
  aside?: ReactNode;
  tall?: boolean;
  onClose: () => void;
  /** Only the phone has one: back to its apps. */
  onBack?: () => void;
  /** Height the sheet covers, so the camera can keep its subject above it. */
  onHeight: (px: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef(onHeight);
  reportRef.current = onHeight;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const report = () => reportRef.current(Math.round(el.offsetHeight));
    report();
    const watch = new ResizeObserver(report);
    watch.observe(el);
    return () => {
      watch.disconnect();
      reportRef.current(0);
    };
  }, []);
  // The sheet stays while its page changes, so a new page starts at the top.
  useLayoutEffect(() => {
    bodyRef.current?.scrollTo(0, 0);
  }, [id]);
  return (
    <section
      ref={ref}
      aria-label={title}
      data-sheet={id}
      className={cx("sheet absolute inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-[480px] flex-col rounded-t-[26px]", tall ? "sheet-tall" : "sheet-normal")}
    >
      <header className="flex h-14 shrink-0 items-center pr-2 pl-2">
        {onBack ? (
          <button type="button" aria-label="返回" onClick={onBack} className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-tile">
            <Icon name="back" />
          </button>
        ) : <span className="w-3 shrink-0" />}
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <h2 className="shrink-0 text-[18px] font-bold">{title}</h2>
          {note && <span className="min-w-0 truncate text-[13px] text-dim">{note}</span>}
        </div>
        {aside}
        <button type="button" aria-label={`關閉${title}`} onClick={onClose} className="press group flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tile text-dim group-active:bg-line"><Icon name="close" size={18} /></span>
        </button>
      </header>
      <div ref={bodyRef} className="sheet-body min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-0.5">
        {children}
      </div>
    </section>
  );
}

/* ---------------- parts of a sheet ---------------- */

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mb-4 last:mb-0">
      {title && <h3 className="mb-1.5 text-[13px] font-semibold text-dim">{title}</h3>}
      {children}
    </div>
  );
}


const COLS = { 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" } as const;
export function Grid({ cols = 3, children }: { cols?: 2 | 3 | 4 | 5; children: ReactNode }) {
  return <div className={cx("grid gap-2", COLS[cols])}>{children}</div>;
}

type Tone = "plain" | "main" | "end";
const TONE: Record<Tone, string> = {
  plain: "bg-tile active:bg-line aria-pressed:bg-sage-soft aria-pressed:text-sage-deep aria-pressed:ring-[1.5px] aria-pressed:ring-sage aria-pressed:ring-inset",
  main: "bg-sage text-white active:bg-sage-deep",
  end: "bg-coral-soft text-coral active:bg-line",
};

/** A button for one thing to do or one choice; `on` shows it is chosen or going on. */
export function Tile({ label, sub, icon, row, dot, on, tone = "plain", disabled, wide, aria, onClick }: {
  label: string;
  sub?: string;
  icon?: AnyIcon | null;
  row?: boolean;
  dot?: string;
  on?: boolean;
  tone?: Tone;
  disabled?: boolean;
  wide?: boolean;
  aria?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={aria}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "tile flex min-w-0 items-center rounded-[14px] py-1 text-[14px] leading-tight font-semibold disabled:opacity-45",
        row ? "min-h-12 gap-1.5 px-2.5 text-left" : cx("flex-col justify-center gap-0.5 px-1 text-center", icon && label ? "min-h-[54px]" : "min-h-11"),
        TONE[tone], wide && "w-full",
      )}
    >
      {icon && <span className={cx("shrink-0", label && tone === "plain" && !on && "text-sage")}><Icon name={icon} size={row ? 20 : 22} /></span>}
      {label && (
        <span className={icon && !row ? "text-[13px] whitespace-nowrap" : undefined}>
          {dot && <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: dot }} />}
          {label}
          {sub && icon && <span className="ml-1 font-medium text-dim">{sub}</span>}
        </span>
      )}
      {sub && !icon && <span className="text-[13px] font-medium opacity-75">{sub}</span>}
    </button>
  );
}

export function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-[13px] font-medium">
      <span className="min-w-[2.1rem] shrink-0">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
        <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${value}%`, background: color }} />
      </span>
      <span className="w-6 shrink-0 text-right tabular-nums">{Math.round(value)}</span>
    </div>
  );
}

/** How much of something there is, and the one thing that helps. */
export function MeterRow({ label, value, color, help }: { label: string; value: number; color: string; help?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex min-h-12 items-center gap-3 text-[14px] font-semibold">
      <span className="w-8 shrink-0">{label}</span>
      <span role="img" aria-label={`${label} ${Math.round(value)}`} className="h-2.5 flex-1 overflow-hidden rounded-full bg-line">
        <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${value}%`, background: color }} />
      </span>
      {help && (
        <button type="button" onClick={help.onClick} className="press group h-11 w-[76px] shrink-0">
          <span className="flex h-9 items-center justify-center rounded-full bg-tile text-[13px] group-active:bg-line">{help.label}</span>
        </button>
      )}
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
      <div className="h-full rounded-full bg-sage transition-[width] duration-300" style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }} />
    </div>
  );
}

/** A line of a list, with one thing to do about it. */
export function ListRow({ label, detail, lead, action }: {
  label: string;
  detail?: string;
  lead?: ReactNode;
  action?: { label: string; tone?: "main" | "soft" | "end"; aria?: string; onClick: () => void };
}) {
  return (
    <div className="flex min-h-12 items-center gap-2.5 rounded-[18px] bg-tile py-1 pr-1 pl-3.5">
      {lead}
      <span className="min-w-0 flex-1 py-1 text-[14px] leading-[19px]">
        <span className="font-semibold">{label}</span>
        {detail && <span className="ml-2 text-[13px] text-dim">{detail}</span>}
      </span>
      {action && (
        <button type="button" aria-label={action.aria} onClick={action.onClick}
          className={cx("press h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold", action.tone === "end" ? "text-coral active:bg-line" : action.tone === "soft" ? "bg-white text-sage-deep" : "bg-sage text-white active:bg-sage-deep")}>
          {action.label}
        </button>
      )}
    </div>
  );
}

/* ---------------- TV / computer picture ---------------- */

export function ScreenCanvas({ kind, film, playing, pcMode }: {
  kind: "tv" | "pc";
  film: number;
  playing: boolean;
  pcMode: PcMode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ kind, film, playing, pcMode });
  stateRef.current = { kind, film, playing, pcMode };
  const paused = useAnimationPaused();
  useEffect(() => {
    if (INSPECT_MODE || paused) {
      // Inspect mode: one static screen frame, no animation loop; still
      // redrawn when the channel or mode changes.
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        if (kind === "tv") drawTvScreen(ctx, canvas.width, canvas.height, 0, film, playing);
        else drawPcScreen(ctx, canvas.width, canvas.height, 0, pcMode);
      }
      return;
    }
    let raf = 0;
    let lastDraw = 0;
    const start = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      // ~15fps is plenty for the little TV/PC screens and keeps the
      // phone cool; nothing draws while the page is hidden.
      if (document.hidden || now - lastDraw < 66) return;
      lastDraw = now;
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const t = (performance.now() - start) / 1000;
      const st = stateRef.current;
      if (st.kind === "tv") drawTvScreen(ctx, canvas.width, canvas.height, t, st.film, st.playing);
      else drawPcScreen(ctx, canvas.width, canvas.height, t, st.pcMode);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, film, playing, pcMode, paused]);
  return <canvas ref={ref} width={640} height={380} className="block h-auto w-full rounded-[14px]" />;
}

/* ---------------- phone ---------------- */


export type PhoneApp = "wechat" | "calendar" | "recipes" | "notices" | "camera" | "album" | "music" | "xhs" | "map" | "weather" | "settings";
export const APP_LABEL: Record<PhoneApp, string> = {
  wechat: "微信", calendar: "日曆", recipes: "一周菜譜", notices: "通知", camera: "相機", album: "相冊", music: "音樂", xhs: "小紅書", map: "地圖", weather: "天氣", settings: "設置",
};
/** The first page of the phone. The weather stands over it, the settings are in its top corner. */
const HOME_APPS: readonly (readonly [PhoneApp, label: string, icon: AnyIcon, colour: string])[] = [
  ["wechat", "微信", "message", "#3fa866"], ["calendar", "日曆", "calendar", "#d8705a"], ["recipes", "菜譜", "recipe", "#d99a35"], ["notices", "通知", "notices", "#7d86c4"],
  ["camera", "相機", "camera", "#6b7480"], ["music", "音樂", "music", "#c9658b"], ["xhs", "小紅書", "post", "#d9534f"], ["map", "地圖", "pin", "#4f9aa8"],
];

/** A little made-up, the same all day long. */
const weatherOf = (day: number) => {
  const kinds = ["晴", "晴", "多雲", "小雨", "晴", "多雲", "晴"];
  return { now: 24 + (day % 6), kind: kinds[day % 7]!, kinds };
};

const CAMERA_SCENES: { kind: PhotoKind; label: string }[] = [
  { kind: "couple", label: "小團小鼠合照" },
  { kind: "libie", label: "libie 特寫" },
  { kind: "home", label: "我們的小家" },
  { kind: "garden", label: "陽台花園" },
  { kind: "beach", label: "海邊風景" },
  { kind: "food", label: "一桌好菜" },
];

const MAP_PLACES = [
  { id: "home", label: "小家", x: 50, y: 62, km: 0, min: 0 },
  { id: "market", label: "超市", x: 24, y: 40, km: 0.8, min: 10 },
  { id: "park", label: "公園", x: 72, y: 34, km: 1.2, min: 15 },
  { id: "clinic", label: "診所", x: 82, y: 66, km: 2.4, min: 8 },
  { id: "tcm", label: "中醫院", x: 64, y: 82, km: 2.9, min: 9 },
  { id: "clothing", label: "衣服店", x: 42, y: 30, km: 1.6, min: 7 },
  { id: "jewelry", label: "首飾店", x: 56, y: 44, km: 1.8, min: 8 },
  { id: "estate", label: "地產商", x: 34, y: 56, km: 2.1, min: 9 },
  { id: "hospital", label: "醫院", x: 46, y: 70, km: 2.6, min: 8 },
  { id: "it", label: "IT 公司", x: 18, y: 74, km: 3.1, min: 12 },
  { id: "beach", label: "海邊", x: 88, y: 14, km: 9.5, min: 22 },
] as const;

const XHS_ACCOUNT: Record<PhoneOwner, { id: string; avatar: string; bg: string }> = {
  tuan: { id: "xiaotuan_ade", avatar: "團", bg: "#5b7fa6" },
  shu: { id: "xiaoshu_ade", avatar: "鼠", bg: "#c9859b" },
};

export function PhonePage({ owner, app, onApp, slots, chat, onChat, back, onPhoneEvent, notices, onEarn }: {
  /** Whose phone it is: their WeChat, album and 小紅書 account. */
  owner: PhoneOwner;
  /** Null: the first page with all the apps. */
  app: PhoneApp | null;
  onApp: (app: PhoneApp) => void;
  /** Pages with the home's shared data: calendar, recipes, notices. */
  slots: Partial<Record<PhoneApp, ReactNode>>;
  chat: OpenChat | null;
  onChat: (chat: OpenChat | null) => void;
  /** Set to a step back inside the open app; it answers false when there is none. */
  back: RefObject<(() => boolean) | null>;
  onPhoneEvent?: PhoneEventHandler;
  /** Messages nobody has answered yet. */
  notices?: number;
  /** 小紅書廣告酬勞進錢包。 */
  onEarn?: (amount: number, label: string) => void;
}) {
  const social = useSocial();
  const unread = Object.values(social.accounts[owner].unread).reduce((a, b) => a + b, 0);
  const [scene, setScene] = useState(0);
  const [flash, setFlash] = useState(false);
  const [lastShot, setLastShot] = useState<Photo | null>(null);
  const [albumTick, setAlbumTick] = useState(0);
  const [viewPhoto, setViewPhoto] = useState<Photo | null>(null);
  const [song, setSong] = useState<string | null>(null);
  const musicRef = useRef<MusicHandle | null>(null);
  const [dest, setDest] = useState<(typeof MAP_PLACES)[number]>(MAP_PLACES[1]);
  const [navProgress, setNavProgress] = useState<number | null>(null);
  const [volume, setVolume] = useState(80);
  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => () => musicRef.current?.stop(), []);
  useEffect(() => {
    if (navProgress === null || navProgress >= 100) return;
    const t = window.setInterval(() => setNavProgress((v) => (v === null ? null : Math.min(100, v + 8))), 450);
    return () => window.clearInterval(t);
  }, [navProgress !== null]);
  const takePhoto = () => {
    unlockAudio();
    onPhoneEvent?.({ kind: "photo", name: "相機" });
    playShutter();
    setFlash(true);
    window.setTimeout(() => setFlash(false), 260);
    const shot = savePhoto(owner, CAMERA_SCENES[scene]!.kind, CAMERA_SCENES[scene]!.label);
    setLastShot(shot);
    setAlbumTick((n) => n + 1);
  };
  const toggleSong = (title: string) => {
    unlockAudio();
    musicRef.current?.stop();
    musicRef.current = null;
    if (song === title) { setSong(null); return; }
    musicRef.current = startMusic(title);
    setSong(title);
  };
  const [xhsTab, setXhsTab] = useState<"discover" | "following" | "messages" | "saved" | "mine">("discover");
  const [openFeed, setOpenFeed] = useState<FeedNote | null>(null);
  const [openFanPost, setOpenFanPost] = useState<string | null>(null);
  useEffect(() => {
    if (app === "xhs") { setXhsSocial(seedNotices(owner)); setMyNotes(loadXhs(owner)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, owner]);
  const [dmBlogger, setDmBlogger] = useState<string | null>(null);
  const [dmDraft, setDmDraft] = useState("");
  const [xhsSocial, setXhsSocial] = useState<XhsSocial>(() => seedNotices(owner));
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [myNotes, setMyNotes] = useState<XhsNote[]>(() => loadXhs(owner));
  const [xhsDraft, setXhsDraft] = useState<{ photo: Photo; title: string; caption: string } | null>(null);
  const [xhsComment, setXhsComment] = useState<Record<string, string>>({});
  const [xhsNotice, setXhsNotice] = useState("");
  const [adTick, setAdTick] = useState(0);
  void adTick;
  const startXhsPost = (photo: Photo) => {
    setXhsDraft({
      photo,
      title: photo.place ? `${photo.place}打卡成功` : photo.label,
      caption: photo.place
        ? `來${photo.place}打卡啦，${photo.label}。天氣好，心情也好，和 libie 一起慢慢過日子。`
        : `${photo.label}，記錄一下小家的日常。`,
    });
    onApp("xhs");
    setOpenFeed(null); setXhsTab("mine");
  };
  const publishXhs = () => {
    if (!xhsDraft) return;
    const partner = owner === "tuan" ? "小鼠" : "小團";
    const place = xhsDraft.photo.place ?? "我們的小家";
    const note: XhsNote = {
      id: `xhs-${owner}-${Date.now()}`,
      photoId: xhsDraft.photo.id,
      title: xhsDraft.title.trim() || xhsDraft.photo.label,
      caption: xhsDraft.caption.trim(),
      place,
      at: Date.now(),
      likes: scaledLikes(place, myNotes.reduce((sum, n) => sum + n.likes, 0)),
      liked: false,
      comments: [{ who: partner, text: "打卡成功，照片拍得真好看！" }],
    };
    const next = [note, ...myNotes];
    setMyNotes(next);
    saveXhs(owner, next);
    setXhsDraft(null);
    const total = next.reduce((sum, n) => sum + n.likes, 0);
    window.setTimeout(() => {
      updateXhsSocial((s) => ({
        ...s,
        notices: [
          { id: `n-tag-${Date.now()}`, kind: "tag" as const, who: "貓奴日記", text: `@${OWNER_NAME[owner]}的日常 新筆記太好看了，libie 出鏡了嗎？`, noteTitle: note.title, bloggerId: "catdiary", at: Date.now(), read: false },
          { id: `n-like-${Date.now() + 1}`, kind: "like" as const, who: "海邊日落收集者", text: `讚了你的筆記《${note.title}》`, noteTitle: note.title, at: Date.now(), read: false },
          { id: `n-comment-${Date.now() + 2}`, kind: "comment" as const, who: "穿搭小May", text: `評論了你的筆記《${note.title}》：打卡成功，照片拍得真好看！`, noteTitle: note.title, at: Date.now(), read: false },
          ...s.notices,
        ],
      }));
      try {
        window.dispatchEvent(new CustomEvent("xhs-notice", {
          detail: { owner, text: `小紅書消息：有人 @${OWNER_NAME[owner]}、點讚和評論了新筆記` },
        }));
      } catch { /* ignore */ }
    }, 3000);
    setXhsNotice(total > XHS_INFLUENCER_LIKES
      ? `已發到${OWNER_NAME[owner]}的小紅書：${note.title}。總點讚 ${total}，超過 ${XHS_INFLUENCER_LIKES}，${OWNER_NAME[owner]}成為網紅啦！`
      : `已發到${OWNER_NAME[owner]}的小紅書：${note.title}（${note.place}打卡），總點讚 ${total} / ${XHS_INFLUENCER_LIKES}`);
  };
  const updateMyNote = (id: string, fn: (n: XhsNote) => XhsNote) => {
    const next = myNotes.map((n) => (n.id === id ? fn(n) : n));
    setMyNotes(next);
    saveXhs(owner, next);
  };
  const myTotalLikes = myNotes.reduce((sum, n) => sum + n.likes, 0);
  const unreadNotices = xhsSocial.notices.filter((n) => !n.read).length;
  const updateXhsSocial = (fn: (s: XhsSocial) => XhsSocial) => {
    setXhsSocial((prev) => { const next = fn(prev); saveSocial(owner, next); return next; });
  };
  const toggleIn = (list: string[], id: string) => list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  const followButton = (bloggerId: string, small = false) => {
    const on = xhsSocial.following.includes(bloggerId);
    return (
      <button type="button" aria-label={`${on ? "取消關注" : "關注"}${bloggerById(bloggerId).name}`} aria-pressed={on}
        onClick={() => updateXhsSocial((s) => ({ ...s, following: toggleIn(s.following, bloggerId) }))}
        className={cx("min-h-11 shrink-0 rounded-full font-bold",
          small ? "flex-1 px-2 text-[13px]" : "px-3.5 text-[14px]",
          on ? "bg-tile text-dim" : "bg-[#ff2442] text-white")}>
        {on ? "已關注" : "關注"}
      </button>
    );
  };
  const feedLikeButton = (n: FeedNote, small = false) => {
    const on = xhsSocial.likedFeed.includes(n.id);
    return (
      <button type="button" aria-label={`點贊筆記：${n.title}`} aria-pressed={on}
        onClick={() => updateXhsSocial((s) => ({ ...s, likedFeed: toggleIn(s.likedFeed, n.id) }))}
        className={cx("flex min-h-11 items-center gap-1 font-semibold tabular-nums",
          small ? "px-1.5 text-[13px]" : "rounded-full bg-tile px-4 text-[14px]",
          on ? "text-[#ff2442]" : "text-dim")}>
        <Icon name="heart" size={16} filled={on} />{formatCount(n.likes + (on ? 1 : 0))}
      </button>
    );
  };
  const feedSaveButton = (n: FeedNote, small = false) => {
    const on = xhsSocial.savedFeed.includes(n.id);
    return (
      <button type="button" aria-label={`${on ? "取消收藏" : "收藏"}筆記：${n.title}`} aria-pressed={on}
        onClick={() => updateXhsSocial((s) => ({ ...s, savedFeed: toggleIn(s.savedFeed, n.id) }))}
        className={cx("flex min-h-11 items-center justify-center gap-1 rounded-full font-semibold",
          small ? "flex-1 px-2 text-[13px]" : "px-4 text-[14px]",
          on ? "bg-sage-soft text-sage-deep" : "bg-tile text-dim")}>
        <Icon name="star" size={16} filled={on} />{on ? "已收藏" : "收藏"}
      </button>
    );
  };
  const commentFeed = (n: FeedNote) => {
    const text = (xhsComment[n.id] ?? "").trim();
    if (!text) return;
    updateXhsSocial((s) => ({
      ...s,
      feedComments: { ...s.feedComments, [n.id]: [...(s.feedComments[n.id] ?? []), { who: OWNER_NAME[owner], text }] },
    }));
    setXhsComment({ ...xhsComment, [n.id]: "" });
    // the blogger replies, and it lands in messages
    window.setTimeout(() => {
      updateXhsSocial((s) => ({
        ...s,
        feedComments: { ...s.feedComments, [n.id]: [...(s.feedComments[n.id] ?? []), { who: bloggerById(n.bloggerId).name, text: "謝謝你的評論！" }] },
        notices: [{
          id: `n-reply-${Date.now()}`, kind: "comment" as const, who: bloggerById(n.bloggerId).name,
          text: `回覆了你在《${n.title}》的評論`, noteTitle: n.title, feedId: n.id, bloggerId: n.bloggerId,
          at: Date.now(), read: false,
        }, ...s.notices],
      }));
    }, 2500);
  };
  const sendDm = () => {
    const text = dmDraft.trim();
    if (!text || !dmBlogger) return;
    const blogger = bloggerById(dmBlogger);
    setDmDraft("");
    updateXhsSocial((s) => ({
      ...s,
      dms: { ...s.dms, [dmBlogger]: [...(s.dms[dmBlogger] ?? []), { from: "me" as const, text, at: Date.now() }] },
    }));
    window.setTimeout(() => {
      updateXhsSocial((s) => {
        const thread = s.dms[dmBlogger] ?? [];
        const reply = blogger.replies[thread.filter((m) => m.from === "them").length % blogger.replies.length]!;
        return {
          ...s,
          dms: { ...s.dms, [dmBlogger]: [...thread, { from: "them" as const, text: reply, at: Date.now() }] },
          notices: [{
            id: `n-dm-${Date.now()}`, kind: "dm" as const, who: blogger.name,
            text: `私信你：${reply}`, bloggerId: dmBlogger, at: Date.now(), read: false,
          }, ...s.notices],
        };
      });
    }, 2200);
  };
  const openNotice = (n: XhsNotice) => {
    updateXhsSocial((s) => ({ ...s, notices: s.notices.map((x) => x.id === n.id ? { ...x, read: true } : x) }));
    if (n.fanPostId) { setOpenFanPost(n.fanPostId); setOpenFeed(null); return; }
    if (n.kind === "dm" && n.bloggerId) { setDmBlogger(n.bloggerId); return; }
    const feed = n.feedId ? FEED_NOTES.find((f) => f.id === n.feedId) : undefined;
    if (feed) { setOpenFeed(feed); return; }
    setXhsTab("mine");
  };
  const feedList = xhsTab === "following"
    ? FEED_NOTES.filter((n) => xhsSocial.following.includes(n.bloggerId))
    : xhsTab === "saved"
      ? FEED_NOTES.filter((n) => xhsSocial.savedFeed.includes(n.id))
      : FEED_NOTES;
  back.current = () => {
    if (app === "xhs" && dmBlogger) setDmBlogger(null);
    else if (app === "xhs" && openFanPost) setOpenFanPost(null);
    else if (app === "xhs" && openFeed) setOpenFeed(null);
    else if (app === "album" && viewPhoto) setViewPhoto(null);
    else return false;
    return true;
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      {app === null && (() => {
        const today = weatherOf(new Date().getDate());
        return (
          <>
            <button type="button" aria-label={`天氣：${today.kind}，${today.now}度`} onClick={() => onApp("weather")}
              className="press mb-4 flex h-16 w-full items-center gap-3 rounded-[20px] bg-gradient-to-r from-[#7ea6c4] to-[#a9c6d6] px-4 text-left text-white">
              <Icon name={today.kind === "晴" ? "sun" : "globe"} size={28} />
              <span className="flex-1 text-[15px] font-semibold">阿德萊德 · {today.kind}</span>
              <span className="text-[26px] leading-none font-bold">{today.now}°</span>
            </button>
            <div role="group" aria-label="手機應用" className="grid grid-cols-4 gap-x-1 gap-y-3">
              {HOME_APPS.map(([id, label, icon, colour]) => (
                <Pick key={id} icon={icon} label={label} dot={colour} badge={id === "wechat" ? unread : id === "notices" ? notices : 0} onClick={() => onApp(id)} />
              ))}
            </div>
          </>
        );
      })()}
      {app !== null && slots[app]}
      {app === "wechat" && <WeChatPage owner={owner} open={chat} onChat={onChat} onPhoneEvent={onPhoneEvent} />}
      {app === "xhs" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* tabs: discover feed of other bloggers first, then following,
              messages (tag/comment/like/DM notices), saved, and mine */}
          <div role="tablist" aria-label="小紅書分頁" className="mb-3 grid grid-cols-5 gap-1.5">
            {([
              ["discover", "發現"], ["following", "關注"],
              ["messages", `消息${unreadNotices > 0 ? ` ${unreadNotices}` : ""}`],
              ["saved", "收藏"], ["mine", "我的"],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={xhsTab === id}
                aria-label={`小紅書${label}`}
                onClick={() => { setXhsTab(id); setOpenFeed(null); setDmBlogger(null); }}
                className={cx("min-h-11 rounded-full px-1 text-[14px] font-bold",
                  xhsTab === id ? "bg-[#ff2442] text-white" : "bg-tile text-dim")}>
                {label}
              </button>
            ))}
          </div>
          {xhsNotice && <p role="status" className="mb-3 rounded-[10px] bg-sage-soft px-3 py-2 text-[14px] text-sage-deep">{xhsNotice}</p>}

          {dmBlogger ? (
            /* ---- DM chat with a blogger ---- */
            <section aria-label={`私信${bloggerById(dmBlogger).name}`}>
              <div className="mb-2 flex items-center gap-2">
                <button type="button" aria-label="返回小紅書消息" onClick={() => setDmBlogger(null)}
                  className="min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">返回</button>
                <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white"
                  style={{ background: bloggerById(dmBlogger).bg }}>{bloggerById(dmBlogger).avatar}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{bloggerById(dmBlogger).name}</span>
                  <span className="block text-[12px] text-dim">{bloggerById(dmBlogger).bio} · 粉絲 {formatCount(bloggerById(dmBlogger).followers)}</span>
                </span>
                {followButton(dmBlogger)}
              </div>
              <div className="space-y-2 rounded-[14px] bg-tile p-3">
                {(xhsSocial.dms[dmBlogger] ?? []).length === 0 && (
                  <p className="text-[14px] text-dim">和{bloggerById(dmBlogger).name}打個招呼吧</p>
                )}
                {(xhsSocial.dms[dmBlogger] ?? []).map((m, i) => (
                  <p key={i} className={cx("max-w-[82%] rounded-2xl px-3 py-2 text-[14px] leading-relaxed",
                    m.from === "me" ? "ml-auto bg-[#ff2442] text-white" : "bg-white")}>
                    {m.text}
                  </p>
                ))}
              </div>
              <div className="mt-2 flex gap-1.5">
                <input aria-label={`私信${bloggerById(dmBlogger).name}`} value={dmDraft}
                  onChange={(e) => setDmDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") sendDm(); }}
                  placeholder="發私信…" className="field min-w-0 flex-1" />
                <button type="button" aria-label="發送私信" disabled={!dmDraft.trim()} onClick={sendDm}
                  className="shrink-0 rounded-[10px] bg-[#ff2442] px-4 text-[14px] font-bold text-white disabled:opacity-40">發送</button>
              </div>
            </section>
          ) : openFanPost && (xhsSocial.fanPosts ?? []).some((p) => p.id === openFanPost) ? (() => {
            const post = (xhsSocial.fanPosts ?? []).find((p) => p.id === openFanPost)!;
            const commentFan = () => {
              const text = (xhsComment[post.id] ?? "").trim();
              if (!text) return;
              updateXhsSocial((s) => ({ ...s, fanPosts: (s.fanPosts ?? []).map((p) => p.id === post.id
                ? { ...p, comments: [...p.comments, { who: OWNER_NAME[owner], text }] } : p) }));
              setXhsComment({ ...xhsComment, [post.id]: "" });
              window.setTimeout(() => {
                const reply = FAN_REPLIES[Math.floor(Math.random() * FAN_REPLIES.length)]!.replaceAll("{name}", OWNER_NAME[owner]);
                updateXhsSocial((s) => ({ ...s,
                  fanPosts: (s.fanPosts ?? []).map((p) => p.id === post.id
                    ? { ...p, comments: [...p.comments, { who: post.fanName, text: reply }] } : p),
                  notices: [{ id: `n-fan-reply-${Date.now()}`, kind: "comment" as const, who: post.fanName,
                    text: `回覆了你在《${post.title}》的評論：${reply}`, noteTitle: post.title,
                    fanPostId: post.id, at: Date.now(), read: false }, ...s.notices],
                }));
              }, 2200);
            };
            return (
            <article aria-label={`粉絲帖子：${post.title}`}>
              <button type="button" aria-label="返回小紅書消息" onClick={() => setOpenFanPost(null)}
                className="mb-2 min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">返回</button>
              <PhotoArt photo={{ id: post.id, kind: "couple", label: `和${OWNER_NAME[owner]}合照`, place: post.place, at: post.at }}
                className="block h-52 w-full rounded-[14px]" />
              <div className="mt-2 flex items-center gap-2">
                <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ff2442] font-bold text-white">粉</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{post.fanName}</span>
                  <span className="block text-[12px] text-dim">在{post.place}遇見{OWNER_NAME[owner]} · {photoTime(post.at)}</span>
                </span>
              </div>
              <h3 className="mt-2 text-[17px] font-bold">{post.title}</h3>
              <p className="text-[13px] font-semibold text-[#ff2442]">#偶遇{OWNER_NAME[owner]} · 📍 {post.place} · @{OWNER_NAME[owner]}的日常</p>
              <p className="mt-1 text-[14px] leading-relaxed">{post.caption}</p>
              <button type="button" aria-label={`點贊粉絲帖子：${post.title}`} aria-pressed={post.liked}
                onClick={() => updateXhsSocial((s) => ({ ...s, fanPosts: (s.fanPosts ?? []).map((p) => p.id === post.id
                  ? { ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) } : p) }))}
                className={cx("mt-2 flex min-h-11 items-center gap-1 rounded-full bg-tile px-4 text-[14px] font-semibold", post.liked ? "text-[#ff2442]" : "text-dim")}>
                <Icon name="heart" size={16} filled={post.liked} />{formatCount(post.likes)}
              </button>
              <ul className="mt-3 space-y-1.5 rounded-[10px] bg-tile px-3 py-2 text-[13px]">
                {post.comments.map((cm, i) => (
                  <li key={i}><span className="font-semibold">{cm.who}：</span>{cm.text}</li>
                ))}
              </ul>
              <div className="mt-2 flex gap-1.5">
                <input aria-label={`回覆粉絲帖子：${post.title}`} value={xhsComment[post.id] ?? ""}
                  onChange={(e) => setXhsComment({ ...xhsComment, [post.id]: e.target.value })}
                  placeholder={`回覆${post.fanName}…`} className="field min-w-0 flex-1" />
                <button type="button" aria-label="發送回覆" disabled={!(xhsComment[post.id] ?? "").trim()}
                  onClick={commentFan}
                  className="shrink-0 rounded-[10px] bg-[#ff2442] px-4 text-[14px] font-bold text-white disabled:opacity-40">回覆</button>
              </div>
            </article>
            );
          })() : openFeed ? (
            /* ---- one blogger note, opened ---- */
            <article aria-label={`筆記：${openFeed.title}`}>
              <button type="button" aria-label="返回小紅書發現" onClick={() => setOpenFeed(null)}
                className="mb-2 min-h-11 rounded-full bg-tile px-3.5 text-[14px] font-semibold">返回</button>
              <PhotoArt photo={{ id: openFeed.id, kind: openFeed.kind, label: openFeed.title, place: openFeed.place, at: 0 }}
                className="block h-52 w-full rounded-[14px]" />
              <div className="mt-2 flex items-center gap-2">
                <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full font-bold text-white"
                  style={{ background: bloggerById(openFeed.bloggerId).bg }}>{bloggerById(openFeed.bloggerId).avatar}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{bloggerById(openFeed.bloggerId).name}</span>
                  <span className="block text-[12px] text-dim">{bloggerById(openFeed.bloggerId).bio} · 粉絲 {formatCount(bloggerById(openFeed.bloggerId).followers)}</span>
                </span>
                {followButton(openFeed.bloggerId)}
                <button type="button" aria-label={`私信${bloggerById(openFeed.bloggerId).name}`}
                  onClick={() => setDmBlogger(openFeed.bloggerId)}
                  className="min-h-11 shrink-0 rounded-full bg-tile px-3.5 text-[14px] font-semibold">私信</button>
              </div>
              <h3 className="mt-2 text-[17px] font-bold">{openFeed.title}</h3>
              <p className="text-[13px] font-semibold text-[#ff2442]">#{openFeed.topic} · 📍 {openFeed.place}</p>
              <p className="mt-1 text-[14px] leading-relaxed">{openFeed.caption}</p>
              <div className="mt-2 flex gap-2">
                {feedLikeButton(openFeed)}
                {feedSaveButton(openFeed)}
              </div>
              <ul className="mt-3 space-y-1.5 rounded-[10px] bg-tile px-3 py-2 text-[13px]">
                {[...openFeed.comments, ...(xhsSocial.feedComments[openFeed.id] ?? [])].map((cm, i) => (
                  <li key={i}><span className="font-semibold">{cm.who}：</span>{cm.text}</li>
                ))}
              </ul>
              <div className="mt-2 flex gap-1.5">
                <input aria-label={`評論筆記：${openFeed.title}`} value={xhsComment[openFeed.id] ?? ""}
                  onChange={(e) => setXhsComment({ ...xhsComment, [openFeed.id]: e.target.value })}
                  placeholder="寫評論…" className="field min-w-0 flex-1" />
                <button type="button" aria-label="發送評論" disabled={!(xhsComment[openFeed.id] ?? "").trim()}
                  onClick={() => commentFeed(openFeed)}
                  className="shrink-0 rounded-[10px] bg-[#ff2442] px-4 text-[14px] font-bold text-white disabled:opacity-40">評論</button>
              </div>
            </article>
          ) : xhsTab === "messages" ? (
            /* ---- notices: tag / comment / like / DM / follow ---- */
            <section aria-label="小紅書消息通知">
              <h3 className="mb-2 text-[15px] font-bold">消息{xhsSocial.notices.some((n) => !n.read) ? "（有未讀）" : ""}</h3>
              <div className="space-y-2">
                {xhsSocial.notices.map((n) => (
                  <button key={n.id} type="button"
                    aria-label={`${n.who}${n.kind === "tag" ? " tag 了你" : n.kind === "dm" ? "私信你" : n.kind === "comment" ? "評論了你" : n.kind === "like" ? "讚了你" : "關注了你"}：${n.text}`}
                    onClick={() => openNotice(n)}
                    className={cx("block w-full rounded-[14px] px-3 py-2.5 text-left", n.read ? "bg-tile" : "bg-[#fdeef0]")}>
                    <span className="flex items-center gap-1.5 text-[14px] font-bold">
                      <span className="rounded-full bg-[#ff2442] px-2 py-0.5 text-[12px] text-white">
                        {{ tag: "@ tag", comment: "評論", like: "點讚", dm: "私信", follow: "關注" }[n.kind]}
                      </span>
                      {n.who}
                      {!n.read && <span className="text-[12px] text-[#ff2442]">未讀</span>}
                    </span>
                    <span className="mt-0.5 block text-[14px] leading-relaxed">{n.text}</span>
                    {n.noteTitle && <span className="block text-[13px] text-dim">筆記：{n.noteTitle}（點開查看回覆）</span>}
                  </button>
                ))}
                {xhsSocial.notices.length === 0 && <p className="text-[14px] text-dim">還沒有消息</p>}
              </div>
              <h3 className="mt-4 mb-2 text-[15px] font-bold">私信</h3>
              <div className="space-y-2">
                {BLOGGERS.filter((b) => (xhsSocial.dms[b.id] ?? []).length > 0).map((b) => (
                  <button key={b.id} type="button" aria-label={`打開私信：${b.name}`} onClick={() => setDmBlogger(b.id)}
                    className="flex w-full items-center gap-2.5 rounded-[14px] bg-tile px-3 py-2.5 text-left">
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: b.bg }}>{b.avatar}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold">{b.name}</span>
                      <span className="block truncate text-[13px] text-dim">{xhsSocial.dms[b.id]!.at(-1)?.text}</span>
                    </span>
                  </button>
                ))}
                {BLOGGERS.every((b) => (xhsSocial.dms[b.id] ?? []).length === 0) && (
                  <p className="text-[14px] text-dim">還沒有私信，去發現頁找博主聊聊</p>
                )}
              </div>
            </section>
          ) : xhsTab === "mine" ? (
            /* ---- my account and my notes ---- */
            <>
              <section aria-label={`${OWNER_NAME[owner]}的小紅書帳號`} className="mb-3 flex items-center gap-3 rounded-[14px] bg-tile px-3 py-2.5">
                <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: XHS_ACCOUNT[owner].bg }}>{XHS_ACCOUNT[owner].avatar}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[16px] font-bold">
                    {OWNER_NAME[owner]}的日常
                    {myTotalLikes > XHS_INFLUENCER_LIKES && (
                      <span className="rounded-full bg-[#ff2442] px-2 py-0.5 text-[12px] font-bold text-white">網紅認證</span>
                    )}
                  </span>
                  <span className="block text-[13px] text-dim">
                    小紅書號：{XHS_ACCOUNT[owner].id} · {myNotes.length} 篇筆記 · 粉絲 {formatCount(followerCount(owner))} · 總點讚 {myTotalLikes}
                    {myTotalLikes <= XHS_INFLUENCER_LIKES
                      ? `（超過 ${XHS_INFLUENCER_LIKES} 成為網紅）`
                      : myTotalLikes <= XHS_AD_LIKES
                        ? `（超過 ${XHS_AD_LIKES} 有品牌私信接廣告賺錢）`
                        : "（品牌私信中，可接廣告賺錢）"}
                  </span>
                </span>
                <button type="button" aria-label="從相冊選照片發小紅書" onClick={() => onApp("album")}
                  className="shrink-0 rounded-[10px] bg-[#ff2442] px-3.5 text-[14px] font-bold text-white">發筆記</button>
              </section>
              {myTotalLikes > XHS_AD_LIKES && (() => {
                const offer = currentOffer(owner);
                return (
                  <section aria-label="品牌私信廣告邀請" className="mb-3 rounded-[14px] bg-white p-3 shadow-sm">
                    <p className="text-[13px] font-bold text-[#ff2442]">品牌私信 · 總點讚超過 {XHS_AD_LIKES}</p>
                    <p className="mt-1 text-[16px] font-bold">{offer.brand}邀請你發廣告</p>
                    <p className="text-[14px] leading-relaxed">{offer.line}</p>
                    <p className="mt-1 text-[14px] text-dim">產品：{offer.product} · 酬勞 <span className="font-bold text-ink">${offer.pay}</span>，進小團小鼠錢包</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" aria-label={`接單發廣告：${offer.brand}，酬勞 ${offer.pay} 元`}
                        onClick={() => {
                          const ad: XhsNote = {
                            id: `xhs-ad-${owner}-${Date.now()}`,
                            photoId: myNotes[0]?.photoId ?? "libie-1",
                            title: `【廣告】${offer.product}，真的好用`,
                            caption: `${offer.brand}邀請分享：${offer.product}。${offer.line}（廣告合作，酬勞 $${offer.pay}）`,
                            place: "品牌合作",
                            at: Date.now(),
                            likes: scaledLikes("海邊", myTotalLikes),
                            liked: false,
                            comments: [{ who: owner === "tuan" ? "小鼠" : "小團", text: "接廣告啦，賺錢進錢包！" }],
                          };
                          const next = [ad, ...myNotes];
                          setMyNotes(next);
                          saveXhs(owner, next);
                          recordAd(owner);
                          setAdTick((n) => n + 1);
                          onEarn?.(offer.pay, `${offer.brand}廣告酬勞`);
                          setXhsNotice(`廣告筆記已發布，${offer.brand}酬勞 $${offer.pay} 已進小團小鼠錢包`);
                        }}
                        className="flex-1 rounded-[10px] bg-[#ff2442] px-3.5 text-[15px] font-bold text-white">接單發廣告，賺 ${offer.pay}</button>
                      <button type="button" aria-label="婉拒這個廣告邀請"
                        onClick={() => { recordAd(owner); setAdTick((n) => n + 1); setXhsNotice("已婉拒，看看下一家品牌私信"); }}
                        className="rounded-[10px] bg-tile px-3.5 text-[14px] font-semibold">婉拒</button>
                    </div>
                  </section>
                );
              })()}
              {xhsDraft && (
                <section aria-label="發小紅書筆記" className="mb-3 rounded-[14px] bg-white p-3 shadow-sm">
                  <PhotoArt photo={xhsDraft.photo} className="block h-44 w-full rounded-[12px]" />
                  <p className="mt-2 text-[13px] font-semibold text-[#ff2442]">📍 {xhsDraft.photo.place ?? "我們的小家"}打卡{photoTime(xhsDraft.photo.at) ? ` · ${photoTime(xhsDraft.photo.at)}` : ""}</p>
                  <input aria-label="小紅書筆記標題" value={xhsDraft.title}
                    onChange={(e) => setXhsDraft({ ...xhsDraft, title: e.target.value })}
                    className="field mt-2 w-full" placeholder="標題" />
                  <textarea aria-label="小紅書筆記文案" value={xhsDraft.caption} rows={3}
                    onChange={(e) => setXhsDraft({ ...xhsDraft, caption: e.target.value })}
                    className="field mt-2 w-full py-2" placeholder="文案" />
                  <div className="mt-2 flex gap-2">
                    <button type="button" aria-label="發布小紅書筆記" onClick={publishXhs}
                      className="flex-1 rounded-[10px] bg-[#ff2442] px-3.5 text-[15px] font-bold text-white">一鍵發布打卡</button>
                    <button type="button" aria-label="取消發小紅書" onClick={() => setXhsDraft(null)}
                      className="rounded-[10px] bg-tile px-3.5 text-[14px] font-semibold">取消</button>
                  </div>
                </section>
              )}
              <h3 className="mb-2 text-[15px] font-bold">我的筆記</h3>
              {myNotes.length === 0 && <p className="text-[14px] text-dim">還沒有筆記，去相冊選照片發一篇吧</p>}
              <div className="space-y-3">
                {myNotes.map((n) => (
                  <article key={n.id} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                    <PhotoArt photo={photoById(n.photoId)} className="block h-44 w-full" />
                    <div className="px-3 py-2.5">
                      <p className="text-[16px] font-bold">{n.title}</p>
                      <p className="text-[13px] font-semibold text-[#ff2442]">📍 {n.place}打卡 · {photoTime(n.at)}</p>
                      <p className="mt-1 text-[14px] leading-relaxed">{n.caption}</p>
                      <button type="button" aria-label={`點贊我的筆記：${n.title}`} aria-pressed={n.liked}
                        onClick={() => updateMyNote(n.id, (x) => ({ ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) }))}
                        className={cx("mt-1 flex items-center gap-1 px-2 text-[14px] font-semibold", n.liked ? "text-[#ff2442]" : "text-dim")}>
                        <Icon name="heart" size={16} filled={n.liked} />{n.likes || "點贊"}
                      </button>
                      {n.comments.length > 0 && (
                        <ul className="mt-1 space-y-1 rounded-[8px] bg-tile px-2.5 py-1.5 text-[13px]">
                          {n.comments.map((cm, i) => (
                            <li key={i}><span className="font-semibold">{cm.who}：</span>{cm.text}</li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-2 flex gap-1.5">
                        <input aria-label={`評論我的筆記：${n.title}`} value={xhsComment[n.id] ?? ""}
                          onChange={(e) => setXhsComment({ ...xhsComment, [n.id]: e.target.value })}
                          placeholder="寫評論…" className="min-h-[40px] min-w-0 flex-1 rounded-[9px] border border-line bg-white px-2.5 text-[14px] outline-none" />
                        <button type="button" aria-label="發送小紅書評論" disabled={!(xhsComment[n.id] ?? "").trim()}
                          onClick={() => { updateMyNote(n.id, (x) => ({ ...x, comments: [...x.comments, { who: OWNER_NAME[owner], text: xhsComment[n.id]!.trim() }] })); setXhsComment({ ...xhsComment, [n.id]: "" }); }}
                          className="shrink-0 rounded-[9px] bg-tile px-3 text-[14px] font-semibold disabled:opacity-40">評論</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : (
            /* ---- discover / following / saved: other bloggers' notes ---- */
            <>
              <h3 className="mb-2 text-[15px] font-bold">
                {xhsTab === "discover" ? "發現 · 推薦流" : xhsTab === "following" ? "關注的博主" : "我的收藏"}
              </h3>
              {xhsTab === "following" && xhsSocial.following.length === 0 && (
                <p className="mb-2 text-[14px] text-dim">還沒有關注博主，去發現頁點關注吧</p>
              )}
              {xhsTab === "saved" && xhsSocial.savedFeed.length === 0 && (
                <p className="mb-2 text-[14px] text-dim">還沒有收藏筆記，看到喜歡的點收藏</p>
              )}
              <div className="grid grid-cols-2 items-start gap-2">
                {xhsTab === "discover" && (xhsSocial.fanPosts ?? []).slice(0, 4).map((post: FanPost) => (
                  <article key={post.id} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                    <button type="button" aria-label={`打開粉絲帖子：${post.title}`} onClick={() => setOpenFanPost(post.id)} className="block w-full text-left">
                      <PhotoArt photo={{ id: post.id, kind: "couple", label: `和${OWNER_NAME[owner]}合照`, place: post.place, at: post.at }}
                        className="block h-32 w-full" />
                      <span className="block px-2.5 pt-2 text-[14px] leading-snug font-semibold">{post.title}</span>
                      <span className="block px-2.5 text-[12px] font-semibold text-[#ff2442]">@{OWNER_NAME[owner]}的日常 · 📍{post.place}</span>
                    </button>
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                      <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ff2442] text-[12px] font-bold text-white">粉</span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{post.fanName}</span>
                      <span className="text-[13px] text-dim">♥ {formatCount(post.likes)}</span>
                    </div>
                  </article>
                ))}
                {feedList.map((n, i) => (
                  <div key={n.id} className="contents">
                    {xhsTab === "discover" && i === 4 && myTotalLikes > XHS_INFLUENCER_LIKES && myNotes.length > 0 && (() => {
                      const hot = [...myNotes].sort((a, b) => b.likes - a.likes)[0]!;
                      return (
                        <article key="own-hot" aria-label={`熱門推薦：${hot.title}`} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                          <PhotoArt photo={photoById(hot.photoId)} className="block h-28 w-full" />
                          <div className="px-2.5 py-2">
                            <p className="text-[12px] font-bold text-[#ff2442]">熱門推薦 · 刷到自己</p>
                            <p className="text-[14px] leading-snug font-semibold">{hot.title}</p>
                            <p className="text-[12px] text-dim">{OWNER_NAME[owner]}的日常 · ♥ {hot.likes}</p>
                          </div>
                        </article>
                      );
                    })()}
                    <article key={n.id} className="overflow-hidden rounded-[14px] bg-white shadow-sm">
                      <button type="button" aria-label={`打開筆記：${n.title}`} onClick={() => setOpenFeed(n)} className="block w-full text-left">
                        <PhotoArt photo={{ id: n.id, kind: n.kind, label: n.title, place: n.place, at: 0 }}
                          className={cx("block w-full", i % 3 === 0 ? "h-36" : "h-28")} />
                        <span className="block px-2.5 pt-2 text-[14px] leading-snug font-semibold">{n.title}</span>
                        <span className="block px-2.5 text-[12px] font-semibold text-[#ff2442]">#{n.topic} · 📍{n.place}</span>
                      </button>
                      <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                          style={{ background: bloggerById(n.bloggerId).bg }}>{bloggerById(n.bloggerId).avatar}</span>
                        <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{bloggerById(n.bloggerId).name}</span>
                        {feedLikeButton(n, true)}
                      </div>
                      <div className="flex gap-1.5 px-2.5 pb-2.5">
                        {followButton(n.bloggerId, true)}
                        {feedSaveButton(n, true)}
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {app === "camera" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="relative overflow-hidden rounded-[18px] bg-black">
            <PhotoArt photo={{ id: "viewfinder", kind: CAMERA_SCENES[scene]!.kind, label: CAMERA_SCENES[scene]!.label, at: 0 }} className="block h-64 w-full" />
            <span aria-hidden="true" className="absolute inset-4 rounded-[10px] border-2 border-white/50" />
            <span className="absolute top-3 left-3 rounded-full bg-black/45 px-2.5 py-1 text-[13px] font-semibold text-white">取景中 · {CAMERA_SCENES[scene]!.label}</span>
            {flash && <span aria-hidden="true" className="absolute inset-0 bg-white" />}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="選拍照場景">
            {CAMERA_SCENES.map((item, i) => (
              <button key={item.kind} type="button" aria-pressed={scene === i} onClick={() => setScene(i)}
                className={cx("rounded-full px-3 text-[14px] font-semibold", scene === i ? "bg-sage text-white" : "bg-tile text-dim")}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-center gap-5">
            <button type="button" aria-label="打開相冊" onClick={() => onApp("album")}
              className="h-14 w-14 overflow-hidden rounded-[14px] border-2 border-line">
              <PhotoArt photo={lastShot ?? photoById("libie-1")} className="block h-full w-full" />
            </button>
            <button type="button" aria-label="拍照" onClick={takePhoto}
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-ink/70 bg-white">
              <span aria-hidden="true" className="h-14 w-14 rounded-full bg-ink/80" />
            </button>
            <span className="w-14 text-center text-[13px] text-dim">舉起手機<br />茄子！</span>
          </div>
          {lastShot && (
            <div className="mt-3 rounded-[14px] bg-sage-soft px-3 py-2" role="status">
              <p className="text-[14px] font-semibold text-sage-deep">拍好了，已存入{OWNER_NAME[owner]}相冊：{lastShot.label}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="rounded-[10px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white"
                  onClick={() => { postMoment(owner, `剛拍的：${lastShot.label}`, lastShot.id); setLastShot(null); }}>
                  發朋友圈
                </button>
                <button type="button" aria-label={`發小紅書打卡：${lastShot.label}`} className="rounded-[10px] bg-[#ff2442] px-3.5 text-[14px] font-bold text-white"
                  onClick={() => { const photo = lastShot; setLastShot(null); startXhsPost(photo); }}>
                  發小紅書
                </button>
                <button type="button" className="rounded-[10px] bg-white px-3.5 text-[14px] font-semibold" onClick={() => onApp("album")}>
                  看相冊
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {app === "album" && (
        <div className="min-h-0 flex-1 overflow-y-auto" key={albumTick}>
          {viewPhoto ? (
            <div>
              <PhotoArt photo={viewPhoto} className="block h-64 w-full rounded-[18px]" />
              <p className="mt-2 text-[16px] font-bold">{viewPhoto.label}</p>
              {(viewPhoto.place || viewPhoto.at > 0) && (
                <p className="text-[13px] text-dim">{viewPhoto.place ? `${viewPhoto.place}打卡 · ` : ""}{photoTime(viewPhoto.at)}</p>
              )}
              <div className="mt-2 flex gap-2">
                <button type="button" className="rounded-[10px] bg-[#07c160] px-3.5 text-[14px] font-semibold text-white"
                  onClick={() => { postMoment(owner, viewPhoto.label, viewPhoto.id); setViewPhoto(null); }}>
                  發朋友圈
                </button>
                <button type="button" aria-label={`發小紅書打卡：${viewPhoto.label}`} className="rounded-[10px] bg-[#ff2442] px-3.5 text-[14px] font-bold text-white"
                  onClick={() => { const photo = viewPhoto; setViewPhoto(null); startXhsPost(photo); }}>
                  發小紅書
                </button>
                <button type="button" className="rounded-[10px] bg-tile px-3.5 text-[14px] font-semibold" onClick={() => setViewPhoto(null)}>
                  返回相冊
                </button>
                <button type="button" aria-label={`刪除照片：${viewPhoto.label}`}
                  className="rounded-[10px] bg-[#fdeef0] px-3.5 text-[14px] font-semibold text-[#a03a4a]"
                  onClick={() => setConfirmDelete(viewPhoto.id)}>
                  刪除照片
                </button>
              </div>
              {confirmDelete === viewPhoto.id && (
                <div role="alertdialog" aria-label="確認刪除照片" className="mt-2 flex items-center gap-2 rounded-[12px] bg-[#fdeef0] px-3 py-2">
                  <p className="flex-1 text-[14px] font-semibold text-[#a03a4a]">
                    確定刪除這張照片嗎？只刪{OWNER_NAME[owner]}相冊裡的，刪了就沒有了。
                  </p>
                  <button type="button" aria-label="確認刪除這張照片"
                    className="min-h-11 shrink-0 rounded-[10px] bg-[#a03a4a] px-3.5 text-[14px] font-bold text-white"
                    onClick={() => { deletePhoto(owner, viewPhoto.id); setConfirmDelete(null); setViewPhoto(null); setAlbumTick((n) => n + 1); }}>
                    確認刪除
                  </button>
                  <button type="button" aria-label="取消刪除照片"
                    className="min-h-11 shrink-0 rounded-[10px] bg-white px-3.5 text-[14px] font-semibold"
                    onClick={() => setConfirmDelete(null)}>
                    取消
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <p className="mb-2 text-[14px] text-dim">{OWNER_NAME[owner]}的相冊 · {allPhotos(owner).length} 張照片，最新在最前面</p>
              <div className="grid grid-cols-3 gap-1.5">
                {allPhotos(owner).map((photo) => (
                  <button key={photo.id} type="button" aria-label={`查看照片：${photo.label}${photo.place ? `，${photo.place}` : ""}${photo.at ? `，${photoTime(photo.at)}` : ""}`} onClick={() => setViewPhoto(photo)}
                    className="overflow-hidden rounded-[10px] text-left">
                    <PhotoArt photo={photo} className="block h-24 w-full" />
                    {(photo.place || photo.at > 0) && (
                      <span className="block bg-white px-1.5 py-1 text-[11px] leading-tight text-dim">
                        {photo.place ? `${photo.place} · ` : ""}{photoTime(photo.at)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {app === "music" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <p className="mb-2 text-[14px] text-dim" role="status">{song ? `正在播放：${song}` : "點一首歌，音樂就會響起來"}</p>
          <ul className="space-y-2">
            {SONG_TITLES.map((title) => (
              <li key={title}>
                <button type="button" aria-label={`${song === title ? "暫停" : "播放"}音樂：${title}`} aria-pressed={song === title}
                  onClick={() => toggleSong(title)}
                  className={cx("flex w-full items-center gap-3 rounded-[18px] px-3 py-3 text-left", song === title ? "bg-sage-soft" : "bg-tile")}>
                  <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-white">
                    <Icon name={song === title ? "pause" : "play"} size={20} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-[16px] font-semibold">{title}</span>
                    <span className="block text-[13px] text-dim">小家音樂盒</span>
                  </span>
                  {song === title && (
                    <span aria-hidden="true" className="flex items-end gap-1">
                      {[10, 18, 13, 20].map((hgt, i) => (
                        <span key={i} className="talk-wave w-[4px] rounded bg-sage" style={{ height: hgt, animationDelay: `${i * 0.12}s` }} />
                      ))}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {app === "map" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <svg viewBox="0 0 100 84" role="img" aria-label={`地圖：從小家到${dest.label}`} className="block h-56 w-full rounded-[18px] bg-[#e6f0dc]">
            <path d="M0 30 Q30 22 55 32 T100 26" stroke="#bcd7ea" strokeWidth="7" fill="none" />
            <path d="M8 84 Q30 55 50 62 T92 10" stroke="#ffffff" strokeWidth="4" fill="none" />
            <path d="M0 62 H100 M50 0 V84" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.7" />
            <line x1="50" y1="62" x2={dest.x} y2={dest.y} stroke="#61805a" strokeWidth="2.4" strokeDasharray="4 3" />
            {MAP_PLACES.map((place) => (
              <g key={place.id}>
                <circle cx={place.x} cy={place.y} r={place.id === "home" || place.id === dest.id ? 4.4 : 3.2}
                  fill={place.id === "home" ? "#c96f35" : place.id === dest.id ? "#61805a" : "#8aa780"} stroke="#fff" strokeWidth="1.4" />
                <text x={place.x} y={place.y - 6} textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#433b31">{place.label}</text>
              </g>
            ))}
          </svg>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="選擇目的地">
            {MAP_PLACES.filter((place) => place.id !== "home").map((place) => (
              <button key={place.id} type="button" aria-pressed={dest.id === place.id}
                onClick={() => { setDest(place); setNavProgress(null); }}
                className={cx("rounded-full px-3 text-[14px] font-semibold", dest.id === place.id ? "bg-sage text-white" : "bg-tile text-dim")}>
                {place.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[15px]" role="status">
            {navProgress === null
              ? `小家 → ${dest.label}：${dest.km} 公里，約 ${dest.min} 分鐘`
              : navProgress >= 100
                ? `到達${dest.label}啦！`
                : `導航中：前往${dest.label}，已走 ${navProgress}%`}
          </p>
          {navProgress !== null && (
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-tile" aria-hidden="true">
              <div className="h-full rounded-full bg-sage transition-all" style={{ width: `${navProgress}%` }} />
            </div>
          )}
          <button type="button" className="mt-3 w-full rounded-full bg-sage py-3 text-[16px] font-bold text-white"
            onClick={() => setNavProgress(0)}>
            開始導航去{dest.label}
          </button>
        </div>
      )}
      {app === "weather" && (() => {
        const today = new Date();
        const days = ["今天", "明天", "後天", ...[3, 4, 5, 6].map((n) => `週${"日一二三四五六"[(today.getDay() + n) % 7]}`)];
        const seed = today.getDate();
        const { kinds } = weatherOf(seed);
        return (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="rounded-[18px] bg-gradient-to-br from-[#8fb2cc] to-[#5b7fa6] px-4 py-5 text-white">
              <p className="text-[15px]">阿德萊德</p>
              <p className="text-[52px] leading-none font-bold">{24 + (seed % 6)}°</p>
              <p className="mt-1 text-[15px]">{kinds[seed % 7]} · 最高 {27 + (seed % 5)}° 最低 {16 + (seed % 4)}° · 適合帶 libie 曬太陽</p>
            </div>
            <ul className="mt-2 divide-y divide-line rounded-[18px] bg-tile px-3">
              {days.map((label, i) => (
                <li key={label} className="flex items-center gap-3 py-2.5 text-[15px]">
                  <span className="w-14 font-semibold">{label}</span>
                  <span className="flex-1 text-dim">{kinds[(seed + i) % 7]}</span>
                  <span className="tabular-nums">{15 + ((seed + i) % 5)}° / {25 + ((seed + i * 2) % 6)}°</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })()}
      {app === "settings" && (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
          <section className="rounded-[18px] bg-tile px-3 py-3" aria-label="聲音設置">
            <div className="flex items-center gap-3">
              <span className="flex-1 text-[15px] font-semibold">小家聲音</span>
              <button type="button" aria-pressed={soundOn} aria-label="小家聲音開關"
                onClick={() => { const next = !soundOn; setSoundOn(next); setMasterVolume(next ? volume / 100 : 0); }}
                className={cx("rounded-full px-4 text-[14px] font-bold text-white", soundOn ? "bg-sage" : "bg-dim")}>
                {soundOn ? "開" : "關"}
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <label htmlFor="phone-volume" className="text-[14px]">音量</label>
              <input id="phone-volume" type="range" min={0} max={100} step={5} value={volume} aria-label="手機音量"
                className="tv-volume min-w-0 flex-1"
                onChange={(e) => { const v = Number(e.target.value); setVolume(v); if (soundOn) setMasterVolume(v / 100); }} />
              <span className="w-10 text-right text-[13px] tabular-nums text-dim">{volume}%</span>
            </div>
          </section>
          <section className="divide-y divide-line rounded-[18px] bg-tile px-3" aria-label="關於小家">
            <p className="flex py-3 text-[15px]">小家版本<span className="ml-auto text-dim">{HOME_VERSION} · {HOME_UPDATED}</span></p>
            <p className="flex py-3 text-[15px]">住戶<span className="ml-auto text-dim">小團 · 小鼠 · libie</span></p>
            <p className="flex py-3 text-[15px]">時區<span className="ml-auto text-dim">阿德萊德</span></p>
            <p className="flex py-3 text-[15px]">相冊照片<span className="ml-auto text-dim">{allPhotos(owner).length} 張</span></p>
          </section>
        </div>
      )}
    </div>
  );
}
