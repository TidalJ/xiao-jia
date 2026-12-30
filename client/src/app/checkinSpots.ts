/* ------------------------------------------------------------------ */
/* Check-in photo spot labels & photo kinds for every outing place,    */
/* extracted from App.tsx.                                             */
/* ------------------------------------------------------------------ */

import type { PhotoKind } from "../photos";
import type { PlaceId } from "../sceneTypes";

export interface CheckinSpot {
  kind: PhotoKind;
  label: string;
  place: string;
}

export const CHECKIN: Partial<Record<PlaceId, Record<string, CheckinSpot>>> = {
  it: { main: { kind: "couple", label: "IT 公司打卡", place: "IT公司" } },
  clinic: { main: { kind: "couple", label: "診所打卡", place: "診所" } },
  tcm: {
    main: { kind: "couple", label: "中醫院打卡", place: "中醫院" },
    consult: { kind: "couple", label: "陳醫師把脈打卡", place: "中醫院" },
  },
  market: { main: { kind: "couple", label: "超市買菜打卡", place: "超市" } },
  clothing: {
    main: { kind: "couple", label: "衣服店打卡", place: "衣服店" },
    mirror: { kind: "couple", label: "試衣鏡前新裝打卡", place: "衣服店" },
  },
  jewelry: {
    main: { kind: "couple", label: "首飾店打卡", place: "首飾店" },
    try: { kind: "couple", label: "試戴首飾打卡", place: "首飾店" },
  },
  estate: {
    main: { kind: "couple", label: "地產商看房打卡", place: "地產商" },
    tourLiving: { kind: "couple", label: "樣板房客廳打卡", place: "樣板房" },
  },
  gym: { main: { kind: "couple", label: "健身房打卡", place: "健身房" } },
  hospital: {
    main: { kind: "couple", label: "醫院婦產科打卡", place: "醫院" },
    ultrasound: { kind: "couple", label: "B超看寶寶打卡", place: "醫院B超室" },
    nursery: { kind: "couple", label: "嬰兒房看寶寶打卡", place: "嬰兒房" },
  },
  travel: {
    main: { kind: "beach", label: "海邊打卡合照", place: "海邊" },
    lighthouse: { kind: "sunset", label: "燈塔打卡", place: "海邊燈塔" },
    campfire: { kind: "sunset", label: "營火之夜", place: "海邊營地" },
  },
  play: { main: { kind: "couple", label: "公園電影院打卡", place: "公園" } },
  pool: { main: { kind: "beach", label: "游泳池打卡", place: "游泳池" } },
  mountain: { main: { kind: "couple", label: "山裡露營地打卡", place: "山裡露營地" } },
  onsen: { main: { kind: "couple", label: "溫泉旅館打卡", place: "溫泉旅館" } },
  oldtown: { main: { kind: "couple", label: "水鄉古鎮打卡", place: "水鄉古鎮" } },
  city: { main: { kind: "couple", label: "市中心廣場打卡", place: "市中心" } },
  farm: { main: { kind: "couple", label: "鄉村農場打卡", place: "鄉村農場" } },
  island: { main: { kind: "couple", label: "小島碼頭打卡", place: "小島" } },
  carshop: { main: { kind: "couple", label: "車行看車打卡", place: "車行" } },
  garden: { main: { kind: "garden", label: "後花園打卡", place: "後花園" } },
  babyshop: {
    main: { kind: "couple", label: "母嬰店打卡", place: "母嬰店" },
    maternity: { kind: "couple", label: "試穿孕婦裝打卡", place: "母嬰店" },
    baby: { kind: "couple", label: "挑嬰兒用品打卡", place: "母嬰店" },
  },
};
