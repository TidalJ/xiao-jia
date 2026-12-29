/* 旅遊目的地: seven places to go, each with its own scene, activities,
   food and souvenirs. Every visit rolls its own weather, which activities
   are on, who they meet, what the stall sells today and which souvenir is
   on special — the same destination is never quite the same twice. */
import type { PlaceId } from "./sceneTypes";

export interface TravelActivity {
  id: string;
  label: string;
  /** Spot step in the place (placeActs ROWS). */
  step: string;
  lines: string[];
  mood: number;
  energy: number;
}
export interface TravelItem {
  id: string;
  name: string;
  price: number;
  color: string;
  note: string;
}
export interface Destination {
  id: PlaceId;
  /** 海邊 / 山裡 / 溫泉 … */
  label: string;
  /** Full place name shown in notices and photos. */
  place: string;
  fee: number;
  blurb: string;
  weather: string[];
  arrive: string[];
  activities: TravelActivity[];
  foods: TravelItem[];
  souvenirs: TravelItem[];
  people: { name: string; lines: string[] }[];
}

const act = (
  id: string, label: string, step: string, lines: string[], mood = 14, energy = -6,
): TravelActivity => ({ id, label, step, lines, mood, energy });

export const DESTINATIONS: Destination[] = [
  {
    id: "travel", label: "海邊", place: "海邊", fee: 120,
    blurb: "沙灘、燈塔、椰子小攤，吹海風看日落",
    weather: ["晴空萬里，海風輕輕吹", "多雲，浪花一層一層", "夕陽把海面染成金色", "微風帶著鹹鹹的海味"],
    arrive: ["到海邊啦！鞋子脫掉踩沙子", "海風撲面，先深呼吸一下", "今天的海特別藍"],
    activities: [
      act("photo", "打卡拍照", "main", ["在花環拱門下拍照，茄子——", "背對大海比個心，再來一張"]),
      act("rest", "沙灘坐坐", "rest", ["鋪上浴巾一起看海，什麼都不想", "腳埋進沙子裡，涼涼的"]),
      act("sea", "海邊吹風", "sea", ["站在海邊吹風，浪花碰到腳趾", "看帆船慢慢漂過去"]),
      act("castle", "堆沙堡", "sandcastle", ["一起堆沙堡，城牆要拍實", "沙堡的塔尖插一面小旗"]),
      act("fire", "營火聊天", "campfire", ["圍著營火取暖聊天", "營火噼啪響，烤棉花糖"]),
    ],
    foods: [
      { id: "coconut", name: "椰子水", price: 12, color: "#7a9a5a", note: "現開的，清甜" },
      { id: "icecream", name: "海鹽冰淇淋", price: 14, color: "#a9cbd9", note: "鹹鹹甜甜" },
      { id: "squid", name: "烤魷魚", price: 22, color: "#c98a6a", note: "刷了蜜糖醬" },
      { id: "corn", name: "烤玉米", price: 10, color: "#f2c14e", note: "奶油香" },
    ],
    souvenirs: [
      { id: "shell", name: "貝殼風鈴", price: 35, color: "#f2e3c8", note: "風一吹叮叮響" },
      { id: "lighthouse-model", name: "燈塔模型", price: 68, color: "#c94f4f", note: "小小一個，燈會亮" },
      { id: "sand-bottle", name: "星沙瓶", price: 28, color: "#e8d5a8", note: "裝著今天的沙" },
      { id: "straw-hat", name: "草編帽", price: 45, color: "#e6cf9a", note: "小鼠戴剛好" },
    ],
    people: [
      { name: "賣椰子的阿海", lines: ["今天椰子特別甜，剛從樹上摘的", "你們感情真好，送你們一根吸管彎成心形"] },
      { name: "堆沙堡的小朋友", lines: ["姐姐你看，我的沙堡有護城河", "哥哥幫我把塔堆高一點好不好"] },
      { name: "釣魚的伯伯", lines: ["今天魚不咬鉤，倒是看見海豚了", "年輕人，防曬要塗夠啊"] },
    ],
  },
  {
    id: "mountain", label: "山裡", place: "山裡露營地", fee: 150,
    blurb: "松林、木屋、溪流，夜裡看星星",
    weather: ["山風清涼，松香撲鼻", "雲霧繞著山腰，像仙境", "陽光穿過樹葉，一地光斑", "傍晚涼下來，要加外套"],
    arrive: ["到山裡啦，空氣都是甜的", "先聽聽鳥叫，再慢慢逛", "木屋和帳篷都在，今晚住這裡"],
    activities: [
      act("photo", "觀景台拍照", "main", ["在觀景台拍照，背景是整片山", "雲海在腳下，快拍下來"]),
      act("hike", "林間散步", "act1", ["沿著小徑散步，撿一片好看的葉子", "小團牽著小鼠走過小木橋"], 16, -12),
      act("stream", "溪邊玩水", "act2", ["溪水冰冰涼涼，洗洗手", "小石頭堆一個小塔，許個願"]),
      act("tent", "帳篷休息", "rest", ["在帳篷前坐坐，喝熱茶", "躺在野餐墊上看樹葉搖"]),
      act("fire", "營火烤食", "act3", ["營火邊烤番薯，香噴噴", "圍著火講故事，星星出來了"]),
    ],
    foods: [
      { id: "sweet-potato", name: "烤番薯", price: 12, color: "#c8694a", note: "蜜糖流心" },
      { id: "mushroom-soup", name: "野菇湯", price: 26, color: "#a98f66", note: "山裡採的菇" },
      { id: "herb-tea", name: "草藥茶", price: 15, color: "#7a9a5a", note: "清香回甘" },
      { id: "rice-ball", name: "山菜飯糰", price: 16, color: "#e8e2d2", note: "包了山菜" },
    ],
    souvenirs: [
      { id: "pinecone", name: "松果掛飾", price: 25, color: "#8a5a3c", note: "掛門口好看" },
      { id: "wood-cup", name: "原木杯", price: 55, color: "#c9a06a", note: "手工打磨" },
      { id: "leaf-bookmark", name: "葉子書籤", price: 18, color: "#9db59a", note: "壓了真葉子" },
      { id: "star-map", name: "星空圖", price: 42, color: "#2e3a5c", note: "今晚的星星" },
    ],
    people: [
      { name: "守林員老陳", lines: ["山裡的路我熟，觀景台那邊雲海最美", "晚上記得把食物收好，小動物會來聞"] },
      { name: "露營的年輕人", lines: ["你們的帳篷搭得真整齊", "要不要一起烤棉花糖？我們帶多了"] },
      { name: "採菇的阿姨", lines: ["雨後菇子最多，今天收穫不錯", "不認識的菇不要亂摘哦"] },
    ],
  },
  {
    id: "onsen", label: "溫泉", place: "溫泉旅館", fee: 220,
    blurb: "露天溫泉、竹籬笆、熱氣騰騰",
    weather: ["熱氣裊裊，整個人都放鬆了", "細雨落在溫泉上，別有一番味道", "晚風涼涼的，泡湯剛好", "月亮出來了，湯面亮晶晶"],
    arrive: ["到溫泉啦，先換浴衣", "聞到淡淡的硫磺香，是真溫泉", "今天要泡個夠，把疲勞都泡掉"],
    activities: [
      act("photo", "溫泉門口拍照", "main", ["在溫泉旅館門口拍照，招牌好好看", "穿浴衣合照一張，紀念一下"]),
      act("soak", "泡溫泉", "act1", ["慢慢泡進溫泉，啊——舒服", "靠著石頭閉眼休息，水溫剛好"], 20, 6),
      act("foot", "足湯聊天", "act2", ["腳泡在足湯裡，聊天喝茶", "足湯邊的石頭被水磨得圓圓的"]),
      act("rest", "榻榻米休息", "rest", ["泡完在榻榻米躺一會兒", "喝一杯冰牛奶，泡湯後的儀式感"], 14, 8),
      act("garden", "竹林散步", "act3", ["竹林小徑散步，竹葉沙沙響", "石燈籠亮起來了，好安靜"]),
    ],
    foods: [
      { id: "onsen-egg", name: "溫泉蛋", price: 14, color: "#f6ead6", note: "蛋黃半凝固" },
      { id: "milk", name: "冰牛奶", price: 12, color: "#fdf6ec", note: "泡湯後必喝" },
      { id: "udon", name: "湯烏冬", price: 32, color: "#e8dcc4", note: "湯頭清甜" },
      { id: "mochi", name: "烤麻糬", price: 18, color: "#f2e6ce", note: "外脆內軟" },
    ],
    souvenirs: [
      { id: "bath-salt", name: "溫泉入浴鹽", price: 38, color: "#a9cbd9", note: "回家也能泡" },
      { id: "yukata", name: "小浴衣", price: 120, color: "#5b7fa6", note: "藍白條紋" },
      { id: "wood-bucket", name: "小木桶", price: 48, color: "#c9a06a", note: "泡湯標配" },
      { id: "towel", name: "溫泉毛巾", price: 26, color: "#f2c9d4", note: "繡了溫泉標誌" },
    ],
    people: [
      { name: "旅館老闆娘", lines: ["水溫剛調好，慢慢泡不要急", "泡完記得補水，冰牛奶在櫃檯"] },
      { name: "泡湯的老爺爺", lines: ["我每週都來，腰腿都鬆快了", "年輕人多泡泡，對身體好"] },
      { name: "穿浴衣的女孩", lines: ["你們的浴衣好配哦", "足湯那邊拍照超好看"] },
    ],
  },
  {
    id: "oldtown", label: "古鎮", place: "水鄉古鎮", fee: 160,
    blurb: "石板路、紅燈籠、小橋流水人家",
    weather: ["石板路被太陽曬得暖暖的", "河面有霧，古鎮像水墨畫", "燈籠一盞盞亮起來了", "微風吹過，鈴鐺輕輕響"],
    arrive: ["到古鎮啦，石板路慢慢走", "紅燈籠掛滿街，好有味道", "先過小石橋，看看河景"],
    activities: [
      act("photo", "石橋拍照", "main", ["站在石橋上拍照，背景是古鎮河景", "燈籠下面合照，笑一個"]),
      act("boat", "坐烏篷船", "act1", ["坐烏篷船慢慢搖過河道", "船夫哼著小調，水聲輕輕"], 18, -4),
      act("street", "逛老街", "act2", ["老街一家家小店慢慢逛", "糖畫攤子前看師傅畫一條龍"]),
      act("tea", "茶館聽戲", "rest", ["茶館坐坐，聽一段評彈", "蓋碗茶配瓜子，悠閒一下午"]),
      act("lantern", "放河燈", "act3", ["放一盞河燈，許個小願望", "河燈漂遠了，願望會實現的"]),
    ],
    foods: [
      { id: "sugar-painting", name: "糖畫", price: 15, color: "#e0a458", note: "畫的是小兔子" },
      { id: "stinky-tofu", name: "臭豆腐", price: 18, color: "#6b543c", note: "聞著臭吃著香" },
      { id: "rice-cake", name: "桂花糕", price: 16, color: "#f6ead6", note: "桂花香淡淡的" },
      { id: "wonton", name: "小餛飩", price: 24, color: "#e8dcc4", note: "湯鮮皮薄" },
    ],
    souvenirs: [
      { id: "lantern", name: "小燈籠", price: 42, color: "#c94f4f", note: "掛家裡喜慶" },
      { id: "oil-umbrella", name: "油紙傘", price: 88, color: "#d27f86", note: "畫了桃花" },
      { id: "paper-cut", name: "剪紙窗花", price: 22, color: "#b34f38", note: "手工剪的" },
      { id: "clay-figure", name: "泥人小鼠", price: 56, color: "#c98a6a", note: "捏得像小鼠" },
    ],
    people: [
      { name: "搖船的船夫", lines: ["坐穩啦，過橋洞低頭哦", "這條河我搖了三十年"] },
      { name: "糖畫師傅", lines: ["想要什麼圖案？龍鳳都能畫", "小姑娘屬什麼？給你畫個生肖"] },
      { name: "茶館老闆", lines: ["新到的桂花茶，嚐嚐鮮", "二樓靠窗的位置看河景最好"] },
    ],
  },
  {
    id: "city", label: "城市", place: "市中心", fee: 100,
    blurb: "高樓、咖啡館、噴泉廣場，逛街看展",
    weather: ["城市陽光好，廣場噴泉亮晶晶", "微風吹過林蔭大道", "傍晚燈光亮起，夜景迷人", "咖啡香從街角飄過來"],
    arrive: ["到市中心啦，先逛廣場", "高樓大廈，抬頭看天", "今天的行程是咖啡和展覽"],
    activities: [
      act("photo", "廣場拍照", "main", ["在噴泉廣場拍照，水花當背景", "和城市雕塑合照一張"]),
      act("cafe", "街角咖啡", "act1", ["街角咖啡館坐坐，看人來人往", "拉花是愛心形狀的"]),
      act("gallery", "看展覽", "act2", ["美術館看展，一幅幅慢慢看", "這幅畫的顏色好溫柔"]),
      act("shop", "逛商店街", "act3", ["商店街逛逛，櫥窗都好看", "試了墨鏡，互相笑對方"]),
      act("rest", "長椅休息", "rest", ["廣場長椅坐坐，餵鴿子", "看噴泉發呆，也是一種享受"]),
    ],
    foods: [
      { id: "latte", name: "拿鐵咖啡", price: 22, color: "#c9a06a", note: "拉花愛心" },
      { id: "croissant", name: "牛角包", price: 16, color: "#e0a458", note: "酥得掉渣" },
      { id: "gelato", name: "意式雪糕", price: 24, color: "#e8a0a8", note: "開心果味" },
      { id: "sandwich", name: "三明治", price: 26, color: "#e8dcc4", note: "現做現吃" },
    ],
    souvenirs: [
      { id: "postcard", name: "城市明信片", price: 15, color: "#a9cbd9", note: "寄給未來的自己" },
      { id: "tote", name: "城市帆布袋", price: 48, color: "#e8e2d2", note: "印了地標" },
      { id: "magnet", name: "地標冰箱貼", price: 20, color: "#5b7fa6", note: "貼冰箱上" },
      { id: "perfume", name: "小香水", price: 96, color: "#e8c9d4", note: "城市限定香" },
    ],
    people: [
      { name: "咖啡師小宇", lines: ["今天的豆子是新到的，香氣特別好", "你們常來嗎？下次給你們留靠窗位"] },
      { name: "街頭藝人", lines: ["這首歌送給你們，祝你們幸福", "要不要點一首歌？"] },
      { name: "遛狗的女士", lines: ["我家狗狗最喜歡這片廣場", "你們看起來像來約會的，真甜"] },
    ],
  },
  {
    id: "farm", label: "農場", place: "鄉村農場", fee: 130,
    blurb: "紅穀倉、向日葵、奶牛和新鮮蔬果",
    weather: ["田野的風帶著青草香", "向日葵都朝著太陽", "雲朵像棉花糖一樣", "傍晚的田野金燦燦"],
    arrive: ["到農場啦，先深呼吸", "奶牛在那邊吃草，去打招呼", "今天可以摘草莓哦"],
    activities: [
      act("photo", "向日葵田拍照", "main", ["在向日葵田拍照，笑得比花燦爛", "穀倉前面合照一張"]),
      act("pick", "摘草莓", "act1", ["摘草莓，一顆顆紅紅的", "邊摘邊吃一顆，甜到心裡"], 16, -8),
      act("cow", "餵奶牛", "act2", ["餵奶牛吃乾草，它吃得好香", "奶牛溫順地蹭蹭手"]),
      act("tractor", "坐拖拉機", "act3", ["坐拖拉機繞農場一圈，突突突", "風吹過來，頭髮都飛起來了"]),
      act("rest", "穀倉邊休息", "rest", ["在穀倉邊的草垛上坐坐", "喝一杯鮮牛奶，看雲"]),
    ],
    foods: [
      { id: "milk-fresh", name: "鮮牛奶", price: 14, color: "#fdf6ec", note: "今早擠的" },
      { id: "strawberry-box", name: "草莓一盒", price: 30, color: "#c94f4f", note: "自己摘的" },
      { id: "corn-soup", name: "玉米濃湯", price: 20, color: "#f2c14e", note: "甜玉米做的" },
      { id: "egg-tart", name: "雞蛋撻", price: 15, color: "#e0a458", note: "農場雞蛋" },
    ],
    souvenirs: [
      { id: "honey", name: "農場蜂蜜", price: 52, color: "#e8b84b", note: "自家蜂箱" },
      { id: "jam", name: "草莓果醬", price: 36, color: "#c94f72", note: "手工熬的" },
      { id: "sunflower-seeds", name: "向日葵種子", price: 16, color: "#6b543c", note: "回家種種看" },
      { id: "cow-plush", name: "奶牛玩偶", price: 64, color: "#f2ede2", note: "軟乎乎的" },
    ],
    people: [
      { name: "農場主大叔", lines: ["今年草莓長得好，隨便摘", "奶牛叫花花，最溫順了"] },
      { name: "摘菜的阿婆", lines: ["年輕人，番茄要挑紅透的", "我家孫子也愛來農場玩"] },
      { name: "開拖拉機的小哥", lines: ["坐穩啦，帶你們繞一圈", "那邊的向日葵開得最好"] },
    ],
  },
  {
    id: "island", label: "島嶼", place: "小島", fee: 260,
    blurb: "坐船上島，椰林、吊床、果凍海",
    weather: ["海水清得像果凍", "椰子葉在頭頂沙沙響", "夕陽把小島染成粉色", "海風帶著花香"],
    arrive: ["坐船到小島啦，水好清", "先踩踩白沙灘，軟軟的", "吊床在那邊，今天躺平"],
    activities: [
      act("photo", "碼頭拍照", "main", ["在碼頭拍照，背景是果凍海", "和木船合照一張"]),
      act("hammock", "吊床午睡", "act1", ["躺吊床上搖啊搖，快睡著了", "椰子樹下乘涼，聽海浪"], 16, 8),
      act("snorkel", "浮潛看魚", "act2", ["浮潛看小魚，五顏六色", "珊瑚旁邊有小丑魚"], 18, -14),
      act("boat", "坐小船", "act3", ["坐小船繞島一圈", "船夫指給我們看海龜"]),
      act("rest", "沙灘休息", "rest", ["沙灘上坐坐，喝椰子", "撿貝殼，挑最完整的一個"]),
    ],
    foods: [
      { id: "coconut-island", name: "椰子", price: 16, color: "#7a9a5a", note: "島上現摘" },
      { id: "grilled-fish", name: "烤魚", price: 38, color: "#c98a6a", note: "今早捕的" },
      { id: "mango", name: "芒果糯米飯", price: 28, color: "#f2c14e", note: "椰漿香甜" },
      { id: "pineapple", name: "菠蘿冰", price: 18, color: "#e8d44b", note: "酸酸甜甜" },
    ],
    souvenirs: [
      { id: "pearl", name: "珍珠手鏈", price: 128, color: "#f6ead6", note: "島上養的珍珠" },
      { id: "coral", name: "珊瑚擺件", price: 58, color: "#e88ca0", note: "粉粉的" },
      { id: "island-shirt", name: "花襯衫", price: 72, color: "#7fb3b0", note: "小團穿剛好" },
      { id: "driftwood", name: "漂流木燈", price: 84, color: "#c9a06a", note: "海邊撿的木頭做的" },
    ],
    people: [
      { name: "船夫阿浪", lines: ["今天海面平，坐船最舒服", "運氣好能看見海龜哦"] },
      { name: "賣珍珠的姑娘", lines: ["珍珠都是島上養的，顆顆圓", "這條手鏈配姐姐的膚色"] },
      { name: "潛水教練", lines: ["浮潛慢慢來，呼吸放平穩", "那邊珊瑚最美，跟我來"] },
    ],
  },
];

export const destinationById = (id: string): Destination | undefined =>
  DESTINATIONS.find((d) => d.id === id);
export const isDestination = (id: string): boolean => DESTINATIONS.some((d) => d.id === id);

/** One visit's roll: weather, which activities are on, who they meet,
    today's menu, today's souvenirs and the special offer. */
export interface TravelVisit {
  dest: PlaceId;
  weather: string;
  activityIds: string[];
  person: string;
  personLine: string;
  foodIds: string[];
  souvenirIds: string[];
  specialId: string;
  at: number;
}

const pickN = <T,>(pool: readonly T[], n: number): T[] => {
  const copy = [...pool];
  const out: T[] = [];
  while (out.length < Math.min(n, copy.length)) {
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]!);
  }
  return out;
};
const pickOne = <T,>(pool: readonly T[]): T => pool[Math.floor(Math.random() * pool.length)]!;

export function rollVisit(dest: Destination): TravelVisit {
  const person = pickOne(dest.people);
  const souvenirs = pickN(dest.souvenirs, 3);
  return {
    dest: dest.id,
    weather: pickOne(dest.weather),
    activityIds: pickN(dest.activities, Math.min(4, dest.activities.length)).map((a) => a.id),
    person: person.name,
    personLine: pickOne(person.lines),
    foodIds: pickN(dest.foods, 3).map((f) => f.id),
    souvenirIds: souvenirs.map((s) => s.id),
    specialId: pickOne(souvenirs).id,
    at: Date.now(),
  };
}

/** A souvenir brought home, kept on the shelf. */
export interface Souvenir {
  id: string;
  name: string;
  from: string;
  price: number;
  color: string;
  at: number;
}
