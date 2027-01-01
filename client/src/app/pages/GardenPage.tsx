import { Section } from "../../HomeUI";
import {
  CROPS, STAGE_LABEL, cropById, eggsReady, freshness, nextEggsLabel, plotStage, readyLabel, sellValue, stageHint,
  type BasketItem, type Chickens, type Plot,
} from "../../garden";
import { moneyText } from "../../wallet";

export interface GardenPageProps {
  money: number;
  plots: Plot[];
  chickens: Chickens;
  basket: BasketItem[];
  seedPick: string;
  setSeedPick: (id: string) => void;
  sowAllEmpty: () => void;
  buyChicken: (kind: "chick" | "hen") => void;
  sowPlot: (i: number) => void;
  harvestPlot: (i: number) => void;
  tendPlot: (i: number, act: "water" | "fertilize") => void;
  feedChickens: (henIndex?: number) => void;
  collectEggs: () => void;
  useBasketItem: (item: BasketItem) => void;
  sellBasketItem: (item: BasketItem) => void;
}

function GardenPlotsGrid({
  plots, seedPick, sowPlot, harvestPlot, tendPlot,
}: Pick<GardenPageProps, "plots" | "seedPick" | "sowPlot" | "harvestPlot" | "tendPlot">) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {plots.map((plot, i) => {
        const crop = plot.crop ? cropById(plot.crop) : undefined;
        const stage = plotStage(plot);
        const bg = crop
          ? `linear-gradient(90deg, ${crop.leaf}, ${stage >= 4 ? crop.fruit : crop.leaf})`
          : "#b9a888";
        return (
          <div key={i} className="rounded-2xl bg-tile px-3 py-2.5">
            <span aria-hidden="true" className="mb-1 block h-7 rounded-lg" style={{ background: bg }} />
            <span className="block text-sm font-semibold">菜畦{i + 1} · {crop ? crop.name : "空地"}</span>
            <span className="block text-[13px] text-dim">{STAGE_LABEL[stage]} · {crop ? readyLabel(plot) : stageHint(plot)}</span>
            <span className="mt-1.5 flex gap-1.5">
              {!crop ? (
                <button
                  type="button"
                  aria-label={`菜畦${i + 1}鬆土播種${cropById(seedPick)?.name ?? ""}`}
                  onClick={() => sowPlot(i)}
                  className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-bold text-white"
                >
                  種{cropById(seedPick)?.name}
                </button>
              ) : stage >= 5 ? (
                <button
                  type="button"
                  aria-label={`親手摘菜畦${i + 1}的${crop.name}`}
                  onClick={() => harvestPlot(i)}
                  className="min-h-11 flex-1 rounded-full bg-[#c94f72] px-2 text-sm font-bold text-white"
                >
                  親手摘{crop.name}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label={`給菜畦${i + 1}澆水`}
                    onClick={() => tendPlot(i, "water")}
                    className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
                  >
                    澆水
                  </button>
                  <button
                    type="button"
                    aria-label={`給菜畦${i + 1}施肥，9 元`}
                    onClick={() => tendPlot(i, "fertilize")}
                    className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold"
                  >
                    施肥 $9
                  </button>
                </>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function GardenCoopAndBasket({
  chickens, basket, buyChicken, feedChickens, collectEggs, useBasketItem, sellBasketItem,
}: Pick<GardenPageProps, "chickens" | "basket" | "buyChicken" | "feedChickens" | "collectEggs" | "useBasketItem" | "sellBasketItem">) {
  const eggs = eggsReady(chickens);
  return (
    <>
      <h3 className="mb-1.5 mt-3 text-sm font-bold">
        雞舍（{chickens.count} 隻雞{eggs > 0 ? ` · 雞窩有 ${eggs} 個蛋，點雞窩撿` : chickens.count > 0 ? ` · ${nextEggsLabel(chickens)}` : ""}）
      </h3>
      <p className="mb-1.5 text-[13px] text-dim">點園子裡的雞可以餵食、摸摸、撿蛋、趕回雞舍；點成熟植物親手摘，點沒成熟的看還差多久。</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-label="買小雞，45 元" onClick={() => buyChicken("chick")}
          className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">買小雞 $45</button>
        <button type="button" aria-label="買母雞，85 元" onClick={() => buyChicken("hen")}
          className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">買母雞 $85</button>
        <button type="button" aria-label="餵雞餵水，12 元" onClick={() => feedChickens()}
          className="min-h-11 rounded-full bg-sage-soft px-3.5 text-sm font-semibold text-sage-deep">餵食餵水 $12</button>
        <button type="button" aria-label="去雞窩撿蛋" onClick={collectEggs}
          className="min-h-11 rounded-full bg-[#e8a541] px-3.5 text-sm font-bold text-white">
          撿蛋{eggs > 0 ? `（${eggs}）` : ""}
        </button>
      </div>
      <h3 className="mb-1.5 mt-3 text-sm font-bold">籃子（{basket.length}）· 自己摘的</h3>
      {basket.length === 0 ? (
        <p className="text-[13px] text-dim">籃子空空的，種點東西，成熟了親手摘，或者去雞窩撿蛋。</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {basket.map((item) => (
            <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className="block text-[13px] text-dim">
                新鮮度 {freshness(item)}% · 能賣 ${sellValue(item)}
              </span>
              <span className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  aria-label={item.kind === "fruit" ? `吃${item.name}` : item.kind === "flower" ? `${item.name}插花瓶` : `${item.name}拿回廚房`}
                  onClick={() => useBasketItem(item)}
                  className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
                >
                  {item.kind === "fruit" ? "直接吃" : item.kind === "flower" ? "插花瓶" : "回廚房"}
                </button>
                <button
                  type="button"
                  aria-label={`擺攤賣${item.name}`}
                  onClick={() => sellBasketItem(item)}
                  className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-bold text-white"
                >
                  賣
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function GardenPage(props: GardenPageProps) {
  const { money, plots, chickens, seedPick, setSeedPick, sowAllEmpty, buyChicken } = props;
  const hasEmpty = plots.some((p) => !p.crop);
  return (
    <Section title="後花園 · 種植收穫養雞">
      <p className="mb-2 text-sm text-dim">
        菜畦種菜種花，澆水施肥隨天數長大，成熟了親手摘進籃子：做菜吃、果子直接吃、花插瓶，或擺攤賣錢。
        libie 在花園玩，不嚇雞。錢包 {moneyText(money)}
      </p>
      {(hasEmpty || chickens.count === 0) && (
        <div className="mb-2 flex flex-wrap gap-1.5 rounded-2xl bg-sage-soft px-3 py-2.5" role="group" aria-label="後花園快速開始">
          <span className="w-full text-sm font-bold text-sage-deep">後花園還空著，點一下立刻有菜苗和雞：</span>
          {hasEmpty && (
            <button type="button" aria-label="一鍵播種空菜畦，菜苗立刻出現" onClick={sowAllEmpty}
              className="min-h-11 rounded-full bg-sage px-4 text-sm font-bold text-white">一鍵播種六畦</button>
          )}
          {chickens.count === 0 && (
            <>
              <button type="button" aria-label="買母雞，85 元，立刻進雞舍" onClick={() => buyChicken("hen")}
                className="min-h-11 rounded-full bg-[#e8a541] px-4 text-sm font-bold text-white">買母雞 $85</button>
              <button type="button" aria-label="買小雞，45 元，立刻進雞舍" onClick={() => buyChicken("chick")}
                className="min-h-11 rounded-full bg-white px-4 text-sm font-bold text-sage-deep">買小雞 $45</button>
            </>
          )}
        </div>
      )}
      <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="選種子">
        {CROPS.map((crop) => (
          <button
            key={crop.id}
            type="button"
            aria-label={`選${crop.name}種子，${crop.seedPrice} 元`}
            aria-pressed={seedPick === crop.id}
            onClick={() => setSeedPick(crop.id)}
            className={`min-h-11 rounded-full px-3 text-sm font-semibold ${seedPick === crop.id ? "bg-sage text-white" : "bg-tile"}`}
          >
            {crop.name} ${crop.seedPrice}
          </button>
        ))}
      </div>
      <GardenPlotsGrid {...props} />
      <GardenCoopAndBasket {...props} />
    </Section>
  );
}
