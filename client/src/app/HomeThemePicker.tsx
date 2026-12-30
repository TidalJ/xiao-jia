/* ------------------------------------------------------------------ */
/* One-tap 3D home interior color-atmosphere theme switcher rendered   */
/* inside the "看家裡" (rooms) sheet.                                  */
/* ------------------------------------------------------------------ */

import { Section } from "../HomeUI";
import { HOME_THEMES, type HomeThemeId } from "../engine/homeThemes";

interface Props {
  value: HomeThemeId;
  onChange: (id: HomeThemeId) => void;
}

export function HomeThemePicker({ value, onChange }: Props) {
  return (
    <Section title="家裝光影風格">
      <div className="grid grid-cols-4 gap-2">
        {HOME_THEMES.map((t) => {
          const on = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(t.id)}
              className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-[12px] font-bold transition active:scale-95 ${
                on ? "border-[#5e8f68] bg-[#eef5ec] text-ink" : "border-transparent bg-tile text-dim"
              }`}
            >
              <span className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: t.swatch }} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}
