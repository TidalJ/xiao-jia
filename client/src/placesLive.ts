import { beachLife } from "./placesBeach";
import { clinicLife, type ClinicRaw } from "./placesClinic";
import { gymLife } from "./placesGym";
import { marketLife } from "./placesMarket";
import { officeLife } from "./placesOffice";
import { parkLife } from "./placesPark";
import { poolLife } from "./placesPool";
import type { buildClothingShop, buildJewelryShop } from "./parts/shops/place";
import type { buildEstate } from "./parts/estate/place";
import { getSelectedListing } from "./estate";
import type { buildHospital } from "./parts/hospital/place";
import { getPregnancyVisual } from "./pregnancy";
import type { buildPlace as buildTcm } from "./parts/tcm/place";
import { visitors, type Extra, type RawPlace } from "./placesTypes";
import type { PlaceId } from "./sceneTypes";

/* What single places can do: machines that start, doors that open, things that answer to a tap, people who go about their work.
   The seven older places keep their life in their own module; the newer
   places （中醫院、衣服店、首飾店、地產商、醫院） are written out below. */

const LIFE: Partial<Record<PlaceId, (raw: RawPlace, ox: number, oz: number) => Extra>> = {
  it: officeLife, clinic: (raw, ox, oz) => clinicLife(raw as ClinicRaw, ox, oz), market: marketLife, pool: poolLife, gym: gymLife, travel: beachLife, play: parkLife,
};

function newPlaceExtras(id: PlaceId, raw: RawPlace, ox: number, oz: number): Extra {
  if (id === "tcm") return (raw as ReturnType<typeof buildTcm>).life;
  if (id === "clothing") {
    const p = raw as ReturnType<typeof buildClothingShop>;
    /* Curtains follow the people, per booth: bunched open while they walk
       through the opening, drawn only once they are well inside changing,
       and opened again as they head back out — nobody walks through a
       closed curtain. Booth centres z 1.45 （小團） / 3.3 （小鼠）, curtain
       plane x -4.92, changing spot x -5.68 (place axes). */
    const boothZ = [1.45, 3.3];
    const curtain = [0, 0];
    let fitting = false, last = 0;
    return {
      taps: [
        { label: "試衣間", line: "試衣間：拉簾換衣，裡面有鏡子有凳子，換好出來照試衣鏡", step: "fitting", box: [-5.6, 1.0, 2.38, 1.9, 2.0, 3.7] },
        { label: "試衣鏡", line: "試衣鏡前轉一圈，看看新裝搭不搭", step: "mirror", box: [-4.55, 1.0, 2.38, 0.5, 1.9, 1.4] },
        { label: "試鞋座位", line: "試鞋座位：坐下脫鞋穿新鞋，站起來向前走兩步看合不合腳", step: "shoes", box: [4.6, 0.5, 0.2, 1.6, 1.0, 2.2] },
        { label: "衣架", line: "衣架上休閒T恤、牛仔、正裝、一字肩晚裝，一件件挑", step: "main", box: [0, 1.0, -3.55, 11.5, 2.0, 0.9] },
      ],
      begin(step) { fitting = step === "fitting"; },
      tick(t) {
        const dt = Math.min(0.1, Math.max(0, t - last));
        last = t;
        let moved = false;
        for (let i = 0; i < 2; i++) {
          const x = visitors[i]!.x - ox;
          const z = visitors[i]!.z - oz;
          // well inside their own booth (past the curtain, near the spot)
          const inside = fitting && x < -5.35 && Math.abs(z - boothZ[i]!) < 0.8;
          const goal = inside ? 1 : 0;
          if (curtain[i] !== goal) {
            curtain[i]! += Math.max(-dt * 3, Math.min(dt * 3, goal - curtain[i]!));
            moved = true;
          }
        }
        if (moved) p.setCurtains?.(curtain);
      },
      pokes: [() => p.setCurtains?.([1, 1]), () => p.setCurtains?.([0, 0])],
    };
  }
  if (id === "estate") {
    const p = raw as ReturnType<typeof buildEstate>;
    let shown = "";
    return {
      taps: [
        { label: "房源牆", line: "房源牆：不同樓盤，公寓單位、別墅、平層，每張卡有戶型面積價格，喜歡哪間預約看房", step: "main", box: [-6.9, 1.2, -4.65, 7.2, 2.0, 0.6] },
        { label: "豪華客廳", line: "豪華客廳：絲絨沙發、大理石、水晶吊燈，進去參觀真實戶型每個房間", step: "tourLiving", box: [-0.45, 0.8, 2.8, 4.1, 1.6, 4.2] },
        { label: "豪華廚房", line: "豪華廚房：大理石中島、金色水龍頭、大冰箱", step: "tourKitchen", box: [-0.45, 0.8, -3.2, 4.1, 1.6, 3.4] },
        { label: "睡房", line: "真睡房：寫幾房就有幾間睡房，絲絨大床、衣櫃、床頭燈", step: "tourBed1", box: [8.15, 0.8, 0, 4.5, 1.6, 9.8] },
        { label: "簽約桌", line: "簽約桌：喜歡就坐下來簽約買房，錢從錢包扣，明細看得到", step: "pay", box: [-6.9, 0.7, 1.1, 3.0, 1.4, 2.2] },
      ],
      floorAt: (x, z) => p.floorAt(x - ox, z - oz),
      // the show home rearranges itself to the listing being viewed
      tick() {
        const l = getSelectedListing();
        if (l.id !== shown) { shown = l.id; p.setListing(l); }
      },
    };
  }
  if (id === "hospital") {
    const p = raw as ReturnType<typeof buildHospital>;
    let shown = "";
    return {
      taps: [
        { label: "掛號處", line: "掛號處：護士登記，候診區有其他懷孕的媽媽和家人", step: "main", box: [-8, 1.0, -4.15, 3.4, 2.0, 1.0] },
        { label: "B超室", line: "B超室：躺好塗凝膠，屏幕上看寶寶影像，聽心跳，揭曉性別", step: "ultrasound", box: [-3.5, 0.9, -3.0, 3.6, 1.8, 3.6] },
        { label: "產檢室", line: "產檢室：醫生問診量體重，講週數和注意事項", step: "checkup", box: [0.5, 0.9, -3.4, 3.6, 1.8, 3.2] },
        { label: "孕婦教室", line: "孕婦教室：老師教抱寶寶、餵奶、換尿布，其他家長一起學", step: "class", box: [-2.5, 0.9, 2.7, 5.6, 1.8, 4.0] },
        { label: "產房", line: "產房：醫護人員都在，小團陪產握著小鼠的手", step: "delivery", box: [4.75, 0.9, -3.0, 4.2, 1.8, 3.8] },
        { label: "嬰兒房", line: "嬰兒房：寶寶睡在小床裡，護士照顧著", step: "nursery", box: [8.7, 0.9, -3.8, 3.2, 1.8, 2.6] },
        { label: "洗手間驗孕", line: "洗手間：驗孕棒等結果，兩條線就是懷孕啦", step: "test", box: [2.0, 0.9, 3.9, 2.8, 1.8, 2.0] },
      ],
      tick() {
        const v = getPregnancyVisual();
        const key = `${v.stage}:${v.gender}`;
        if (key !== shown) {
          shown = key;
          p.setTestResult(v.stage !== "none");
          p.setBorn(v.stage === "born", v.gender === "boy" ? "#a9cbd9" : "#e8a0a8");
        }
      },
    };
  }
  if (id === "jewelry") {
    void (raw as ReturnType<typeof buildJewelryShop>);
    return {
      taps: [
        { label: "首飾櫃", line: "玻璃櫃裡項鏈、耳環、戒指、手錶，慢慢挑", step: "main", box: [0, 0.9, -3.45, 11.5, 1.8, 0.9] },
        { label: "試戴鏡", line: "試戴鏡前戴上首飾，抬手腕轉一轉看閃不閃", step: "try", box: [-4.6, 1.0, 1.7, 1.2, 2.0, 1.6] },
        { label: "試戴鏡", line: "試戴鏡前戴上首飾，抬手腕轉一轉看閃不閃", step: "try", box: [4.6, 1.0, 1.7, 1.2, 2.0, 1.6] },
      ],
    };
  }
  return {};
}

export function extras(id: PlaceId, raw: RawPlace, ox: number, oz: number): Extra {
  return LIFE[id]?.(raw, ox, oz) ?? newPlaceExtras(id, raw, ox, oz);
}
