import { useState } from "react";
import { Section, Segments } from "../../HomeUI";
import { NAME } from "../../scenes";
import {
  AGE_CLOTHING, CLOTHING_SHOP, JEWELRY_SHOP, SUPPLIES, dailyNewArrivals, type WearItem,
} from "../../wardrobe";

export interface ShopPageProps {
  kind: "clothing" | "jewelry";
  money: number;
  ownedItemIds: string[];
  tryItem: (item: WearItem) => void;
  buyItem: (item: WearItem) => void;
}

export function ShopPage({ kind, money, ownedItemIds, tryItem, buyItem }: ShopPageProps) {
  const daily = dailyNewArrivals();
  const [age, setAge] = useState<"all" | "baby" | "child" | "teen" | "adult">("all");
  const all = kind === "clothing"
    ? [...AGE_CLOTHING, ...daily.clothing, ...CLOTHING_SHOP]
    : [...daily.jewelry, ...JEWELRY_SHOP];
  const list = kind === "clothing" && age !== "all"
    ? all.filter((i) => (i.ageGroup ?? "adult") === age)
    : all;
  return (
    <Section title={kind === "clothing" ? "衣服店貨架" : "首飾店櫃檯"}>
      <p className="mb-2 text-sm text-dim">
        今日新款（{daily.dateLabel}上新，每天款式顏色都不同）排在最前面。
        {kind === "clothing" ? "先試穿試鞋，喜歡再買；" : "先試戴照鏡，喜歡再買；"}
        買完存進衣櫃，扣錢包錢並顯示餘額。錢包 ${money}
      </p>
      {kind === "clothing" && (
        <div className="mb-2">
          <Segments label="年齡貨架" options={[["all", "全部"], ["baby", "嬰幼兒"], ["child", "兒童"], ["teen", "青少年"], ["adult", "成人"]] as const} value={age} onChange={setAge} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {list.map((item) => {
          const owned = ownedItemIds.includes(item.id);
          const isNew = item.id.startsWith("daily-");
          const tryLabel = kind === "jewelry" ? "試戴" : item.slot === "shoes" ? "試鞋" : "試穿";
          return (
            <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
              <span aria-hidden="true" className="mb-1 block h-8 rounded-lg" style={{ background: item.color }} />
              {isNew && (
                <span className="mb-1 inline-block rounded-full bg-coral-soft px-2 py-0.5 text-[12px] font-bold text-coral">
                  今日新款
                </span>
              )}
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className="block text-[13px] text-dim">
                {item.category} · {item.person === "both" ? "小團小鼠都能穿" : `${NAME[item.person]}的`} · {owned ? "已在衣櫃" : `$${item.price}`}
              </span>
              <span className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  aria-label={`${tryLabel}${item.name}`}
                  onClick={() => tryItem(item)}
                  className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
                >
                  {tryLabel}
                </button>
                <button
                  type="button"
                  disabled={owned}
                  aria-label={owned ? `${item.name}已在衣櫃` : `買${item.name}，${item.price} 元`}
                  onClick={() => buyItem(item)}
                  className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {owned ? "已買" : "買"}
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export interface SuppliesPageProps {
  money: number;
  supplies: Record<string, number>;
  buySupply: (id: string) => void;
}

export function SuppliesPage({ money, supplies, buySupply }: SuppliesPageProps) {
  return (
    <Section title="超市買生活用品">
      <p className="mb-2 text-sm text-dim">用完的在這裡補充，扣錢包錢並顯示餘額。錢包 ${money}</p>
      <div className="grid grid-cols-2 gap-2">
        {SUPPLIES.map((supply) => {
          const level = supplies[supply.id] ?? 0;
          return (
            <button
              key={supply.id}
              type="button"
              aria-label={`買${supply.name}，${supply.price} 元，現在剩 ${level}%`}
              onClick={() => buySupply(supply.id)}
              className="rounded-2xl bg-tile px-3 py-2.5 text-left"
            >
              <span className="block text-sm font-semibold">{supply.name} ${supply.price}</span>
              <span className="block text-[13px] text-dim">
                {level <= 0 ? "用完了，快補充" : `還剩 ${level}%`} · 買完補到 100%
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}
