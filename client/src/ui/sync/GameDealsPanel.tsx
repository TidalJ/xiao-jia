/* ------------------------------------------------------------------ */
/* Steam discounted games panel extracted from SyncPanels.tsx.        */
/* ------------------------------------------------------------------ */

import { useState } from "react";
import { SMALL_BTN, metaFor, syncTimeLabel, type Deal, type SyncPanelData } from "./syncShared";

const COVER_COLORS = ["#41603b", "#5b7fa6", "#b34f38", "#7a5c8e", "#2f6f6a", "#a06a2c", "#8e4a63", "#46586e"] as const;
const UNRELEASED_APP_IDS = new Set([2288340, 2483190]);
const UNRELEASED_NAME = /\bFC\s*27\b|FC27|ACE COMBAT 8|Forza Horizon 6/i;

function priceLabel(cents: number, currency: string): string {
  const symbol = currency === "AUD" ? "A$" : currency === "USD" ? "US$" : `${currency} `;
  return `${symbol}${(cents / 100).toFixed(2)}`;
}
const capsuleUrl = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_616x353.jpg`;
const headerUrl = (appId: number) => `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;

const SUPPLEMENT_DEAL: Deal = {
  appId: 1091500, name: "Cyberpunk 2077", discountPercent: 70, originalPriceCents: 8995, finalPriceCents: 2698,
  currency: "AUD", image: null, imageUrl: capsuleUrl(1091500), storeUrl: "https://store.steampowered.com/app/1091500/",
  discountExpiration: 1799085600000, coop: false, multiplayer: false,
};

function GameCover({ deal }: { deal: Deal }) {
  const sources = [...new Set([deal.imageUrl, deal.image, capsuleUrl(deal.appId), headerUrl(deal.appId)].filter((s): s is string => !!s))];
  const [sourceIndex, setSourceIndex] = useState(0);
  const src = sources[sourceIndex];
  return (
    <span className="relative block aspect-[460/215] w-full overflow-hidden">
      <span
        aria-hidden="true"
        className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 text-center text-white"
        style={{ background: COVER_COLORS[deal.appId % COVER_COLORS.length] }}
      >
        <svg viewBox="0 0 64 40" className="h-9 w-14 shrink-0" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 8h36a12 12 0 0 1 11 15l-2.4 6.2A7 7 0 0 1 49 32.5L42 26H22l-7 6.5a7 7 0 0 1-9.6-3.3L3 23A12 12 0 0 1 14 8Z" fill="rgb(255 255 255 / 0.16)" />
          <path d="M18 16v10M13 21h10" />
          <circle cx="43" cy="17" r="1.8" fill="currentColor" stroke="none" />
          <circle cx="49" cy="23" r="1.8" fill="currentColor" stroke="none" />
        </svg>
        <span className="line-clamp-2 text-[14px] font-bold leading-snug">{deal.name}</span>
        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[12px] font-semibold">{`Steam 封面佔位 · -${deal.discountPercent}%`}</span>
      </span>
      {src && (
        <img
          key={src}
          src={src}
          alt={deal.name}
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setSourceIndex((i) => i + 1)}
          onLoad={(e) => { if (e.currentTarget.naturalWidth < 10) setSourceIndex((i) => i + 1); }}
        />
      )}
    </span>
  );
}

function DealCard({ deal, onMarkOwned }: { deal: Deal; onMarkOwned: (appId: number, owned: boolean) => void }) {
  const expText = deal.discountExpiration
    ? `折扣截止 ${new Intl.DateTimeFormat("zh-TW", {
      timeZone: "Australia/Adelaide", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(new Date(deal.discountExpiration))}`
    : "折扣截止未公布";
  return (
    <div className="flex flex-col overflow-hidden rounded-[18px] bg-tile">
      <a
        href={deal.storeUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${deal.name}，減 ${deal.discountPercent}%，${priceLabel(deal.finalPriceCents, deal.currency)}`}
        ref={(el) => {
          if (!el) return;
          window.museShopping?.bindProduct(el, {
            type: "browser", citation_id: `steam-${deal.appId}`, url: deal.storeUrl, name: deal.name,
            image_url: deal.imageUrl || capsuleUrl(deal.appId), retailer_name: "Steam",
            price: priceLabel(deal.originalPriceCents, deal.currency), sale_price: priceLabel(deal.finalPriceCents, deal.currency),
            currency: deal.currency,
          });
        }}
        className="block flex-1"
      >
        <GameCover deal={deal} />
        <span className="block px-2.5 pt-2">
          <span className="block truncate text-[14px] font-semibold">{deal.name}</span>
          <span className={`mt-1 inline-block rounded-full px-2 text-[13px] ${deal.coop || deal.multiplayer ? "bg-sage-soft text-sage-deep" : "bg-white text-dim"}`}>
            {deal.coop ? "雙人合作" : deal.multiplayer ? "多人" : "單人"}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5">
            <span className="rounded-full bg-sage px-2 text-[13px] font-semibold text-white">{`-${deal.discountPercent}%`}</span>
            <span className="text-[13px] text-dim line-through">{priceLabel(deal.originalPriceCents, deal.currency)}</span>
            <span className="text-[14px] font-bold">{priceLabel(deal.finalPriceCents, deal.currency)}</span>
          </span>
          <span className="mt-1 block text-[13px] text-dim">{expText}</span>
        </span>
      </a>
      <button
        type="button"
        aria-label={`標記${deal.name}為已擁有，不再顯示`}
        onClick={() => onMarkOwned(deal.appId, true)}
        className="text-[13px] font-semibold text-sage-deep active:bg-line"
      >
        已擁有
      </button>
    </div>
  );
}

export function GameDealsPanel({
  data, onRefresh, refreshing, onMarkOwned,
}: {
  data: SyncPanelData | undefined;
  onRefresh: () => void;
  refreshing: boolean;
  onMarkOwned: (appId: number, owned: boolean) => void;
}) {
  const meta = metaFor(data?.meta ?? [], "games");
  const now = Date.now();
  const listed = (data?.deals ?? []).filter((d) =>
    !UNRELEASED_APP_IDS.has(d.appId) && !UNRELEASED_NAME.test(d.name) && !(d.discountExpiration && d.discountExpiration <= now));
  const needsSup = listed.length < 12 && (SUPPLEMENT_DEAL.discountExpiration ?? 0) > now && !listed.some((d) => d.appId === SUPPLEMENT_DEAL.appId);
  const deals = (needsSup ? [...listed, SUPPLEMENT_DEAL] : listed).slice(0, 12);

  return (
    <div>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] text-dim">雙人合作優先 · Steam 澳元價</p>
        <span className="hidden shrink-0 text-[13px] text-dim sm:block">{syncTimeLabel(meta?.syncedAt)}</span>
        <button type="button" aria-label="更新打折遊戲" disabled={refreshing} onClick={onRefresh} className={SMALL_BTN}>
          {refreshing ? "更新中…" : "更新"}
        </button>
      </div>
      {meta?.status === "error" && (
        <p role="status" className="mt-1.5 text-[13px] text-coral">{`上次更新失敗：${meta.message}，請按更新再試。`}</p>
      )}
      {deals.length === 0 ? (
        <p className="py-8 text-center text-[14px] text-dim">
          {refreshing ? "正在從 Steam 取得本週打折遊戲…" : "尚無打折遊戲資料，請按更新取得一次。"}
        </p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {deals.map((deal) => <DealCard key={deal.appId} deal={deal} onMarkOwned={onMarkOwned} />)}
        </div>
      )}
      {(data?.ownedAppIds.length ?? 0) > 0 && (
        <p className="mt-2 flex items-center justify-between gap-2 text-[13px] text-dim">
          {`已隱藏 ${data?.ownedAppIds.length} 款已擁有遊戲 `}
          <button
            type="button"
            aria-label="還原全部已擁有遊戲"
            onClick={() => data?.ownedAppIds.forEach((appId) => onMarkOwned(appId, false))}
            className="press rounded-full bg-tile px-4 text-[13px] font-semibold text-ink"
          >
            全部還原
          </button>
        </p>
      )}
    </div>
  );
}
