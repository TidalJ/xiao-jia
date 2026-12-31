/* ------------------------------------------------------------------ */
/* Back Garden & Chicken Coop Domain Hook: sow, tend, harvest & sell. */
/* ------------------------------------------------------------------ */

import type { Dispatch, SetStateAction } from "react";
import { pickLine } from "../homeConstants";
import { PLACE_ACTS } from "../../placeActs";
import type { PlaceId } from "../../sceneTypes";
import { playCluck, unlockAudio } from "../../sound";
import { moneyText } from "../../wallet";
import {
  CUSTOMERS, HAGGLE_LINES, SELL_LINES, cropById, eggsReady, emptyPlot,
  freshness, plotStage, seededPlots, sellValue,
  type BasketItem, type Chickens, type Plot,
} from "../../garden";

export interface GardenHookInput {
  seedPick: string;
  gardenState: { plots: Plot[] };
  setGardenState: Dispatch<SetStateAction<{ plots: Plot[] }>>;
  setBasket: Dispatch<SetStateAction<{ items: BasketItem[] }>>;
  chickens: Chickens;
  setChickens: Dispatch<SetStateAction<Chickens>>;
  setFridgeStock: Dispatch<SetStateAction<{ leftover: number; fruit: number; yogurt: number; drink: number; ingredient: number }>>;
  spend: (amount: number, label: string, place?: string, who?: string) => boolean;
  earn: (amount: number, label: string, place: string, who: string) => number;
  doThere: (place: PlaceId, step: number, keepTry?: boolean) => void;
  bump: (patch: { mood?: number; hunger?: number }) => void;
  say: (text: string) => void;
  showSpeech: (
    speaker: string, text: string, pitch: number, color: string,
    emotion?: "happy" | "calm" | "cry" | "affection", rate?: number,
  ) => void;
}

function runGardenStep(ctx: GardenHookInput, name: string) {
  const step = PLACE_ACTS.garden.findIndex((a) => a.step === name);
  if (step >= 0) ctx.doThere("garden", step, true);
}

function usePlotActions(ctx: GardenHookInput) {
  const sowPlot = (index: number) => {
    const crop = cropById(ctx.seedPick);
    if (!crop) return;
    if (!ctx.spend(crop.seedPrice, `${crop.name}種子`, "後花園", "小團小鼠")) return;
    ctx.setGardenState((g) => ({
      plots: g.plots.map((p, i) => (i === index
        ? { crop: crop.id, plantedAt: Date.now(), wateredAt: Date.now(), fertilized: false } : p)),
    }));
    runGardenStep(ctx, "plant");
    ctx.say(pickLine("sow", [
      `菜畦${index + 1}鬆土播種${crop.name}，澆一點水，慢慢發芽`,
      `${crop.name}種子播下去啦，${crop.blurb}，等它長大`,
      `蹲下把${crop.name}種好，土蓋輕輕的，澆水完成`,
    ]));
  };

  const sowAllEmpty = () => {
    const empty = ctx.gardenState.plots.map((p, i) => (p.crop ? -1 : i)).filter((i) => i >= 0);
    if (!empty.length) return;
    const seeds = seededPlots();
    const cost = empty.reduce((sum, i) => sum + (cropById(seeds[i]?.crop ?? "")?.seedPrice ?? 0), 0);
    if (!ctx.spend(cost, "六畦種子", "後花園", "小團小鼠")) return;
    ctx.setGardenState((g) => ({ plots: g.plots.map((p, i) => (p.crop ? p : seeds[i]!)) }));
    runGardenStep(ctx, "plant");
    ctx.say("六畦都播種啦：番茄、青菜、胡蘿蔔、草莓、向日葵、薰衣草，菜苗立刻冒出來");
  };

  const tendPlot = (index: number, kind: "water" | "fertilize") => {
    if (kind === "fertilize" && !ctx.spend(9, "有機肥料", "後花園", "小團小鼠")) return;
    ctx.setGardenState((g) => ({
      plots: g.plots.map((p, i) => (i === index
        ? { ...p, ...(kind === "water" ? { wateredAt: Date.now() } : { fertilized: true }) } : p)),
    }));
    runGardenStep(ctx, "water");
    const crop = cropById(ctx.gardenState.plots[index]?.crop ?? "");
    ctx.say(kind === "water"
      ? pickLine("water-plot", [
        `提著澆水壺給${crop?.name ?? "菜"}澆水，土濕潤潤的`,
        `一畦一畦澆水，${crop?.name ?? "菜"}喝飽啦，長得快`,
        "澆水完成，水珠在葉子上亮晶晶",
      ])
      : pickLine("fertilize-plot", [
        `撒一點有機肥，${crop?.name ?? "菜"}會長得更壯`,
        "施肥完成，過幾天就開花結果啦",
        "肥料拌進土裡，營養跟上",
      ]));
  };

  const harvestPlot = (index: number) => {
    const plot = ctx.gardenState.plots[index];
    const crop = plot?.crop ? cropById(plot.crop) : undefined;
    if (!plot || !crop || plotStage(plot) < 5) {
      ctx.say("還沒成熟呢，再等等，澆水施肥能快一點");
      return;
    }
    ctx.setGardenState((g) => ({ plots: g.plots.map((p, i) => (i === index ? emptyPlot() : p)) }));
    ctx.setBasket((b) => ({
      items: [{ id: `${Date.now()}`, crop: crop.id, name: crop.name, kind: crop.kind, at: Date.now() }, ...b.items].slice(0, 40),
    }));
    runGardenStep(ctx, "harvest");
    ctx.bump({ mood: 12 });
    ctx.say(pickLine("harvest", [
      `親手摘下${crop.name}放進籃子，${crop.blurb}，菜畦空出來可以再種`,
      `收穫${crop.name}啦！自己種的摘下來最有成就感，提回廚房`,
      `蹲下摘${crop.name}，一顆顆放好進籃子，新鮮水靈`,
    ]));
  };

  return { sowPlot, sowAllEmpty, tendPlot, harvestPlot };
}

function useBasketActions(ctx: GardenHookInput) {
  const useBasketItem = (item: BasketItem) => {
    ctx.setBasket((b) => ({ items: b.items.filter((x) => x.id !== item.id) }));
    if (item.kind === "fruit") {
      ctx.bump({ hunger: 14, mood: 10 });
      ctx.say(pickLine("eat-fruit", [
        `${item.name}洗一洗直接吃，甜到心裡，自己種的就是不一樣`,
        `摘下來的新鮮${item.name}，兩個人分著吃，汁水好多`,
        `${item.name}入口清甜，libie 在旁邊聞了聞`,
      ]));
    } else if (item.kind === "flower") {
      ctx.bump({ mood: 14 });
      ctx.say(pickLine("vase-flower", [
        `${item.name}剪下來插花瓶，放在餐桌上，家裡香香的`,
        `${item.name}插瓶啦，小鼠看了好開心`,
        `花瓶換上自家種的${item.name}，客廳都亮起來了`,
      ]));
    } else {
      ctx.setFridgeStock((st) => ({ ...st, ingredient: st.ingredient + 2, fruit: st.fruit + (item.kind === "egg" ? 0 : 1) }));
      ctx.bump({ mood: 8 });
      ctx.say(item.kind === "egg"
        ? pickLine("cook-egg", ["自家雞蛋放進冰箱，明天煎荷包蛋", "雞蛋收好啦，做蛋糕或者炒飯都香"])
        : pickLine("cook-veg", [
          `${item.name}提回廚房放冰箱，今晚就炒來吃`,
          `自家種的${item.name}進廚房啦，做菜肯定香`,
          `${item.name}洗乾淨備好，晚餐加一道自家菜`,
        ]));
    }
  };

  const sellBasketItem = (item: BasketItem) => {
    const customer = CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)]!;
    const value = sellValue(item);
    const haggled = Math.random() < 0.55;
    const finalPrice = haggled ? Math.max(3, Math.round(value * 0.92)) : value;
    runGardenStep(ctx, "sell");
    ctx.showSpeech(customer.name, pickLine("customer-hello", customer.lines), 1.05, "#7a6a4a", "happy", 0.98);
    window.setTimeout(() => {
      if (haggled) ctx.showSpeech(customer.name, pickLine("haggle", HAGGLE_LINES), 1.05, "#7a6a4a", "happy", 0.98);
    }, 2600);
    window.setTimeout(() => {
      ctx.setBasket((b) => ({ items: b.items.filter((x) => x.id !== item.id) }));
      const balance = ctx.earn(finalPrice, `賣${item.name}`, "後花園小攤", "小團小鼠");
      ctx.showSpeech("小鼠", pickLine("sell-done", SELL_LINES), 1.25, "#c9859b", "happy", 1.0);
      ctx.say(
        `${customer.name}買了${item.name}（新鮮度 ${freshness(item)}%），`
        + `${haggled ? "討價還價後" : ""}賣了 $${finalPrice}，錢進錢包，餘額 ${moneyText(balance)}，流水看得到`,
      );
      ctx.bump({ mood: 10 });
    }, haggled ? 5200 : 2800);
  };

  return { useBasketItem, sellBasketItem };
}

function useCoopActions(ctx: GardenHookInput) {
  const buyChicken = (kind: "chick" | "hen") => {
    const price = kind === "chick" ? 45 : 85;
    if (!ctx.spend(price, kind === "chick" ? "買小雞" : "買母雞", "後花園雞舍", "小團小鼠")) return;
    ctx.setChickens((c) => ({ ...c, count: Math.min(6, c.count + 1), fedAt: Date.now(), eggAt: c.eggAt || Date.now() }));
    runGardenStep(ctx, "chickens");
    unlockAudio();
    playCluck();
    ctx.say(kind === "chick"
      ? pickLine("buy-chick", ["小雞買回來啦，毛茸茸跟著母雞跑，libie 好奇地看著不嚇它", "小雞入住雞舍，啾啾叫，餵食餵水照顧好"])
      : pickLine("buy-hen", ["母雞買回來啦，在園子走動啄食咯咯叫，明天去雞窩撿蛋", "母雞安家雞舍，餵飽了就下蛋，雞蛋做菜賣錢都可以"]));
  };

  const feedChickens = () => {
    if (ctx.chickens.count === 0) { ctx.say("還沒有雞，先買小雞或母雞回來養"); return; }
    if (!ctx.spend(12, "雞飼料", "後花園雞舍", "小團小鼠")) return;
    ctx.setChickens((c) => ({ ...c, fedAt: Date.now() }));
    runGardenStep(ctx, "chickens");
    unlockAudio();
    playCluck();
    ctx.say(pickLine("feed-chickens", [
      "撒飼料餵雞，母雞圍過來啄食咯咯叫，再添滿水碗",
      "餵食餵水完成，雞吃得香，下蛋也勤快",
      "雞飼料倒進食槽，libie 在旁邊看，不嚇雞",
    ]));
  };

  const collectEggs = () => {
    const ready = eggsReady(ctx.chickens);
    if (ready <= 0) {
      ctx.say(ctx.chickens.count === 0 ? "還沒有雞，先買母雞回來養" : "雞窩還沒有蛋，餵飽母雞等等再來撿");
      return;
    }
    ctx.setChickens((c) => ({ ...c, eggs: 0, eggAt: Date.now() }));
    ctx.setBasket((b) => ({
      items: [
        ...Array.from({ length: ready }, (_, i) => ({
          id: `${Date.now()}-egg-${i}`, crop: "egg", name: "雞蛋", kind: "egg" as const, at: Date.now(),
        })),
        ...b.items,
      ].slice(0, 40),
    }));
    runGardenStep(ctx, "chickens");
    unlockAudio();
    playCluck();
    ctx.say(pickLine("collect-eggs", [
      `去雞窩撿了 ${ready} 個雞蛋，輕輕放進籃子，做菜吃或賣錢都可以`,
      `撿蛋啦，${ready} 個還溫溫的，母雞咯咯叫像在邀功`,
      `雞窩裡 ${ready} 個雞蛋收好啦，自家雞下的最香`,
    ]));
  };

  return { buyChicken, feedChickens, collectEggs };
}

export function useGarden(ctx: GardenHookInput) {
  return { ...usePlotActions(ctx), ...useBasketActions(ctx), ...useCoopActions(ctx) };
}
