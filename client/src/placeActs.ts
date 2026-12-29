import type { DrinkVariant, Effects, PersonAction, PersonPose } from "./parts/characters/types";
import type { Point } from "./plan";
import type { PlaceId } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* What the two can do in each place                                   */
/* ------------------------------------------------------------------ */

export interface ActPose {
  pose: PersonPose;
  action?: PersonAction;
  intensity?: number;
  drink?: DrinkVariant;
  effects?: Effects;
}
export interface PlaceAct {
  /** Spot key: `${place}/${step}.tuan` and `.shu`. */
  step: string;
  /** For the button. */
  label: string;
  toast: string;
  tuan: ActPose;
  shu: ActPose;
}
/** A spot of the part by its name, an anchor of one of its pieces ("piece:anchor"), or own numbers in the place's axes. */
export type Ref = string | { x: number; z: number; facing: number; y?: number; approach?: Point };
export interface Row extends PlaceAct {
  at: readonly [Ref, Ref];
  /** Better floor to walk to first than the part names. */
  via?: readonly [Point, Point];
}
const PI = Math.PI;
const at = (x: number, z: number, facing: number, y?: number, approach?: Point): Ref => ({ x, z, facing, y, approach });
const row = (
  step: string, label: string, toast: string, tuanAt: Ref, shuAt: Ref, tuan: ActPose, shu: ActPose = tuan, via?: readonly [Point, Point],
): Row => ({ step, label, toast, at: [tuanAt, shuAt], tuan, shu, via });
const STAND: ActPose = { pose: "stand" };
/** At the pool and on the beach they leave their clothes in the bag. */
const SWIMWEAR: Partial<ActPose> = { effects: { swim: true } };
const does = (pose: PersonPose, action?: PersonAction, more: Partial<ActPose> = {}): ActPose => ({ pose, action, ...more });

export const ROWS: Record<PlaceId, readonly Row[]> = {
  it: [
    row("main", "寫程式", "小團寫代碼，小鼠來探班", "小團工位", at(4.2, 3.5, 1.75), does("sit", "type"), does("stand", "talk")),
    row("lunch", "午休便當", "午休餐桌：同事一起吃便當，聊聊週末去哪玩", "lunch-table:seat-back-left", "lunch-table:seat-back-right", does("sit", "eat")),
    row("meeting", "開會", "會議室開會：白板投影，匯報進度", "會議室開會", "meeting-table:seat-right-3", does("sit"), does("sit", "talk")),
    row("coffee", "喝咖啡", "咖啡機磨豆萃取中，加奶加糖自己來", "茶水間咖啡機", at(-4.6, -4.55, 0.3), does("stand", "press"), does("stand", "drink", { drink: "tea" })),
    row("snacks", "下午茶", "零食櫃打開：薯片餅乾堅果飲料，下午茶隨便拿", "公司零食櫃", at(-7.15, -4.15, -0.35), does("stand", "openDoor"), does("stand", "eat")),
    row("water", "接水", "飲水機出水，咕嚕咕嚕冒泡泡", "飲水機", at(-1.55, -4.3, 0.45), does("stand", "press"), does("stand", "drink", { drink: "wellness" })),
    row("entry", "門口", "到公司啦", at(0.75, 2.9, 0.15), at(1.5, 2.9, -0.15), STAND, does("stand", "wave")),
  ],
  clinic: [
    row("main", "照顧病人", "小鼠在診所照顧病人", "visitor-stool-seat", "work-shu", does("sit", "phone"), does("sit", "type")),
    row("desk", "前台登記", "前台登記：你好，請填資料，醫生馬上叫號", "reception-use", "reception-use-2", does("stand", "talk"), STAND),
    row("consult", "問診", "醫生問診：哪裡不舒服？量體溫聽診", "patient-chair-seat", at(0.42, -9.35, 0.75), does("sit", "talk"), STAND),
    row("bp", "量血壓", "量血壓：袖帶綁手臂充氣，數字每次都不同", "patient-chair-seat", at(2.2, -6.75, -2.3), does("sit"), does("stand", "press")),
    row("inject", "打針換藥", "護士打針換藥，輕輕的別怕", "bed-b-sit-side", "bed-b-nurse", does("sit"), does("stand", "press")),
    row("bed", "躺著休息", "小團躺一下，小鼠在旁邊照顧", at(1.85, -3.52, 0, 0.455, [0.93, -3.38]), "bed-b-nurse", does("sleep"), STAND),
    row("wait", "候診", "候診區：坐著等叫號", "waiting-seat-2", "waiting-seat-3", does("sit", "phone"), does("sit", "read")),
    row("rest", "喝水休息", "飲水休息區：喝杯水坐一坐", "rest-seat-1", "rest-seat-2", does("sit", "drink", { drink: "wellness" })),
    row("water", "接水", "飲水機出水咕嚕咕嚕，候診喝杯水休息", "water-use", at(10.75, -3.95, 1.9), does("stand", "press"), STAND),
    row("wash", "洗手", "洗手中，搓一搓", "wash-use-1", "wash-use-2", does("stand", "washHands")),
    row("read", "看書", "窗邊坐一坐，翻翻雜誌", "window-seat-seat-left", "window-seat-seat-right", does("sit", "read"), does("sit", "read")),
    row("entry", "門口", "到診所啦", at(-8.4, 1.1, 0.2), at(-7.6, 1.1, -0.2), STAND),
  ],
  tcm: [
    row("main", "護士喊名字", "中醫院候診區：護士阿玲喊名字，叫號牌顯示下一位進中醫診室", at(-3.0, 2.2, PI, 0.4), at(-1.05, 1.6, 0.5), does("sit", "phone"), does("stand", "wave")),
    row("wait", "候診區", "候診區坐著等叫號，看叫號牌輪到誰", at(-4.2, 3.7, PI, 0.4), at(-3.0, 3.7, PI, 0.4), does("sit", "read"), does("sit", "phone")),
    row("consult", "把脈診室", "中醫診室：小團坐在陳醫師對面，手臂放桌上脈枕手腕朝上，陳醫師前傾三指搭手腕把脈；小鼠坐旁邊陪診", at(-4.4, -2.08, PI, 0.4), at(-5.95, -2.0, PI, 0.4), does("sit", "pulseArm"), does("sit", "talk")),
    row("herbs", "抓藥部付錢", "抓藥部：拿藥方在候診區等，藥師抓藥稱藥包藥，付錢進小團小鼠錢包", at(2.0, -1.62, PI), at(2.0, -3.2, 0), does("stand", "press"), does("stand", "carry")),
    row("treat", "拔罐刮痧針灸", "治療床：拔罐看罐印顏色、刮痧紅紫痧痕慢慢顯出來、針灸扎穴位", at(-7.05, -0.75, PI / 2, 0.45), at(-6.35, -0.75, -PI / 2), does("sit", undefined, { effects: { cupping: true, shaMarks: true, needles: true } }), does("stand", "acupuncture")),
    row("entry", "門口", "到中醫院啦", at(-4.25, 4.65, 0.15), at(-3.55, 4.65, -0.15), STAND, does("stand", "wave")),
  ],
  market: [
    row("main", "逛超市", "推購物車進超市", "推車入場/小團", "推車入場/小鼠", does("stand", "push"), STAND),
    row("推車入場", "推車入場", "推購物車進超市", "推車入場/小團", "推車入場/小鼠", does("stand", "push"), STAND),
    row("蔬菜水果", "蔬菜水果", "挑蔬菜水果放推車", "蔬菜水果/小團", "蔬菜水果/小鼠", STAND),
    row("肉零食", "肉零食", "拿肉類零食飲料", "肉零食/小團", "肉零食/小鼠", STAND),
    row("收銀付錢", "收銀付錢", "收銀付錢裝袋，花 $65", "收銀付錢/小團", "收銀付錢/小鼠", does("stand", "press"), STAND),
    row("回家補貨", "回家補貨", "回家把食材放進冰箱補貨", "回家補貨/小團", "回家補貨/小鼠", does("stand", "carry"), STAND),
    row("entry", "門口", "到超市啦", at(1.0, 8.6, 0.15), at(1.8, 8.6, -0.15), STAND),
  ],
  pool: [
    row("main", "泡水", "游泳池泡水，清爽開心", "pool-tuan", "pool-shu", does("spa"), does("spa"), [[-5.07, -3.8], [-4.23, -3.8]]),
    row("swim", "游泳", "下水游泳：自由泳平趴划水打腿，沿泳道直線游", "swim-tuan", "swim-shu", does("swim"), does("swim"), [[-2.7, 4.25], [-1.95, 4.25]]),
    row("wade", "玩水", "淺水區站著玩水", "wade-tuan", "wade-shu", does("swim", undefined, SWIMWEAR), does("swim", undefined, SWIMWEAR), [[-8.75, 0.2], [-8.75, 0.95]]),
    row("edge", "池邊坐", "坐在池邊踢水", "edge-tuan", "edge-shu", does("sit", undefined, SWIMWEAR), does("sit", "talk", SWIMWEAR)),
    row("rest", "躺椅", "池邊躺椅遮陽傘，曬太陽喝飲料", "lounger-1", "lounger-2", does("lounge", "drink", { drink: "milktea", ...SWIMWEAR }), does("lounge", "read", SWIMWEAR)),
    row("entry", "門口", "到游泳池啦", at(-0.4, 5.2, 0.15), at(0.4, 5.2, -0.15), does("stand", undefined, SWIMWEAR), does("stand", "wave", SWIMWEAR)),
  ],
  gym: [
    row("main", "健身", "健身房：先舉啞鈴熱身", "啞鈴-小團", "啞鈴-小鼠", does("stand", "dumbbell", { effects: { sweat: true } })),
    row("跑步機", "跑步機", "跑步機跑起來，出汗燃脂", "跑步機-小團", "跑步機-小鼠", does("stand", "treadmill", { effects: { sweat: true } })),
    row("瑜伽", "瑜伽", "瑜伽墊拉伸，呼吸放鬆", "瑜伽-小團", "瑜伽-小鼠", does("floor", "yoga")),
    row("啞鈴", "啞鈴", "舉啞鈴練肌肉", "啞鈴-小團", "啞鈴-小鼠", does("stand", "dumbbell", { effects: { sweat: true } })),
    row("動感單車", "動感單車", "動感單車踩起來", "動感單車-小團", "動感單車-小鼠", does("sit", "spinBike", { effects: { sweat: true } })),
    row("rest", "休息", "休息一下，喝口水", "lobby-bench:seat-left", "lobby-bench:seat-right", does("sit", "drink", { drink: "wellness" }), does("sit", "phone")),
    row("entry", "門口", "到健身房啦", at(-1.35, 5.0, 0.15), at(-0.55, 5.0, -0.15), STAND),
  ],
  travel: [
    row("main", "打卡拍照", "去旅遊打卡拍照，帶回紀念品", "photo-tuan", "photo-shu", does("stand", "wave"), does("stand", "cheer")),
    row("rest", "沙灘坐坐", "鋪上浴巾，一起看海", "towel-tuan", "towel-shu", does("floor", undefined, SWIMWEAR), does("floor", "talk", SWIMWEAR)),
    row("sunbathe", "曬太陽", "躺著曬太陽", "sunbathe-tuan", "sunbathe-shu", does("sleep", undefined, SWIMWEAR)),
    row("campfire", "營火", "圍著營火取暖聊天", "campfire-tuan", "campfire-shu", does("sit"), does("sit", "talk")),
    row("sea", "看海", "站在海邊吹風", "sea-tuan", "sea-shu", STAND),
    row("stall", "喝椰子", "小攤買椰子和紀念品", "stall-tuan", "stall-shu", does("stand", "drink", { drink: "wellness" }), STAND),
    row("sandcastle", "堆沙堡", "一起堆沙堡", "sandcastle", at(-6.75, 2.95, 0.1), does("crouch", undefined, SWIMWEAR)),
    row("lighthouse", "燈塔", "看看紅白燈塔", at(5.15, -4.4, PI), at(5.85, -4.4, PI), STAND, does("stand", "phone")),
    row("entry", "入口", "到海邊啦", at(1.6, 6.0, 0.15), at(2.3, 6.0, -0.15), STAND, does("stand", "wave")),
  ],
  clothing: [
    row("main", "挑衣服", "衣服店：衣架上休閒T恤、牛仔、正裝、一字肩晚裝，撥開衣架一件件挑，買完存衣櫃", at(-1.5, -2.5, PI), at(1.5, -2.5, PI), does("stand", "browseClothes"), does("stand", "browseClothes")),
    /* Fitting rooms: walk in/out straight through the curtained opening
       (via = floor in front of the opening, same z as the booth centre);
       the full-length mirror sits between the two booths so it never
       blocks either doorway. */
    row("fitting", "試衣間換衣", "進試衣間啦：拉上簾子換衣服，裡面有鏡子有凳子，換好出來照鏡子", at(-5.68, 1.45, -PI / 2), at(-5.68, 3.3, -PI / 2), does("stand", "changeClothes"), does("stand", "changeClothes"), [[-4.25, 1.45], [-4.25, 3.3]]),
    row("mirror", "照鏡看新裝", "換好出來啦：試衣鏡前轉一圈，撫平衣角看看搭不搭", at(-3.85, 2.02, -PI / 2), at(-3.85, 2.74, -PI / 2), does("stand", "mirrorPose"), does("stand", "mirrorPose")),
    /* Try-on bench: approach from the FRONT (east, shoe-mirror side),
       back onto the seat, and stand up forwards again — never backwards
       through the bench back. shoeWalk stands in that same front aisle. */
    row("shoes", "坐下試鞋", "試鞋座位坐下：彎腰脫下舊鞋，穿上新鞋扣好，抬腳轉一轉看合不合腳", at(4.18, -0.35, PI / 2, 0.425), at(4.18, 0.75, PI / 2, 0.425), does("sit", "tryShoe"), does("sit", "tryShoe"), [[4.95, -0.35], [4.95, 0.75]]),
    row("shoeWalk", "走兩步看合腳", "站起來向前走兩步：低頭看新鞋，轉一轉，合腳不合腳走走就知道", at(4.95, -0.35, PI / 2), at(4.95, 0.75, PI / 2), does("stand", "shoeWalk"), does("stand", "shoeWalk")),
    row("pay", "收銀付錢", "收銀台付錢，扣小團小鼠錢包，衣服存進衣櫃", at(-0.6, 1.7, 0), at(0.6, 1.7, 0), does("stand", "press"), does("stand", "carry")),
    row("entry", "門口", "到衣服店啦", at(-0.4, 4.1, 0.15), at(0.4, 4.1, -0.15), STAND, does("stand", "wave")),
  ],
  jewelry: [
    row("main", "挑首飾", "首飾店：玻璃櫃裡項鏈、耳環、戒指、手錶，慢慢挑，買完存衣櫃配衣服", at(-1.5, -2.4, PI), at(1.5, -2.4, PI), does("stand", "browseClothes"), does("stand", "browseClothes")),
    row("try", "試戴照鏡", "試戴鏡前：戴上項鏈摸摸耳環，抬起手腕轉一轉，鏡子裡閃閃的", at(-3.95, 1.7, -PI / 2), at(3.95, 1.7, PI / 2), does("stand", "tryJewelry"), does("stand", "tryJewelry")),
    row("pay", "收銀付錢", "收銀台付錢，扣小團小鼠錢包，首飾存進衣櫃", at(-0.6, 1.7, 0), at(0.6, 1.7, 0), does("stand", "press"), does("stand", "carry")),
    row("entry", "門口", "到首飾店啦", at(-0.4, 4.1, 0.15), at(0.4, 4.1, -0.15), STAND, does("stand", "wave")),
  ],
  estate: [
    row("main", "看房源", "地產商：牆上房源卡有樓盤、公寓單位/別墅/平層、戶型面積價格，經紀阿房慢慢介紹", at(-7.7, -0.95, PI), at(-6.1, -0.95, PI), does("stand", "talk"), does("stand", "phone")),
    row("tourLiving", "參觀客廳", "豪華客廳：絲絨沙發、大理石茶几、水晶吊燈、壁爐，坐下來感受一下", at(-1.0, 1.62, PI), at(0.15, 1.62, PI), does("stand", "talk"), does("stand", "wave")),
    row("tourKitchen", "參觀廚房", "豪華廚房：大理石中島、金色水龍頭、大冰箱，以後在這裡做大餐", at(-1.15, -1.22, PI), at(0.25, -1.22, PI), does("stand", "talk"), does("stand", "browseClothes")),
    row("tourDining", "參觀餐廳", "餐廳：大理石餐桌、絲絨餐椅、水晶吊燈，過年全家一起吃飯", at(3.25, -1.35, PI), at(4.35, -1.35, PI), does("stand", "talk"), does("stand", "wave")),
    row("tourBed1", "參觀睡房1", "睡房1：絲絨大床、衣櫃、床頭燈，libie 肯定先佔一個枕頭", at(7.35, -4.02, PI / 2), at(7.35, -3.32, PI / 2), does("stand", "talk"), does("stand", "cheer")),
    row("tourBed2", "參觀睡房2", "睡房2：大床衣櫃採光好，客人來住或者以後寶寶房", at(7.35, -1.57, PI / 2), at(7.35, -0.87, PI / 2), does("stand", "talk"), does("stand", "wave")),
    row("tourBed3", "參觀睡房3", "睡房3：又一間真睡房，床和衣櫃都齊全", at(7.35, 0.88, PI / 2), at(7.35, 1.58, PI / 2), does("stand", "talk"), does("stand", "cheer")),
    row("tourBed4", "參觀睡房4", "睡房4：第四間睡房，全家一人一間都夠住", at(7.35, 3.33, PI / 2), at(7.35, 4.03, PI / 2), does("stand", "talk"), does("stand", "wave")),
    row("tourUp1", "參觀二樓主臥", "走樓梯上二樓：主臥絲絨大床、衣櫃、吊燈，豪華裝修", at(7.35, -4.02, PI / 2, 2.35), at(7.35, -3.32, PI / 2, 2.35), does("stand", "talk"), does("stand", "cheer")),
    row("tourUp2", "參觀二樓睡房", "二樓睡房：大床衣櫃採光好，樓上樓下房間都齊全", at(7.35, -1.57, PI / 2, 2.35), at(7.35, -0.87, PI / 2, 2.35), does("stand", "talk"), does("stand", "wave")),
    row("tourBath", "參觀浴室", "豪華浴室：獨立浴缸、大理石洗手台、玻璃淋浴間，泡澡看星星", at(3.0, 3.48, 0), at(4.05, 3.48, 0), does("stand", "talk"), does("stand", "wave")),
    row("pay", "簽約買房", "坐在經紀桌前簽約：看清楚樓盤戶型面積價格，簽名付錢，房子就是你們的啦", at(-7.5, 1.75, PI, 0.465), at(-6.3, 1.75, PI, 0.465), does("sit", "press"), does("sit", "talk"), [[-7.5, 2.6], [-6.3, 2.6]]),
    row("entry", "門口", "到地產商啦", at(-0.85, 4.45, 0.15), at(0.05, 4.45, -0.15), STAND, does("stand", "wave")),
  ],
  hospital: [
    row("main", "掛號候診", "醫院婦產科：掛號處登記，候診區還有其他懷孕的媽媽和家人", at(-8.45, -3.25, PI), at(-7.55, -3.25, PI), does("stand", "talk"), does("stand", "wave")),
    row("test", "驗孕", "洗手間驗孕：小鼠拿著驗孕棒等結果，小團在旁邊陪著", at(2.2, 3.65, 0), at(1.35, 3.65, 0), does("stand", "talk"), does("stand", "press")),
    row("ultrasound", "B超檢查", "B超室：小鼠躺好，小團陪在旁邊，醫生指著屏幕講寶寶影像和心跳", at(-4.55, -2.9, PI / 2), at(-3.5, -2.9, PI, 0.72, [-4.55, -1.7]), does("stand", "talk"), does("sleep")),
    row("checkup", "產檢", "產檢室：醫生問診量體重，講寶寶週數和注意事項", at(1.0, -3.05, PI, 0.465), at(0.0, -3.05, PI, 0.465), does("sit", "talk"), does("sit", "talk"), [[1.0, -2.2], [0.0, -2.2]]),
    row("class", "上課學照顧寶寶", "孕婦教室：老師教抱寶寶、餵奶、換尿布，其他家長一起學", at(-2.05, 1.7, 0, 0.465), at(-2.95, 1.7, 0, 0.465), does("sit", "talk"), does("sit", "talk"), [[-2.05, 1.0], [-2.95, 1.0]]),
    row("delivery", "生產", "產房：醫護人員都在，小團握著小鼠的手陪產，寶寶要出生啦", at(3.55, -3.0, PI / 2), at(4.75, -3.0, PI, 0.78, [3.55, -1.8]), does("stand", "talk"), does("sleep")),
    row("nursery", "看寶寶", "嬰兒房：寶寶睡在小床裡，護士在旁邊照顧", at(8.25, -3.35, PI), at(9.15, -3.35, PI), does("stand", "wave"), does("stand", "talk")),
    row("entry", "門口", "到醫院啦", at(-8.45, 4.3, 0.15), at(-7.55, 4.3, -0.15), STAND, does("stand", "wave")),
  ],
  play: [
    row("main", "看電影", "去玩：公園電影院放鬆", "play-tuan", "play-shu", does("sit", "eat"), does("sit")),
    row("swing", "盪鞦韆", "一起盪鞦韆", "swing-tuan", "swing-shu", does("sit")),
    row("seesaw", "翹翹板", "翹翹板，一上一下", "seesaw-tuan", "seesaw-shu", does("sit")),
    row("slide", "溜滑梯", "溜滑梯，咻", "slide-tuan", "slide-shu", does("sit"), STAND),
    row("snack", "買爆米花", "小攤買爆米花和飲料", "snack-tuan", at(2.75, -4.35, 0.25), STAND, does("stand", "eat")),
    row("bench", "樹下休息", "坐在大樹下乘涼", "bench-tuan", "bench-shu", does("sit", "drink", { drink: "milktea" }), does("sit", "talk")),
    row("entry", "入口", "到公園啦", at(0, 5.3, 0.15), at(0.8, 5.3, -0.15), STAND, does("stand", "wave")),
  ],
};
/** Everything there is to do outside, by place, in the order of the buttons. "entry" is where they arrive. */
export const PLACE_ACTS = Object.fromEntries(
  Object.entries(ROWS).map(([id, rows]) => [id, rows.map(({ step, label, toast, tuan, shu }): PlaceAct => ({ step, label, toast, tuan, shu }))]),
) as Record<PlaceId, PlaceAct[]>;
