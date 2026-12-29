/* Xiaohongshu, one account per phone. Notes posted from the album earn
   likes; over 900 total likes that person is an influencer （網紅） and
   strangers recognise them out and about. Kept on this device. */

export type XhsOwner = "tuan" | "shu";

export interface XhsNote {
  id: string;
  photoId: string;
  title: string;
  caption: string;
  place: string;
  at: number;
  likes: number;
  liked: boolean;
  comments: { who: string; text: string }[];
}

export const XHS_INFLUENCER_LIKES = 900;
const KEY = "home-xhs-v1";

export function loadXhs(owner: XhsOwner): XhsNote[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<XhsOwner, XhsNote[]>>;
    return Array.isArray(raw[owner]) ? raw[owner]! : [];
  } catch { return []; }
}
export function saveXhs(owner: XhsOwner, notes: XhsNote[]): void {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Record<XhsOwner, XhsNote[]>>;
    raw[owner] = notes.slice(0, 40);
    localStorage.setItem(KEY, JSON.stringify(raw));
  } catch { /* keep in memory */ }
}

/** Likes a fresh check-in note starts with, by place. */
export function startingLikes(place: string): number {
  if (place.includes("燈塔")) return 420;
  if (place.includes("海邊")) return 360;
  if (place.includes("營地")) return 340;
  if (place.includes("游泳池")) return 300;
  if (place.includes("公園")) return 260;
  if (place.includes("衣服店")) return 300;
  if (place.includes("首飾店")) return 320;
  if (place.includes("健身房")) return 280;
  if (place.includes("超市")) return 200;
  if (place.includes("中醫院")) return 220;
  if (place.includes("母嬰店")) return 300;
  return 180;
}

export const totalLikes = (owner: XhsOwner): number =>
  loadXhs(owner).reduce((sum, n) => sum + n.likes, 0);
export const isInfluencer = (owner: XhsOwner): boolean => totalLikes(owner) > XHS_INFLUENCER_LIKES;
export const followerCount = (owner: XhsOwner): number => {
  const likes = totalLikes(owner);
  return likes > XHS_INFLUENCER_LIKES ? 12000 + (likes - XHS_INFLUENCER_LIKES) * 37 : 320 + likes * 3;
};
export const formatCount = (n: number): string => n >= 10000 ? `${(n / 10000).toFixed(1)}萬` : `${n}`;

/* Over 5000 total likes, brands DM ad offers. Accepting posts an ad
   note and the fee goes into the couple's wallet. */
export const XHS_AD_LIKES = 5000;
export interface BrandOffer { brand: string; product: string; pay: number; line: string }
export const BRAND_OFFERS: readonly BrandOffer[] = [
  { brand: "喵鮮生", product: "金漸層同款貓糧", pay: 680, line: "libie 吃得香，粉絲都想買同款，邀請你發一篇廣告筆記。" },
  { brand: "山茶花奶茶", product: "新品山茶花奶茶", pay: 520, line: "新店開業，想請你打卡發筆記，帶定位更好。" },
  { brand: "海島防曬", product: "海邊防曬噴霧", pay: 760, line: "你的海邊打卡太火了，防曬廣告非你莫屬。" },
  { brand: "原木家居", product: "小戶型島台", pay: 980, line: "小家佈置很受歡迎，邀請你分享島台使用感受。" },
  { brand: "雲朵床品", product: "SPA 浴缸泡泡浴鹽", pay: 640, line: "放鬆日常系列，想和你合作一篇筆記。" },
];
const AD_KEY = "home-xhs-ads-v1";
export function adsDone(owner: XhsOwner): number {
  try {
    const raw = JSON.parse(localStorage.getItem(AD_KEY) ?? "{}") as Partial<Record<XhsOwner, number>>;
    return raw[owner] ?? 0;
  } catch { return 0; }
}
export function recordAd(owner: XhsOwner): void {
  try {
    const raw = JSON.parse(localStorage.getItem(AD_KEY) ?? "{}") as Partial<Record<XhsOwner, number>>;
    raw[owner] = (raw[owner] ?? 0) + 1;
    localStorage.setItem(AD_KEY, JSON.stringify(raw));
  } catch { /* ignore */ }
}
export const currentOffer = (owner: XhsOwner): BrandOffer =>
  BRAND_OFFERS[adsDone(owner) % BRAND_OFFERS.length]!;

/** Influencers get recommended, so new notes earn far more likes. */
export function scaledLikes(place: string, currentTotal: number): number {
  const base = startingLikes(place);
  if (currentTotal > 3000) return base * 6;
  if (currentTotal > XHS_INFLUENCER_LIKES) return base * 4;
  return base;
}

/* ---- other bloggers: the Discover feed is mostly them, not just you ---- */
import type { PhotoKind } from "./photos";

export interface Blogger {
  id: string; name: string; avatar: string; bg: string; followers: number; bio: string;
  /** Canned DM replies, rotated. */
  replies: string[];
}
export const BLOGGERS: Blogger[] = [
  { id: "catdiary", name: "貓奴日記", avatar: "貓", bg: "#e8933f", followers: 128000, bio: "兩隻橘貓的鏟屎官", replies: ["你家 libie 是金漸層嗎？毛色太漂亮了！", "貓咪睡姿合集我又更新啦，去看看", "謝謝關注！下次拍貓咪吃播"] },
  { id: "foodie", name: "阿德吃貨小分隊", avatar: "吃", bg: "#c8694a", followers: 86000, bio: "阿德萊德探店地圖", replies: ["那家火鍋真的絕，毛肚必點！", "週末去中央市場嗎？一起探店", "謝謝喜歡，下次發甜品合集"] },
  { id: "travel", name: "海邊日落收集者", avatar: "海", bg: "#3fa7c9", followers: 210000, bio: "追日落的人", replies: ["Glenelg 的日落永遠看不膩", "你拍的燈塔太好看了！", "下次一起去海邊拍照呀"] },
  { id: "home", name: "家居研究所", avatar: "家", bg: "#5c9463", followers: 64000, bio: "小戶型佈置靈感", replies: ["島台這樣用最順手，謝謝分享", "原木風真的很溫暖", "你家客廳佈置得好舒服"] },
  { id: "style", name: "穿搭小May", avatar: "搭", bg: "#c9859b", followers: 98000, bio: "每日穿搭靈感", replies: ["那條一字肩禮服太襯你了！", "高跟鞋配晚裝，絕了", "謝謝關注，明天發新款穿搭"] },
  { id: "fit", name: "健身打卡君", avatar: "健", bg: "#41603b", followers: 45000, bio: "自律給我自由", replies: ["今天跑步機打卡了嗎？", "瑜伽拉伸真的放鬆", "一起堅持打卡！"] },
  { id: "flower", name: "花藝新手", avatar: "花", bg: "#e58aa5", followers: 32000, bio: "把春天搬回家", replies: ["滿天星插瓶技巧更新啦", "你家陽台花園好治癒", "謝謝喜歡我的花"] },
  { id: "baby", name: "新手媽媽日記", avatar: "寶", bg: "#a03a4a", followers: 156000, bio: "記錄寶寶成長", replies: ["寶寶的性格真的各不相同呢", "產檢記得帶水杯哦", "抱寶寶托住頭，慢慢來"] },
];
export const bloggerById = (id: string): Blogger => BLOGGERS.find((b) => b.id === id) ?? BLOGGERS[0]!;

export interface FeedNote {
  id: string; bloggerId: string; title: string; caption: string; topic: string;
  place: string; kind: PhotoKind; likes: number;
  comments: { who: string; text: string }[];
}
export const FEED_NOTES: FeedNote[] = [
  { id: "feed-1", bloggerId: "catdiary", title: "橘貓的十個睡姿，第九個笑死我", caption: "從攤成一張餅到抱著尾巴睡，橘貓的睡姿永遠有新花樣。你家貓最愛哪一種？", topic: "貓咪", place: "家裡沙發", kind: "catnap", likes: 3421, comments: [{ who: "海邊日落收集者", text: "第九個真的絕了哈哈" }, { who: "花藝新手", text: "我家貓也這樣睡！" }] },
  { id: "feed-2", bloggerId: "travel", title: "阿德萊德週末去哪玩？海邊日落絕了", caption: "傍晚去海邊散步，天空從金色變成粉色，隨手拍都是大片。記得帶外套，海風有點涼。", topic: "旅行", place: "Glenelg 海邊", kind: "sunset", likes: 1288, comments: [{ who: "阿德吃貨小分隊", text: "看完日落去吃海鮮，完美" }] },
  { id: "feed-3", bloggerId: "foodie", title: "中央市場必吃清單，本地人私藏", caption: "手工意麵、現烤麵包、蜂蜜蛋糕……週六早上來，邊逛邊吃，幸福感拉滿。", topic: "美食探店", place: "中央市場", kind: "food", likes: 2156, comments: [{ who: "健身打卡君", text: "吃完記得來健身房打卡" }, { who: "貓奴日記", text: "蜂蜜蛋糕我買了三塊" }] },
  { id: "feed-4", bloggerId: "home", title: "小戶型廚房收納，島台這樣用最順手", caption: "島台一邊備菜一邊當餐桌，餐椅放兩側，走動不打架。常用調料放手邊，檯面立刻清爽。", topic: "家居", place: "小戶型廚房", kind: "home", likes: 964, comments: [{ who: "慢生活", text: "學到了，週末就改造" }] },
  { id: "feed-5", bloggerId: "style", title: "一字肩晚裝怎麼搭？高跟鞋是靈魂", caption: "酒紅一字肩配銀色高跟鞋，再加一條細項鏈，晚宴全場最亮。裙擺要能走路，坐下不露腳。", topic: "穿搭", place: "衣服店", kind: "couple", likes: 1876, comments: [{ who: "花藝新手", text: "太美了，求連結" }, { who: "海邊日落收集者", text: "這套拍日落肯定絕" }] },
  { id: "feed-6", bloggerId: "baby", title: "寶寶性格大不同，你家是哪一種？", caption: "活潑的踢被子，安靜的看著你，愛笑的一逗就咯咯笑。每個寶寶都是獨一無二的。", topic: "育兒", place: "嬰兒房", kind: "home", likes: 2680, comments: [{ who: "貓奴日記", text: "我家貓也是黏人精" }] },
  { id: "feed-7", bloggerId: "fit", title: "跑步機+瑜伽，週末健身打卡", caption: "先跑步機熱身，再瑜伽拉伸，出汗的感覺太好了。堅持打卡第 30 天！", topic: "健身", place: "健身房", kind: "garden", likes: 843, comments: [{ who: "阿德吃貨小分隊", text: "練完去吃火鍋補回來" }] },
  { id: "feed-8", bloggerId: "flower", title: "滿天星插瓶小技巧，花期翻倍", caption: "斜剪花莖、勤換水、避開直曬，茶几上的滿天星能開好久。", topic: "花藝", place: "陽台花園", kind: "garden", likes: 689, comments: [{ who: "家居研究所", text: "茶几立刻有氛圍了" }] },
  { id: "feed-9", bloggerId: "travel", title: "燈塔打卡攻略，拍照機位在這裡", caption: "傍晚燈塔亮燈的時候最美，站在礁石邊，裙擺被海風吹起來，隨手就是大片。", topic: "旅行", place: "海邊燈塔", kind: "beach", likes: 1932, comments: [{ who: "穿搭小May", text: "下次穿晚裝去拍！" }] },
  { id: "feed-10", bloggerId: "catdiary", title: "金漸層的毛怎麼養？梳毛心得", caption: "每天梳五分鐘，毛亮得像緞子。英長金漸層真的越養越黏人。", topic: "貓咪", place: "家裡", kind: "libie", likes: 2874, comments: [{ who: "新手媽媽日記", text: "libie 同款毛色，好羨慕" }] },
  { id: "feed-11", bloggerId: "foodie", title: "在家吃火鍋，蝦滑毛肚全安排", caption: "週末火鍋局，湯底自己炒，蝦滑 Q 彈，毛肚七上八下。兩個人吃也熱鬧。", topic: "美食", place: "家裡餐廳", kind: "food", likes: 1543, comments: [{ who: "健身打卡君", text: "蛋白質拉滿，可以" }] },
  { id: "feed-12", bloggerId: "home", title: "雙人床這樣鋪，睡覺幸福感拉滿", caption: "枕頭蓬鬆、被子輕軟，床頭燈暖光一開，整個房間都安靜下來了。", topic: "家居", place: "臥室", kind: "home", likes: 756, comments: [{ who: "花藝新手", text: "床頭放束花更美" }] },
  { id: "feed-13", bloggerId: "style", title: "首飾店試戴日記，鑽石戒指閃爆了", caption: "項鏈、耳環、戒指都試了一遍，最後選了珍珠耳環，配連衣裙溫柔滿分。", topic: "穿搭", place: "首飾店", kind: "couple", likes: 1102, comments: [{ who: "海邊日落收集者", text: "珍珠耳環配日落，絕" }] },
  { id: "feed-14", bloggerId: "baby", title: "孕婦教室學了什麼？抱寶寶餵奶換尿布", caption: "老師教得很仔細，爸爸也要一起學。拿娃娃練習，回家就不慌了。", topic: "育兒", place: "醫院孕婦教室", kind: "couple", likes: 2210, comments: [{ who: "貓奴日記", text: "爸爸一起學太重要了" }] },
];

/* ---- social state per phone: follow / like / save / comment / DM / notices ---- */
export interface XhsNotice {
  id: string; kind: "tag" | "comment" | "like" | "dm" | "follow";
  who: string; text: string; noteTitle?: string; feedId?: string; bloggerId?: string;
  fanPostId?: string;
  at: number; read: boolean;
}
/** A fan who met the influencer out and about posts about it and @s them,
    with the selfie. The wording is different every time. */
export interface FanPost {
  id: string; fanName: string; title: string; caption: string; place: string;
  at: number; likes: number; liked: boolean;
  comments: { who: string; text: string }[];
}
export interface DmMessage { from: "me" | "them"; text: string; at: number }
export interface XhsSocial {
  fanPosts: FanPost[];
  following: string[]; likedFeed: string[]; savedFeed: string[];
  feedComments: Record<string, { who: string; text: string }[]>;
  dms: Record<string, DmMessage[]>;
  notices: XhsNotice[];
  seeded: boolean;
}
const SOCIAL_KEY = "home-xhs-social-v1";
const emptySocial = (): XhsSocial => ({
  fanPosts: [], following: [], likedFeed: [], savedFeed: [], feedComments: {}, dms: {}, notices: [], seeded: false,
});
export function loadSocial(owner: XhsOwner): XhsSocial {
  try {
    const raw = JSON.parse(localStorage.getItem(SOCIAL_KEY) ?? "{}") as Partial<Record<XhsOwner, XhsSocial>>;
    return { ...emptySocial(), ...(raw[owner] ?? {}) };
  } catch { return emptySocial(); }
}
export function saveSocial(owner: XhsOwner, social: XhsSocial): void {
  try {
    const raw = JSON.parse(localStorage.getItem(SOCIAL_KEY) ?? "{}") as Partial<Record<XhsOwner, XhsSocial>>;
    raw[owner] = { ...social, notices: social.notices.slice(0, 60) };
    localStorage.setItem(SOCIAL_KEY, JSON.stringify(raw));
  } catch { /* keep in memory */ }
}
/** First open: people have tagged / commented / liked / messaged you. */
export function seedNotices(owner: XhsOwner): XhsSocial {
  const social = loadSocial(owner);
  if (social.seeded) return social;
  const name = owner === "shu" ? "小鼠" : "小團";
  const now = Date.now();
  social.notices = [
    { id: `n-tag-${now}`, kind: "tag", who: "貓奴日記", text: `@${name}的日常 你家 libie 也是金漸層吧，快來看這篇梳毛心得！`, noteTitle: "金漸層的毛怎麼養？梳毛心得", feedId: "feed-10", bloggerId: "catdiary", at: now - 3600e3, read: false },
    { id: `n-comment-${now}`, kind: "comment", who: "海邊日落收集者", text: "評論了你的筆記：照片拍得太好看了，下次一起去海邊！", at: now - 7200e3, read: false },
    { id: `n-like-${now}`, kind: "like", who: "穿搭小May", text: "讚了你的筆記，還收藏了", at: now - 10800e3, read: false },
    { id: `n-dm-${now}`, kind: "dm", who: "阿德吃貨小分隊", text: "私信你：週末一起去中央市場探店嗎？", bloggerId: "foodie", at: now - 14400e3, read: false },
    { id: `n-follow-${now}`, kind: "follow", who: "新手媽媽日記", text: "關注了你", bloggerId: "baby", at: now - 18000e3, read: false },
  ];
  social.dms = {
    foodie: [{ from: "them", text: `你好${name}！我是阿德吃貨小分隊，週末一起去中央市場探店嗎？`, at: now - 14400e3 }],
  };
  social.seeded = true;
  saveSocial(owner, social);
  return social;
}

/* ---- fan @ posts: every wording different, never the same twice running ---- */
const FAN_POST_TITLES = [
  "今天見到本人了！@{name}的日常",
  "合照了！{name}本人超可愛 @{name}的日常",
  "在{place}偶遇{name}，本人比照片還好看！",
  "追星成功！和{name}簽名合照啦",
  "誰懂啊，逛{place}遇見{name}本人！",
  "今天的幸運是{name}給的，合照打卡",
];
const FAN_POST_CAPTIONS = [
  "本來只是來{place}逛逛，結果遇見{name}！本人超溫柔，還給我簽名合照，今天圓滿了 @{name}的日常",
  "刷了這麼久{name}的筆記，今天終於見到本人，說話軟軟的，合照的時候還比了愛心 @{name}的日常",
  "在{place}一眼就認出{name}，鼓起勇氣打招呼，沒想到聊了好久，簽名合照都安排上了 @{name}的日常",
  "今日份快樂：偶遇{name}！本人超可愛，和筆記裡一模一樣，libie 的鏟屎官果然有愛 @{name}的日常",
  "逛{place}的意外驚喜，和{name}合照啦。本人很親切，祝小家和 libie 天天開心 @{name}的日常",
  "見到{name}本人了！！簽名本子我要珍藏，合照發出來給大家羨慕一下 @{name}的日常",
];
const FAN_POST_COMMENTS = [
  "哇羨慕！我也想偶遇", "本人真的這麼可愛嗎", "簽名合照都齊了，圓滿", "下次去{place}蹲點哈哈",
];
let lastFanTitle = -1;
let lastFanCaption = -1;
const pickDifferent = (pool: string[], last: number): [string, number] => {
  let i = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && i === last) i = (i + 1) % pool.length;
  return [pool[i]!, i];
};
/** The fan posts the selfie and @s the influencer; lands in 消息 as a tag. */
export function addFanPost(owner: XhsOwner, fanName: string, place: string): FanPost {
  const name = owner === "shu" ? "小鼠" : "小團";
  const [titleRaw, ti] = pickDifferent(FAN_POST_TITLES, lastFanTitle); lastFanTitle = ti;
  const [captionRaw, ci] = pickDifferent(FAN_POST_CAPTIONS, lastFanCaption); lastFanCaption = ci;
  const fill = (t: string) => t.replaceAll("{name}", name).replaceAll("{place}", place);
  const post: FanPost = {
    id: `fan-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    fanName, title: fill(titleRaw), caption: fill(captionRaw), place,
    at: Date.now(), likes: 120 + Math.floor(Math.random() * 600), liked: false,
    comments: FAN_POST_COMMENTS.slice(0, 2).map((text, i) => ({
      who: ["路人甲", "貓奴二號", "海邊散步的人"][i]!, text: fill(text),
    })),
  };
  const social = loadSocial(owner);
  social.fanPosts = [post, ...(social.fanPosts ?? [])].slice(0, 30);
  social.notices = [{
    id: `n-fan-${post.id}`, kind: "tag", who: fanName,
    text: `發帖 @${name}的日常：${post.title}`,
    noteTitle: post.title, fanPostId: post.id, at: Date.now(), read: false,
  }, ...social.notices];
  saveSocial(owner, social);
  return post;
}
export const FAN_REPLIES = [
  "哇本人回覆我了！！今天太開心了",
  "謝謝{name}！我會一直關注你的",
  "被翻牌了，今晚睡不著啦",
  "謝謝回覆，祝小家和 libie 天天開心",
];
