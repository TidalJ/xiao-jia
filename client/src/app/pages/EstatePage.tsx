import { Section } from "../../HomeUI";
import { LISTINGS, LISTING_TYPES, type Listing, type ListingType } from "../../estate";
import { moneyText } from "../../wallet";

export interface EstatePageProps {
  money: number;
  residenceName: string;
  residence: { current: string; owned: string[] };
  estateFilter: "全部" | ListingType;
  setEstateFilter: (next: "全部" | ListingType) => void;
  tourListing: (listing: Listing) => void;
  moveIn: (id: string) => void;
  buyHouse: (listing: Listing) => void;
}

function HouseThumb({ listing }: { listing: Listing }) {
  return (
    <svg
      viewBox="0 0 96 72"
      className="h-[72px] w-24 shrink-0 rounded-lg"
      role="img"
      aria-label={`${listing.name}房子預覽`}
    >
      <rect width="96" height="72" fill="#dff0f5" />
      <rect y="56" width="96" height="16" fill="#a8c3a0" />
      <rect x="24" y="30" width="48" height="28" fill={listing.color} />
      <polygon points="18,32 48,12 78,32" fill={listing.roof} />
      <rect x="43" y="42" width="10" height="16" fill="#8a5a3c" />
      <rect x="29" y="38" width="9" height="9" fill="#cfe6ec" />
      <rect x="58" y="38" width="9" height="9" fill="#cfe6ec" />
      <circle cx="84" cy="40" r="9" fill="#61805a" />
      <rect x="82" y="46" width="4" height="12" fill="#8a5a3c" />
    </svg>
  );
}

function ListingCard({
  listing, owned, current, tourListing, moveIn, buyHouse,
}: {
  listing: Listing; owned: boolean; current: boolean;
  tourListing: (l: Listing) => void; moveIn: (id: string) => void; buyHouse: (l: Listing) => void;
}) {
  return (
    <div className="flex gap-3 rounded-2xl bg-tile px-3 py-2.5">
      <HouseThumb listing={listing} />
      <div className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {listing.name}
          {owned && (
            <span className="ml-1.5 rounded-full bg-sage-soft px-2 py-0.5 text-[12px] font-bold text-sage-deep">
              {current ? "現在住所" : "已買"}
            </span>
          )}
        </span>
        <span className="block text-[13px] text-dim">
          {listing.development} · {listing.type} · {listing.style} · {listing.place}
          {" · "}{listing.layout} · {listing.area}㎡ · 售價 {moneyText(listing.price)}
        </span>
        <span className="block text-[13px] text-dim">{listing.features}</span>
        <span className="mt-1.5 flex gap-1.5">
          <button
            type="button"
            aria-label={`預約看房${listing.name}`}
            onClick={() => tourListing(listing)}
            className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
          >
            預約看房
          </button>
          {owned ? (
            <button
              type="button"
              disabled={current}
              aria-label={current ? `${listing.name}是現在住所` : `搬進${listing.name}`}
              onClick={() => moveIn(listing.id)}
              className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {current ? "住這裡" : "搬進去"}
            </button>
          ) : (
            <button
              type="button"
              aria-label={`買房${listing.name}，${listing.price} 元`}
              onClick={() => buyHouse(listing)}
              className="min-h-11 flex-1 rounded-full bg-sage px-2 text-sm font-semibold text-white"
            >
              買房 {moneyText(listing.price)}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

export function EstatePage({
  money, residenceName, residence, estateFilter, setEstateFilter, tourListing, moveIn, buyHouse,
}: EstatePageProps) {
  return (
    <Section title="地產商房源">
      <p className="mb-2 text-sm text-dim">
        不同樓盤有公寓單位、別墅、平層。預約看房進樣板房參觀客廳、廚房、睡房、浴室；喜歡就買，扣錢包並記入錢包明細。
        現在住所：{residenceName}。錢包 {moneyText(money)}
      </p>
      <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="房源類型篩選">
        {(["全部", ...LISTING_TYPES] as const).map((type) => {
          const count = type === "全部" ? LISTINGS.length : LISTINGS.filter((x) => x.type === type).length;
          const active = estateFilter === type;
          return (
            <button
              key={type}
              type="button"
              aria-label={`看${type}房源，${count} 間`}
              aria-pressed={active}
              onClick={() => setEstateFilter(type)}
              className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ${active ? "bg-sage text-white" : "bg-tile text-ink"}`}
            >
              {type}（{count}）
            </button>
          );
        })}
      </div>
      <div className="grid gap-2">
        {LISTINGS.filter((x) => estateFilter === "全部" || x.type === estateFilter).map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            owned={residence.owned.includes(listing.id)}
            current={residence.current === listing.id}
            tourListing={tourListing}
            moveIn={moveIn}
            buyHouse={buyHouse}
          />
        ))}
        {residence.current !== "home" && (
          <button
            type="button"
            aria-label="搬回小團小鼠的小家"
            onClick={() => moveIn("home")}
            className="min-h-11 rounded-full bg-tile px-3 text-sm font-semibold"
          >
            切換住所：搬回小團 &amp; 小鼠的小家
          </button>
        )}
      </div>
    </Section>
  );
}
