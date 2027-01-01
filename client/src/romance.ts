/* 小小團長大後的戀愛：認識不同女生，Pinky 參與互動選擇。
   女生有自己的意願——好感不夠會禮貌拒絕，表白和求婚都一樣，
   不強迫；被拒絕後父母安慰，可以再認識別人。 */

export interface Girl {
  id: string;
  name: string;
  age: number;
  job: string;
  personality: string;
  likes: string[]; // gift ids she loves
  dateSpot: string; // place id she enjoys
  talkStyle: string; // conversation style she responds to
  hello: string;
  rejectLine: string;
  acceptLine: string;
}

export const GIRLS: Girl[] = [
  { id: "xiaoyu", name: "林小雨", age: 23, job: "小學老師", personality: "溫柔細心，喜歡讀書和花", likes: ["flowers", "book"], dateSpot: "play", talkStyle: "gentle",
    hello: "你好，我是小雨，喜歡在公園散步看書。", rejectLine: "謝謝你的心意，我覺得我們做朋友更合適，希望你找到真正適合的人。",
    acceptLine: "其實我也一直很喜歡和你相處，我們在一起吧。" },
  { id: "aqing", name: "陳阿晴", age: 24, job: "平面設計師", personality: "活潑有創意，喜歡海邊和畫畫", likes: ["art", "flowers"], dateSpot: "garden", talkStyle: "funny",
    hello: "嗨！我是阿晴，最喜歡去海邊畫畫，你呢？", rejectLine: "你人很好，但我現在想專心工作，暫時不想談戀愛，抱歉。",
    acceptLine: "和你在一起總是很開心，我願意！" },
  { id: "meiling", name: "王美玲", age: 25, job: "護士", personality: "穩重體貼，喜歡做飯照顧人", likes: ["book", "cake"], dateSpot: "market", talkStyle: "gentle",
    hello: "你好，我是美玲，平時喜歡逛超市做飯。", rejectLine: "謝謝你喜歡我，但我對你還沒有那種感覺，不想耽誤你。",
    acceptLine: "你的真誠打動了我，我們試著走下去吧。" },
  { id: "xinyi", name: "劉欣怡", age: 22, job: "研究生", personality: "聰明好奇，喜歡遊戲和科技", likes: ["game", "book"], dateSpot: "play", talkStyle: "smart",
    hello: "你好呀，我是欣怡，最近在玩一款雙人合作遊戲。", rejectLine: "我們聊得很投緣，但我覺得更像好朋友，對不起。",
    acceptLine: "和你一起打遊戲、聊天都好開心，在一起吧！" },
  { id: "qiqi", name: "周琪琪", age: 24, job: "健身教練", personality: "陽光有活力，喜歡運動和戶外", likes: ["sport", "cake"], dateSpot: "garden", talkStyle: "funny",
    hello: "我是琪琪！週末要不要一起去海邊跑步游泳？", rejectLine: "你很努力，但感覺不對就是不對，希望我們還是朋友。",
    acceptLine: "你的陪伴讓我很安心，我答應你！" },
  { id: "jingjing", name: "何靜靜", age: 26, job: "圖書管理員", personality: "安靜愛書，喜歡音樂和茶", likes: ["book", "art"], dateSpot: "play", talkStyle: "smart",
    hello: "你好，我是靜靜，喜歡安靜地看書聽音樂。", rejectLine: "謝謝你的喜歡，我想我們的人生節奏不太一樣，祝你幸福。",
    acceptLine: "慢慢相處下來，我發現自己很喜歡你。" },
];

export const girlById = (id: string): Girl | undefined => GIRLS.find((g) => g.id === id);

export const GIFTS = [
  { id: "flowers", name: "一束鮮花", cost: 30 },
  { id: "book", name: "一本好書", cost: 25 },
  { id: "cake", name: "手工蛋糕", cost: 20 },
  { id: "art", name: "畫具套裝", cost: 45 },
  { id: "game", name: "雙人合作遊戲", cost: 60 },
  { id: "sport", name: "運動手環", cost: 50 },
] as const;

export const TALK_OPTIONS = [
  { id: "gentle", label: "溫柔關心她", line: "最近累不累？我陪你慢慢聊，不用急。" },
  { id: "funny", label: "逗她開心", line: "講個笑話給你聽，保證你笑出來！" },
  { id: "smart", label: "聊興趣夢想", line: "你最近在研究什麼？我想聽聽你的想法。" },
] as const;

export interface RomanceState {
  girlId: string; // who he is getting to know / dating
  affection: number; // 0-100, her feelings — hers to decide
  stage: "none" | "knowing" | "dating" | "married";
  dates: number;
  rejectedIds: string[]; // girls who politely said no
  grandchildBornAt: number; // epoch ms, 0 = not yet
  grandchildName: string;
  grandchildDueAt: number; // partner pregnant since, 0 = not yet
  updatedAt: number;
}
export const freshRomance = (): RomanceState => ({
  girlId: "", affection: 0, stage: "none", dates: 0, rejectedIds: [],
  grandchildBornAt: 0, grandchildName: "小小小團", grandchildDueAt: 0, updatedAt: 0,
});
/** Grandchild grows at the same family pace: 1 real hour = 1 month. */
export const grandchildMonths = (r: RomanceState, now = Date.now()): number =>
  r.grandchildBornAt > 0 ? Math.min(360, Math.max(0, (now - r.grandchildBornAt) / 3_600_000)) : 0;
