import type { ReactNode } from "react";
import { iconPath, type AnyIcon } from "../buttonIcons";
import type { Tint } from "../interact";

export type { AnyIcon };

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

const SOLID: readonly AnyIcon[] = ["star", "heart"];

/** A plain line picture in the colour of the text around it. */
export function Icon({ name, size = 24, filled }: { name: AnyIcon; size?: number; filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled && SOLID.includes(name) ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={iconPath(name)} />
    </svg>
  );
}

export const Badge = ({ n }: { n: number }) => (
  <span
    aria-hidden="true"
    className="absolute -top-1 -right-1.5 flex h-[19px] min-w-[19px] items-center justify-center rounded-full bg-[#e0503f] px-1 text-[12px] leading-none font-bold text-white"
  >
    {n > 99 ? "99" : n}
  </span>
);

/** A round picture with its word under it: the one kind of choice in bubbles, sheets and on the phone. */
export function Pick({ icon, label, sub, tint = "home", on, disabled, dot, badge, aria, onClick }: {
  icon: AnyIcon;
  label: string;
  sub?: string;
  tint?: Tint;
  on?: boolean;
  disabled?: boolean;
  dot?: string;
  badge?: number;
  aria?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={aria ?? (badge ? `${label}，${badge} 則未讀` : sub ? `${label}，${sub}` : label)}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className="pick flex min-w-0 flex-col items-center rounded-[18px] pt-1 pb-1.5 disabled:opacity-40"
    >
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

/** The one thing to do on a page. */
export function MainButton({ label, tone = "main", disabled, onClick }: {
  label: string;
  tone?: "main" | "plain" | "end";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "press h-12 w-full rounded-full text-[15px] font-semibold disabled:opacity-45",
        tone === "main" ? "bg-sage text-white active:bg-sage-deep" : tone === "end" ? "bg-coral-soft text-coral" : "bg-tile",
      )}
    >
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
  grow?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={cx("segments relative flex h-11 shrink-0", grow && "w-full")}>
      {options.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cx(
            "group relative h-11 min-w-11 px-[3px] text-[13px] font-semibold text-dim aria-pressed:text-sage-deep",
            grow && "flex-1",
          )}
        >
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
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className="group h-11 min-w-11 flex-auto text-[15px] font-semibold text-dim aria-selected:text-sage-deep"
        >
          <span className="mx-auto flex h-8 w-fit items-center rounded-full px-2.5 transition-colors group-aria-selected:bg-sage-soft">
            {name}
          </span>
        </button>
      ))}
    </div>
  );
}
