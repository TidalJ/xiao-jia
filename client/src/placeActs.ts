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
  play: [
    row("main", "看電影", "去玩：公園電影院放鬆", "play-tuan", "play-shu", does("sit")),
    row("swing", "盪鞦韆", "一起盪鞦韆", "swing-tuan", "swing-shu", does("sit")),
    row("seesaw", "翹翹板", "翹翹板，一上一下", "seesaw-tuan", "seesaw-shu", does("sit")),
    row("slide", "溜滑梯", "溜滑梯，咻", at(-8.37, 2.75, PI / 2), at(-2.97, 2.09, -1.35), STAND, STAND, [[-8.45, 2.75], [-2.88, 2.09]]),
    row("snack", "買爆米花", "小攤買爆米花和飲料", at(3.02, -5.04, 2.6), at(3.74, -4.94, -2.9), STAND),
    row("bench", "樹下休息", "坐在大樹下乘涼", "bench-tuan", "bench-shu", does("sit")),
    row("entry", "入口", "到公園啦", at(0, 5.3, 0.15), at(0.8, 5.3, -0.15), STAND),
  ],
};
/** Everything there is to do outside, by place, in the order of the buttons. "entry" is where they arrive. */
export const PLACE_ACTS = Object.fromEntries(
  Object.entries(ROWS).map(([id, rows]) => [id, rows.map(({ step, label, toast, tuan, shu }): PlaceAct => ({ step, label, toast, tuan, shu }))]),
) as Record<PlaceId, PlaceAct[]>;
