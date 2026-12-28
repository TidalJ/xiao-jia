import { ICONS, type IconName } from "./parts/icons/icons";

/* A few more line pictures in the same hand as parts/icons: 24 x 24 grid, one path, stroke 1.7, no fill. */
const MORE = {
  hug: "M12 20.2C7.2 16.6 4 13.5 4 9.9a4.2 4.2 0 0 1 8-1.9 4.2 4.2 0 0 1 8 1.9c0 3.600-3.200 6.700-8 10.300zM8.300 11.600c1 1.500 2.200 2.200 3.700 2.200s2.700-.7 3.700-2.200",
  hands: "M3.200 8.200 7 6.400l4 2.200 4.200-2.300 5.600 2.700v6.200l-2.400 1M3.200 8.200v7l3 1.200 3.600 3a1.700 1.700 0 0 0 2.300 0l5.800-4.500a1.500 1.500 0 0 0 .1-2.200L14 9.200l-2.900 2.200a1.700 1.700 0 0 1-2.300-2.400L11 8.600",
  highFive: "M8 12.600V6.200a1.350 1.350 0 0 1 2.700 0v4.600V4.500a1.350 1.350 0 0 1 2.700 0v6.300V5.800a1.350 1.350 0 0 1 2.700 0v6.400V8.600a1.350 1.350 0 0 1 2.700 0v6.200c0 3.500-2.300 6-5.600 6-2.700 0-4-1-5.300-3.200l-2.700-4.500a1.400 1.400 0 0 1 2.300-1.600z",
  window: "M5.500 4h13a1.200 1.200 0 0 1 1.200 1.200v13.600a1.200 1.200 0 0 1-1.200 1.200h-13a1.200 1.200 0 0 1-1.200-1.200V5.200A1.200 1.200 0 0 1 5.500 4zM12 4v16M4.300 12h15.400",
  can: "M7 10h8v8.600a1.400 1.400 0 0 1-1.400 1.400H8.400A1.400 1.400 0 0 1 7 18.600zM15 13.200l4.600-5.200M18 6.800l3 2.600M7 16.600c-2.300 0-3.800-1.300-3.800-3.300S4.700 10 7 10c0-2.300 1.500-4.300 4-4.300",
  seat: "M6.500 11V7a2.500 2.500 0 0 1 2.500-2.500h6A2.500 2.500 0 0 1 17.500 7v4M4.500 11.200a1.800 1.800 0 0 1 3.500.6v2.400h8v-2.400a1.800 1.800 0 0 1 3.500-.6c.5 1.200-.2 2-.2 3V17a1 1 0 0 1-1 1H5.700a1 1 0 0 1-1-1v-2.800c0-1-.7-1.800-.2-3zM7 18v2M17 18v2",
  stand: "M12 7.400a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 10v5.500M12 10 8.600 13M12 10l3.400 3M12 15.500 9.800 20.500M12 15.500l2.200 5",
} as const;

export type AnyIcon = IconName | keyof typeof MORE;
export const iconPath = (name: AnyIcon): string => (name in MORE ? MORE[name as keyof typeof MORE] : ICONS[name as IconName]);

/** The places outside and what is done there, by the words on their buttons. */
const USED_FOR: Partial<Record<AnyIcon, string>> = {
  office: "上班", clinic: "診所", market: "超市", pool: "游泳池", gym: "健身房", travel: "去旅遊", park: "去玩",
  code: "寫程式", bowl: "午休便當", meeting: "開會", coffee: "喝咖啡", snack: "下午茶|買爆米花", dispenser: "接水",
  stethoscope: "照顧病人|問診|巡房", edit: "前台登記", pulse: "量血壓|中醫把脈", syringe: "打針換藥", bedroom: "躺著休息", chair: "候診|池邊坐|休息", water: "喝水休息|泡水", washHands: "洗手", book: "看書",
  cupping: "拔罐刮痧針灸", herb: "抓藥稱藥包藥", bag: "推車入場", greens: "蔬菜水果", meat: "肉零食", pay: "收銀付錢",
  people: "游泳", lifebuoy: "玩水", deckchair: "躺椅", treadmill: "跑步機", yoga: "瑜伽", dumbbell: "啞鈴", bike: "動感單車",
  camera: "打卡拍照", beach: "沙灘坐坐", sun: "曬太陽", smile: "營火|溜滑梯", sunset: "看海", drink: "喝椰子", scoop: "堆沙堡", lamp: "燈塔",
  film: "看電影", living: "盪鞦韆", coop: "翹翹板", plant: "樹下休息",
};
export const PLACE_ICON: Readonly<Record<string, AnyIcon | undefined>> = Object.fromEntries(
  Object.entries(USED_FOR).flatMap(([icon, labels]) => labels.split("|").map((label) => [label, icon as AnyIcon])),
);
