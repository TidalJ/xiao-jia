import { TV_CHANNELS, type TvMood } from "./helpers";
import { TV_SCRIPTS_A } from "./scriptsA";
import { TV_MOOD_LINES, TV_SCRIPTS_B } from "./scriptsB";

const TV_SCRIPTS = [...TV_SCRIPTS_A, ...TV_SCRIPTS_B];

export const TV_EPISODE_SECONDS = 30 * 60;

export interface TvEpisode {
  episode: number;
  dateKey: string;
  dateLabel: string;
  title: string;
  synopsis: string;
  /** Six five-minute acts, in order. */
  segments: readonly string[];
  lines: readonly string[];
}

/** Story arcs per channel: hero, and the beats the plot walks through in
    order, one beat further every day, so yesterday's ending is today's start. */
const TV_ARCS: readonly { hero: string; beats: readonly string[] }[] = [
  { hero: "小團與小鼠", beats: ["搬進新家的第一晚", "一起佈置客廳", "libie 藏起了遙控器", "陽台小花園開花了", "鄰居來串門", "週末大掃除"] },
  { hero: "阿哲與小雯", beats: ["雨夜住進午夜小屋", "樓上傳來腳步聲", "舊照片裡多了一個人", "地下室的門自己開了", "停電的那一夜", "天亮前離開小屋"] },
  { hero: "子航與念念", beats: ["車站錯過最後一班車", "一封沒寄出的信", "雨傘下重逢", "她要去很遠的城市", "站台上的告別", "多年後同一班車"] },
  { hero: "顧言與蘇糖", beats: ["心動信號第一次響起", "咖啡店的偶遇", "他記得她所有喜好", "誤會讓兩人冷戰", "雨中追回她", "摩天輪下的告白"] },
  { hero: "星野與粉絲小葵", beats: ["選秀舞台初登場", "練舞練到深夜", "第一首歌走紅", "演唱會前嗓子啞了", "安可舞台全場合唱", "拿下年度新人獎"] },
  { hero: "沈將軍與長安公主", beats: ["長安月下初相遇", "邊關告急出征", "家書抵萬金", "凱旋歸來", "宮宴上的試探", "陪她看遍江山"] },
  { hero: "阿凱與小米", beats: ["加班到深夜的地鐵", "新鄰居搬來隔壁", "一起搶火鍋訂位", "項目上線前夜", "週末去看海", "城市裡的小家"] },
  { hero: "守燈人老陳", beats: ["星空小屋亮起燈", "迷路的旅人敲門", "一封舊信的故事", "暴風雨夜守燈", "旅人回來道謝", "小屋的燈一直亮著"] },
  { hero: "阿海與小雯", beats: ["海邊假期的第一天", "學衝浪摔了十次", "椰子攤的新朋友", "日落時分的約定", "海島夜市", "捨不得離開的清晨"] },
  { hero: "茶師傅與阿青", beats: ["森林茶會開席", "新茶上市", "雨天留客喝茶", "老茶樹的故事", "茶會來了遠客", "慢慢喝，慢慢過"] },
  { hero: "主播小安", beats: ["晚間新聞開播", "社區新麵包店開張", "週末市集人氣旺", "海邊日落直播", "鄰里互助暖心事", "明日天氣與提醒"] },
  { hero: "大笑場全員", beats: ["週末大笑場開場", "默契大考驗", "你畫我猜笑翻", "即興小劇場", "觀眾點題挑戰", "壓軸全員大笑"] },
  { hero: "libie", beats: ["libie 的冒險開始", "追蝴蝶追到花園", "貓隧道大探險", "幫鄰居找鑰匙", "雨天窗邊看鳥", "回家趴在沙發上"] },
  { hero: "鋼琴家晚晴", beats: ["晚安音樂會開場", "一首老歌的故事", "雨夜即興演奏", "小提琴加入合奏", "觀眾點歌時間", "安可曲送給你"] },
  { hero: "隊長阿峰", beats: ["足球之夜開球", "落後一球的下半場", "門將的神撲救", "絕平進球", "加時賽拼到最後", "全場歡呼慶祝"] },
  { hero: "深海探險隊", beats: ["潛入深海世界", "會發光的魚群", "海底火山口", "巨型章魚現身", "珊瑚森林", "帶著影像浮出水面"] },
  { hero: "廚房小教室", beats: ["今天做番茄炒蛋", "火鍋湯底秘訣", "手作麵包出爐", "夏日涼麵", "給 libie 的貓飯", "一桌家常菜"] },
  { hero: "天氣主播小晴", beats: ["明日天氣預報", "海邊風大提醒", "週末適合野餐", "雨帶慢慢靠近", "晴空萬里的一天", "出門記得防曬"] },
];

const EPISODE_EPOCH = Date.UTC(2026, 11, 1); // 2026-12-01, episode 1 season start


const MOOD_POOL: Record<TvMood, string> = {
  scared: "scared", cry: "cry", love: "love", star: "love", moved: "love",
  laugh: "laugh", smile: "laugh", excited: "laugh", calm: "calm", focus: "focus",
};

/** One episode's full dialogue: six acts following the story beats, each
    act opening on its own scene with the channel's own opening line, and
    the picks rotating with the episode so openings differ every day. */
function episodeLines(channel: number, hero: string, segments: readonly string[], episode: number): string[] {
  const script = TV_SCRIPTS[channel] ?? TV_SCRIPTS[0]!;
  const fill = (text: string, beat: string, scene: string) =>
    text.replaceAll("{hero}", hero).replaceAll("{beat}", beat).replaceAll("{scene}", scene);
  const pick = <T,>(arr: readonly T[], seed: number): T =>
    arr[((seed % arr.length) + arr.length) % arr.length]!;
  const lines: string[] = [];
  segments.forEach((beat, act) => {
    const scene = pick(script.scenes, episode * 2 + act);
    lines.push(fill(pick(script.openers, episode - 1 + act), beat, scene));
    // Eight dialogue lines alternating the channel's own pool with its
    // mood pool, starting further along each act and each episode, so
    // they never loop the same pair.
    const moodLines = TV_MOOD_LINES[MOOD_POOL[TV_CHANNELS[channel]?.mood ?? "smile"]]!;
    const start = episode * 5 + act * 3;
    for (let i = 0; i < 8; i++) {
      const pool = i % 2 === 0 ? script.lines : moodLines;
      lines.push(fill(pick(pool, start + Math.floor(i / 2)), beat, scene));
    }
    lines.push(
      act === segments.length - 1
        ? fill(pick(script.closers, episode - 1), beat, scene)
        : fill(pick(script.lines, start + 4), beat, scene),
    );
  });
  return lines;
}

export function tvEpisode(channel: number, dateKey: string): TvEpisode {
  const arc = TV_ARCS[channel] ?? TV_ARCS[0]!;
  const [y = 2026, m = 12, d = 28] = dateKey.split("-").map(Number);
  const days = Math.max(0, Math.round((Date.UTC(y, m - 1, d) - EPISODE_EPOCH) / 86_400_000));
  const episode = days + 1 + ((channel * 3) % 17);
  const beat = arc.beats[(episode - 1) % arc.beats.length]!;
  const prev = arc.beats[(episode - 2 + arc.beats.length * 2) % arc.beats.length]!;
  const next = arc.beats[episode % arc.beats.length]!;
  const segments = Array.from({ length: 6 }, (_, i) =>
    arc.beats[(episode - 1 + i) % arc.beats.length]!);
  return {
    episode,
    dateKey,
    dateLabel: `${m}月${d}日`,
    title: beat,
    synopsis: `上一集${arc.hero}經歷了「${prev}」；這一集來到「${beat}」，故事繼續往前走，結尾留下「${next}」的伏筆，明天更新下一集。`,
    segments,
    lines: episodeLines(channel, arc.hero, segments, episode),
  };
}

