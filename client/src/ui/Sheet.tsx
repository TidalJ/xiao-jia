import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { INSPECT_MODE, drawPcScreen, drawTvScreen, type PcMode } from "../House3D";
import { useAnimationPaused } from "../capture";
import type { Tint } from "../interact";
import { Icon, Pick, cx, type AnyIcon } from "./Controls";

export interface ScreenPoint { x: number; y: number }

function placeBubble(
  el: HTMLDivElement,
  tail: HTMLSpanElement | null,
  p: ScreenPoint,
  near: readonly ScreenPoint[],
  gap: number,
  top: number,
  bottom: number,
): void {
  const box = el.parentElement!.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const x = Math.min(box.width - w / 2 - 10, Math.max(w / 2 + 10, p.x));
  let over = p.y - gap - h;
  for (let pass = 0; pass < 2; pass++) {
    for (const f of near) {
      if (Math.abs(f.x - x) < w / 2 + 24 && over < f.y + 46 && over + h > f.y - 28) over = f.y - 30 - h;
    }
  }
  const under = over < top;
  const below = p.y + gap + 34;
  let y = Math.min(box.height - bottom - h, Math.max(top, under ? below : over));
  if (under) {
    for (const f of near) {
      if (Math.abs(f.x - x) < w / 2 + 24 && y < f.y + 46 && y + h > f.y - 28) {
        y = Math.max(p.y + 34, Math.min(y, f.y - 30 - h));
      }
    }
  }
  if (el.style.visibility !== "visible") el.style.visibility = "visible";
  const transform = `translate3d(${(x - w / 2).toFixed(1)}px,${y.toFixed(1)}px,0)`;
  if (el.style.transform !== transform) el.style.transform = transform;
  if (tail) {
    const left = `${Math.min(w - 26, Math.max(26, p.x - x + w / 2)).toFixed(1)}px`;
    if (tail.style.left !== left) tail.style.left = left;
    const display = under ? (y <= below ? "block" : "none") : y === over && over + h > p.y - gap - 60 ? "block" : "none";
    if (tail.style.display !== display) tail.style.display = display;
    const tailTop = under ? "-5px" : `${h - 6}px`;
    if (tail.style.top !== tailTop) tail.style.top = tailTop;
  }
}

/** Keeps its content over a thing in the 3D view while the view or the thing moves. */
export function Beside({ at, faces, gap = 12, top = 78, bottom = 96, onGone, className, tail, children }: {
  at: () => ScreenPoint | null;
  faces?: () => readonly ScreenPoint[];
  gap?: number;
  top?: number;
  bottom?: number;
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
    const place = () => {
      const box = el.parentElement!.getBoundingClientRect();
      const p = live.current.at();
      if (!p || p.x < -30 || p.x > box.width + 30 || p.y < -30 || p.y > box.height + 60) {
        if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
        if (++lost === 50) live.current.onGone?.();
        return;
      }
      lost = 0;
      placeBubble(el, tailRef.current, p, live.current.faces?.() ?? [], gap, top, bottom);
    };
    const loop = () => { raf = requestAnimationFrame(loop); place(); };
    place();
    if (!INSPECT_MODE && !paused) raf = requestAnimationFrame(loop);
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
            <div key={c.label} className="w-[68px] [&>button]:w-full">
              <Pick icon={c.icon} label={c.label} tint={c.tint} onClick={c.onClick} />
            </div>
          ))}
        </div>
      </div>
    </Beside>
  );
}

/** The one sheet at the bottom. It never dims the home behind it, and it never leads to another one. */
export function Sheet({ id, title, note, aside, tall, onClose, onBack, onHeight, children }: {
  id: string;
  title: string;
  note?: string;
  aside?: ReactNode;
  tall?: boolean;
  onClose: () => void;
  onBack?: () => void;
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
  useLayoutEffect(() => {
    bodyRef.current?.scrollTo(0, 0);
  }, [id]);
  return (
    <section
      ref={ref}
      aria-label={title}
      data-sheet={id}
      className={cx(
        "sheet absolute inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-[480px] flex-col rounded-t-[26px]",
        tall ? "sheet-tall" : "sheet-normal",
      )}
    >
      <header className="flex h-14 shrink-0 items-center pr-2 pl-2">
        {onBack ? (
          <button type="button" aria-label="返回" onClick={onBack}
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-tile">
            <Icon name="back" />
          </button>
        ) : <span className="w-3 shrink-0" />}
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <h2 className="shrink-0 text-[18px] font-bold">{title}</h2>
          {note && <span className="min-w-0 truncate text-[13px] text-dim">{note}</span>}
        </div>
        {aside}
        <button type="button" aria-label={`關閉${title}`} onClick={onClose}
          className="press group flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tile text-dim group-active:bg-line">
            <Icon name="close" size={18} />
          </span>
        </button>
      </header>
      <div ref={bodyRef} className="sheet-body min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-0.5">
        {children}
      </div>
    </section>
  );
}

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
      {icon && (
        <span className={cx("shrink-0", label && tone === "plain" && !on && "text-sage")}>
          <Icon name={icon} size={row ? 20 : 22} />
        </span>
      )}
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

export function MeterRow({ label, value, color, help }: {
  label: string; value: number; color: string; help?: { label: string; onClick: () => void };
}) {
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
        <button
          type="button"
          aria-label={action.aria}
          onClick={action.onClick}
          className={cx(
            "press h-11 shrink-0 rounded-full px-4 text-[14px] font-semibold",
            action.tone === "end" ? "text-coral active:bg-line" : action.tone === "soft" ? "bg-white text-sage-deep" : "bg-sage text-white active:bg-sage-deep",
          )}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export function ScreenCanvas({ kind, film, playing, pcMode }: {
  kind: "tv" | "pc"; film: number; playing: boolean; pcMode: PcMode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ kind, film, playing, pcMode });
  stateRef.current = { kind, film, playing, pcMode };
  const paused = useAnimationPaused();
  useEffect(() => {
    if (INSPECT_MODE || paused) {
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
