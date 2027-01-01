/* 母嬰店 stock: maternity clothes for 小鼠 (into the wardrobe, worn
   over the growing belly) and baby things brought home for the baby
   to use (bottle, formula, nappies, stroller, crib, toys). New styles
   arrive every Adelaide day, like the clothing and jewellery shops. */
import type { WearItem } from "./wardrobe";

export interface BabyItem {
  id: string;
  name: string;
  category: string;
  color: string;
  price: number;
  /** What it is for, in the panel and when the baby uses it at home. */
  use: string;
}

const b = (x: BabyItem): BabyItem => x;

/** Maternity clothes: bought into 小鼠's wardrobe and worn like any dress. */
export const MATERNITY_SHOP: readonly WearItem[] = [
  { id: "mat-dress-pink", name: "粉色孕婦連衣裙", person: "shu", slot: "dress", category: "孕婦裝", color: "#f2a8bc", outfit: "outing", price: 169, shop: "babyshop" },
  { id: "mat-dress-sage", name: "鼠尾草綠孕婦裙", person: "shu", slot: "dress", category: "孕婦裝", color: "#a8c3a0", outfit: "outing", price: 159, shop: "babyshop" },
  { id: "mat-top-cream", name: "奶白寬鬆孕婦上衣", person: "shu", slot: "top", category: "孕婦裝", color: "#f6ead6", outfit: "home", price: 99, shop: "babyshop" },
  { id: "mat-pants", name: "托腹孕婦褲", person: "shu", slot: "bottom", category: "孕婦裝", color: "#8fb2cc", outfit: "outing", price: 119, shop: "babyshop" },
  { id: "mat-pajamas", name: "孕婦睡衣套裝", person: "shu", slot: "dress", category: "孕婦裝", color: "#c9b8e0", outfit: "pajamas", price: 129, shop: "babyshop" },
  { id: "mat-cardigan", name: "哺乳針織外套", person: "shu", slot: "outer", category: "孕婦裝", color: "#e8c39a", outfit: "home", price: 149, shop: "babyshop" },
];

/** Baby things: brought home, kept with the baby, used in care. */
export const BABY_SHOP: readonly BabyItem[] = [
  b({ id: "baby-onesie-pink", name: "粉色嬰兒連體衣", category: "嬰兒衣服", color: "#f6c9d4", price: 49, use: "給寶寶穿，軟軟的很舒服" }),
  b({ id: "baby-onesie-blue", name: "藍色嬰兒連體衣", category: "嬰兒衣服", color: "#bcd2e4", price: 49, use: "給寶寶穿，換尿布很方便" }),
  b({ id: "baby-romper-yellow", name: "鵝黃寶寶爬服", category: "嬰兒衣服", color: "#f5d67b", price: 59, use: "爬來爬去也不勒肚子" }),
  b({ id: "baby-hat", name: "寶寶小帽子", category: "嬰兒衣服", color: "#e58aa5", price: 29, use: "出門戴，護著小腦袋" }),
  b({ id: "baby-bottle", name: "防脹氣奶瓶", category: "奶瓶奶粉", color: "#fdf6ec", price: 39, use: "半夜餵奶就用它，寶寶喝得香" }),
  b({ id: "baby-formula", name: "嬰兒奶粉一罐", category: "奶瓶奶粉", color: "#f2c14e", price: 89, use: "沖奶粉餵寶寶，長高高" }),
  b({ id: "baby-diaper", name: "尿布一大包", category: "尿布", color: "#ffffff", price: 45, use: "半夜換尿布，屁屁乾爽" }),
  b({ id: "baby-wipes", name: "嬰兒濕巾", category: "尿布", color: "#a9cbd9", price: 15, use: "換尿布擦屁屁，輕輕的" }),
  b({ id: "baby-carseat", name: "兒童安全座椅", category: "嬰兒車", color: "#e8a0b4", price: 299, use: "裝在車後座，小小團坐進去系好安全帶" }),
  b({ id: "baby-stroller", name: "嬰兒推車", category: "嬰兒車", color: "#7d9b76", price: 599, use: "推寶寶去公園散步曬太陽" }),
  b({ id: "baby-crib", name: "實木嬰兒床", category: "嬰兒床", color: "#e8ddc8", price: 799, use: "擺在主臥大床旁邊，0–2 歲晚上睡進去蓋被，2 歲起改睡客房床" }),
  b({ id: "baby-blanket", name: "雲朵寶寶毯", category: "嬰兒床", color: "#f6c9d4", price: 69, use: "蓋著睡覺，暖暖的" }),
  b({ id: "baby-toy-ball", name: "彩虹玩具球", category: "玩具", color: "#f2c14e", price: 25, use: "寶寶追著球爬，咯咯笑" }),
  b({ id: "baby-toy-teddy", name: "小熊玩偶", category: "玩具", color: "#c9a06a", price: 59, use: "抱著小熊睡覺，不害怕" }),
  b({ id: "baby-toy-blocks", name: "積木一盒", category: "玩具", color: "#e08a4c", price: 79, use: "疊高高，倒了再疊" }),
  b({ id: "baby-toy-rattle", name: "搖鈴", category: "玩具", color: "#a8c3a0", price: 19, use: "搖一搖，寶寶眼睛跟著轉" }),
];

/* ---- 今日新款: new maternity and baby styles every day ---- */
const DAILY_MAT_STYLES: { name: string; slot: WearItem["slot"]; category: string; outfit: WearItem["outfit"]; price: number }[] = [
  { name: "孕婦連衣裙", slot: "dress", category: "孕婦裝", outfit: "outing", price: 179 },
  { name: "寬鬆孕婦上衣", slot: "top", category: "孕婦裝", outfit: "home", price: 109 },
  { name: "托腹孕婦褲", slot: "bottom", category: "孕婦裝", outfit: "outing", price: 129 },
  { name: "哺乳外套", slot: "outer", category: "孕婦裝", outfit: "home", price: 159 },
];
const DAILY_BABY_STYLES: { name: string; category: string; price: number; use: string }[] = [
  { name: "嬰兒連體衣", category: "嬰兒衣服", price: 55, use: "給寶寶穿新衣服，拍照片" },
  { name: "寶寶爬服", category: "嬰兒衣服", price: 65, use: "爬來爬去很自在" },
  { name: "寶寶小襪子", category: "嬰兒衣服", price: 19, use: "小腳丫暖暖的" },
  { name: "安撫玩偶", category: "玩具", price: 69, use: "抱著安撫玩偶睡覺" },
  { name: "布書", category: "玩具", price: 45, use: "翻布書看圖畫，咿咿呀呀" },
  { name: "寶寶毯子", category: "嬰兒床", price: 75, use: "蓋著午睡，香香的" },
];
const DAILY_COLORS: [string, string][] = [
  ["櫻花粉", "#f2a8bc"], ["天空藍", "#8fb2cc"], ["薄荷綠", "#a8c3a0"], ["奶油黃", "#f5d67b"],
  ["薰衣草紫", "#b9a8d0"], ["珊瑚橙", "#f0a08a"], ["奶白", "#f6ead6"], ["玫瑰紅", "#c94f72"],
];
const DAILY_MAT_POOL: readonly WearItem[] = DAILY_MAT_STYLES.flatMap((style, si) =>
  DAILY_COLORS.map(([colorName, hex], ci) => ({
    id: `daily-mat-${si * DAILY_COLORS.length + ci}`,
    name: `${colorName}${style.name}`, person: "shu" as const, slot: style.slot,
    category: style.category, color: hex, outfit: style.outfit,
    price: style.price + ((si + ci) % 4) * 10, shop: "babyshop" as const,
  })));
const DAILY_BABY_POOL: readonly BabyItem[] = DAILY_BABY_STYLES.flatMap((style, si) =>
  DAILY_COLORS.map(([colorName, hex], ci) => b({
    id: `daily-baby-${si * DAILY_COLORS.length + ci}`,
    name: `${colorName}${style.name}`, category: style.category, color: hex,
    price: style.price + ((si + ci) % 4) * 5, use: style.use,
  })));

export const ALL_BABY_ITEMS: readonly BabyItem[] = [...BABY_SHOP, ...DAILY_BABY_POOL];
export const babyItemById = (id: string): BabyItem | undefined => ALL_BABY_ITEMS.find((x) => x.id === id);
export const ALL_MATERNITY: readonly WearItem[] = [...MATERNITY_SHOP, ...DAILY_MAT_POOL];

/** Today's new arrivals at the 母嬰店 (Adelaide date), different every day. */
export function dailyBabyNewArrivals(now = new Date()): { dateLabel: string; maternity: WearItem[]; baby: BabyItem[] } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Adelaide", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const day = Math.floor(Date.UTC(get("year"), get("month") - 1, get("day")) / 86_400_000);
  const pick = <T,>(pool: readonly T[], count: number, stride: number): T[] =>
    Array.from({ length: count }, (_, k) => pool[(((day * count + k * stride) % pool.length) + pool.length) % pool.length]!);
  return {
    dateLabel: `${get("month")}月${get("day")}日`,
    maternity: pick(DAILY_MAT_POOL, 3, 13),
    baby: pick(DAILY_BABY_POOL, 4, 17),
  };
}
