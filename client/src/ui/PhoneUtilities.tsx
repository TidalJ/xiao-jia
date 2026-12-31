import { useEffect, useRef, useState } from "react";
import { allPhotos } from "../photos";
import type { PhoneOwner } from "../social";
import { SONG_TITLES, setMasterVolume, startMusic, unlockAudio, type MusicHandle } from "../sound";
import { HOME_UPDATED, HOME_VERSION } from "./Chrome";
import { Icon, cx } from "./Controls";
import { MAP_PLACES, weatherOf } from "./phoneTypes";

export function PhoneMusicView() {
  const [song, setSong] = useState<string | null>(null);
  const musicRef = useRef<MusicHandle | null>(null);
  useEffect(() => () => musicRef.current?.stop(), []);
  const toggleSong = (title: string) => {
    unlockAudio();
    musicRef.current?.stop();
    musicRef.current = null;
    if (song === title) { setSong(null); return; }
    musicRef.current = startMusic(title);
    setSong(title);
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <p className="mb-2 text-[14px] text-dim" role="status">{song ? `正在播放：${song}` : "點一首歌，音樂就會響起來"}</p>
      <ul className="space-y-2">
        {SONG_TITLES.map((title) => (
          <li key={title}>
            <button
              type="button" aria-label={`${song === title ? "暫停" : "播放"}音樂：${title}`} aria-pressed={song === title}
              onClick={() => toggleSong(title)}
              className={cx("flex w-full items-center gap-3 rounded-[18px] px-3 py-3 text-left", song === title ? "bg-sage-soft" : "bg-tile")}
            >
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
  );
}

export function PhoneMapView() {
  const [dest, setDest] = useState<(typeof MAP_PLACES)[number]>(MAP_PLACES[1]);
  const [navProgress, setNavProgress] = useState<number | null>(null);
  useEffect(() => {
    if (navProgress === null || navProgress >= 100) return;
    const t = window.setInterval(() => setNavProgress((v) => (v === null ? null : Math.min(100, v + 8))), 450);
    return () => window.clearInterval(t);
  }, [navProgress !== null]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <svg viewBox="0 0 100 84" role="img" aria-label={`地圖：從小家到${dest.label}`} className="block h-56 w-full rounded-[18px] bg-[#e6f0dc]">
        <path d="M0 30 Q30 22 55 32 T100 26" stroke="#bcd7ea" strokeWidth="7" fill="none" />
        <path d="M8 84 Q30 55 50 62 T92 10" stroke="#ffffff" strokeWidth="4" fill="none" />
        <path d="M0 62 H100 M50 0 V84" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.7" />
        <line x1="50" y1="62" x2={dest.x} y2={dest.y} stroke="#61805a" strokeWidth="2.4" strokeDasharray="4 3" />
        {MAP_PLACES.map((place) => (
          <g key={place.id}>
            <circle
              cx={place.x} cy={place.y} r={place.id === "home" || place.id === dest.id ? 4.4 : 3.2}
              fill={place.id === "home" ? "#c96f35" : place.id === dest.id ? "#61805a" : "#8aa780"} stroke="#fff" strokeWidth="1.4"
            />
            <text x={place.x} y={place.y - 6} textAnchor="middle" fontSize="6.4" fontWeight="700" fill="#433b31">{place.label}</text>
          </g>
        ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="選擇目的地">
        {MAP_PLACES.filter((place) => place.id !== "home").map((place) => (
          <button
            key={place.id} type="button" aria-pressed={dest.id === place.id}
            onClick={() => { setDest(place); setNavProgress(null); }}
            className={cx("rounded-full px-3 text-[14px] font-semibold", dest.id === place.id ? "bg-sage text-white" : "bg-tile text-dim")}
          >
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
      <button type="button" className="mt-3 w-full rounded-full bg-sage py-3 text-[16px] font-bold text-white" onClick={() => setNavProgress(0)}>
        開始導航去{dest.label}
      </button>
    </div>
  );
}

export function PhoneWeatherView() {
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
}

export function PhoneSettingsView({ owner }: { owner: PhoneOwner }) {
  const [volume, setVolume] = useState(80);
  const [soundOn, setSoundOn] = useState(true);
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
      <section className="rounded-[18px] bg-tile px-3 py-3" aria-label="聲音設置">
        <div className="flex items-center gap-3">
          <span className="flex-1 text-[15px] font-semibold">小家聲音</span>
          <button
            type="button" aria-pressed={soundOn} aria-label="小家聲音開關"
            onClick={() => { const next = !soundOn; setSoundOn(next); setMasterVolume(next ? volume / 100 : 0); }}
            className={cx("rounded-full px-4 text-[14px] font-bold text-white", soundOn ? "bg-sage" : "bg-dim")}
          >
            {soundOn ? "開" : "關"}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor="phone-volume" className="text-[14px]">音量</label>
          <input
            id="phone-volume" type="range" min={0} max={100} step={5} value={volume} aria-label="手機音量"
            className="tv-volume min-w-0 flex-1"
            onChange={(e) => { const v = Number(e.target.value); setVolume(v); if (soundOn) setMasterVolume(v / 100); }}
          />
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
  );
}
