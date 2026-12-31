/* ------------------------------------------------------------------ */
/* Real Estate Domain Hook: tour listings, buy houses & move in.      */
/* ------------------------------------------------------------------ */

import type { Dispatch, SetStateAction } from "react";
import { bedroomsOf, listingById, setSelectedListing, type Listing } from "../../estate";
import { PLACE_ACTS } from "../../placeActs";
import type { PlaceId } from "../../sceneTypes";

export interface ResidenceState {
  owned: string[];
  current: string;
}

export interface EstateHookInput {
  residence: ResidenceState;
  setResidence: Dispatch<SetStateAction<ResidenceState>>;
  spend: (amount: number, label: string, place?: string, who?: string) => boolean;
  doThere: (place: PlaceId, step: number, keepTry?: boolean) => void;
  goHome: () => void;
  say: (text: string) => void;
}

export function useEstate(ctx: EstateHookInput) {
  const tourListing = (listing: Listing) => {
    setSelectedListing(listing.id);
    const rooms = bedroomsOf(listing);
    ctx.say(
      `預約看房成功：${listing.development} ${listing.name}`
      + `（${listing.type}，${listing.place}，${listing.layout}，${listing.area}㎡），`
      + `進真實戶型參觀：客廳、廚房、餐廳、${rooms}間睡房、浴室，全部豪華裝修`,
    );
    const step = PLACE_ACTS.estate.findIndex((a) => a.step === "tourLiving");
    if (step >= 0) ctx.doThere("estate", step, true);
  };

  const buyHouse = (listing: Listing) => {
    setSelectedListing(listing.id);
    if (ctx.residence.owned.includes(listing.id)) {
      ctx.say(`${listing.name}已經是你們的房子啦`);
      return;
    }
    if (!ctx.spend(listing.price, `買房：${listing.name}`, "地產商", "小團小鼠")) return;
    ctx.setResidence((r) => ({ owned: [...r.owned, listing.id], current: listing.id }));
    const step = PLACE_ACTS.estate.findIndex((a) => a.step === "pay");
    if (step >= 0) ctx.doThere("estate", step, true);
    ctx.say(
      `簽約買房成功！${listing.development} ${listing.name}`
      + `（${listing.type}，${listing.place}）是小團小鼠的房子啦，已經搬進去，錢包明細看得到這筆`,
    );
  };

  const moveIn = (id: string) => {
    ctx.setResidence((r) => ({ ...r, current: id }));
    ctx.say(
      id === "home"
        ? "搬回小團 & 小鼠的小家啦"
        : `搬進${listingById(id)?.name ?? "新家"}啦，這裡就是你們的住所`,
    );
    ctx.goHome();
  };

  return { tourListing, buyHouse, moveIn };
}
