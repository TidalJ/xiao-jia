/* ------------------------------------------------------------------ */
/* Computes smooth golden-hour sunset intensity from the in-game clock */
/* and manages optional cozy rain weather state.                       */
/* ------------------------------------------------------------------ */

import { useMemo, useState } from "react";

function minuteOf(time: string | number): number {
  if (typeof time === "number") return time;
  return Number(time.split(":")[1]) || 0;
}

/** Smooth 0..1 golden-hour bell curve between 16:45 and 19:00, peaking around 17:45. */
export function goldenOf(hour: number, time: string | number): number {
  const mins = hour * 60 + minuteOf(time);
  const start = 16 * 60 + 45;
  const peak = 17 * 60 + 45;
  const end = 19 * 60;
  if (mins <= start || mins >= end) return 0;
  if (mins <= peak) return (mins - start) / (peak - start);
  return (end - mins) / (end - peak);
}

export function useWeather(hour: number, time: string | number) {
  const [rain, setRain] = useState(false);
  const golden = useMemo(() => goldenOf(hour, time), [hour, time]);
  const toggleRain = () => setRain((r) => !r);
  return { golden, rain, setRain, toggleRain };
}
