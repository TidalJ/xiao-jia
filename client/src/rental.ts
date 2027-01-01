/* 二樓出租層: five furnished rooms over the home, reached by the
   outside staircase with its own entrance. 小團 and 小鼠 list a room,
   applicants apply, the couple interview them at home (questions and
   answers spoken aloud), sign a lease, and the tenant moves upstairs
   and lives there — cooking, laundry, sleeping, up and down the
   outside stairs. Rent is paid every two weeks into the wallet with
   a ledger entry; a tenant can move out and the room can be listed
   again. */
export interface RentalRoom {
  id: string;
  name: string;
  /** Rent for two weeks, in dollars. */
  rent: number;
  detail: string;
  /** Where the tenant stands in their own room (upstairs axes). */
  spot: [number, number];
  facing: number;
}
export const RENTAL_ROOMS: RentalRoom[] = [
  { id: "room1", name: "房一", rent: 520, detail: "北向安靜房，雙人床、書桌、衣櫃，窗邊看花園", spot: [-8.1, -4.2], facing: Math.PI },
  { id: "room2", name: "房二", rent: 520, detail: "北向房，雙人床、書桌、衣櫃，靠近衛浴一", spot: [-4.3, -4.2], facing: Math.PI },
  { id: "room3", name: "房三", rent: 560, detail: "中間大房，雙人床、書桌、衣櫃、閱讀椅", spot: [-0.5, -4.2], facing: Math.PI },
  { id: "room4", name: "房四", rent: 680, detail: "最大套房，雙人床、書桌、衣櫃、沙發椅，東向晨光", spot: [7.3, -4.2], facing: Math.PI },
  { id: "room5", name: "房五", rent: 600, detail: "南向房，雙人床、書桌、衣櫃，近洗衣區和衛浴二", spot: [-7.8, 4.4], facing: 0 },
];
export const RENT_PERIOD_MS = 14 * 24 * 3600 * 1000;

export interface TenantCandidate {
  id: string;
  name: string;
  age: number;
  job: string;
  /** Weekly income in dollars. */
  income: number;
  personality: string;
  habits: string;
  seed: number;
  build: "tuan" | "shu";
  answers: string[];
  /** What they say while living upstairs; rotates. */
  lines: string[];
}
export const TENANT_QUESTIONS = [
  "你的工作和收入穩定嗎？租金每兩星期交一次，可以嗎？",
  "你的作息怎麼樣？晚上會不會很吵，影響鄰居休息？",
  "廚房、衛浴和洗衣機是共用的，你平時愛乾淨嗎？",
  "打算住多久？有沒有養寵物或者抽煙的習慣？",
] as const;

export const TENANT_CANDIDATES: TenantCandidate[] = [
  {
    id: "lin-xiaoyu", name: "林小雨", age: 26, job: "小學老師", income: 1450,
    personality: "溫柔安靜，喜歡看書種花", habits: "早睡早起，不抽煙，週末烤蛋糕會分給鄰居",
    seed: 701, build: "shu",
    answers: [
      "我在附近小學教書，工作很穩定。租金每兩星期自動轉賬，我從來不拖欠。",
      "我晚上十點就睡了，早上六點起床。平時看看書、備備課，不會吵到大家。",
      "我很愛乾淨，廚房用完馬上擦，浴室頭髮會撿走。共用空間大家輪流打掃，我沒問題。",
      "想住至少一年，工作就在附近。沒養寵物，也不抽煙。",
    ],
    lines: ["今天在廚房烤了小蛋糕，分給大家吃。", "二樓好安靜，晚上看書特別舒服。", "洗衣機洗好了，晾在陽台曬太陽。", "租金已經轉啦，謝謝小團小鼠。"],
  },
  {
    id: "chen-zihao", name: "陳子豪", age: 29, job: "軟件工程師", income: 2100,
    personality: "爽快大方，喜歡打遊戲看球賽", habits: "偶爾加班到深夜，但戴耳機；週末和朋友小聚會提前說",
    seed: 702, build: "tuan",
    answers: [
      "我在科技公司寫程序，收入穩定，租金兩星期一交完全沒壓力，還可以預付。",
      "我有時加班晚，但打遊戲都戴耳機，鍵盤也是靜音的，不會吵鄰居。",
      "廚房我用得少，點外賣多。浴室和洗衣我會保持乾淨，垃圾分類我懂。",
      "打算住兩年以上。沒寵物，不抽煙，就是電腦多，電費我可以多分擔。",
    ],
    lines: ["今晚球賽，客廳電視借我看一下下。", "外賣到了，誰要一起吃披薩？", "代碼寫完了，下樓散散步。", "租金轉好啦，兩星期一次很方便。"],
  },
  {
    id: "wang-meiling", name: "王美玲", age: 34, job: "護士", income: 1680,
    personality: "細心體貼，輪班作息", habits: "夜班回來輕手輕腳；愛煲湯，常分給室友",
    seed: 703, build: "shu",
    answers: [
      "我是醫院護士，收入穩定。租金每兩星期交，我會設好自動轉賬。",
      "我有夜班，但回來都輕手輕腳，洗澡也盡量快，不會吵醒大家。",
      "護士最講衛生了，廚房浴室我都會消毒擦乾淨，共用完全放心。",
      "想長期住，醫院就在附近。沒養寵物，不抽煙。",
    ],
    lines: ["煲了老火湯，大家來喝一碗。", "夜班回來了，輕輕的，大家繼續睡。", "浴室我擦乾淨了，地板不滑。", "租金到賬了嗎？我剛轉的。"],
  },
  {
    id: "zhang-wei", name: "張偉", age: 41, job: "廚師", income: 1520,
    personality: "熱情好客，手藝好", habits: "喜歡做飯請室友吃；早市買菜，作息規律",
    seed: 704, build: "tuan",
    answers: [
      "我在餐廳做廚師，做了十五年，收入穩定。租金兩星期一交，沒問題。",
      "我早上五點去買菜，晚上十點睡。動作輕，不會吵人。",
      "廚房是我的地盤，保證收拾得比酒店還乾淨。油煙機我每次都擦。",
      "想住久一點，這裡離餐廳近。沒寵物，抽煙會去樓下外面，絕不在屋裡。",
    ],
    lines: ["今晚做紅燒肉，大家一起吃。", "廚房我收拾好了，亮晶晶的。", "早市的菜真新鮮，買多了分你們。", "租金轉啦，謝謝房東小團小鼠。"],
  },
  {
    id: "liu-xinyi", name: "劉欣怡", age: 24, job: "研究生", income: 950,
    personality: "文靜好學，圖書館常客", habits: "安靜寫論文，偶爾彈吉他（白天小聲）",
    seed: 705, build: "shu",
    answers: [
      "我在讀研究生，有獎學金和助教收入。租金兩星期一交，我算過了，夠的。",
      "我作息很規律，晚上寫論文很安靜。吉他只在白天小聲彈。",
      "我很愛乾淨，自己的東西收得整整齊齊，共用廚房用完就擦。",
      "至少住到畢業，還有兩年。沒寵物，不抽煙。",
    ],
    lines: ["論文寫了一章，獎勵自己一杯奶茶。", "二樓書桌看出去的晚霞好美。", "衣服洗好了，洗衣區真方便。", "租金轉好啦，謝謝你們。"],
  },
  {
    id: "huang-jian", name: "黃健", age: 37, job: "健身教練", income: 1380,
    personality: "陽光自律，愛運動", habits: "清晨跑步，飲食健康；不喝酒不抽煙",
    seed: 706, build: "tuan",
    answers: [
      "我是健身教練，學員穩定，收入沒問題。租金兩星期一交。",
      "我十點睡五點起，早上出去跑步，不在家裡蹦跳，放心。",
      "我吃水煮餐，廚房用得簡單，收拾乾淨。浴室用完擦乾水。",
      "想住一年以上。沒寵物，不抽煙不喝酒。",
    ],
    lines: ["晨跑回來了，空氣真好。", "今天做雞胸肉沙拉，誰要一份？", "客廳拉伸一下，不佔地方。", "租金轉了，兩星期一次記得很牢。"],
  },
  {
    id: "zhou-qi", name: "周琪", age: 28, job: "平面設計師", income: 1620,
    personality: "有品味，愛佈置房間", habits: "在家辦公，喜歡綠植和香薰（無明火）",
    seed: 707, build: "shu",
    answers: [
      "我做設計，客戶穩定，收入不錯。租金每兩星期交，可以自動扣。",
      "我在家辦公，作息正常，晚上畫圖很安靜，不會吵。",
      "我喜歡把共用空間佈置得漂亮，廚房浴室保持乾淨是基本。",
      "打算住兩年。沒寵物，不抽煙，香薰用的是擴香石，沒有明火。",
    ],
    lines: ["給客廳添了一盆綠植，好看嗎？", "今天在家辦公，陽光正好。", "廚房窗台的花開了。", "租金轉好啦。"],
  },
  {
    id: "wu-dong", name: "吳東", age: 45, job: "公交司機", income: 1490,
    personality: "沉穩可靠，話不多", habits: "早班四點起床，動作輕；愛喝茶下棋",
    seed: 708, build: "tuan",
    answers: [
      "我開公交二十年了，收入穩定。租金兩星期一交，從不拖欠。",
      "我早班起得早，但輕手輕腳，門都慢慢關。晚上九點就睡了。",
      "我愛乾淨，廚房浴室用完收拾好。洗衣機我週末用，不搶。",
      "想長期住到退休。沒寵物，煙早就戒了。",
    ],
    lines: ["泡了壺茶，誰來下盤棋？", "早班回來了，補個覺。", "樓梯我順手掃了，乾淨。", "租金轉啦，放心。"],
  },
  {
    id: "zheng-na", name: "鄭娜", age: 31, job: "會計", income: 1750,
    personality: "條理分明，守時守信", habits: "每月做預算表；喜歡烘焙和瑜伽",
    seed: 709, build: "shu",
    answers: [
      "我做會計，收入穩定。租金我會提前一天轉，兩星期一次，賬目清清楚楚。",
      "作息規律，晚上做瑜伽很安靜，不會影響鄰居。",
      "共用空間我主張排值日表，我肯定按表打掃，廚房浴室都乾淨。",
      "計劃住兩到三年。沒寵物，不抽煙。",
    ],
    lines: ["值日表排好了，大家看看。", "烤了餅乾，放在廚房桌上。", "瑜伽做完，整個人都輕鬆了。", "租金已轉，收據我留好了。"],
  },
  {
    id: "sun-lei", name: "孫磊", age: 27, job: "電工", income: 1580,
    personality: "動手能力強，熱心腸", habits: "家裡燈泡水管壞了他能修；作息正常",
    seed: 710, build: "tuan",
    answers: [
      "我是持證電工，接活穩定。租金兩星期一交，沒問題。",
      "晚上十點半睡，早上七點起，不吵人。工具都收在房間裡。",
      "廚房浴室保持乾淨沒問題。家裡電器有小毛病，我可以幫忙看看。",
      "想住一年以上。沒寵物，不抽煙。",
    ],
    lines: ["客廳燈泡我換好了，亮多了。", "水龍頭不滴水了，修好了。", "今天活幹完了，早點休息。", "租金轉啦，謝謝。"],
  },
  {
    id: "he-jing", name: "何靜", age: 52, job: "圖書管理員", income: 1320,
    personality: "溫和慈祥，像阿姨一樣", habits: "愛煲湯種菜；早睡早起，輕聲細語",
    seed: 711, build: "shu",
    answers: [
      "我在圖書館工作，收入穩定。租金每兩星期交，我記性好，不會忘。",
      "我睡得早起得早，說話輕聲，不會吵到年輕人。",
      "廚房浴室我收拾得乾乾淨淨，還喜歡幫大家把公共區擦一擦。",
      "想在這裡長住。沒寵物，不抽煙，就愛種點小蔥香菜在窗台。",
    ],
    lines: ["煲了銀耳湯，潤潤肺。", "窗台的小蔥長高了。", "公共區我擦過了，乾淨。", "租金轉好啦，孩子們放心。"],
  },
  {
    id: "luo-feng", name: "羅峰", age: 33, job: "攝影師", income: 1440,
    personality: "浪漫隨和，常出外拍", habits: "出差多，房間常空著；回來喜歡分享照片",
    seed: 712, build: "tuan",
    answers: [
      "我做攝影，接單穩定。租金兩星期一交，出差也會按時轉。",
      "我經常出外拍，在家的時候作息正常，修圖很安靜。",
      "廚房用得少，浴室洗衣保持乾淨。器材都收在房間，不佔公共區。",
      "打算住兩年。沒寵物，不抽煙。",
    ],
    lines: ["這次拍的晚霞，給大家看看。", "出差回來了，還是家裡舒服。", "客廳光線真好，拍張照。", "租金轉啦，出差也不拖欠。"],
  },
];
export const tenantById = (id: string | null | undefined): TenantCandidate | null =>
  TENANT_CANDIDATES.find((c) => c.id === id) ?? null;

export interface RoomState {
  status: "empty" | "listed" | "occupied";
  tenantId: string;
  signedAt: number;
  nextRentAt: number;
  /** Rotates which applicants apply each time the room is listed. */
  listSeed: number;
}
export interface RentalState {
  rooms: RoomState[];
  /** Room index being interviewed for, -1 = nobody. */
  interviewRoom: number;
  interviewId: string;
}
export const freshRental = (): RentalState => ({
  rooms: RENTAL_ROOMS.map(() => ({ status: "empty", tenantId: "", signedAt: 0, nextRentAt: 0, listSeed: 0 })),
  interviewRoom: -1,
  interviewId: "",
});
/** Applicants for a listed room: three, rotating, never current tenants. */
export function applicantsFor(state: RentalState, roomIdx: number): TenantCandidate[] {
  const room = state.rooms[roomIdx];
  if (!room || room.status !== "listed") return [];
  const taken = new Set(state.rooms.map((r) => r.tenantId).filter(Boolean));
  const pool = TENANT_CANDIDATES.filter((c) => !taken.has(c.id));
  if (!pool.length) return [];
  const start = ((room.listSeed * 3 + roomIdx * 2) % pool.length + pool.length) % pool.length;
  return [0, 1, 2].map((k) => pool[(start + k) % pool.length]!).filter((c, i, a) => a.indexOf(c) === i);
}
export const rentDateText = (at: number): string => {
  const d = new Date(at);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
};

/** Shared spots upstairs (place axes) the tenants cycle through. */
export const TENANT_SPOTS = {
  kitchen: { at: [8.55, 0.2] as const, facing: Math.PI / 2, action: "stir" as const },
  laundry: { at: [-1.7, 5.05] as const, facing: 0, action: "press" as const },
  living: { at: [-4.6, 0.85] as const, facing: Math.PI, action: "talk" as const },
  dining: { at: [5.2, 0.55] as const, facing: Math.PI, action: "eat" as const },
  bath: { at: [3.15, -4.95] as const, facing: Math.PI, action: "washHands" as const },
  door: { at: [0.8, 5.55] as const, facing: 0, action: "wave" as const },
};
/** The outside staircase in place axes: landing, then down to the street. */
export const STAIR = {
  landing: [1.55, 7.35] as const,
  bottom: [7.9, 7.35] as const,
  groundY: -2.82,
};

/* ---- interacting with a tenant: chat, knock, eat together, rent ---- */
export interface TenantEvent {
  kind: "chat" | "visit" | "cook" | "meal" | "rent";
  tenantId: string;
  at: number;
}
let tenantEvent: TenantEvent | null = null;
export const setTenantEvent = (event: TenantEvent | null): void => { tenantEvent = event; };
export const getTenantEvent = (): TenantEvent | null =>
  tenantEvent && Date.now() - tenantEvent.at < 180000 ? tenantEvent : null;
/** Where each tenant is now (upstairs axes), written by the actors. */
export const tenantAt = new Map<string, [number, number]>();
/** What this tenant cooks when they invite 小團小鼠 up. */
const TENANT_DISHES: Record<string, string[]> = {
  "lin-xiaoyu": ["蜂蜜小蛋糕配熱牛奶", "番茄雞蛋麵", "桂花酒釀小湯圓"],
  "chen-zihao": ["芝士披薩配可樂", "牛肉漢堡配薯條", "麻辣香鍋"],
  "wang-meiling": ["老火靚湯配白飯", "清蒸鱸魚", "紅棗烏雞湯"],
  "zhang-wei": ["紅燒肉配青菜", "糖醋排骨", "清蒸大閘蟹配薑茶"],
  "liu-xinyi": ["奶油蘑菇意粉", "牛油果三文魚飯", "抹茶巴斯克蛋糕"],
  "huang-jian": ["雞胸肉沙拉配藜麥飯", "清蒸雞配西蘭花", "蛋白燕麥碗"],
  "zhou-qi": ["法式燉牛肉", "牛油果吐司配溏心蛋", "南瓜濃湯配酸麵包"],
  "wu-dong": ["家常豆腐配白飯", "韭菜炒蛋", "紫菜蛋花湯配饅頭"],
  "zheng-na": ["手作餅乾配紅茶", "日式咖喱飯", "檸檬磅蛋糕"],
  "sun-lei": ["蔥油拌麵配荷包蛋", "蒜蓉粉絲蝦", "皮蛋瘦肉粥"],
  "he-jing": ["銀耳蓮子湯配小籠包", "清炒時蔬配雜糧飯", "山藥排骨湯"],
  "luo-feng": ["泰式冬陰功湯", "烤羊排配迷迭香", "海鮮炒飯"],
};
export const tenantDish = (c: TenantCandidate, salt: number): string => {
  const list = TENANT_DISHES[c.id] ?? ["家常小菜配白飯"];
  return list[Math.abs(salt) % list.length]!;
};
/** Chat lines in this tenant's own voice; rotates so it differs. */
export const tenantChatLines = (c: TenantCandidate): string[] => [
  ...c.lines,
  `我是做${c.job}的，${c.personality}，住二樓這段時間很舒服。`,
  `${c.habits}，共用廚房衛浴我都收拾乾淨，你們放心。`,
  "二樓採光真好，早上陽光照進房間，心情都變好了。",
  "外樓梯獨立出入口太方便了，晚回來也不吵你們。",
  "libie 有時候在花園看我，我都不敢嚇牠，遠遠打招呼。",
  "小小團長得好快，剛才在樓梯口還跟我揮手呢。",
];
export const tenantInviteLines = (c: TenantCandidate, dish: string): string[] => [
  `小團小鼠，我今天做了${dish}，做多了，你們走外樓梯上二樓一起吃吧！`,
  `剛出鍋的${dish}，熱乎的，快上二樓餐廳一起吃，別客氣！`,
  `我是${c.name}，照著老家的做法做了${dish}，想請你們嚐嚐，上樓來吧！`,
];
