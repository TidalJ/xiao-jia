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
    row("main", "寫程式", "小團寫代碼，小鼠帶咖啡來探班", "小團工位", at(6.06, 3.32, -1.8), does("sit", "type"), STAND),
    row("lunch", "午休便當", "拿便當、微波加熱，和同事一起吃，聊聊週末去哪玩", "lunch-table:seat-back-left", "lunch-table:seat-back-right", does("sit", "eat")),
    row("meeting", "開會", "會議室開會：白板投影，匯報進度", "會議室開會", "meeting-table:seat-right-3", does("sit"), does("sit")),
    row("coffee", "喝咖啡", "小團現煮咖啡，第一杯給小鼠", at(-5.4, -5.04, PI, 0, [-5.4, -4.9]), at(-4.5, -4.72, -PI / 2), STAND),
    row("snacks", "下午茶", "零食櫃打開：挑一盤點心，兩個人分著吃", "公司零食櫃", at(-7.02, -4.36, -1.7), STAND),
    row("water", "接水", "拿紙杯、按出水，第一杯給小鼠，喝完丟回收桶", "飲水機", at(-1.3, -4.78, 0.9), STAND),
    row("entry", "門口", "到公司啦，先跟同事打聲招呼", at(0.75, 2.9, 0.15), at(1.5, 2.9, -0.15), STAND),
  ],
  clinic: [
    row("main", "照顧病人", "小鼠一床一床巡房：量體溫、把脈、給藥、蓋好被子，小團在旁邊幫忙", at(-1.55, -2.14, PI), at(-2.2, -3.72, PI / 2, 0, [-2.4, -3.6]), STAND),
    row("desk", "前台登記", "前台登記：你好，請填資料，醫生馬上叫號", "reception-use", at(-8.3, -5.75, PI), does("stand", "talk"), does("stand", "writeNote")),
    row("consult", "問診", "醫生問診：哪裡不舒服？量體溫聽診", "patient-chair-seat", at(2.14, -8.02, -1.47), does("sit", "talk"), STAND),
    row("bp", "量血壓", "量血壓：袖帶綁手臂充氣，數字每次都不同", "patient-chair-seat", at(0.84, -7.2, 2.25), does("sit"), STAND),
    row("inject", "打針換藥", "小鼠打針換藥，輕輕的別怕", "bed-b-sit-side", at(1.02, -3.76, 1.05), does("sit"), STAND),
    row("bed", "躺著休息", "小團躺一下，小鼠在床邊照顧：蓋被子、摸額頭、把脈", at(1.85, -3.52, 0, 0.455, [0.93, -3.38]), at(1.14, -3.05, PI / 2), does("sleep"), STAND),
    row("wait", "候診", "候診區：坐著等叫號", "waiting-seat-2", "waiting-seat-3", does("sit"), does("sit")),
    row("rest", "喝水休息", "先去接杯水，坐下來慢慢喝", "rest-seat-1", "rest-seat-2", does("sit")),
    row("water", "接水", "飲水機出水咕嚕咕嚕，小團接一杯先給小鼠", "water-use", at(10.78, -4.02, 1.95), STAND),
    row("wash", "洗手", "洗手中，搓一搓", "wash-use-1", "wash-use-2", does("stand", "washHands")),
    row("read", "看書", "從書架拿本雜誌，窗邊坐著翻一翻", "window-seat-seat-left", "window-seat-seat-right", does("sit")),
    row("tcm", "中醫把脈", "中醫部門：陳醫師把脈問診，看舌苔，每個病人體質不同，藥方也不同", at(9.8, 0.5, PI / 2), at(9.78, 1.12, 1.95), STAND),
    row("tcmTreat", "拔罐刮痧針灸", "小團趴好，小鼠站在床邊：先拔罐，再刮痧，最後針灸", at(1.85, -3.52, 0, 0.455, [0.93, -3.38]), at(1.16, -3.7, 1.87), does("prone"), STAND),
    row("tcmHerbs", "抓藥稱藥包藥", "藥師小青從藥櫃抓藥，銅秤稱好，包成藥包", at(9.8, -0.92, PI / 2), at(9.8, -0.28, PI / 2), STAND),
    row("entry", "門口", "到診所啦", at(-8.4, 1.1, 2.6), at(-7.6, 1.1, -2.7), STAND),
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
    row("main", "逛超市", "推著購物車，一起慢慢逛貨架", "推車入場/小團", "推車入場/小鼠", does("stand", "push"), STAND),
    row("推車入場", "推車入場", "推購物車進超市", "推車入場/小團", "推車入場/小鼠", does("stand", "push"), STAND),
    row("蔬菜水果", "蔬菜水果", "挑洋蔥、胡蘿蔔、蘋果，一樣一樣放進推車", "蔬菜水果/小團", "蔬菜水果/小鼠", STAND),
    row("肉零食", "肉零食", "跟師傅買牛排雞腿，再拿兩包薯片", "肉零食/小團", "肉零食/小鼠", STAND),
    row("收銀付錢", "收銀付錢", "一起把東西放上輸送帶，掃碼、付錢、裝袋，花 $65", "收銀付錢/小團", "收銀付錢/小鼠", STAND),
    row("回家補貨", "回家補貨", "回家把食材放進冰箱補貨", "回家補貨/小團", "回家補貨/小鼠", STAND),
    row("entry", "門口", "到超市啦", at(1.0, 8.6, 0.15), at(1.8, 8.6, -0.15), STAND),
  ],
  pool: [
    row("main", "泡水", "泡在水裡聊天，互相潑水，看別人游泳", "pool-shu", "pool-tuan", does("spa"), does("spa"), [[-4.23, -4.2], [-5.07, -4.2]]),
    row("swim", "游泳", "下水游泳：兩人並排游，游到池邊扶著牆喘口氣聊兩句", "swim-tuan", "swim-shu", does("swim"), does("swim"), [[-2.4, 4.25], [-1.65, 4.25]]),
    row("wade", "玩水", "淺水區互相潑水、撈水玩", "wade-tuan", "wade-shu", does("swim", undefined, SWIMWEAR), does("swim", undefined, SWIMWEAR), [[-8.75, 0.2], [-8.75, 0.95]]),
    row("edge", "池邊坐", "坐在池邊踢水聊天", "edge-shu", "edge-tuan", does("sit", undefined, SWIMWEAR), does("sit", undefined, SWIMWEAR), [[-0.7, -4.3], [-1.6, -4.3]]),
    row("rest", "躺椅", "小團拿杯飲料，小鼠從包裡拿本書，躺下來曬太陽", "lounger-1", "lounger-2", does("lounge", "drink", { drink: "milktea", ...SWIMWEAR }), does("lounge", "read", SWIMWEAR)),
    row("entry", "門口", "到游泳池啦，先跟救生員打個招呼", at(-0.4, 5.2, PI), at(0.4, 5.2, PI), does("stand", undefined, SWIMWEAR), does("stand", undefined, SWIMWEAR)),
  ],
  gym: [
    row("main", "健身", "健身房：從架上拿啞鈴，對著鏡子舉一組", at(1.88, -5.38, PI), at(0.98, -5.38, PI), STAND),
    row("跑步機", "跑步機", "按下開關，先走後跑，出汗燃脂", "跑步機-小團", "跑步機-小鼠", does("stand", "treadmill", { effects: { sweat: true } })),
    row("瑜伽", "瑜伽", "跟著老師做瑜伽，呼吸放鬆", "瑜伽-小團", "瑜伽-小鼠", does("floor", "yoga")),
    row("啞鈴", "啞鈴", "從架上拿啞鈴，對著鏡子舉，舉完放回去擊個掌", at(1.88, -5.38, PI), at(0.98, -5.38, PI), STAND),
    row("動感單車", "動感單車", "動感單車踩起來", "動感單車-小團", "動感單車-小鼠", does("sit", "spinBike", { effects: { sweat: true } })),
    row("rest", "休息", "小團去接杯水，小鼠拿條毛巾，坐下來歇一會", "lobby-bench:seat-left", "lobby-bench:seat-right", does("sit", "drink", { drink: "wellness" }), does("sit")),
    row("entry", "門口", "到健身房啦，跟教練打個招呼", at(-1.35, 5.0, PI), at(-0.55, 5.0, PI), STAND),
  ],
  travel: [
    row("main", "打卡拍照", "去旅遊打卡拍照，帶回紀念品", "photo-tuan", "photo-shu", does("stand", "wave"), does("stand", "cheer")),
    row("rest", "沙灘坐坐", "鋪上浴巾，一起看海", "towel-tuan", "towel-shu", does("floor", undefined, SWIMWEAR), does("floor", "talk", SWIMWEAR)),
    row("sunbathe", "曬太陽", "躺著曬太陽", "sunbathe-tuan", "sunbathe-shu", does("sleep", undefined, SWIMWEAR)),
    row("campfire", "營火", "圍著營火取暖聊天", "campfire-tuan", "campfire-shu", does("sit"), does("sit", "talk")),
    row("sea", "看海", "站在海邊吹風", "sea-tuan", "sea-shu", { pose: "stand", ...SWIMWEAR }),
    row("stall", "喝椰子", "小攤買椰子：老闆遞過來，付錢、碰杯、一起喝", at(5.535, 4.308, 2.222), at(4.975, 3.754, 2.222), does("stand", "talk"), STAND),
    row("sandcastle", "堆沙堡", "一起堆沙堡：一個鏟沙裝桶倒扣，一個拍實城牆", at(-6.039, 3.759, -1.321), at(-7.159, 4.829, 2.914), { pose: "stand", ...SWIMWEAR }),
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
    row("tourLiving", "參觀客廳", "客廳：這套樓盤的裝修風格，沙發、地毯、吊燈、窗簾、窗外景色都配好了，坐下來感受一下", at(-1.0, 1.62, PI), at(0.15, 1.62, PI), does("stand", "talk"), does("stand", "wave")),
    row("tourKitchen", "參觀廚房", "廚房：中島、櫃體顏色跟裝修風格走，以後在這裡做大餐", at(-1.15, -1.22, PI), at(0.25, -1.22, PI), does("stand", "talk"), does("stand", "browseClothes")),
    row("tourDining", "參觀餐廳", "餐廳：餐桌、餐椅、吊燈和裝飾畫都是這套風格，過年全家一起吃飯", at(3.25, -1.35, PI), at(4.35, -1.35, PI), does("stand", "talk"), does("stand", "wave")),
    row("tourBed1", "參觀睡房1", "睡房1：大床、衣櫃、床頭燈，libie 肯定先佔一個枕頭", at(7.35, -4.02, PI / 2), at(7.35, -3.32, PI / 2), does("stand", "talk"), does("stand", "cheer")),
    row("tourBed2", "參觀睡房2", "睡房2：大床衣櫃採光好，客人來住或者以後寶寶房", at(7.35, -1.57, PI / 2), at(7.35, -0.87, PI / 2), does("stand", "talk"), does("stand", "wave")),
    row("tourBed3", "參觀睡房3", "睡房3：又一間真睡房，床和衣櫃都齊全", at(7.35, 0.88, PI / 2), at(7.35, 1.58, PI / 2), does("stand", "talk"), does("stand", "cheer")),
    row("tourBed4", "參觀睡房4", "睡房4：第四間睡房，全家一人一間都夠住", at(7.35, 3.33, PI / 2), at(7.35, 4.03, PI / 2), does("stand", "talk"), does("stand", "wave")),
    row("tourUp1", "參觀二樓主臥", "走樓梯上二樓：主臥大床、衣櫃、吊燈，裝修跟樓下同一套風格", at(7.35, -4.02, PI / 2, 2.35), at(7.35, -3.32, PI / 2, 2.35), does("stand", "talk"), does("stand", "cheer")),
    row("tourUp2", "參觀二樓睡房", "二樓睡房：大床衣櫃採光好，樓上樓下房間都齊全", at(7.35, -1.57, PI / 2, 2.35), at(7.35, -0.87, PI / 2, 2.35), does("stand", "talk"), does("stand", "wave")),
    row("tourBath", "參觀浴室", "浴室：獨立浴缸、雙洗手台、玻璃淋浴間，毛巾和浴缸托盤都擺好了", at(3.0, 3.48, 0), at(4.05, 3.48, 0), does("stand", "talk"), does("stand", "wave")),
    row("pay", "簽約買房", "坐在經紀桌前簽約：看清楚樓盤戶型面積價格，簽名付錢，房子就是你們的啦", at(-7.5, 1.81, PI, 0.465), at(-6.3, 1.81, PI, 0.465), does("sit", "press"), does("sit", "talk"), [[-7.5, 1.38], [-6.3, 1.38]]),
    row("entry", "門口", "到地產商啦", at(-0.85, 4.45, 0.15), at(0.05, 4.45, -0.15), STAND, does("stand", "wave")),
  ],
  hospital: [
    row("main", "掛號候診", "醫院婦產科：掛號處登記，候診區還有其他懷孕的媽媽和家人", at(-8.45, -3.25, PI), at(-7.55, -3.25, PI), does("stand", "talk"), does("stand", "wave")),
    row("test", "驗孕", "洗手間驗孕：小鼠拿著驗孕棒等結果，小團在旁邊陪著，隨機成功或沒成功", at(2.2, 3.65, 0), at(1.35, 3.65, 0), does("stand", "talk"), does("stand", "press")),
    /* The result, face to face in the washroom: two lines is a happy
       hug with hearts; one line is 小鼠 sad with tears, hugged and
       comforted by 小團. */
    row("testHappy", "開心抱抱", "兩條線！小團小鼠開心抱抱，又笑又哭，libie 要當姐姐啦", at(1.95, 3.6, -PI / 2), at(1.45, 3.6, PI / 2),
      does("stand", "hug", { effects: { hearts: true, sparkles: true } }), does("stand", "hug", { effects: { hearts: true } })),
    row("testSad", "傷心安慰", "一條線，這次沒懷上：小鼠有點傷心，小團抱著她安慰，沒關係下次再試", at(1.95, 3.6, -PI / 2), at(1.45, 3.6, PI / 2),
      does("stand", "hug"), does("stand", "hug", { effects: { tears: true } })),
    row("ultrasound", "B超檢查", "B超室：小鼠躺好，小團陪在旁邊，醫生面對兩人指著屏幕講寶寶影像和心跳", at(-4.55, -2.9, PI / 2), at(-3.5, -2.9, PI, 0.72, [-4.55, -1.7]), does("stand", "talk"), does("sleep")),
    /* The doctor tells them the result face to face: 小鼠 sits up on
       the bed facing the doctor, 小團 beside her, both reacting. */
    row("ultrasoundResult", "聽B超結果", "醫生面對小鼠小團說B超結果：寶寶健康，心跳有力，兩人開心反應", at(-4.45, -2.35, PI / 2), at(-3.45, -2.2, PI / 2, 0.7, [-4.55, -1.7]),
      does("stand", "cheer", { effects: { hearts: true } }), does("sit", "talk", { effects: { hearts: true } })),
    row("checkup", "產檢", "產檢室：醫生問診量體重，講寶寶週數和注意事項", at(1.0, -2.82, PI, 0.465), at(0.0, -2.82, PI, 0.465), does("sit", "talk"), does("sit", "talk"), [[1.0, -3.38], [0.0, -3.38]]),
    row("class", "上課學照顧寶寶", "孕婦教室：老師面對學員出聲講課，教抱寶寶、餵奶、換尿布，其他家長一起學", at(-2.05, 1.74, 0, 0.465), at(-2.95, 1.74, 0, 0.465), does("sit", "talk"), does("sit", "talk"), [[-2.05, 2.32], [-2.95, 2.32]]),
    /* Listening and practising: nodding along, hearts, answering the teacher. */
    row("classPractice", "聽課練習", "小團小鼠聽老師講課，點頭回應，拿娃娃練習抱寶寶", at(-2.05, 1.74, 0, 0.465), at(-2.95, 1.74, 0, 0.465),
      does("sit", "talk", { effects: { hearts: true } }), does("sit", "cheer", { effects: { hearts: true } }), [[-2.05, 2.32], [-2.95, 2.32]]),
    row("delivery", "生產", "產房：醫護人員都在，小團握著小鼠的手陪產，寶寶要出生啦", at(3.55, -3.0, PI / 2), at(4.75, -3.0, PI, 0.78, [3.55, -1.8]), does("stand", "talk"), does("sleep")),
    row("nursery", "看寶寶", "嬰兒房：寶寶睡在小床裡，萌萌的臉，小手小腳揮動，護士在旁邊照顧", at(8.25, -3.35, PI), at(9.15, -3.35, PI), does("stand", "wave"), does("stand", "talk")),
    /* After delivery they stay one night in the postnatal ward: 小鼠
       rests in the ward bed with the baby in the crib beside her,
       小團 keeps her company and sleeps on the companion sofa-bed,
       the nurse does rounds and brings meals. */
    row("ward", "住院一晚", "產後病房：小鼠躺病床休息，寶寶在旁邊嬰兒床睡覺，小團陪床握著她的手，護士查房送月子餐", at(5.15, 2.35, -PI / 2), at(4.35, 2.35, PI, 0.72, [5.15, 1.15]), does("stand", "talk"), does("sleep")),
    row("wardNight", "陪床過夜", "夜裡病房安安靜靜：小鼠和寶寶睡了，小團在陪床沙發上睡，半夜寶寶哼哼他起來看看", at(5.6, 4.25, PI / 2, 0.55, [5.6, 3.3]), at(4.35, 2.35, PI, 0.72, [5.15, 1.15]), does("side"), does("sleep")),
    /* Next morning: discharge — 小鼠 holds the baby properly in her
       arms, 小團 carries the bags, and they head home together. */
    row("discharge", "抱寶寶出院", "第二天出院啦：醫生檢查完說可以回家，小鼠抱著寶寶（托住頭和屁股貼近胸口），小團提著待產包，兩個人抱寶寶回家", at(5.9, 3.15, 0.3), at(5.05, 3.15, -0.2), does("stand", "carry"), does("stand", "holdBaby")),
    row("entry", "門口", "到醫院啦", at(-8.45, 4.3, 0.15), at(-7.55, 4.3, -0.15), STAND, does("stand", "wave")),
  ],
  play: [
    row("main", "看電影", "去玩：公園電影院放鬆", "play-tuan", "play-shu", does("sit")),
    row("swing", "盪鞦韆", "一起盪鞦韆", "swing-tuan", "swing-shu", does("sit")),
    row("seesaw", "翹翹板", "翹翹板，一上一下", "seesaw-tuan", "seesaw-shu", does("sit")),
    row("slide", "溜滑梯", "溜滑梯，咻", at(-8.37, 2.75, PI / 2), at(-2.97, 2.09, -1.35), STAND, STAND, [[-8.45, 2.75], [-2.88, 2.09]]),
    row("snack", "買爆米花", "小攤買爆米花和飲料", at(3.02, -5.04, 2.6), at(3.74, -4.94, -2.9), STAND),
    row("bench", "樹下休息", "坐在大樹下乘涼", "bench-tuan", "bench-shu", does("sit")),
    row("entry", "入口", "到公園啦", at(0, 5.3, 0.15), at(0.8, 5.3, -0.15), STAND),
  ],
  babyshop: [
    row("main", "逛母嬰店", "母嬰店：孕婦裝、嬰兒衣服、奶瓶奶粉、尿布、嬰兒車、嬰兒床、玩具，慢慢逛慢慢挑", at(-0.7, -2.35, PI), at(0.7, -2.35, PI), does("stand", "browseClothes"), does("stand", "browseClothes")),
    row("maternity", "看孕婦裝", "孕婦裝架前：寬鬆連衣裙、托腹褲，肚子再大也穿得舒服，試穿照鏡子", at(-3.5, -2.45, PI), at(-2.3, -2.45, PI), does("stand", "talk"), does("stand", "browseClothes")),
    row("baby", "看嬰兒用品", "嬰兒衣服和奶瓶奶粉架：小小連體衣、奶瓶、奶粉罐，拿起來看看", at(2.4, -2.4, PI), at(3.6, -2.4, PI), does("stand", "carry"), does("stand", "browseClothes")),
    row("toys", "挑玩具", "玩具架：小熊玩偶、彩虹球、積木、搖鈴，寶寶肯定喜歡", at(-4.55, 1.9, -PI / 2), at(-4.55, 1.05, -PI / 2), does("stand", "carry"), does("stand", "cheer")),
    row("stroller", "看嬰兒車嬰兒床", "嬰兒推車和實木嬰兒床：推一推、搖一搖，寶寶睡裡面安安穩穩", at(3.95, -0.7, PI / 2), at(3.95, 0.3, PI / 2), does("stand", "press"), does("stand", "talk")),
    row("pay", "收銀結帳", "收銀台結帳：扣小團小鼠錢包，買好的東西裝袋帶回家", at(-0.6, 1.75, 0), at(0.6, 1.75, 0), does("stand", "press"), does("stand", "carry")),
    row("entry", "門口", "到母嬰店啦", at(-0.4, 4.1, 0.15), at(0.4, 4.1, -0.15), STAND, does("stand", "wave")),
  ],

  /* Travel destinations share one layout: photo arch centre, landmark
     north-west, activity props north, stall east, bench west. */
  mountain: [
    row("main", "觀景台拍照", "山裡露營地：花環拱門下拍照，背景是松林木屋和雪山", at(-0.45, 2.0, PI), at(0.45, 2.0, PI), does("stand", "wave"), does("stand", "cheer")),
    row("act1", "林間散步", "沿著小徑散步，過小木橋，撿一片好看的葉子", at(-0.5, -1.55, PI), at(0.5, -1.55, PI), STAND, does("stand", "talk")),
    row("act2", "溪邊玩水", "溪邊玩水：溪水冰冰涼涼，洗洗手，堆個小石塔許願", at(2.55, -2.35, PI), at(3.45, -2.35, PI), does("crouch", "washHands"), does("crouch", "talk")),
    row("act3", "營火烤食", "圍著營火烤番薯，講故事等星星出來", at(-1.55, -3.1, PI / 2, 0.18), at(0.35, -3.1, -PI / 2, 0.18), does("sit", "eat"), does("sit", "talk")),
    row("rest", "帳篷休息", "長椅坐坐喝熱茶，看松樹搖啊搖", at(-4.95, 2.5, 0.5, 0.47), at(-4.4, 2.85, 0.5, 0.47), does("sit", "drink", { drink: "tea" }), does("sit", "talk")),
    row("stall", "山裡小吃攤", "小吃攤買烤番薯和草藥茶，老闆熱情招呼", at(4.85, 2.85, 2.47), at(5.55, 3.25, 2.47), does("stand", "talk"), STAND),
    row("entry", "入口", "到山裡露營地啦，空氣都是甜的", at(-0.4, 5.5, 0.15), at(0.4, 5.5, -0.15), STAND, does("stand", "wave")),
  ],
  onsen: [
    row("main", "溫泉門口拍照", "溫泉旅館門口拍照，招牌和竹籬笆都好看", at(-0.45, 2.0, PI), at(0.45, 2.0, PI), does("stand", "wave"), does("stand", "cheer")),
    row("act1", "泡溫泉", "露天溫泉熱氣騰騰，靠著石頭慢慢泡，疲勞都泡掉", at(-0.1, -1.35, PI), at(0.85, -1.35, PI), does("stand", "talk"), does("stand", "cheer")),
    row("act2", "足湯聊天", "足湯邊坐坐，腳泡在熱水裡聊天喝茶", at(-4.15, -0.15, 0.5, 0.55), at(-3.3, -0.55, 0.5, 0.55), does("sit", "talk"), does("sit", "drink", { drink: "tea" })),
    row("act3", "竹林散步", "石燈籠小徑散步，竹葉沙沙響，好安靜", at(3.0, -2.0, PI), at(3.9, -2.0, PI), STAND, does("stand", "talk")),
    row("rest", "休息喝冰牛奶", "泡完湯坐下來喝冰牛奶，儀式感滿滿", at(-4.95, 2.5, 0.5, 0.47), at(-4.4, 2.85, 0.5, 0.47), does("sit", "drink", { drink: "wellness" }), does("sit", "talk")),
    row("stall", "溫泉小吃攤", "小吃攤買溫泉蛋和烤麻糬", at(4.85, 2.85, 2.47), at(5.55, 3.25, 2.47), does("stand", "talk"), STAND),
    row("entry", "入口", "到溫泉旅館啦，先換浴衣", at(-0.4, 5.5, 0.15), at(0.4, 5.5, -0.15), STAND, does("stand", "wave")),
  ],
  oldtown: [
    row("main", "石橋拍照", "水鄉古鎮：石橋和紅燈籠下拍照，河景當背景", at(-0.45, 2.0, PI), at(0.45, 2.0, PI), does("stand", "wave"), does("stand", "cheer")),
    row("act1", "坐烏篷船", "河邊看烏篷船慢慢搖過，船夫哼著小調", at(-3.6, -1.75, PI), at(-2.7, -1.75, PI), STAND, does("stand", "wave")),
    row("act2", "逛老街", "老街小店一家家逛，糖畫、剪紙、油紙傘都好看", at(-1.9, -3.95, PI), at(-1.0, -3.95, PI), does("stand", "browseClothes"), does("stand", "talk")),
    row("act3", "放河燈", "河邊放一盞河燈，許個小願望，看它漂遠", at(2.6, -1.9, PI), at(3.5, -1.9, PI), does("crouch", "press"), does("crouch", "talk")),
    row("rest", "茶館聽戲", "茶桌坐坐，蓋碗茶配瓜子，悠閒一下午", at(-4.95, 2.5, 0.5, 0.47), at(-4.4, 2.85, 0.5, 0.47), does("sit", "drink", { drink: "tea" }), does("sit", "talk")),
    row("stall", "古鎮小吃攤", "小吃攤買糖畫和桂花糕，師傅手藝真好", at(4.85, 2.85, 2.47), at(5.55, 3.25, 2.47), does("stand", "talk"), STAND),
    row("entry", "入口", "到水鄉古鎮啦，石板路慢慢走", at(-0.4, 5.5, 0.15), at(0.4, 5.5, -0.15), STAND, does("stand", "wave")),
  ],
  city: [
    row("main", "廣場拍照", "市中心廣場：噴泉和高樓當背景，合照一張", at(-0.45, 2.0, PI), at(0.45, 2.0, PI), does("stand", "wave"), does("stand", "cheer")),
    row("act1", "街角咖啡", "街角咖啡桌坐坐，拿鐵拉花是愛心形狀", at(-5.05, -1.5, PI / 2, 0.47), at(-3.55, -1.5, -PI / 2, 0.47), does("sit", "drink", { drink: "coffee" }), does("sit", "talk")),
    row("act2", "看展覽", "城市美術館門口看展覽海報，一幅幅慢慢看", at(-4.6, -4.35, PI), at(-3.7, -4.35, PI), STAND, does("stand", "talk")),
    row("act3", "逛商店街", "商店街櫥窗慢慢逛，試墨鏡互相笑", at(3.0, -2.1, PI), at(3.9, -2.1, PI), does("stand", "browseClothes"), does("stand", "cheer")),
    row("rest", "長椅休息", "廣場長椅坐坐，看噴泉發呆餵鴿子", at(-4.95, 2.5, 0.5, 0.47), at(-4.4, 2.85, 0.5, 0.47), does("sit"), does("sit", "talk")),
    row("stall", "街角小吃攤", "小吃攤買意式雪糕和牛角包", at(4.85, 2.85, 2.47), at(5.55, 3.25, 2.47), does("stand", "talk"), STAND),
    row("entry", "入口", "到市中心啦，先逛廣場", at(-0.4, 5.5, 0.15), at(0.4, 5.5, -0.15), STAND, does("stand", "wave")),
  ],
  farm: [
    row("main", "向日葵田拍照", "鄉村農場：紅穀倉和向日葵當背景，笑得比花燦爛", at(-0.45, 2.0, PI), at(0.45, 2.0, PI), does("stand", "wave"), does("stand", "cheer")),
    row("act1", "摘草莓", "菜畦邊摘草莓，一顆顆紅紅的，邊摘邊吃一顆", at(-0.15, -2.55, PI), at(0.75, -2.55, PI), does("crouch", "press"), does("crouch", "eat")),
    row("act2", "餵奶牛", "餵奶牛花花吃乾草，它溫順地蹭蹭手", at(5.9, -2.5, 1.9), at(5.9, -3.3, 1.9), does("stand", "talk"), does("stand", "wave")),
    row("act3", "坐拖拉機", "拖拉機旁邊合照，突突突繞農場一圈", at(-6.6, 2.2, -0.9), at(-6.6, 3.1, -0.9), STAND, does("stand", "cheer")),
    row("rest", "穀倉邊休息", "長椅坐坐喝鮮牛奶，看雲朵像棉花糖", at(-4.95, 2.5, 0.5, 0.47), at(-4.4, 2.85, 0.5, 0.47), does("sit", "drink", { drink: "wellness" }), does("sit", "talk")),
    row("stall", "農場小吃攤", "小吃攤買鮮牛奶和雞蛋撻，都是農場自產", at(4.85, 2.85, 2.47), at(5.55, 3.25, 2.47), does("stand", "talk"), STAND),
    row("entry", "入口", "到鄉村農場啦，先深呼吸", at(-0.4, 5.5, 0.15), at(0.4, 5.5, -0.15), STAND, does("stand", "wave")),
  ],
  island: [
    row("main", "碼頭拍照", "小島碼頭：果凍海和木船當背景，合照一張", at(-0.45, 2.0, PI), at(0.45, 2.0, PI), does("stand", "wave"), does("stand", "cheer")),
    row("act1", "吊床午睡", "椰子樹下吊床搖啊搖，聽海浪快睡著了", at(-4.9, -2.2, 0.55), at(-3.9, -2.6, 0.55), does("stand", "talk"), does("stand", "cheer")),
    row("act2", "浮潛看魚", "海邊看小魚五顏六色，珊瑚旁邊有小丑魚", at(0.9, -3.3, PI), at(1.8, -3.3, PI), does("crouch", "talk"), does("crouch", "wave")),
    row("act3", "坐小船", "碼頭邊看小船，船夫說運氣好能看見海龜", at(-5.0, -3.5, PI), at(-4.2, -3.5, PI), STAND, does("stand", "wave")),
    row("rest", "沙灘休息", "沙灘椅旁邊坐坐喝椰子，撿最完整的貝殼", at(-4.95, 2.5, 0.5, 0.47), at(-4.4, 2.85, 0.5, 0.47), does("sit", "drink", { drink: "tea" }), does("sit", "talk")),
    row("stall", "島上小吃攤", "小吃攤買椰子和芒果糯米飯，島上現摘", at(4.85, 2.85, 2.47), at(5.55, 3.25, 2.47), does("stand", "talk"), STAND),
    row("entry", "入口", "坐船到小島啦，水好清", at(-0.4, 5.5, 0.15), at(0.4, 5.5, -0.15), STAND, does("stand", "wave")),
  ],
  carshop: [
    row("main", "看車", "車行展廳：轎車、SUV、掀背車一排排，慢慢看慢慢挑，銷售員熱情介紹", at(-2.7, 0.1, PI), at(-1.7, 0.1, PI), does("stand", "talk"), does("stand", "browseClothes")),
    row("ev", "看小電車", "小電車圓潤可愛，充電便宜，寶寶座椅也能裝", at(6.2, -0.85, PI), at(7.2, -0.85, PI), does("stand", "talk"), does("stand", "cheer")),
    row("ebike", "看電瓶車", "電瓶車和電動單車：兩個人騎剛好，買菜有車筐，不載寶寶", at(-5.1, 3.7, PI), at(-4.1, 3.7, PI), does("stand", "talk"), does("stand", "wave")),
    row("pay", "簽約付錢", "銷售桌前簽約付錢，扣錢包，車就停在家門口啦", at(-0.6, 5.25, PI), at(0.6, 5.25, PI), does("stand", "press"), does("stand", "talk")),
    row("service", "加油充電洗車", "加油站、充電樁、洗車區都在車行，油量電量和清潔都照顧好", at(7.25, 3.6, PI / 2), at(7.25, 2.7, PI / 2), does("stand", "press"), does("stand", "talk")),
    row("entry", "門口", "到車行啦，展廳好亮堂", at(-0.4, 5.9, 0.15), at(0.4, 5.9, -0.15), STAND, does("stand", "wave")),
  ],
  garden: [
    row("main", "看菜畦", "後花園：六塊菜畦、花圃、雞舍，libie 在花邊玩，慢慢逛", at(-2.95, 0.95, PI), at(-1.95, 0.95, PI), does("stand", "talk"), does("stand", "wave")),
    row("plant", "鬆土播種", "蹲在菜畦邊鬆土播種，澆一點水，種子慢慢發芽", at(-2.95, 0.55, PI), at(-1.95, 0.55, PI), does("crouch", "press"), does("crouch", "talk")),
    row("water", "澆水施肥", "提著澆水壺一畦一畦澆水，再撒一點肥，長得快", at(-6.0, 0.55, PI), at(-5.0, 0.55, PI), does("stand", "carry"), does("stand", "talk")),
    row("harvest", "親手收穫", "蹲下親手摘菜摘果子剪花，一樣一樣放進籃子提回廚房", at(0.15, 0.55, PI), at(1.15, 0.55, PI), does("crouch", "carry"), does("crouch", "cheer")),
    // one picking spot at each bed, so they walk to the bed that is ready
    ...([[-5.6, -3.2], [-2.5, -3.2], [0.6, -3.2], [-5.6, -0.5], [-2.5, -0.5], [0.6, -0.5]] as const).map(([bx, bz], i) =>
      row(`harvest${i + 1}`, `摘菜畦${i + 1}`, `走到菜畦${i + 1}邊蹲下，親手摘下來一樣一樣放進籃子`, at(bx - 0.35, bz + 1.08, PI), at(bx + 0.62, bz + 1.08, PI), does("crouch", "pickUp"), does("crouch", "carry"))),
    ...([[-5.6, -3.2], [-2.5, -3.2], [0.6, -3.2], [-5.6, -0.5], [-2.5, -0.5], [0.6, -0.5]] as const).map(([bx, bz], i) =>
      row(`look${i + 1}`, `看菜畦${i + 1}`, `走到菜畦${i + 1}邊蹲下看長勢，摸摸葉子看還差多久成熟`, at(bx - 0.35, bz + 1.08, PI), at(bx + 0.62, bz + 1.08, PI), does("crouch", "talk"), does("crouch", "wave"))),
    row("eggs", "去雞窩撿蛋", "走到雞窩邊蹲下，一個一個撿雞蛋放進籃子，母雞在旁邊咯咯叫", at(4.72, -1.18, PI), at(5.62, -1.18, PI), does("crouch", "pickUp"), does("crouch", "carry")),
    row("henFeed", "餵雞", "蹲下撒飼料，母雞和小雞圍過來啄食咯咯叫，libie 在遠處看不嚇雞", at(5.62, -0.32, PI / 2), at(5.62, 0.52, PI / 2 - 0.35), does("crouch", "feedCat"), does("crouch", "talk")),
    row("henPet", "摸摸雞", "蹲下伸手輕輕摸母雞，牠靠近拍拍翅膀咯咯叫，小雞跟在媽媽身邊", at(5.68, -0.35, PI / 2), at(5.68, 0.5, PI / 2 - 0.35), does("crouch", "petCat"), does("crouch", "cheer")),
    row("henHome", "趕雞回雞舍", "慢慢把母雞小雞趕回雞舍門口，牠們拍著翅膀排隊回去", at(5.35, -2.55, PI / 2), at(5.35, -1.7, PI / 2 - 0.4), does("stand", "wave"), does("stand", "talk")),
    row("chickens", "餵雞撿蛋", "雞舍邊餵食餵水，母雞咯咯叫，去雞窩撿蛋放籃子，libie 不嚇雞", at(5.9, -1.15, PI), at(6.9, -1.15, PI), does("crouch", "carry"), does("stand", "wave")),
    row("sell", "擺攤賣菜", "花園小攤擺好：自家種的菜果花和雞蛋，客人來買，討價還價", at(5.75, 4.45, 0), at(6.75, 4.45, 0), does("stand", "talk"), does("stand", "wave")),
    row("rest", "樹下休息", "大樹下長椅坐坐，看 libie 和雞在園子裡玩", at(-3.85, 2.95, 0.4, 0.47), at(-3.0, 3.3, 0.4, 0.47), does("sit", "talk"), does("sit", "drink", { drink: "tea" })),
    row("entry", "花園門口", "到後花園啦，青草和花香", at(2.5, 5.6, 0.15), at(3.3, 5.6, -0.15), STAND, does("stand", "wave")),
  ],
  upstairs: [
    row("main", "巡視二樓", "上外樓梯到二樓出租層：五間房、兩間衛浴、客廳、廚房、洗衣區，獨立出入口不經過一樓", at(-5.4, 0.85, PI), at(-3.8, 0.85, PI), does("stand", "talk"), does("stand", "wave")),
    row("living", "客廳坐坐", "二樓客廳沙發坐坐，看看電視，租客共用空間收拾得乾乾淨淨", at(-5.2, 0.85, PI), at(-4.0, 0.85, PI), does("stand", "talk"), does("stand", "cheer")),
    row("kitchen", "看廚房", "二樓廚房：爐灶、水槽、冰箱、島台，租客自己做飯", at(8.55, 0.2, PI / 2), at(8.55, 1.3, PI / 2), does("stand", "stir"), does("stand", "talk")),
    row("laundry", "洗衣區", "洗衣區：洗衣機、烘乾機、晾衣架，租客洗衣服不用下樓", at(-2.15, 5.05, 0), at(-1.25, 5.05, 0), does("stand", "press"), does("stand", "talk")),
    row("rooms", "看房間", "五間房家具齊全：雙人床、書桌、衣櫃，拎包就能入住", at(-8.1, -3.2, PI), at(-7.1, -3.2, PI), does("stand", "talk"), does("stand", "wave")),
    row("stairsUp", "走外樓梯上二樓", "從街邊走外置樓梯一級一級上二樓，進獨立出入口，不經過一樓主人家", at(0.35, 5.3, PI), at(1.25, 5.3, PI), STAND, does("stand", "wave")),
    row("tenantChat", "和租客聊天", "在二樓客廳和租客聊天，聽聽二樓生活，喝杯茶", at(-5.25, 0.85, PI), at(-4.05, 0.85, PI), does("stand", "talk"), does("stand", "talk")),
    row("tenantMeal", "和租客一起吃飯", "租客做了飯邀請上二樓，坐在餐桌一起吃飯聊天", at(4.25, 0.05, 2.36, 0.46), at(6.15, 0.05, -2.36, 0.46), does("sit", "eat"), does("sit", "eat")),
    row("tenantRent", "收租提醒", "和租客確認租金：每兩星期一次，到期轉賬進錢包", at(-4.9, 0.85, PI), at(-3.9, 0.85, PI), does("stand", "talk"), does("stand", "phone")),
    // knocking on each tenant's door
    ...([[-8.1, -2.4, PI], [-4.3, -2.4, PI], [-0.5, -2.4, PI], [7.3, -2.4, PI], [-7.8, 2.6, 0]] as const).map(([dx, dz, f], i) =>
      row(`tenantVisit${i + 1}`, `串門房${["一", "二", "三", "四", "五"][i]}`, "敲租客的門串門，租客開門招呼進去喝茶聊天",
        at(dx - 0.42, dz + (f === PI ? 0.85 : -0.85), f), at(dx + 0.42, dz + (f === PI ? 0.85 : -0.85), f), does("stand", "talk"), does("stand", "wave"))),
    row("entry", "外樓梯門口", "外置樓梯獨立出入口，租客上下樓不經過一樓主人家", at(0.35, 5.3, 0.15), at(1.25, 5.3, -0.15), STAND, does("stand", "wave")),
  ],
};
/** Everything there is to do outside, by place, in the order of the buttons. "entry" is where they arrive. */
export const PLACE_ACTS = Object.fromEntries(
  Object.entries(ROWS).map(([id, rows]) => [id, rows.map(({ step, label, toast, tuan, shu }): PlaceAct => ({ step, label, toast, tuan, shu }))]),
) as Record<PlaceId, PlaceAct[]>;
