/* ------------------------------------------------------------------ */
/* Media Sheet Panels: TV Remote/Channel Guide & Web Browser Panel.   */
/* ------------------------------------------------------------------ */

import { Icon, ListRow, ScreenCanvas, Section, Tile } from "../../HomeUI";
import type { PcMode } from "../../House3D";
import { TV_CHANNELS, TV_EPISODE_SECONDS, tvEpisode } from "../../tv";

export interface TvPanelProps {
  tvFilm: number;
  tvPlaying: boolean;
  tvSeconds: number;
  tvVolume: number;
  pcMode: PcMode | "deals";
  dateKey: string;
  seekTv: (s: number) => void;
  tuneTv: (i: number) => void;
  persistTv: (film: number, sec: number) => void;
  setTvPlaying: (fn: (v: boolean) => boolean) => void;
  setTvVolume: (v: number) => void;
  unlockHomeAudio: () => void;
}

const TOGETHER_LINE: Record<string, string> = {
  laugh: "兩人一起笑倒，拍腿抱肚子",
  cry: "小團遞紙巾，抱抱小鼠",
  scared: "小團抱著小鼠，幫她遮眼睛",
  love: "靠肩牽手，心跳砰砰",
  star: "靠肩牽手，一起追星心動",
  moved: "小團遞紙巾，抱抱小鼠",
  excited: "緊張抓手，一起歡呼",
  smile: "並排坐著，開心看",
  calm: "靠在一起，放鬆看",
  focus: "專心看，緊張時抓手",
};

const mmss = (sec: number) =>
  `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

export function TvPanel(p: TvPanelProps) {
  const ch = TV_CHANNELS[p.tvFilm] ?? TV_CHANNELS[0]!;
  const episode = tvEpisode(p.tvFilm, p.dateKey);
  const segment = Math.min(5, Math.floor(p.tvSeconds / 300));
  const together = TOGETHER_LINE[ch.mood] ?? "靠在一起，放鬆看";
  const round = "press flex h-14 w-14 items-center justify-center rounded-full bg-tile active:bg-line";
  return (
    <>
      <ScreenCanvas kind="tv" film={p.tvFilm} playing={p.tvPlaying} pcMode={p.pcMode === "deals" ? "game" : p.pcMode} />
      <div className="mt-2 flex items-center gap-2">
        <span className="w-10 text-[13px] text-dim tabular-nums">{mmss(p.tvSeconds)}</span>
        <input
          type="range" min={0} max={TV_EPISODE_SECONDS} step={5} value={p.tvSeconds}
          aria-label="電視播放進度" className="tv-volume min-w-0 flex-1"
          onChange={(e) => p.seekTv(Number(e.target.value))}
        />
        <span className="w-10 text-right text-[13px] text-dim tabular-nums">30:00</span>
      </div>
      <div className="mt-1 flex items-center justify-center gap-5">
        <button type="button" aria-label="上一台" className={round} onClick={() => p.tuneTv(p.tvFilm - 1)}><Icon name="prev" /></button>
        <button
          type="button" aria-label={p.tvPlaying ? "暫停電視" : "播放電視"}
          className="press flex h-16 w-16 items-center justify-center rounded-full bg-sage text-white active:bg-sage-deep"
          onClick={() => {
            p.unlockHomeAudio();
            if (p.tvPlaying) p.persistTv(p.tvFilm, p.tvSeconds);
            if (!p.tvPlaying && p.tvSeconds >= TV_EPISODE_SECONDS) p.seekTv(0);
            p.setTvPlaying((v) => !v);
          }}
        >
          <Icon name={p.tvPlaying ? "pause" : "play"} size={28} />
        </button>
        <button type="button" aria-label="下一台" className={round} onClick={() => p.tuneTv(p.tvFilm + 1)}><Icon name="next" /></button>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <span className="shrink-0 text-[14px] font-semibold">音量</span>
        <input
          type="range" min={0} max={100} step={5} value={p.tvVolume}
          aria-label="電視音量" className="tv-volume min-w-0 flex-1"
          onChange={(e) => { p.unlockHomeAudio(); p.setTvVolume(Number(e.target.value)); }}
        />
        <span className="w-10 shrink-0 text-right text-[13px] text-dim tabular-nums">{p.tvVolume === 0 ? "靜音" : `${p.tvVolume}%`}</span>
      </div>
      <div className="mt-2 rounded-[18px] bg-tile px-3.5 py-2.5 text-[14px] leading-snug">
        <p className="font-semibold">《{episode.title}》<span className="font-normal text-dim">{episode.dateLabel}更新</span></p>
        <p className="mt-0.5 text-dim">{episode.synopsis}</p>
        <p className="mt-1 text-sage-deep">
          {p.tvSeconds >= TV_EPISODE_SECONDS
            ? `播完了，明天更新第 ${episode.episode + 1} 集`
            : `第 ${segment + 1} 幕：${episode.segments[segment]} · ${together}`}
        </p>
      </div>
      <div className="mt-4">
        <Section title="所有頻道">
          <div className="grid gap-1.5">
            {TV_CHANNELS.map((c, i) => (
              <button
                key={c.name} type="button" aria-pressed={p.tvFilm === i} onClick={() => p.tuneTv(i)}
                aria-label={`第 ${i + 1} 台 ${c.name}，${c.show}第 ${tvEpisode(i, p.dateKey).episode} 集`}
                className="flex h-12 items-center gap-3 rounded-[18px] bg-tile px-3.5 text-left text-[14px] active:bg-line aria-pressed:bg-sage-soft aria-pressed:text-sage-deep"
              >
                <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
                <span className="shrink-0 font-semibold">{c.name}</span>
                <span className="min-w-0 flex-1 truncate text-dim">《{c.show}》第 {tvEpisode(i, p.dateKey).episode} 集</span>
                {p.tvFilm === i && <Icon name="play" size={16} />}
              </button>
            ))}
          </div>
        </Section>
      </div>
    </>
  );
}

export interface WebBrowserProps {
  address: string;
  setAddress: (v: string) => void;
  browserUrl: string | null;
  frameKey: number;
  historyIndex: number;
  historyLen: number;
  navigate: (url: string) => void;
  goHistory: (delta: number) => void;
  onRefresh: () => void;
  compact?: boolean;
}

const BOOKMARKS: readonly (readonly [string, string])[] = [
  ["維基百科", "https://zh.wikipedia.org"],
  ["OpenStreetMap", "https://www.openstreetmap.org"],
  ["Example", "https://example.com"],
];

export function WebBrowserPanel(p: WebBrowserProps) {
  return (
    <>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); p.navigate(p.address); }}>
        <input
          aria-label="地址欄或搜索欄" value={p.address}
          onChange={(e) => p.setAddress(e.target.value)}
          placeholder="搜索或輸入網址" className="field min-w-0 flex-1"
        />
        <button
          type="submit"
          className={p.compact
            ? "shrink-0 rounded-[14px] bg-sage px-4 text-[14px] font-semibold text-white"
            : "press shrink-0 rounded-full bg-sage px-5 text-[14px] font-semibold text-white"}
        >
          前往
        </button>
      </form>
      {p.compact && (
        <div className="my-2 grid grid-cols-4 gap-2">
          <Tile icon="prev" label="" aria="瀏覽器後退" disabled={p.historyIndex <= 0} onClick={() => p.goHistory(-1)} />
          <Tile icon="next" label="" aria="瀏覽器前進" disabled={p.historyIndex >= p.historyLen - 1} onClick={() => p.goHistory(1)} />
          <Tile icon="refresh" label="" aria="瀏覽器刷新" onClick={p.onRefresh} />
          <a
            href={p.browserUrl ?? "https://www.bing.com"} target="_blank" rel="noreferrer"
            className="flex min-h-12 items-center justify-center rounded-[14px] bg-tile text-[13px] font-semibold"
          >
            新分頁
          </a>
        </div>
      )}
      {p.browserUrl ? (
        <>
          {!p.compact && (
            <div className="my-2 flex items-center justify-between gap-2">
              <span className="flex gap-1">
                {([
                  ["prev", "瀏覽器後退", p.historyIndex <= 0, () => p.goHistory(-1)],
                  ["next", "瀏覽器前進", p.historyIndex >= p.historyLen - 1, () => p.goHistory(1)],
                  ["refresh", "瀏覽器刷新", false, p.onRefresh],
                ] as const).map(([icon, name, off, go]) => (
                  <button
                    key={name} type="button" aria-label={name} disabled={off} onClick={go}
                    className="press flex h-11 w-11 items-center justify-center rounded-full bg-tile disabled:opacity-40"
                  >
                    <Icon name={icon} size={20} />
                  </button>
                ))}
              </span>
              <a href={p.browserUrl} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-1.5 rounded-full bg-tile px-4 text-[14px] font-semibold">
                <Icon name="external" size={18} />新分頁打開
              </a>
            </div>
          )}
          <iframe
            key={`${p.browserUrl}-${p.frameKey}`} title="接管的電腦瀏覽器" src={p.browserUrl}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            className={p.compact ? "h-[40dvh] w-full rounded-[14px] bg-white" : "h-[46dvh] w-full rounded-[18px] bg-white"}
          />
          <p className="mt-2 text-[13px] text-dim">有些網站不許嵌入顯示，畫面空白時用「新分頁」打開。</p>
        </>
      ) : (
        <div className="mt-3 grid gap-1.5">
          {BOOKMARKS.map(([label, url]) => (
            <ListRow key={url} label={label} action={{ label: "打開", tone: "soft", aria: `打開${label}`, onClick: () => p.navigate(url) }} />
          ))}
        </div>
      )}
    </>
  );
}
