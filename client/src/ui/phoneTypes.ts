import type { AnyIcon } from "../buttonIcons";
import type { PhotoKind } from "../photos";
import type { PhoneOwner } from "../social";

export type PhoneApp =
  | "wechat" | "calendar" | "recipes" | "notices" | "camera"
  | "album" | "music" | "xhs" | "map" | "weather" | "settings";

export const APP_LABEL: Record<PhoneApp, string> = {
  wechat: "微信", calendar: "日曆", recipes: "一周菜譜", notices: "通知",
  camera: "相機", album: "相冊", music: "音樂", xhs: "小紅書",
  map: "地圖", weather: "天氣", settings: "設置",
};

/** The first page of the phone. The weather stands over it, the settings are in its top corner. */
export const HOME_APPS: readonly (readonly [PhoneApp, label: string, icon: AnyIcon, colour: string])[] = [
  ["wechat", "微信", "message", "#3fa866"],
  ["calendar", "日曆", "calendar", "#d8705a"],
  ["recipes", "菜譜", "recipe", "#d99a35"],
  ["notices", "通知", "notices", "#7d86c4"],
  ["camera", "相機", "camera", "#6b7480"],
  ["music", "音樂", "music", "#c9658b"],
  ["xhs", "小紅書", "post", "#d9534f"],
  ["map", "地圖", "pin", "#4f9aa8"],
];

/** A little made-up, the same all day long. */
export const weatherOf = (day: number) => {
  const kinds = ["晴", "晴", "多雲", "小雨", "晴", "多雲", "晴"];
  return { now: 24 + (day % 6), kind: kinds[day % 7]!, kinds };
};

export const CAMERA_SCENES: { kind: PhotoKind; label: string }[] = [
  { kind: "couple", label: "小團小鼠合照" },
  { kind: "libie", label: "libie 特寫" },
  { kind: "home", label: "我們的小家" },
  { kind: "garden", label: "陽台花園" },
  { kind: "beach", label: "海邊風景" },
  { kind: "food", label: "一桌好菜" },
];

export const MAP_PLACES = [
  { id: "home", label: "小家", x: 50, y: 62, km: 0, min: 0 },
  { id: "market", label: "超市", x: 24, y: 40, km: 0.8, min: 10 },
  { id: "park", label: "公園", x: 72, y: 34, km: 1.2, min: 15 },
  { id: "clinic", label: "診所", x: 82, y: 66, km: 2.4, min: 8 },
  { id: "tcm", label: "中醫院", x: 64, y: 82, km: 2.9, min: 9 },
  { id: "clothing", label: "衣服店", x: 42, y: 30, km: 1.6, min: 7 },
  { id: "jewelry", label: "首飾店", x: 56, y: 44, km: 1.8, min: 8 },
  { id: "estate", label: "地產商", x: 34, y: 56, km: 2.1, min: 9 },
  { id: "hospital", label: "醫院", x: 46, y: 70, km: 2.6, min: 8 },
  { id: "it", label: "IT 公司", x: 18, y: 74, km: 3.1, min: 12 },
  { id: "beach", label: "海邊", x: 88, y: 14, km: 9.5, min: 22 },
] as const;

export const XHS_ACCOUNT: Record<PhoneOwner, { id: string; avatar: string; bg: string }> = {
  tuan: { id: "xiaotuan_ade", avatar: "團", bg: "#5b7fa6" },
  shu: { id: "xiaoshu_ade", avatar: "鼠", bg: "#c9859b" },
};
