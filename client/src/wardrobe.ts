/* Wardrobe, shoe cabinet, jewellery box and household supplies.
   Clothes layer: outer + top + bottom/dress + shoes + jewellery.
   Bought pieces (clothing shop / jewellery shop) join the wardrobe;
   supplies run down with use and are restocked at the supermarket. */
import type { Look, OutfitId } from "./parts/characters/types";
import { ALL_MATERNITY } from "./babyshop";

export type Person = "tuan" | "shu";
export type Slot = "outer" | "top" | "bottom" | "dress" | "shoes" | "jewelry" | "under";
export const SLOT_LABEL: Record<Slot, string> = {
  outer: "外套", top: "上衣", bottom: "褲子／裙子", dress: "連衣裙／整套",
  shoes: "鞋櫃", jewelry: "首飾", under: "內衣褲",
};

export interface WearItem {
  id: string;
  name: string;
  person: Person | "both";
  slot: Slot;
  category: string;
  color: string;
  /** Nearest 3D outfit when this piece leads the look. */
  outfit: OutfitId;
  price?: number;
  shop?: "clothing" | "jewelry" | "babyshop";
  /** Age shelf in the clothing shop. */
  ageGroup?: "baby" | "child" | "teen" | "adult";
}

const w = (x: WearItem): WearItem => x;

/** Already in the wardrobe at home. */
export const BASE_WARDROBE: readonly WearItem[] = [
  // 小鼠
  w({ id: "shu-gown", name: "玫瑰粉一字肩晚禮服", person: "shu", slot: "dress", category: "晚裝", color: "#c94f72", outfit: "formal" }),
  w({ id: "shu-dress-floral", name: "碎花普通連衣裙", person: "shu", slot: "dress", category: "連衣裙", color: "#e58aa5", outfit: "outing" }),
  w({ id: "shu-nurse", name: "上班護士裝", person: "shu", slot: "dress", category: "上班護士裝", color: "#f2f7f4", outfit: "formal" }),
  w({ id: "shu-tee", name: "粉色休閒T恤", person: "shu", slot: "top", category: "休閒", color: "#f5d7e0", outfit: "outing" }),
  w({ id: "shu-knit", name: "奶白針織上衣", person: "shu", slot: "top", category: "休閒", color: "#f6ead6", outfit: "home" }),
  w({ id: "shu-jeans", name: "淺藍牛仔褲", person: "shu", slot: "bottom", category: "休閒", color: "#8fb2cc", outfit: "outing" }),
  w({ id: "shu-skirt", name: "米色長裙", person: "shu", slot: "bottom", category: "休閒", color: "#e8ddc8", outfit: "outing" }),
  w({ id: "shu-coat", name: "駝色大衣外套", person: "shu", slot: "outer", category: "外套", color: "#c9a06a", outfit: "outing" }),
  w({ id: "shu-cardigan", name: "薄荷針織外套", person: "shu", slot: "outer", category: "外套", color: "#a8c3a0", outfit: "home" }),
  w({ id: "shu-pajamas", name: "紫色睡衣", person: "shu", slot: "dress", category: "睡衣", color: "#8a7bb8", outfit: "pajamas" }),
  w({ id: "shu-under", name: "蕾絲內衣褲", person: "shu", slot: "under", category: "內衣褲", color: "#f2c9d4", outfit: "home" }),
  w({ id: "shu-heels", name: "晚裝高跟鞋", person: "shu", slot: "shoes", category: "高跟鞋", color: "#b34f38", outfit: "formal" }),
  w({ id: "shu-sandals", name: "涼鞋", person: "shu", slot: "shoes", category: "涼鞋", color: "#e0a458", outfit: "outing" }),
  w({ id: "shu-sneakers", name: "白色波鞋", person: "shu", slot: "shoes", category: "波鞋", color: "#ffffff", outfit: "sport" }),
  w({ id: "shu-slippers", name: "毛毛拖鞋", person: "shu", slot: "shoes", category: "拖鞋", color: "#e58aa5", outfit: "home" }),
  // 小團
  w({ id: "tuan-suit", name: "深藍正裝西裝", person: "tuan", slot: "dress", category: "正裝", color: "#2c3e5a", outfit: "formal" }),
  w({ id: "tuan-blazer", name: "灰色半正裝外套", person: "tuan", slot: "outer", category: "半正裝", color: "#766b5c", outfit: "formal" }),
  w({ id: "tuan-shirt", name: "白襯衫", person: "tuan", slot: "top", category: "半正裝", color: "#ffffff", outfit: "formal" }),
  w({ id: "tuan-tee", name: "黑色休閒T恤", person: "tuan", slot: "top", category: "休閒", color: "#3a3a3a", outfit: "outing" }),
  w({ id: "tuan-hoodie", name: "灰色連帽外套", person: "tuan", slot: "outer", category: "休閒", color: "#9aa0a6", outfit: "home" }),
  w({ id: "tuan-jeans", name: "深藍牛仔褲", person: "tuan", slot: "bottom", category: "休閒", color: "#3a5a7c", outfit: "outing" }),
  w({ id: "tuan-trousers", name: "黑色西褲", person: "tuan", slot: "bottom", category: "正裝", color: "#2a2a2a", outfit: "formal" }),
  w({ id: "tuan-pajamas", name: "深紫睡衣", person: "tuan", slot: "dress", category: "睡衣", color: "#5a4a8a", outfit: "pajamas" }),
  w({ id: "tuan-under", name: "棉質內褲", person: "tuan", slot: "under", category: "內褲", color: "#8fb2cc", outfit: "home" }),
  w({ id: "tuan-leather", name: "正裝皮鞋", person: "tuan", slot: "shoes", category: "皮鞋", color: "#4a3220", outfit: "formal" }),
  w({ id: "tuan-sandals", name: "涼鞋", person: "tuan", slot: "shoes", category: "涼鞋", color: "#766b5c", outfit: "outing" }),
  w({ id: "tuan-sneakers", name: "運動波鞋", person: "tuan", slot: "shoes", category: "波鞋", color: "#5b7fa6", outfit: "sport" }),
  w({ id: "tuan-slippers", name: "家居拖鞋", person: "tuan", slot: "shoes", category: "拖鞋", color: "#61805a", outfit: "home" }),
  // 首飾（已有）
  w({ id: "shu-necklace", name: "珍珠項鏈", person: "shu", slot: "jewelry", category: "首飾", color: "#f2ead8", outfit: "formal" }),
  w({ id: "shu-earrings", name: "小花耳環", person: "shu", slot: "jewelry", category: "首飾", color: "#e58aa5", outfit: "outing" }),
  w({ id: "tuan-watch", name: "鋼帶手錶", person: "tuan", slot: "jewelry", category: "首飾", color: "#9aa0a6", outfit: "formal" }),
  w({ id: "both-ring", name: "結婚戒指", person: "both", slot: "jewelry", category: "首飾", color: "#f2c14e", outfit: "home" }),
];

/** Clothing shop stock: colours and styles, buy into the wardrobe. */
export const CLOTHING_SHOP: readonly WearItem[] = [
  w({ id: "shop-tee-white", name: "白色休閒T恤", person: "both", slot: "top", category: "休閒T恤", color: "#ffffff", outfit: "outing", price: 45, shop: "clothing" }),
  w({ id: "shop-tee-sage", name: "鼠尾草綠T恤", person: "both", slot: "top", category: "休閒T恤", color: "#a8c3a0", outfit: "outing", price: 45, shop: "clothing" }),
  w({ id: "shop-tee-coral", name: "珊瑚粉T恤", person: "shu", slot: "top", category: "休閒T恤", color: "#f0a08a", outfit: "outing", price: 49, shop: "clothing" }),
  w({ id: "shop-jeans-dark", name: "深色直筒牛仔褲", person: "both", slot: "bottom", category: "牛仔", color: "#2c4a6e", outfit: "outing", price: 89, shop: "clothing" }),
  w({ id: "shop-jeans-light", name: "淺色闊腿牛仔褲", person: "shu", slot: "bottom", category: "牛仔", color: "#bcd2e4", outfit: "outing", price: 95, shop: "clothing" }),
  w({ id: "shop-denim-jacket", name: "牛仔外套", person: "both", slot: "outer", category: "牛仔", color: "#5b7fa6", outfit: "outing", price: 129, shop: "clothing" }),
  w({ id: "shop-suit-black", name: "黑色正裝西裝", person: "tuan", slot: "dress", category: "正裝", color: "#1e1e24", outfit: "formal", price: 399, shop: "clothing" }),
  w({ id: "shop-blazer-beige", name: "米色半正裝西裝外套", person: "both", slot: "outer", category: "正裝", color: "#e0d2b8", outfit: "formal", price: 219, shop: "clothing" }),
  w({ id: "shop-gown-red", name: "酒紅色晚裝", person: "shu", slot: "dress", category: "晚裝", color: "#8a2432", outfit: "formal", price: 459, shop: "clothing" }),
  w({ id: "shop-gown-blue", name: "星空藍晚裝", person: "shu", slot: "dress", category: "晚裝", color: "#2c4a8a", outfit: "formal", price: 479, shop: "clothing" }),
  w({ id: "shop-dress-yellow", name: "鵝黃連衣裙", person: "shu", slot: "dress", category: "連衣裙", color: "#f5d67b", outfit: "outing", price: 139, shop: "clothing" }),
  w({ id: "shop-skirt-pleat", name: "粉色百褶裙", person: "shu", slot: "bottom", category: "裙子", color: "#f2c9d4", outfit: "outing", price: 99, shop: "clothing" }),
  w({ id: "shop-coat-wool", name: "灰色羊毛大衣", person: "both", slot: "outer", category: "外套", color: "#8a8f96", outfit: "formal", price: 299, shop: "clothing" }),
  w({ id: "shop-pajamas-silk", name: "絲質睡衣套裝", person: "both", slot: "dress", category: "睡衣", color: "#c9b8e0", outfit: "pajamas", price: 119, shop: "clothing" }),
  w({ id: "shop-heels-silver", name: "銀色晚裝高跟鞋", person: "shu", slot: "shoes", category: "高跟鞋", color: "#d8dce2", outfit: "formal", price: 159, shop: "clothing" }),
  w({ id: "shop-sneakers-color", name: "彩虹波鞋", person: "both", slot: "shoes", category: "波鞋", color: "#e08a4c", outfit: "sport", price: 139, shop: "clothing" }),
];


/** Age shelves: baby, child, teen and adult clothes, all wearable. */
export const AGE_CLOTHING: readonly WearItem[] = [
  w({ id: "age-baby-romper", name: "嬰兒連體衣", person: "both", slot: "dress", category: "嬰幼兒", color: "#f6c9d4", outfit: "home", price: 39, shop: "clothing", ageGroup: "baby" }),
  w({ id: "age-baby-hat", name: "嬰兒小帽子套裝", person: "both", slot: "dress", category: "嬰幼兒", color: "#bcd2e4", outfit: "outing", price: 45, shop: "clothing", ageGroup: "baby" }),
  w({ id: "age-child-tee", name: "兒童卡通T恤", person: "both", slot: "top", category: "兒童", color: "#f5d67b", outfit: "outing", price: 49, shop: "clothing", ageGroup: "child" }),
  w({ id: "age-child-overall", name: "兒童背帶褲套裝", person: "both", slot: "dress", category: "兒童", color: "#5b7fa6", outfit: "outing", price: 79, shop: "clothing", ageGroup: "child" }),
  w({ id: "age-child-dress", name: "兒童小裙子", person: "both", slot: "dress", category: "兒童", color: "#e58aa5", outfit: "formal", price: 89, shop: "clothing", ageGroup: "child" }),
  w({ id: "age-teen-hoodie", name: "青少年連帽衛衣", person: "both", slot: "top", category: "青少年", color: "#a8c3a0", outfit: "home", price: 99, shop: "clothing", ageGroup: "teen" }),
  w({ id: "age-teen-uniform", name: "中學校服套裝", person: "both", slot: "dress", category: "青少年", color: "#2c4a8a", outfit: "formal", price: 129, shop: "clothing", ageGroup: "teen" }),
  w({ id: "age-teen-sport", name: "青少年運動套裝", person: "both", slot: "dress", category: "青少年", color: "#3fa7c9", outfit: "sport", price: 119, shop: "clothing", ageGroup: "teen" }),
  w({ id: "age-adult-shirt", name: "成人襯衫套裝", person: "both", slot: "dress", category: "成人", color: "#e8ddc8", outfit: "formal", price: 199, shop: "clothing", ageGroup: "adult" }),
  w({ id: "age-adult-casual", name: "成人休閒套裝", person: "both", slot: "dress", category: "成人", color: "#8fb2cc", outfit: "outing", price: 169, shop: "clothing", ageGroup: "adult" }),
];

/** Jewellery shop stock: styles for both, worn with outfits. */
export const JEWELRY_SHOP: readonly WearItem[] = [
  w({ id: "jewel-necklace-gold", name: "金色細項鏈", person: "shu", slot: "jewelry", category: "項鏈", color: "#f2c14e", outfit: "formal", price: 299, shop: "jewelry" }),
  w({ id: "jewel-necklace-cat", name: "libie 貓咪吊墜", person: "shu", slot: "jewelry", category: "項鏈", color: "#e8c39a", outfit: "outing", price: 189, shop: "jewelry" }),
  w({ id: "jewel-earrings-pearl", name: "珍珠耳環", person: "shu", slot: "jewelry", category: "耳環", color: "#f2ead8", outfit: "formal", price: 159, shop: "jewelry" }),
  w({ id: "jewel-earrings-star", name: "星星耳環", person: "shu", slot: "jewelry", category: "耳環", color: "#f5d67b", outfit: "outing", price: 99, shop: "jewelry" }),
  w({ id: "jewel-bracelet-jade", name: "玉手鐲", person: "shu", slot: "jewelry", category: "手鐲", color: "#7d9b76", outfit: "formal", price: 389, shop: "jewelry" }),
  w({ id: "jewel-ring-diamond", name: "鑽石戒指", person: "shu", slot: "jewelry", category: "戒指", color: "#d8ecf5", outfit: "formal", price: 899, shop: "jewelry" }),
  w({ id: "jewel-watch-leather", name: "皮帶手錶", person: "tuan", slot: "jewelry", category: "手錶", color: "#8a5a3a", outfit: "formal", price: 349, shop: "jewelry" }),
  w({ id: "jewel-bracelet-silver", name: "銀手鏈", person: "both", slot: "jewelry", category: "手鏈", color: "#d8dce2", outfit: "outing", price: 129, shop: "jewelry" }),
  w({ id: "jewel-cufflinks", name: "藍寶石袖扣", person: "tuan", slot: "jewelry", category: "袖扣", color: "#2c4a8a", outfit: "formal", price: 219, shop: "jewelry" }),
  w({ id: "jewel-hairpin", name: "櫻花髮夾", person: "shu", slot: "jewelry", category: "髮飾", color: "#f2a8bc", outfit: "outing", price: 59, shop: "jewelry" }),
];

/* ---- 今日新款: both shops put out new styles/colours every day ----
   A big pool of style × colour pieces; each Adelaide day picks a
   different handful (stride through the pool), so today's new arrivals
   are never yesterday's. Ids are stable per pool piece, so a piece
   bought on its day stays in the wardrobe and still resolves later. */
const DAILY_CLOTH_STYLES: { name: string; person: Person | "both"; slot: Slot; category: string; outfit: OutfitId; price: number }[] = [
  { name: "休閒T恤", person: "both", slot: "top", category: "休閒T恤", outfit: "outing", price: 49 },
  { name: "針織上衣", person: "both", slot: "top", category: "休閒", outfit: "home", price: 89 },
  { name: "牛仔褲", person: "both", slot: "bottom", category: "牛仔", outfit: "outing", price: 99 },
  { name: "百褶裙", person: "shu", slot: "bottom", category: "裙子", outfit: "outing", price: 109 },
  { name: "連衣裙", person: "shu", slot: "dress", category: "連衣裙", outfit: "outing", price: 149 },
  { name: "一字肩晚裝", person: "shu", slot: "dress", category: "晚裝", outfit: "formal", price: 499 },
  { name: "正裝西裝", person: "tuan", slot: "dress", category: "正裝", outfit: "formal", price: 429 },
  { name: "半正裝外套", person: "both", slot: "outer", category: "正裝", outfit: "formal", price: 239 },
  { name: "牛仔外套", person: "both", slot: "outer", category: "牛仔", outfit: "outing", price: 139 },
  { name: "羊毛大衣", person: "both", slot: "outer", category: "外套", outfit: "formal", price: 319 },
  { name: "睡衣套裝", person: "both", slot: "dress", category: "睡衣", outfit: "pajamas", price: 129 },
  { name: "晚裝高跟鞋", person: "shu", slot: "shoes", category: "高跟鞋", outfit: "formal", price: 169 },
  { name: "波鞋", person: "both", slot: "shoes", category: "波鞋", outfit: "sport", price: 149 },
  { name: "涼鞋", person: "both", slot: "shoes", category: "涼鞋", outfit: "outing", price: 99 },
];
const DAILY_CLOTH_COLORS: [string, string][] = [
  ["櫻花粉", "#f2a8bc"], ["天空藍", "#8fb2cc"], ["薄荷綠", "#a8c3a0"], ["奶油黃", "#f5d67b"],
  ["薰衣草紫", "#b9a8d0"], ["珊瑚橙", "#f0a08a"], ["酒紅", "#8a2432"], ["深海藍", "#2c4a8a"],
];
const DAILY_JEWEL_STYLES: { name: string; person: Person | "both"; category: string; price: number }[] = [
  { name: "細項鏈", person: "shu", category: "項鏈", price: 319 },
  { name: "吊墜項鏈", person: "shu", category: "項鏈", price: 209 },
  { name: "耳環", person: "shu", category: "耳環", price: 119 },
  { name: "戒指", person: "shu", category: "戒指", price: 459 },
  { name: "手鐲", person: "shu", category: "手鐲", price: 399 },
  { name: "手鏈", person: "both", category: "手鏈", price: 149 },
  { name: "手錶", person: "tuan", category: "手錶", price: 379 },
  { name: "髮夾", person: "shu", category: "髮飾", price: 69 },
];
const DAILY_JEWEL_COLORS: [string, string][] = [
  ["金色", "#f2c14e"], ["銀色", "#d8dce2"], ["珍珠白", "#f2ead8"], ["櫻花粉", "#f2a8bc"],
  ["天空藍", "#a9cbd9"], ["玉綠", "#7d9b76"], ["紫水晶", "#b9a8d0"], ["玫瑰金", "#e8b4a0"],
];
const DAILY_CLOTH_POOL: readonly WearItem[] = DAILY_CLOTH_STYLES.flatMap((style, si) =>
  DAILY_CLOTH_COLORS.map(([colorName, hex], ci) => w({
    id: `daily-cloth-${si * DAILY_CLOTH_COLORS.length + ci}`,
    name: `${colorName}${style.name}`, person: style.person, slot: style.slot,
    category: style.category, color: hex, outfit: style.outfit,
    price: style.price + ((si + ci) % 5) * 10, shop: "clothing",
  })));
const DAILY_JEWEL_POOL: readonly WearItem[] = DAILY_JEWEL_STYLES.flatMap((style, si) =>
  DAILY_JEWEL_COLORS.map(([colorName, hex], ci) => w({
    id: `daily-jewel-${si * DAILY_JEWEL_COLORS.length + ci}`,
    name: `${colorName}${style.name}`, person: style.person, slot: "jewelry",
    category: style.category, color: hex, outfit: "formal",
    price: style.price + ((si + ci) % 5) * 10, shop: "jewelry",
  })));

/** Today's new arrivals in each shop (Adelaide date), different every day. */
export function dailyNewArrivals(now = new Date()): { dateLabel: string; clothing: WearItem[]; jewelry: WearItem[] } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Adelaide", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const day = Math.floor(Date.UTC(get("year"), get("month") - 1, get("day")) / 86_400_000);
  const pick = (pool: readonly WearItem[], count: number, stride: number): WearItem[] =>
    Array.from({ length: count }, (_, k) => pool[(((day * count + k * stride) % pool.length) + pool.length) % pool.length]!);
  return {
    dateLabel: `${get("month")}月${get("day")}日`,
    clothing: pick(DAILY_CLOTH_POOL, 6, 37),
    jewelry: pick(DAILY_JEWEL_POOL, 4, 29),
  };
}

export const ALL_ITEMS: readonly WearItem[] = [
  ...BASE_WARDROBE, ...CLOTHING_SHOP, ...JEWELRY_SHOP, ...DAILY_CLOTH_POOL, ...DAILY_JEWEL_POOL, ...ALL_MATERNITY,
];
export const itemById = (id: string): WearItem | undefined => ALL_ITEMS.find((x) => x.id === id);
export const itemsFor = (person: Person, owned: readonly string[]): WearItem[] =>
  ALL_ITEMS.filter((x) => (x.person === person || x.person === "both") && (!x.shop || owned.includes(x.id)));

/** What each is wearing, slot by slot (layered). */
export type WornCombo = Partial<Record<Slot, string>>;
export const DEFAULT_COMBO: Record<Person, WornCombo> = {
  shu: { top: "shu-tee", bottom: "shu-jeans", shoes: "shu-sneakers", jewelry: "both-ring", under: "shu-under" },
  tuan: { top: "tuan-tee", bottom: "tuan-jeans", shoes: "tuan-sneakers", jewelry: "both-ring", under: "tuan-under" },
};
export function comboLabel(combo: WornCombo): string {
  const parts = (["outer", "dress", "top", "bottom", "shoes", "jewelry"] as Slot[])
    .map((slot) => combo[slot] ? itemById(combo[slot]!)?.name : undefined)
    .filter(Boolean);
  return parts.length ? parts.join(" + ") : "還沒選衣服";
}
/** The 3D outfit that best matches the layered combo. */
export function comboOutfit(combo: WornCombo): OutfitId {
  for (const slot of ["dress", "outer", "top", "bottom"] as Slot[]) {
    const item = combo[slot] ? itemById(combo[slot]!) : undefined;
    if (item) return item.outfit;
  }
  return "home";
}

/** The visible look of a layered combo: colours, skirt/gown, shoe style, jewellery. */
export function comboLook(combo: WornCombo): Look {
  const look: Look = {};
  const dress = combo.dress ? itemById(combo.dress) : undefined;
  const top = combo.top ? itemById(combo.top) : undefined;
  const bottom = combo.bottom ? itemById(combo.bottom) : undefined;
  const outer = combo.outer ? itemById(combo.outer) : undefined;
  const shoes = combo.shoes ? itemById(combo.shoes) : undefined;
  const jewelry = combo.jewelry ? itemById(combo.jewelry) : undefined;
  if (dress) {
    look.top = dress.color;
    if (dress.category === "晚裝") { look.skirt = { color: dress.color, hem: 0.07, flare: 0.115 }; look.gown = true; }
    else if (dress.category === "連衣裙") look.skirt = { color: dress.color, hem: 0.34, flare: 0.08 };
    else if (dress.category === "上班護士裝") { look.skirt = { color: dress.color, hem: 0.36, flare: 0.06 }; look.nurse = true; }
    else if (dress.category === "孕婦裝") look.skirt = { color: dress.color, hem: 0.3, flare: 0.14 }; // full over the belly
    else if (dress.category === "睡衣") look.bottom = dress.color;
    else look.bottom = dress.color; // 正裝整套
  }
  if (top) look.top = top.color;
  if (bottom) {
    if (bottom.category === "裙子" || bottom.name.includes("長裙")) look.skirt = { color: bottom.color, hem: bottom.name.includes("長裙") ? 0.16 : 0.36, flare: 0.08 };
    else look.bottom = bottom.color;
  }
  if (outer) look.outer = outer.color;
  if (shoes) {
    const style = shoes.category === "高跟鞋" ? "heels" : shoes.category === "涼鞋" ? "sandals" : shoes.category === "波鞋" ? "sneakers" : shoes.category === "拖鞋" ? "slippers" : "dress";
    look.shoes = { style, color: shoes.color };
  }
  if (jewelry) look.jewelry = [{ kind: jewelry.category === "首飾" ? (jewelry.name.includes("項鏈") ? "項鏈" : jewelry.name.includes("耳環") ? "耳環" : jewelry.name.includes("錶") ? "手錶" : jewelry.name.includes("戒指") ? "戒指" : "首飾") : jewelry.category, color: jewelry.color }];
  return look;
}

/* ---------------- household supplies ---------------- */
export interface Supply { id: string; name: string; price: number; use: string; drain: number }
export const SUPPLIES: readonly Supply[] = [
  { id: "toothpaste", name: "牙膏", price: 6, use: "刷牙", drain: 7 },
  { id: "mask", name: "面膜", price: 18, use: "敷面膜", drain: 20 },
  { id: "shampoo", name: "洗髮水", price: 14, use: "洗頭", drain: 9 },
  { id: "bodywash", name: "沐浴露", price: 12, use: "洗澡", drain: 9 },
  { id: "detergent", name: "洗衣液", price: 16, use: "洗衣服", drain: 12 },
  { id: "catfood", name: "libie 貓糧", price: 32, use: "餵 libie", drain: 10 },
  { id: "tissue", name: "紙巾", price: 8, use: "抽紙巾", drain: 8 },
];
export const DEFAULT_SUPPLIES: Record<string, number> = {
  toothpaste: 64, mask: 40, shampoo: 72, bodywash: 58, detergent: 46, catfood: 66, tissue: 52,
};
