/** How watching this channel feels; the two on the sofa react with it. */
export type TvMood = "laugh" | "cry" | "scared" | "love" | "star" | "moved" | "excited" | "smile" | "calm" | "focus";

export interface TvChannel {
  /** Channel name, e.g. 酷播. */
  name: string;
  /** What is on right now. */
  show: string;
  /** Colour of the dot beside the channel in the panel. */
  color: string;
  mood: TvMood;
}

export const TV_CHANNELS: readonly TvChannel[] = [
  { name: "酷播", show: "熱播劇場", color: "#f97316", mood: "smile" },
  { name: "恐怖劇", show: "午夜小屋", color: "#4a4458", mood: "scared" },
  { name: "虐心劇", show: "錯過的約定", color: "#7a8ba8", mood: "cry" },
  { name: "言情劇", show: "心動信號", color: "#e58aa5", mood: "love" },
  { name: "偶像劇", show: "閃亮舞台", color: "#c95f9e", mood: "star" },
  { name: "古代劇", show: "長安月", color: "#b3543f", mood: "moved" },
  { name: "現代劇", show: "城市心跳", color: "#3f7f9e", mood: "smile" },
  { name: "電影台", show: "星空小屋", color: "#5b7fa6", mood: "calm" },
  { name: "旅遊台", show: "海邊假期", color: "#3fa7c9", mood: "smile" },
  { name: "生活台", show: "森林茶會", color: "#5c9463", mood: "calm" },
  { name: "新聞台", show: "阿德萊德晚間新聞", color: "#c94f4f", mood: "focus" },
  { name: "綜藝台", show: "週末大笑場", color: "#e58aa5", mood: "laugh" },
  { name: "動畫台", show: "libie 的冒險", color: "#e8a93d", mood: "laugh" },
  { name: "音樂台", show: "晚安音樂會", color: "#8a6fc9", mood: "calm" },
  { name: "體育台", show: "足球之夜", color: "#4a7d4f", mood: "excited" },
  { name: "紀錄片", show: "深海世界", color: "#2a6f97", mood: "calm" },
  { name: "美食台", show: "廚房小教室", color: "#e07a3f", mood: "smile" },
  { name: "天氣台", show: "明日天氣", color: "#6fb3d9", mood: "calm" },
];

export const FONT = "'PingFang TC','PingFang SC','Noto Sans TC','Microsoft JhengHei',sans-serif";

export type Ctx = CanvasRenderingContext2D;

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
export function circle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
export function txt(ctx: Ctx, s: string, x: number, y: number, px: number, color: string, weight = 700) {
  ctx.font = `${weight} ${px}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
export function grad(ctx: Ctx, w: number, h: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [at, c] of stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
export function playTriangle(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.35, y - s * 0.55);
  ctx.lineTo(x - s * 0.35, y + s * 0.55);
  ctx.lineTo(x + s * 0.65, y);
  ctx.closePath();
  ctx.fill();
}


export function heartShape(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.85);
  ctx.bezierCurveTo(x - s * 1.15, y + s * 0.1, x - s * 0.72, y - s * 0.85, x, y - s * 0.28);
  ctx.bezierCurveTo(x + s * 0.72, y - s * 0.85, x + s * 1.15, y + s * 0.1, x, y + s * 0.85);
  ctx.fill();
}


/** Dialogue lines per channel, in TV_CHANNELS order: subtitles on screen
    and the spoken dialogue the TV audio reads aloud, in turn. */
export const TV_LINES: readonly (readonly string[])[] = [
  ["小團：今晚就看這部！", "小鼠：libie 也一起看"],
  ["（風聲）……誰在那裡？", "小鼠：我不敢看了……", "（門，慢慢打開了）"],
  ["如果那天我早到五分鐘……", "這班車，是最後一班了。", "你要幸福啊。"],
  ["我的心跳，你聽見了嗎？", "這一次，我不會放手。"],
  ["一起喊出我的名字！", "安可！安可！"],
  ["長安月下，故人歸。", "這江山，我陪你看。"],
  ["城市再大，也想回家。", "下班了，去吃火鍋吧！"],
  ["星空下，燈還亮著。", "小屋裡有人等你。"],
  ["海風把煩惱都吹走了。", "下一個假期，還來這裡。"],
  ["茶好了，慢慢喝。", "森林裡的時間走得慢。"],
  ["歡迎收看阿德萊德晚間新聞。", "今天天氣晴朗，適合出門散步。", "小家附近新開了一家麵包店。"],
  ["哈哈哈哈哈！", "這個也太好笑了！"],
  ["libie，沖呀！", "喵～抓到蝴蝶了！"],
  ["晚安，好夢。", "這首歌，送給你。"],
  ["射門——進了！", "全場歡呼！"],
  ["深海裡，藏著另一個世界。", "牠們在黑暗中發光。"],
  ["鍋蓋一掀，香氣四溢。", "今天也要好好吃飯。"],
  ["明天晴，記得防曬。", "海邊風大，帶件外套。"],
];

