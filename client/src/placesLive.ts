import { beachLife } from "./placesBeach";
import { clinicLife, type ClinicRaw } from "./placesClinic";
import { gymLife } from "./placesGym";
import { lasting, plain } from "./once";
import { marketLife } from "./placesMarket";
import { officeLife } from "./placesOffice";
import { parkLife } from "./placesPark";
import { poolLife } from "./placesPool";
import type { buildClothingShop, buildJewelryShop } from "./parts/shops/place";
import type { buildEstate } from "./parts/estate/place";
import { LISTINGS, getSelectedListing } from "./estate";
import type { buildHospital } from "./parts/hospital/place";
import { getPregnancyVisual } from "./pregnancy";
import type { buildPlace as buildTcm } from "./parts/tcm/place";
import { PLACE_ACTS } from "./placeActs";
import { visitors, type Extra, type RawPlace, type RoundsView, type Script } from "./placesTypes";
import { destinationById } from "./travel";
import { emptyPlot, getGardenVisual, plotStage, seededChickens, seededPlots, type Chickens, type Plot } from "./garden";
import type { buildGarden } from "./parts/garden/place";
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
        { label: "樣板客廳", line: "樣板客廳：每套樓盤裝修風格不同，牆色、地板、沙發、吊燈、窗簾和窗外景色都不一樣，進去參觀真實戶型每個房間", step: "tourLiving", box: [-0.45, 0.8, 2.8, 4.1, 1.6, 4.2] },
        { label: "樣板廚房", line: "樣板廚房：中島、櫃體和吊燈跟著裝修風格走，大冰箱、烤箱、香草盆栽都有", step: "tourKitchen", box: [-0.45, 0.8, -3.2, 4.1, 1.6, 3.4] },
        { label: "睡房", line: "真睡房：寫幾房就有幾間睡房，大床、衣櫃、床頭燈，窗簾和窗外景色跟著樓盤走", step: "tourBed1", box: [8.15, 0.8, 0, 4.5, 1.6, 9.8] },
        { label: "簽約桌", line: "簽約桌：喜歡就坐下來簽約買房，錢從錢包扣，明細看得到", step: "pay", box: [-6.9, 0.7, 1.1, 3.0, 1.4, 2.2] },
      ],
      floorAt: (x, z) => p.floorAt(x - ox, z - oz),
      // cycle every listing so the merger leaves restyled/toggled parts alone
      pokes: [...LISTINGS.map((l) => () => p.setListing(l)), () => p.setListing(getSelectedListing())],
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
        { label: "洗手間驗孕", line: "洗手間：驗孕棒等結果，隨機成功或沒成功，兩條線懷孕啦，一條線這次沒懷上", step: "test", box: [2.0, 0.9, 3.9, 2.8, 1.8, 2.0] },
        { label: "產後病房", line: "產後病房：生產後住院一晚，小鼠睡病床，小團陪床，寶寶在旁邊嬰兒床，護士查房送餐，第二天抱寶寶回家", step: "ward", box: [5.25, 0.9, 2.7, 3.6, 1.8, 4.2] },
      ],
      tick(t) {
        p.tick(t); // nursery / ward / classroom babies breathe, wave, kick, cry
        const v = getPregnancyVisual();
        const key = `${v.stage}:${v.gender}:${v.lastTest}:${Math.floor(v.babyMonths)}`;
        if (key !== shown) {
          shown = key;
          p.setTestResult(v.lastTest === "positive" ? "positive" : v.lastTest === "negative" ? "negative" : "none");
          // The crib doll is the newborn; once the baby can crawl, the
          // growing child (actors) is the baby, not the doll.
          p.setBorn(v.stage === "born" && v.babyMonths < 6, v.gender === "boy" ? "#a9cbd9" : "#e8a0a8");
        }
      },
    };
  }
  if (id === "babyshop") {
    return {
      taps: [
        { label: "孕婦裝架", line: "孕婦裝：寬鬆連衣裙、托腹褲，肚子大也穿得舒服，試穿去照試衣鏡", step: "maternity", box: [-3, 1.0, -3.55, 5.8, 2.0, 0.9] },
        { label: "嬰兒衣服架", line: "嬰兒連體衣小小一件，軟軟的，寶寶穿上肯定可愛", step: "baby", box: [1.5, 1.0, -3.55, 2.8, 2.0, 0.9] },
        { label: "奶瓶奶粉架", line: "奶瓶帶奶嘴、奶粉罐排得整整齊齊，半夜餵奶就靠它們", step: "baby", box: [4.5, 0.9, -3.6, 2.6, 1.9, 0.9] },
        { label: "尿布架", line: "尿布一大包、嬰兒濕巾，換尿布屁屁乾爽", step: "toys", box: [-5.95, 0.9, -0.7, 0.9, 1.9, 2.6] },
        { label: "玩具架", line: "小熊玩偶、彩虹球、積木、搖鈴，挑一樣給寶寶", step: "toys", box: [-5.8, 0.7, 1.9, 0.9, 1.4, 2.5] },
        { label: "嬰兒車", line: "嬰兒推車：推寶寶去公園散步曬太陽", step: "stroller", box: [5.35, 0.7, -0.7, 1.3, 1.4, 1.0] },
        { label: "嬰兒床", line: "實木嬰兒床，寶寶睡自己的小床，睡得安穩", step: "stroller", box: [4.7, 0.6, 1.75, 1.6, 1.2, 1.0] },
        { label: "今日新款桌", line: "今日新款：每天上新，孕婦裝和嬰兒衣服顏色款式都不同", step: "main", box: [0, 0.8, -0.95, 2.4, 1.6, 1.1] },
        { label: "收銀台", line: "收銀台結帳，扣錢包，東西裝袋帶回家", step: "pay", box: [0, 0.7, 2.6, 2.7, 1.4, 0.9] },
      ],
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
  const dest = destinationById(id);
  if (dest) {
    return {
      taps: [
        { label: `${dest.label}打卡拱門`, line: `${dest.place}打卡拱門：站在花環下面拍照，點拍照打卡存進相冊`, step: "main", box: [0, 1.2, 0.9, 2.6, 2.4, 0.8] },
        { label: `${dest.label}小吃攤`, line: `${dest.place}小吃攤：${dest.foods.map((f) => f.name).join("、")}，還有紀念品，今日特價在出門面板`, step: "stall", box: [6.1, 1.0, 1.4, 2.7, 2.0, 1.6] },
        { label: `${dest.label}風景`, line: `${dest.place}：${dest.blurb}，每次來天氣、活動和遇到的人都不同`, step: "act1", box: [0, 1.2, -3.6, 9, 2.4, 3.4] },
      ],
    };
  }
  if (id === "carshop") {
    return {
      taps: [
        { label: "展廳汽車", line: "展廳汽車：舒適轎車、家庭 SUV、靈活掀背車，顏色價格都在出門面板，買完停在家門口", step: "main", box: [-1.9, 0.8, -3.7, 12, 1.6, 4.4] },
        { label: "小電車", line: "小電車：圓潤可愛，充電便宜，寶寶有兒童座椅", step: "ev", box: [6.7, 0.7, -3.4, 3.4, 1.4, 3.4] },
        { label: "電瓶車", line: "電瓶車和電動單車：兩個人騎剛好，買菜有車筐，不載寶寶", step: "ebike", box: [-4.6, 0.7, 1.9, 3.4, 1.4, 3.4] },
        { label: "充電樁", line: "充電樁：小電車和電瓶車在這裡充電", step: "service", box: [-8.2, 0.8, 3.6, 1.1, 1.6, 1.1] },
        { label: "加油站", line: "加油站：汽車加滿油再出發", step: "service", box: [8.2, 0.8, 3.6, 1.1, 1.6, 1.1] },
        { label: "洗車區", line: "洗車區：泡沫刷子洗得亮晶晶", step: "service", box: [-8.1, 1.0, -0.6, 2.0, 2.0, 3.0] },
        { label: "銷售桌", line: "銷售桌：簽約付錢扣錢包，車歸小團小鼠，停在家門口車位", step: "pay", box: [0, 0.8, 4.3, 3.0, 1.6, 1.2] },
      ],
    };
  }
  if (id === "garden") {
    const p = raw as ReturnType<typeof buildGarden>;
    const read = <T,>(key: string, fallback: T): T => {
      try { return { ...fallback, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as object) } as T; }
      catch { return fallback; }
    };
    let lastKey = "";
    return {
      taps: [
        { label: "菜畦", line: "菜畦：鬆土播種、澆水施肥，隨天數發芽長大開花結果，成熟了親手摘", step: "main", box: [-2.5, 0.5, -1.85, 9.5, 1.0, 4.4] },
        { label: "雞舍", line: "雞舍：買小雞母雞、餵食餵水，母雞下蛋去雞窩撿，雞蛋做菜或賣錢", step: "chickens", box: [6.6, 1.0, -4.1, 3.2, 2.0, 2.6] },
        { label: "雞窩", line: "雞窩：母雞下的蛋在這裡，撿起來放籃子", step: "chickens", box: [5.1, 0.5, -2.2, 1.2, 1.0, 1.0] },
        { label: "工具房", line: "工具房：鏟子、澆水壺、肥料都在這裡", step: "water", box: [-7.9, 1.0, -5.3, 2.7, 2.0, 2.1] },
        { label: "賣菜小攤", line: "賣菜小攤：摘的菜果花和雞蛋擺出來賣，客人討價還價，錢進錢包", step: "sell", box: [6.3, 1.0, 3.4, 2.7, 2.0, 1.6] },
      ],
      pokes: p.pokes,
      tick(t) {
        p.tick(t);
        const live = getGardenVisual();
        const garden = live ? { plots: live.plots } : read<{ plots: Plot[] }>("home-garden", { plots: seededPlots() });
        const chickens = live ? live.chickens : read<Chickens>("home-chickens", seededChickens());
        const plots = Array.from({ length: 6 }, (_, i) => {
          const plot = garden.plots[i] ?? emptyPlot();
          return { ...plot, stage: plotStage(plot) };
        });
        const key = `${plots.map((x) => `${x.crop ?? "-"}${x.stage}`).join("|")}|${chickens.count}`;
        if (key !== lastKey) {
          lastKey = key;
          p.setPlots(plots);
          p.setChickens(chickens.count);
        }
      },
    };
  }
  return {};
}

export function extras(id: PlaceId, raw: RawPlace, ox: number, oz: number): Extra {
  const life = LIFE[id]?.(raw, ox, oz) ?? newPlaceExtras(id, raw, ox, oz);
  let rounds: RoundsView | null = null;
  // every act of every place is a script with an end, also where nobody wrote one
  const scripts: Record<string, Script> = {};
  for (const act of PLACE_ACTS[id]) {
    for (const who of ["tuan", "shu"] as const) {
      const key = `${act.step}.${who}`;
      const alone = () => !rounds?.here(who === "tuan" ? "shu" : "tuan");
      scripts[key] = life.scripts?.[key] ? lasting(`${id}/${act.step}`, life.scripts[key]) : plain(`${id}/${act.step}`, act[who], alone);
    }
  }
  return {
    ...life, scripts,
    meet(r) {
      rounds = r;
      r.place = id;
      r.onRest = life.rest;
      life.meet?.(r);
    },
  };
}
