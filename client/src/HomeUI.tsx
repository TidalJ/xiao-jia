import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { iconPath, type AnyIcon } from "./buttonIcons";
import { INSPECT_MODE, drawPcScreen, drawTvScreen, type PcMode } from "./House3D";
import { WeChatPage, type OpenChat, type PhoneEventHandler } from "./WeChat";
import { PhotoArt, allPhotos, photoById, savePhoto, type Photo, type PhotoKind } from "./photos";
import { postMoment, useSocial } from "./social";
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
            className="glass press pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full aria-pressed:bg-sage! aria-pressed:text-white">
            <Icon name="rooms" />
          </button>
        )}
      </div>
    </div>
  );
}

/* The home belongs to 小鼠 and 小团 only, through 小团's
   collaborator entry — no public share link. The two of them can check
   at a glance that they opened the same version (small, under the clock;
   with the date in the phone's settings); bump it on every publish. */
export const HOME_VERSION = "v39";
export const HOME_UPDATED = "2026-12-29 03:10 更新";

export function VersionBadge() {
  return (
    <p aria-label={`小家版本 ${HOME_VERSION}，${HOME_UPDATED}`}
      className="home-version pointer-events-none absolute z-10 text-[12px] leading-none font-semibold text-ink/55">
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

export function BottomBar({ now, items }: {
  now: NowDoing | null;
  items: readonly { icon: AnyIcon; label: string; phone?: boolean; onClick: () => void }[];
}) {
  const social = useSocial();
  const unread = Object.values(social.unread).reduce((a, b) => a + b, 0);
  return (
    <div className="home-bottom pointer-events-none absolute inset-x-0 z-20 px-3 [&_button]:pointer-events-auto">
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
        el.style.visibility = "hidden";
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
      el.style.visibility = "visible";
      el.style.transform = `translate3d(${(x - w / 2).toFixed(1)}px,${y.toFixed(1)}px,0)`;
      const t = tailRef.current;
      if (t) {
        t.style.left = `${Math.min(w - 26, Math.max(26, p.x - x + w / 2)).toFixed(1)}px`;
        t.style.display = under ? (y <= below ? "block" : "none") : y === over && over + h > p.y - gap - 60 ? "block" : "none";
        t.style.top = under ? "-5px" : `${h - 6}px`;
      }
    };
    const loop = () => { raf = requestAnimationFrame(loop); place(); };
    place();
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gap, top, bottom]);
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
  useEffect(() => {
    if (INSPECT_MODE) {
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
  }, [kind, film, playing, pcMode]);
  return <canvas ref={ref} width={640} height={380} className="block h-auto w-full rounded-[14px]" />;
}

/* ---------------- phone ---------------- */

const NOTES = [
  { id: 1, title: "阿德萊德週末去哪玩？海邊日落絕了", author: "小鼠的日常", likes: 1288, hue: "linear-gradient(150deg,#f7b733,#e07a3f)", tall: true, body: "傍晚去海邊散步，天空從金色變成粉色，隨手拍都是大片。記得帶外套，海風有點涼。" },
  { id: 2, title: "小戶型廚房收納，島台這樣用最順手", author: "家居研究所", likes: 964, hue: "linear-gradient(150deg,#a8c3a0,#5c9463)", tall: false, body: "島台一邊備菜一邊當餐桌，餐椅放兩側，走動不打架。常用調料放手邊，檯面立刻清爽。" },
  { id: 3, title: "橘貓的十個睡姿，第九個笑死我", author: "貓奴日記", likes: 3421, hue: "linear-gradient(150deg,#f2c14e,#e8933f)", tall: false, body: "從攤成一張餅到抱著尾巴睡，橘貓的睡姿永遠有新花樣。你家貓最愛哪一種？" },
  { id: 4, title: "雙人床這樣鋪，睡覺幸福感拉滿", author: "慢生活", likes: 756, hue: "linear-gradient(150deg,#8fb2cc,#5b7fa6)", tall: true, body: "枕頭蓬鬆、被子輕軟，床頭燈暖光一開，整個房間都安靜下來了。" },
  { id: 5, title: "SPA 大浴缸泡澡儀式感清單", author: "放鬆時刻", likes: 1102, hue: "linear-gradient(150deg,#bfe0ea,#3fa7c9)", tall: false, body: "水溫剛好、泡泡綿密，再放一點音樂，泡完直接鑽被窩，睡得特別香。" },
  { id: 6, title: "滿天星插瓶小技巧，花期翻倍", author: "花藝新手", likes: 689, hue: "linear-gradient(150deg,#f5d7e0,#e58aa5)", tall: true, body: "斜剪花莖、勤換水、避開直曬，茶几上的滿天星能開好久。" },
  { id: 7, title: "掃拖機選房間清掃，懶人福音", author: "智能家居控", likes: 843, hue: "linear-gradient(150deg,#d9c3a0,#a9743f)", tall: false, body: "指定房間它自己去掃，掃完回充電座，地板每天都是乾淨的。" },
  { id: 8, title: "陽台吹風的傍晚，什麼都不想做", author: "小團的日常", likes: 927, hue: "linear-gradient(150deg,#cfe0c2,#7d9b76)", tall: false, body: "推開落地窗，風裡有草木香。兩個人並排站著，日子慢慢的就很好。" },
];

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
  { id: "it", label: "IT 公司", x: 18, y: 74, km: 3.1, min: 12 },
  { id: "beach", label: "海邊", x: 88, y: 14, km: 9.5, min: 22 },
] as const;

const toggled = (set: Set<number>, id: number): Set<number> => {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
};

export function PhonePage({ app, onApp, slots, chat, onChat, back, onPhoneEvent, notices }: {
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
}) {
  const social = useSocial();
  const unread = Object.values(social.unread).reduce((a, b) => a + b, 0);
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
    const shot = savePhoto(CAMERA_SCENES[scene]!.kind, CAMERA_SCENES[scene]!.label);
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
  const [openNote, setOpenNote] = useState<number | null>(null);
  const [liked, setLiked] = useState<Set<number>>(new Set());
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const note = NOTES.find((n) => n.id === openNote);
  back.current = () => {
    if (app === "xhs" && note) setOpenNote(null);
    else if (app === "album" && viewPhoto) setViewPhoto(null);
    else return false;
    return true;
  };
  const like = (n: (typeof NOTES)[number], plain = false) => (
    <button
      type="button"
      aria-label={`點贊：${n.title}`}
      aria-pressed={liked.has(n.id)}
      onClick={() => setLiked((set) => toggled(set, n.id))}
      className={cx(
        "px-3 text-[13px] font-semibold tabular-nums",
        !plain && "rounded-full bg-tile px-4 text-[14px]",
        liked.has(n.id) ? "text-[#e0304a]" : "text-dim",
      )}
    >
      <span className="flex items-center gap-1"><Icon name="heart" size={16} filled={liked.has(n.id)} />{n.likes + (liked.has(n.id) ? 1 : 0)}</span>
    </button>
  );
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
      {app === "wechat" && <WeChatPage open={chat} onChat={onChat} onPhoneEvent={onPhoneEvent} />}
      {app === "xhs" && !note && (
        <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2 overflow-y-auto pb-4">
          {NOTES.map((n) => (
            <article key={n.id} className="overflow-hidden rounded-[18px] bg-tile">
              <button type="button" aria-label={`打開筆記：${n.title}`} onClick={() => setOpenNote(n.id)} className="block w-full text-left">
                <span className="block" style={{ background: n.hue, height: n.tall ? 118 : 84 }} />
                <span className="block px-2.5 pt-2 text-[14px] leading-snug font-semibold">{n.title}</span>
              </button>
              <div className="flex items-center justify-between pl-2.5">
                <span className="min-w-0 truncate text-[13px] text-dim">{n.author}</span>
                {like(n, true)}
              </div>
            </article>
          ))}
        </div>
      )}
      {app === "xhs" && note && (
        <div>
          <div className="rounded-[18px]" style={{ background: note.hue, height: 150 }} />
          <h3 className="mt-3 text-[16px] font-bold">{note.title}</h3>
          <p className="mt-0.5 text-[13px] text-dim">{note.author}</p>
          <p className="mt-2 text-[14px] leading-relaxed">{note.body}</p>
          <div className="mt-3 flex gap-2">
            {like(note)}
            <button
              type="button"
              aria-pressed={saved.has(note.id)}
              onClick={() => setSaved((set) => toggled(set, note.id))}
              className={cx("rounded-full px-4 text-[14px] font-semibold", saved.has(note.id) ? "bg-sage-soft text-sage-deep" : "bg-tile text-dim")}
            >
              <span className="flex items-center gap-1.5"><Icon name="star" size={18} filled={saved.has(note.id)} />{saved.has(note.id) ? "已收藏" : "收藏"}</span>
            </button>
          </div>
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
            <div className="mt-3 rounded-[18px] bg-sage-soft px-3 py-2" role="status">
              <p className="text-[14px] font-semibold text-sage-deep">拍好了，已存入相冊：{lastShot.label}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="rounded-full bg-sage px-3.5 text-[14px] font-semibold text-white"
                  onClick={() => { postMoment(`剛拍的：${lastShot.label}`, lastShot.id); setLastShot(null); }}>
                  發朋友圈
                </button>
                <button type="button" className="rounded-full bg-white px-3.5 text-[14px] font-semibold" onClick={() => onApp("album")}>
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
              <div className="mt-2 flex gap-2">
                <button type="button" className="rounded-full bg-sage px-3.5 text-[14px] font-semibold text-white"
                  onClick={() => { postMoment(viewPhoto.label, viewPhoto.id); setViewPhoto(null); }}>
                  發朋友圈
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mb-2 text-[14px] text-dim">相冊 · {allPhotos().length} 張照片（libie、小團小鼠、風景都在這裡）</p>
              <div className="grid grid-cols-3 gap-1.5">
                {allPhotos().map((photo) => (
                  <button key={photo.id} type="button" aria-label={`查看照片：${photo.label}`} onClick={() => setViewPhoto(photo)}
                    className="overflow-hidden rounded-[14px]">
                    <PhotoArt photo={photo} className="block h-24 w-full" />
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
            <p className="flex py-3 text-[15px]">相冊照片<span className="ml-auto text-dim">{allPhotos().length} 張</span></p>
          </section>
        </div>
      )}
    </div>
  );
}
