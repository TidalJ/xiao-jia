/* ------------------------------------------------------------------ */
/* Cozy 15-second timing mini-game ("逗貓抓羽毛"): tap when the        */
/* moving feather crosses the golden sweet spot 3 times to win bonus   */
/* mood & coins. Pure RAF loop, zero external dependencies.            */
/* ------------------------------------------------------------------ */

import { useEffect, useRef, useState } from "react";
import { Section } from "../HomeUI";

interface Props {
  onWin: (reward: number, perfect: boolean) => void;
}

export function CozyMiniGame({ onWin }: Props) {
  const [playing, setPlaying] = useState(false);
  const [hits, setHits] = useState(0);
  const [pos, setPos] = useState(0.5);
  const [note, setNote] = useState("抓準金區點 3 次，幫家裡賺零花錢！");
  const posRef = useRef(0.5);
  const dirRef = useRef(1);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const speed = 0.85 + hits * 0.25;
      let next = posRef.current + dirRef.current * speed * dt;
      if (next >= 1) { next = 1; dirRef.current = -1; }
      if (next <= 0) { next = 0; dirRef.current = 1; }
      posRef.current = next;
      setPos(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, hits]);

  const start = () => {
    setHits(0);
    posRef.current = 0.1;
    dirRef.current = 1;
    setNote("羽毛進到中間金色區間就點「抓！」");
    setPlaying(true);
  };

  const tap = () => {
    const dist = Math.abs(posRef.current - 0.5);
    if (dist > 0.15) return setNote("差一點點，再等羽毛滑進金色區！");
    const nextHits = hits + 1;
    setHits(nextHits);
    if (nextHits < 3) return setNote(`命中 ${nextHits}/3！繼續抓準金色區～`);
    const perfect = dist <= 0.06;
    const reward = perfect ? 35 : 20;
    setPlaying(false);
    setNote(`太棒了！libie 超開心，獲得零花錢 +$${reward}！`);
    onWin(reward, perfect);
  };

  return (
    <Section title="每日小遊戲 · 逗貓抓羽毛">
      <div className="rounded-2xl bg-[#fbf8f1] p-3">
        <p className="text-[12px] font-semibold text-dim">{note}</p>
        <div className="relative mt-2.5 h-5 overflow-hidden rounded-full bg-[#e8e1d1]">
          <div className="absolute inset-y-0 left-[35%] w-[30%] rounded-full bg-[#f4cf7c]" />
          <div
            style={{ left: `${pos * 100}%` }}
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e06c88] shadow-sm"
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-[12px] font-bold text-ink">{`進度 ${hits}/3`}</span>
          {playing ? (
            <button type="button" onClick={tap} className="min-h-11 rounded-full bg-[#e06c88] px-6 text-[14px] font-bold text-white active:scale-95">
              抓！
            </button>
          ) : (
            <button type="button" onClick={start} className="min-h-11 rounded-full bg-[#5e8f68] px-5 text-[13px] font-bold text-white active:scale-95">
              開始玩
            </button>
          )}
        </div>
      </div>
    </Section>
  );
}
