import { Section } from "../../HomeUI";
import {
  BABY_SHOP, MATERNITY_SHOP, dailyBabyNewArrivals, type BabyItem,
} from "../../babyshop";
import type { WearItem } from "../../wardrobe";

export interface BabyshopPageProps {
  money: number;
  ownedItemIds: string[];
  babyItemIds: string[];
  tryItem: (item: WearItem) => void;
  buyItem: (item: WearItem) => void;
  buyBabyItem: (item: BabyItem) => void;
}

function BabyGoodsGrid({
  items, babyItemIds, buyBabyItem,
}: {
  items: BabyItem[]; babyItemIds: string[]; buyBabyItem: (item: BabyItem) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item) => {
        const owned = babyItemIds.includes(item.id);
        const isNew = item.id.startsWith("daily-");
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
              {item.category} · {owned ? "已帶回家" : `$${item.price}`} · {item.use}
            </span>
            <button
              type="button"
              disabled={owned}
              aria-label={owned ? `${item.name}已帶回家` : `拿貨結帳${item.name}，${item.price} 元`}
              onClick={() => buyBabyItem(item)}
              className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {owned ? "已在家裡" : "拿貨結帳帶回家"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function BabyshopPage({
  money, ownedItemIds, babyItemIds, tryItem, buyItem, buyBabyItem,
}: BabyshopPageProps) {
  const daily = dailyBabyNewArrivals();
  return (
    <Section title="母嬰店貨架">
      <p className="mb-2 text-sm text-dim">
        今日新款（{daily.dateLabel}上新，每天不同）排最前。孕婦裝試穿買完進衣櫃；嬰兒用品拿貨結帳扣錢包，帶回家寶寶能用。錢包 ${money}
      </p>
      <h3 className="mb-1.5 text-sm font-bold">孕婦裝（小鼠穿，肚子大也舒服）</h3>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {[...daily.maternity, ...MATERNITY_SHOP].map((item) => {
          const owned = ownedItemIds.includes(item.id);
          const isNew = item.id.startsWith("daily-");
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
                {item.category} · {owned ? "已在衣櫃" : `$${item.price}`}
              </span>
              <span className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  aria-label={`試穿${item.name}`}
                  onClick={() => tryItem(item)}
                  className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
                >
                  試穿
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
      <h3 className="mb-1.5 text-sm font-bold">嬰兒用品（帶回家寶寶用）</h3>
      <BabyGoodsGrid items={[...daily.baby, ...BABY_SHOP]} babyItemIds={babyItemIds} buyBabyItem={buyBabyItem} />
    </Section>
  );
}
