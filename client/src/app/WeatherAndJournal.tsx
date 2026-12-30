/* ------------------------------------------------------------------ */
/* Weather rain toggle & Polaroid life journal section rendered inside */
/* the status sheet (tapping the top-left clock/mood button).          */
/* ------------------------------------------------------------------ */

import { Section, SettingRow } from "../HomeUI";
import { readJournal, type WeatherMood } from "./lifeJournal";

const MOOD_TAG: Record<WeatherMood, string> = {
  clear: "晴朗",
  golden: "黃金落日",
  rain: "微雨",
  night: "夜色",
};

interface Props {
  rain: boolean;
  golden: number;
  onToggleRain: () => void;
}

export function WeatherAndJournal({ rain, golden, onToggleRain }: Props) {
  const memories = readJournal().slice(0, 6);
  const skyText = rain
    ? "窗外落雨與白噪音已開啟"
    : golden > 0.15
      ? "黃金落日 · 暖色夕陽"
      : "晴朗 · 自動隨時間變換";

  return (
    <div className="mt-3 space-y-2">
      <Section title="天氣與氛圍">
        <SettingRow label="窗外細雨">
          <button
            type="button"
            aria-pressed={rain}
            onClick={onToggleRain}
            className={`min-h-11 rounded-full px-4 text-[13px] font-bold transition ${
              rain ? "bg-[#5a8ca6] text-white" : "bg-[#f1ece1] text-ink"
            }`}
          >
            {rain ? "下雨中 · 點此轉晴" : "晴天 · 點此下雨"}
          </button>
        </SettingRow>
        <p className="text-[12px] text-dim">{skyText}</p>
      </Section>
      {memories.length > 0 && (
        <Section title="拍立得生活手賬">
          <div className="space-y-1.5">
            {memories.map((m) => (
              <div key={m.id} className="rounded-2xl bg-[#fbf8f1] px-3 py-2 text-[13px]">
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>{`${m.place} · ${m.label}`}</span>
                  <span className="text-[11px] text-dim">{MOOD_TAG[m.mood]}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-dim">{m.caption}</p>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
