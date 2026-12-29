import type { IconName } from "./parts/icons/icons";

/* Which picture belongs to which button. A button whose name is not here
   (levels, colours, plain choices) shows its name only. */
const USED_FOR: Partial<Record<IconName, string>> = {
  home: "全屋|回小屋", eye: "視角", follow: "回小團|回小鼠", clock: "跟著作息", door: "出門|去別處", notices: "通知|通知中心", console: "控制台",
  bedroom: "主人房|睡大床|一起睡大床|去睡覺|躺著休息", closet: "衣帽間", bathroom: "主臥衛浴", living: "客廳|沙發耍廢|窩沙發|單人沙發", kitchen: "廚房", balcony: "陽台|陽台喝飲品|喝飲品",
  leisure: "休閒室", guest: "客房|躺客床", hall: "玄關",
  cook: "選菜做飯|一起做飯|炒個菜|做飯流程", eat: "對坐吃飯|吃飯|取餐吃", dishes: "洗碗", recipe: "菜譜|一周菜譜", calendar: "日曆|冰箱日曆|兩人行程日曆",
  tomato: "番茄炒蛋", meat: "紅燒肉", greens: "清炒時蔬", noodles: "湯麵",
  fridge: "冰箱|開冰箱|冰箱食物", leftover: "隔夜飯", fruit: "水果", yogurt: "酸奶", drink: "飲料|喝椰子", groceries: "食材做飯", restock: "補貨", microwave: "微波爐|放食物加熱|加熱中…",
  coffee: "泡飲品|咖啡|喝咖啡|美式", latte: "拿鐵", milktea: "奶茶", kettle: "熱水泡茶|燒水泡茶|燒水泡飲品", tea: "泡茶", wellnessTea: "養生茶|紅棗枸杞養生茶",
  toothbrush: "洗漱護膚|刷牙", washFace: "洗臉", washHands: "洗手", toner: "爽膚水", cream: "面霜", mask: "面膜",
  toilet: "上廁所|坐好|客廁", paper: "紙巾擦", flush: "起來沖水", shower: "洗澡|淋浴|淋浴擦身", undress: "脫衣服", towel: "擦乾身體", bath: "泡 SPA|SPA 泡澡",
  pajamas: "換睡衣", wardrobe: "衣櫃|換衣服|衣櫃換衣服|打開衣櫃|試衣間換衣", washer: "洗衣服|洗衣機", laundry: "衣服放進去", mirror: "照鏡子|照試衣鏡|試戴|照鏡看新裝|試戴照鏡",
  vacuum: "掃拖機", tv: "電視", film: "看電視|電視頻道|看電影|電視電影", phone: "手機|刷手機|手機小紅書|手機微信", computer: "電腦|用電腦", laptop: "並排工作", gamepad: "打折遊戲|電腦·打折遊戲",
  code: "工作|寫程式", swords: "英雄聯盟", globe: "瀏覽器", post: "小紅書", camera: "相機|打卡拍照", music: "音樂", pin: "地圖", sale: "待售|首飾店|挑首飾",
  roundSofa: "坐圓沙發", book: "看書架|窩著看書|看書", chair: "坐更衣凳|候診|候診區|池邊坐", shoes: "坐穿鞋凳|試鞋|坐下試鞋|走兩步看合腳", spin: "轉快點", plant: "看花草|樹下休息",
  wellness: "養生套餐", footbath: "泡腳", cupping: "拔罐|拔罐刮痧針灸", medicine: "喝茶吃藥|抓藥部付錢", sleep: "小睡", deepSleep: "深睡", wake: "小團起床|小鼠起床", smile: "人物狀態|溜滑梯",
  dumbbell: "舉啞鈴|啞鈴", hoop: "搖呼啦圈", scale: "站體重秤", treadmill: "跑步機", yoga: "瑜伽", bike: "動感單車",
  cat: "libie", petCat: "擼 libie|擼貓", paw: "照顧貓咪", feed: "餵食", wand: "逗貓棒", comb: "梳長毛", scoop: "鏟貓砂|堆沙堡", call: "叫過來", tunnel: "鑽隧道", scratch: "抓柱子",
  office: "上班", clinic: "診所|中醫院", market: "超市|繼續買菜|衣服店|挑衣服|去超市買生活用品", pool: "游泳池|游泳", gym: "健身房", travel: "去旅遊", park: "去玩|盪鞦韆", refresh: "換個項目",
  bowl: "午休便當", meeting: "開會", snack: "下午茶|買爆米花", dispenser: "接水", stethoscope: "照顧病人|問診", edit: "前台登記", pulse: "量血壓|把脈診室|護士喊名字", syringe: "打針換藥", water: "喝水休息|泡水",
  lifebuoy: "玩水", deckchair: "躺椅", beach: "沙灘坐坐", sun: "曬太陽", people: "營火", sunset: "看海", lamp: "燈塔", coop: "翹翹板",
};
export const BUTTON_ICON: Readonly<Record<string, IconName | undefined>> = Object.fromEntries(
  Object.entries(USED_FOR).flatMap(([icon, labels]) => labels.split("|").map((label) => [label, icon as IconName])),
);
