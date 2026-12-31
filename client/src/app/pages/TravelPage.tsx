import { Section } from "../../HomeUI";
import type { Destination, Souvenir, TravelVisit } from "../../travel";

export interface TravelPageProps {
  dest: Destination;
  visit: TravelVisit | null;
  money: number;
  souvenirs: Souvenir[];
  travelAct: (dest: Destination, id: string) => void;
  manualCheckin: () => void;
  buyTravelFood: (dest: Destination, id: string) => void;
  buySouvenir: (dest: Destination, id: string) => void;
}

function SouvenirGrid({
  dest, visit, items, buySouvenir,
}: {
  dest: Destination; visit: TravelVisit | null;
  items: Destination["souvenirs"]; buySouvenir: (d: Destination, id: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item) => {
        const special = visit?.specialId === item.id;
        const price = special ? Math.round(item.price * 0.7) : item.price;
        return (
          <div key={item.id} className="rounded-2xl bg-tile px-3 py-2.5">
            <span aria-hidden="true" className="mb-1 block h-6 rounded-lg" style={{ background: item.color }} />
            {special && (
              <span className="mb-1 inline-block rounded-full bg-coral-soft px-2 py-0.5 text-[12px] font-bold text-coral">
                今日特價
              </span>
            )}
            <span className="block text-sm font-semibold">
              {item.name} ${price}{special ? `（原 $${item.price}）` : ""}
            </span>
            <span className="block text-[13px] text-dim">{item.note}</span>
            <button
              type="button"
              aria-label={`買紀念品${item.name}，${price} 元`}
              onClick={() => buySouvenir(dest, item.id)}
              className="mt-1.5 min-h-11 w-full rounded-full bg-sage px-2 text-sm font-semibold text-white"
            >
              買回家
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function TravelPage({
  dest, visit, money, souvenirs, travelAct, manualCheckin, buyTravelFood, buySouvenir,
}: TravelPageProps) {
  const activities = visit
    ? dest.activities.filter((a) => visit.activityIds.includes(a.id))
    : dest.activities;
  const foods = visit ? dest.foods.filter((f) => visit.foodIds.includes(f.id)) : dest.foods;
  const souvenirsHere = visit
    ? dest.souvenirs.filter((x) => visit.souvenirIds.includes(x.id))
    : dest.souvenirs;
  return (
    <Section title={`${dest.place} · 今天的旅行`}>
      <p className="mb-2 text-sm text-dim">
        {visit ? `今天天氣：${visit.weather}。遇到${visit.person}。` : ""}
        {dest.blurb}。每次來天氣、活動、遇到的人和攤位都不同。錢包 ${money}
      </p>
      <h3 className="mb-1.5 text-sm font-bold">今天可以玩</h3>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {activities.map((activity) => (
          <button
            key={activity.id}
            type="button"
            aria-label={activity.label}
            onClick={() => travelAct(dest, activity.id)}
            className="min-h-11 rounded-full bg-sage-soft px-3 text-sm font-semibold text-sage-deep"
          >
            {activity.label}
          </button>
        ))}
        <button
          type="button"
          aria-label="拍照打卡"
          onClick={manualCheckin}
          className="min-h-11 rounded-full bg-[#e8a0a8] px-3 text-sm font-bold text-white"
        >
          拍照打卡
        </button>
      </div>
      <h3 className="mb-1.5 text-sm font-bold">小吃攤 · 今天賣</h3>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {foods.map((food) => (
          <button
            key={food.id}
            type="button"
            aria-label={`買${food.name}，${food.price} 元`}
            onClick={() => buyTravelFood(dest, food.id)}
            className="rounded-2xl bg-tile px-3 py-2.5 text-left"
          >
            <span aria-hidden="true" className="mb-1 block h-6 rounded-lg" style={{ background: food.color }} />
            <span className="block text-sm font-semibold">{food.name} ${food.price}</span>
            <span className="block text-[13px] text-dim">{food.note}</span>
          </button>
        ))}
      </div>
      <h3 className="mb-1.5 text-sm font-bold">紀念品 · 帶回家</h3>
      <SouvenirGrid dest={dest} visit={visit} items={souvenirsHere} buySouvenir={buySouvenir} />
      {souvenirs.length > 0 && (
        <p className="mt-2 text-[13px] text-dim">
          紀念品收藏（{souvenirs.length}）：
          {souvenirs.slice(0, 8).map((x) => `${x.name}（${x.from}）`).join("、")}
        </p>
      )}
    </Section>
  );
}
