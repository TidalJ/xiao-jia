/* ------------------------------------------------------------------ */
/* Sims-style autonomous life brain (Utility AI): when both characters */
/* are idle at home, evaluates needs (hunger, energy, clean, mood),    */
/* weather, and time of day to spark natural spontaneous moments.      */
/* ------------------------------------------------------------------ */

import { useEffect, useRef } from "react";

export type AutonomyIntent = "eat" | "nap" | "shower" | "tea" | "pet" | "hug" | "book" | "talk" | "balcony";

export interface AutonomyNeeds {
  energy: number;
  hunger: number;
  clean: number;
  mood: number;
}

export interface AutonomyContext {
  enabled: boolean;
  inspect: boolean;
  atHome: boolean;
  busy: boolean;
  sleeping: boolean;
  rain: boolean;
  night: boolean;
  needs: AutonomyNeeds;
  onDecide: (intent: AutonomyIntent, thought: string) => void;
}

interface Candidate {
  intent: AutonomyIntent;
  score: number;
  thought: string;
}

/** Scores possible daily urges by current physiological needs, weather, and randomness. */
export function pickAutonomy(
  needs: AutonomyNeeds,
  rain: boolean,
  night: boolean,
  last: AutonomyIntent | null,
): { intent: AutonomyIntent; thought: string } {
  const list: Candidate[] = [
    { intent: "eat", score: Math.max(0, 58 - needs.hunger) * 1.4, thought: "肚子有點餓了，去廚房找點好吃的" },
    { intent: "nap", score: Math.max(0, 46 - needs.energy) * 1.5, thought: "有點犯困了，先小睡充個電" },
    { intent: "shower", score: Math.max(0, 48 - needs.clean) * 1.3, thought: "去沖個暖暖的熱水澡" },
    { intent: "pet", score: Math.max(0, 65 - needs.mood) * 1.1 + 14, thought: "想念 libie 了，過去擼擼牠" },
    { intent: "tea", score: (rain ? 38 : 10) + (night ? 8 : 0), thought: rain ? "聽著窗外雨聲，泡杯熱茶真舒服" : "泡杯熱茶慢慢喝" },
    { intent: "hug", score: 18, thought: "突然很想抱抱對方" },
    { intent: "talk", score: 16, thought: "湊在一起聊聊今天的小事" },
    { intent: "book", score: rain ? 26 : 14, thought: "拿本書安靜讀一會兒" },
    { intent: "balcony", score: rain || night ? 2 : 17, thought: "去陽台吹吹風看看外面" },
  ];
  let best = list[0]!;
  let top = -1;
  for (const c of list) {
    const penalty = c.intent === last ? 0.35 : 1;
    const total = (c.score + Math.random() * 14) * penalty;
    if (total > top) { top = total; best = c; }
  }
  return { intent: best.intent, thought: best.thought };
}

export function useAutonomy(ctx: AutonomyContext): void {
  const latest = useRef(ctx);
  latest.current = ctx;
  const lastIntent = useRef<AutonomyIntent | null>(null);

  useEffect(() => {
    if (ctx.inspect) return;
    let timer = 0;
    const schedule = () => {
      const waitMs = 38_000 + Math.random() * 24_000;
      timer = window.setTimeout(() => {
        const cur = latest.current;
        if (cur.enabled && cur.atHome && !cur.busy && !cur.sleeping && !document.hidden) {
          const picked = pickAutonomy(cur.needs, cur.rain, cur.night, lastIntent.current);
          lastIntent.current = picked.intent;
          cur.onDecide(picked.intent, picked.thought);
        }
        schedule();
      }, waitMs);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [ctx.inspect]);
}
