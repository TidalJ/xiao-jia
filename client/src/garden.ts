/* 後花園: six raised beds behind the house. Sow seeds, water, fertilise,
   watch them sprout and grow over real time, then harvest by hand into
   the basket — cook it, eat the fruit, put flowers in a vase, or sell
   it at the stall with a bit of haggling. Chickens live in the coop:
   feed them, they wander and cluck, hens lay eggs to collect. */

export interface Crop {
  id: string;
  name: string;
  kind: "veg" | "fruit" | "flower";
  seedPrice: number;
  sellPrice: number;
  leaf: string;
  fruit: string;
  blurb: string;
}
export const CROPS: Crop[] = [
  { id: "tomato", name: "番茄", kind: "veg", seedPrice: 12, sellPrice: 26, leaf: "#5f9a5a", fruit: "#c94f4f", blurb: "紅通通，炒蛋最香" },
  { id: "greens", name: "青菜", kind: "veg", seedPrice: 8, sellPrice: 18, leaf: "#7ab87f", fruit: "#9fd49a", blurb: "嫩綠爽脆" },
  { id: "carrot", name: "胡蘿蔔", kind: "veg", seedPrice: 10, sellPrice: 22, leaf: "#6fa45c", fruit: "#e08a4c", blurb: "拔出來帶著泥香" },
  { id: "pumpkin", name: "南瓜", kind: "veg", seedPrice: 16, sellPrice: 38, leaf: "#4b7a44", fruit: "#e8a541", blurb: "圓滾滾一大個" },
  { id: "strawberry", name: "草莓", kind: "fruit", seedPrice: 18, sellPrice: 42, leaf: "#5f8a5a", fruit: "#d94f6a", blurb: "摘下來直接吃，甜" },
  { id: "sunflower", name: "向日葵", kind: "flower", seedPrice: 10, sellPrice: 24, leaf: "#5f9a5a", fruit: "#f2c14e", blurb: "朝著太陽，插瓶好看" },
  { id: "rose", name: "玫瑰", kind: "flower", seedPrice: 20, sellPrice: 48, leaf: "#41603b", fruit: "#c94f72", blurb: "剪下來送小鼠" },
  { id: "lavender", name: "薰衣草", kind: "flower", seedPrice: 14, sellPrice: 32, leaf: "#72906e", fruit: "#9a7fc4", blurb: "紫色小花，香香的" },
];
export const cropById = (id: string): Crop | undefined => CROPS.find((c) => c.id === id);

export interface Plot {
  crop: string | null;
  plantedAt: number;
  wateredAt: number;
  fertilized: boolean;
}
export const emptyPlot = (): Plot => ({ crop: null, plantedAt: 0, wateredAt: 0, fertilized: false });

/** The garden as it opens: six beds already sown with different crops
    at different ages, so every bed shows its own seedlings at its own
    height — never six boxes of bare soil. */
export function seededPlots(now = Date.now()): Plot[] {
  const beds: [string, number][] = [
    ["tomato", 30], ["greens", 10], ["carrot", 20],
    ["strawberry", 44], ["sunflower", 14], ["lavender", 26],
  ];
  return beds.map(([crop, hours]) => ({
    crop, plantedAt: now - hours * 3600000, wateredAt: now, fertilized: false,
  }));
}
/** Three hens and two chicks already living in the coop. */
export const seededChickens = (now = Date.now()): Chickens =>
  ({ count: 5, fedAt: now, eggs: 3, eggAt: now });

/* What the 3D garden should show right now, handed over directly by
   the interface (localStorage alone misses capture mode, where state
   is deliberately not persisted). */
/** Something happening in the garden right now, so the 3D beds, hens
    and basket can act it out: picking a bed, collecting eggs, or a
    hen being fed / petted / herded home. */
export interface GardenEvent {
  kind: "harvest" | "eggs" | "henFeed" | "henPet" | "henHome";
  /** Bed index for harvest, hen index for the hen kinds. */
  index: number;
  at: number;
  /** Fruit colour for the basket while picking. */
  color?: string;
}
let visual: { plots: Plot[]; chickens: Chickens; event: GardenEvent | null } | null = null;
export const setGardenVisual = (plots: Plot[], chickens: Chickens, event: GardenEvent | null = null): void => {
  visual = { plots, chickens, event };
};
export const getGardenVisual = (): { plots: Plot[]; chickens: Chickens; event: GardenEvent | null } | null => visual;

/** Growth stage 0 empty, 1 sown, 2 sprout, 3 growing, 4 flowering, 5 ready.
    Real time, sped up by watering and fertiliser. */
export function plotStage(plot: Plot, now = Date.now()): number {
  if (!plot.crop) return 0;
  let hours = (now - plot.plantedAt) / 3600000;
  if (plot.wateredAt > plot.plantedAt) hours *= 1.35;
  if (plot.fertilized) hours *= 1.3;
  if (hours < 5) return 1;
  if (hours < 16) return 2;
  if (hours < 36) return 3;
  if (hours < 58) return 4;
  return 5;
}
export const STAGE_LABEL = ["空地", "剛播種", "發芽啦", "長大中", "開花結果", "可以收穫"];
/** Real milliseconds until this bed is ready to pick (0 = ready now). */
export function readyInMs(plot: Plot, now = Date.now()): number {
  if (!plot.crop) return 0;
  const mult = (plot.wateredAt > plot.plantedAt ? 1.35 : 1) * (plot.fertilized ? 1.3 : 1);
  return Math.max(0, (58 / mult) * 3600000 - (now - plot.plantedAt));
}
export function readyLabel(plot: Plot, now = Date.now()): string {
  const ms = readyInMs(plot, now);
  if (ms <= 0) return "成熟啦，點植物就能摘";
  const hours = ms / 3600000;
  if (hours >= 48) return `還差約 ${Math.ceil(hours / 24)} 天成熟`;
  if (hours >= 1) return `還差約 ${Math.ceil(hours)} 小時成熟`;
  return `還差約 ${Math.max(1, Math.ceil(ms / 60000))} 分鐘成熟`;
}
export function stageHint(plot: Plot, now = Date.now()): string {
  const s = plotStage(plot, now);
  if (s === 0) return "鬆土播種，選喜歡的種子";
  if (s === 5) return "成熟啦，親手摘下來放進籃子";
  const needsWater = now - Math.max(plot.wateredAt, plot.plantedAt) > 20 * 3600000;
  return `${readyLabel(plot, now)}${needsWater ? "，土有點乾，澆澆水長得快" : "，澆水施肥能快一點"}`;
}

/** What they picked, in the basket: freshness falls with time. */
export interface BasketItem {
  id: string;
  crop: string;
  name: string;
  kind: "veg" | "fruit" | "flower" | "egg";
  at: number;
}
export const freshness = (item: BasketItem, now = Date.now()): number =>
  Math.max(35, 100 - Math.floor((now - item.at) / 3600000) * 4);
export const sellValue = (item: BasketItem, now = Date.now()): number => {
  const base = item.kind === "egg" ? 9 : cropById(item.crop)?.sellPrice ?? 15;
  return Math.max(3, Math.round(base * freshness(item, now) / 100));
};

export interface Chickens {
  count: number;
  fedAt: number;
  eggs: number;
  eggAt: number;
}
/** Hens lay over time when fed; eggs wait in the nest to be collected. */
export function eggsReady(c: Chickens, now = Date.now()): number {
  if (c.count === 0) return 0;
  const fed = now - c.fedAt < 36 * 3600000;
  const laid = Math.floor((now - c.eggAt) / (fed ? 7 * 3600000 : 16 * 3600000)) * c.count;
  return Math.min(12, c.eggs + Math.max(0, laid));
}

/** When the hens will lay the next batch (ms from now; -1 = no hens). */
export function nextEggsInMs(c: Chickens, now = Date.now()): number {
  if (c.count === 0) return -1;
  const interval = (now - c.fedAt < 36 * 3600000 ? 7 : 16) * 3600000;
  const laid = Math.floor(Math.max(0, now - c.eggAt) / interval);
  return Math.max(0, c.eggAt + (laid + 1) * interval - now);
}
export function nextEggsLabel(c: Chickens, now = Date.now()): string {
  const ms = nextEggsInMs(c, now);
  if (ms < 0) return "還沒有雞，先買母雞回來養";
  const hours = ms / 3600000;
  return hours >= 1 ? `母雞約 ${Math.ceil(hours)} 小時後再下蛋` : `母雞約 ${Math.max(1, Math.ceil(ms / 60000))} 分鐘後再下蛋`;
}

export const CUSTOMERS = [
  { name: "鄰居阿珍", lines: ["哇，這菜看著就新鮮，怎麼賣？", "自家種的啊？那肯定好吃"] },
  { name: "買菜的伯伯", lines: ["年輕人種的菜，我支持一下", "這花開得真好，給老伴買一束"] },
  { name: "年輕媽媽", lines: ["寶寶輔食就想用自家種的", "草莓甜不甜？孩子最愛吃"] },
  { name: "餐廳採購小林", lines: ["我們餐廳就愛這種新鮮貨", "品質不錯，以後長期跟你們拿"] },
  { name: "遛狗的女士", lines: ["路過看見就想買，太水靈了", "雞蛋是自家雞下的吧？"] },
];
export const HAGGLE_LINES = [
  "便宜一點啦，我買多一點",
  "這個價有點高，少一點我就全要了",
  "老顧客了，給個優惠嘛",
  "再便宜一點，下次還來買",
];
export const SELL_LINES = [
  "好啦好啦，賣給你，下次再來",
  "成交！自家種的，保證新鮮",
  "這個價可以，裝袋啦",
  "賣啦賣啦，謝謝惠顧",
];
