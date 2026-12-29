import * as THREE from "three";
import { buildClinicPlace, clinicLife } from "./placesClinic";
import { PLACE_ACTS } from "./placeActs";
import type { buildPlace as buildBeach } from "./parts/beach/place";
import type { LimbTargets } from "./parts/characters/types";
import type { buildPlace as buildGym } from "./parts/gym/place";
import type { buildPlace as buildMarket } from "./parts/market/place";
import type { buildPlace as buildOffice } from "./parts/office/place";
import type { buildPlace as buildPark } from "./parts/park/place";
import type { buildPlace as buildPool } from "./parts/pool/place";
import type { buildClothingShop, buildJewelryShop } from "./parts/shops/place";
import type { buildEstate } from "./parts/estate/place";
import { getSelectedListing } from "./estate";
import type { buildHospital } from "./parts/hospital/place";
import { getPregnancyVisual } from "./pregnancy";
import type { buildPlace as buildTcm } from "./parts/tcm/place";
import { visitors, type Drive, type Extra, type RawPlace, type SpotLive } from "./placesTypes";
import type { PlaceId, Who } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* What single places can do: machines that start, doors that open,    */
/* things that answer to a tap, a round through the supermarket.        */
/* ------------------------------------------------------------------ */

/** Doors, drawers and wheels nobody uses here stand still, so they can be joined with the rest. */
export function freeze(p: THREE.Object3D): void {
  p.traverse((o) => { if (o.name.startsWith("mv-")) o.name = `at-rest-${o.name.slice(3)}`; });
}

export const WHO: readonly Who[] = ["tuan", "shu"];
const newDrive = (): Drive => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, action: null, look: null });
export const nodes = (root: THREE.Object3D, name: string): THREE.Object3D[] => { const out: THREE.Object3D[] = []; root.traverse((o) => { if (o.name === name) out.push(o); }); return out; };
export const nearest = (list: THREE.Object3D[], x: number, z: number): THREE.Object3D | undefined =>
  list.reduce<THREE.Object3D | undefined>((a, b) => (!a || Math.hypot(b.position.x - x, b.position.z - z) < Math.hypot(a.position.x - x, a.position.z - z) ? b : a), undefined);
export const grips = (bike: THREE.Object3D): LimbTargets => ({
  handL: bike.getObjectByName("pt-hand-l"), handR: bike.getObjectByName("pt-hand-r"), footL: bike.getObjectByName("pt-foot-l"), footR: bike.getObjectByName("pt-foot-r"),
});
/** A saddle point of a bike in the place's axes: x, y, z. */
const saddle = (bike: THREE.Object3D): [number, number, number] | null => {
  const s = (bike.userData as { seat?: [number, number, number] }).seat;
  if (!s) return null;
  const c = Math.cos(bike.rotation.y);
  const n = Math.sin(bike.rotation.y);
  return [bike.position.x + s[0] * c + s[2] * n, bike.position.y + s[1], bike.position.z - s[0] * n + s[2] * c];
};

type Tap = NonNullable<Extra["taps"]>[number];
/** The parts of the beach and the park name no pieces to tap: these are read off their floor plans. */
const thing = (id: "travel" | "play", label: string, step: string | null, ...box: Tap["box"]): Tap =>
  ({ label, line: PLACE_ACTS[id].find((a) => a.step === step)?.toast ?? label, step: step ?? undefined, box });
const BEACH: Tap[] = [
  thing("travel", "花環拱門", "main", 0.54, 1.2, -0.8, 2.4, 2.4, 0.4),
  thing("travel", "沙灘浴巾", "rest", -4.1, 0.15, 2.35, 2.5, 0.3, 2.3), thing("travel", "遮陽傘", "sunbathe", -2.97, 1.9, 1.45, 2.8, 1, 2.8),
  thing("travel", "營火", "campfire", -4.69, 0.35, 7.04, 1.5, 0.7, 1.5), thing("travel", "椰子小攤", "stall", 5.9, 1.3, 3.7, 2, 2.6, 2.7),
  thing("travel", "沙堡", "sandcastle", -6.79, 0.45, 3.77, 1.3, 0.9, 1.3), thing("travel", "燈塔", "lighthouse", 5.66, 2.4, -6.54, 2.6, 4.8, 2.6),
  { ...thing("travel", "帆船", null, -0.53, 1.15, -6.98, 2, 2.6, 2), line: "帆船慢慢漂過去" }, thing("travel", "大海", "sea", 0, -0.2, -6.4, 18, 0.3, 7),
];
const PARK: Tap[] = [
  thing("play", "公園大銀幕", "main", -3.5, 2.3, -7.6, 6, 4, 0.6), thing("play", "電影沙發", "main", -3.5, 0.5, -4.2, 1.7, 1, 0.9),
  thing("play", "爆米花小攤", "snack", 2.6, 1.05, -5.75, 1.6, 2.1, 0.9), thing("play", "鞦韆", "swing", 5.7, 1.3, -1.15, 3.4, 2.6, 1.2),
  thing("play", "溜滑梯", "slide", -5.75, 1.5, 2.75, 3.4, 3, 1.5), thing("play", "翹翹板", "seesaw", 4.93, 0.5, 4.2, 3, 1, 0.8),
  thing("play", "樹下長椅", "bench", 6.7, 0.5, -5, 1.6, 1, 0.8),
];

export function extras(id: PlaceId, raw: RawPlace, ox: number, oz: number): Extra {
  if (id === "it") {
    const p = raw as ReturnType<typeof buildOffice>;
    // machines and doors open for the step the two are doing, or when tapped
    const uses: Record<string, string> = {
      "茶水間咖啡機": "coffee", "茶包盒": "coffee", "公司零食櫃": "snacks", "公司冰箱": "snacks", "飲水機": "water", "茶水間微波爐": "water",
      "午休餐桌": "lunch", "會議室開會": "meeting", "小團工位": "main",
    };
    const still = ["會議室門", "公司大門"];
    const taps: Extra["taps"] = [];
    for (const q of p.interactives) {
      if (q.label === "會議室門") q.apply(1, 0); // stays open
      if (still.includes(q.label)) { freeze(q.piece); continue; }
      const b = new THREE.Box3().setFromObject(q.piece);
      const c = b.getCenter(new THREE.Vector3());
      const e = b.getSize(new THREE.Vector3());
      taps.push({ label: q.label, line: q.toast(true), step: uses[q.label], box: [c.x, c.y, c.z, e.x, e.y, e.z] });
    }
    // the lunch table and the two desks move by themselves
    const used = p.interactives.filter((q) => !still.includes(q.label) && !["lunch", "meeting", "main"].includes(uses[q.label] ?? ""))
      .map((q) => ({ q, step: uses[q.label], k: 0, on: false }));
    let step: string | null = null;
    let last = 0;
    return {
      taps,
      tap(label) {
        const u = used.find((v) => v.q.label === label);
        if (!u) return p.interactives.find((q) => q.label === label)?.toast(true) ?? "";
        u.on = !u.on;
        return u.q.toast(u.on);
      },
      begin(next) { step = next; for (const u of used) u.on = false; },
      tick(t) {
        const dt = Math.min(0.1, Math.max(0, t - last));
        last = t;
        for (const u of used) {
          const goal = u.on || (step && u.step === step) ? 1 : 0;
          if (u.k === goal && !goal) continue;
          u.k += Math.max(-dt * 1.5, Math.min(dt * 1.5, goal - u.k));
          u.q.apply(u.k, t);
        }
      },
      pokes: used.flatMap(({ q }, i) => [1, 0].map((k) => () => q.apply(k, 40 + i * 1.7 + k))),
    };
  }
  if (id === "clinic") return clinicLife(raw as ReturnType<typeof buildClinicPlace>, ox, oz);
  if (id === "tcm") return (raw as ReturnType<typeof buildTcm>).life;
  if (id === "market") {
    const p = raw as ReturnType<typeof buildMarket>;
    const out = { tuan: newDrive(), shu: newDrive() };
    const eyes = { tuan: new THREE.Vector3(), shu: new THREE.Vector3() };
    const steps = p.steps.map((s) => s.label);
    const stepOf: Record<string, string> = { "蔬菜水果區": "蔬菜水果", "肉類海鮮區": "肉零食", "零食飲料麵包區": "肉零食", "收銀付錢": "收銀付錢", "購物推車": "推車入場" };
    let on = false;
    return {
      taps: p.hits.map((q) => ({ label: q.label, line: q.text, step: stepOf[q.label], box: [...q.at, ...q.size] })),
      begin(step, now) {
        const i = step === "main" || step === "entry" ? 0 : steps.indexOf(step ?? "");
        on = i >= 0;
        if (on) p.setStep(i, now);
      },
      drive(who) {
        if (!on || !p.busy) return null;
        const w = p.walkers[who];
        const d = out[who];
        d.x = w.x + ox;
        d.z = w.z + oz;
        d.heading = w.heading;
        d.speed = w.speed;
        d.action = w.action === "push" ? "push" : w.action === "take" ? "press" : null;
        d.look = w.look ? eyes[who].set(w.look[0] + ox, w.look[1], w.look[2] + oz) : null;
        return d;
      },
    };
  }
  if (id === "pool") {
    const p = raw as ReturnType<typeof buildPool>;
    const out = { tuan: newDrive(), shu: newDrive() };
    const lane = WHO.map(() => new THREE.Object3D());
    raw.group.add(...lane);
    let step: string | null = null;
    const live: Record<string, SpotLive> = {};
    WHO.forEach((w, i) => { live[`swim.${w}`] = { follow: lane[i], stroke: i ? "breast" : "free" }; });
    for (const w of WHO) {
      p.spots[`wade-${w}`]!.at[1] = p.spots[`swim-${w}`]!.at[1]; // "swim" is measured from the water surface
      live[`wade.${w}`] = { stroke: "tread", way: p.ways[`wade-${w}`]?.map(([x, y, z]) => [x + ox, y, z + oz]) };
    }
    const stepOf: Record<string, string> = { "游泳池": "swim", "躺椅遮陽傘": "rest" };
    return {
      live,
      peopleTaps: [
        ...p.swimmers.map((f, i) => ({
          id: `npc-pool-${i}`,
          at: () => [f.root.position.x, f.root.position.y, f.root.position.z] as [number, number, number],
        })),
        { id: "npc-pool-4", at: () => [p.guard.root.position.x, p.guard.root.position.y + 0.4, p.guard.root.position.z] as [number, number, number] },
      ],
      taps: p.targets.filter((q) => q.label !== "救生員").flatMap((q) => q.boxes.map((box) => ({ label: q.label, line: q.toast, step: stepOf[q.label], box }))),
      floorAt: (x, z) => p.groundAt(x - ox, z - oz),
      begin(next) {
        step = next;
        WHO.forEach((w, i) => {
          const s = p.spots[next === "main" ? `pool-${w}` : `wade-${w}`]!;
          p.wet(i as 0 | 1, next === "main" ? "sit" : next === "wade" ? "stand" : null, s.at[0], s.at[2], s.facing);
        });
      },
      tick(t) {
        WHO.forEach((w, i) => {
          const q = p.swimPair(i as 0 | 1, t, i ? "breast" : "free");
          lane[i]!.position.set(q.x, q.y, q.z);
          lane[i]!.rotation.y = q.yaw;
          if (step === "swim") p.wet(i as 0 | 1, i ? "breast" : "free", q.x, q.z, q.yaw);
          const d = out[w];
          d.x = q.x + ox; d.y = q.y; d.z = q.z + oz; d.heading = q.yaw;
        });
      },
    };
  }
  if (id === "gym") {
    const p = raw as ReturnType<typeof buildGym>;
    const bikes = nodes(raw.group, "spin-bike");
    const live: Record<string, SpotLive> = {};
    WHO.forEach((w) => {
      const s = p.spots[`動感單車-${w === "tuan" ? "小團" : "小鼠"}`]!;
      const b = nearest(bikes, s.at[0], s.at[2]);
      if (!b) return;
      live[`動感單車.${w}`] = { targets: grips(b) };
      const seat = saddle(b);
      if (seat) s.at = seat;
    });
    for (const q of p.people) if (q.does === "spin") { const b = nearest(bikes, q.at.at[0], q.at.at[2]); const seat = b && saddle(b); if (seat) q.at = { ...q.at, at: seat }; }
    const step = (s: string | null) => p.setStep((s === "main" ? "啞鈴" : ["跑步機", "瑜伽", "啞鈴", "動感單車"].includes(s ?? "") ? s : null) as Parameters<typeof p.setStep>[0]);
    const stepOf: Record<string, string> = { "啞鈴區": "啞鈴", "瑜伽區": "瑜伽" };
    return {
      live, begin: step,
      taps: p.zones.map(({ label, toast, box: [x, z, w, d, h] }) => ({ label, line: toast, step: stepOf[label] ?? label, box: [x, h / 2, z, w, h, d] })),
    };
  }
  if (id === "travel") {
    const p = raw as ReturnType<typeof buildBeach>;
    let flashAt = 6;
    let photo = false;
    return {
      taps: BEACH,
      floorAt: (x, z) => p.heightAt(x - ox, z - oz),
      begin(step) { photo = step === "main"; },
      // the photographer takes a picture every few seconds
      tick(t) { if (t > flashAt) flashAt = t + (photo ? 5 : 14); const left = flashAt - t; p.flash(photo && left < 0.18 ? left / 0.18 : 0); },
    };
  }
  if (id === "play") {
    const p = raw as ReturnType<typeof buildPark>;
    const live: Record<string, SpotLive> = {};
    for (const ride of ["swing", "seesaw", "slide"]) for (const w of WHO) live[`${ride}.${w}`] = { follow: p.mounts[`${ride}-${w}`] };
    return { live, taps: PARK, begin(step) { for (const ride of ["swing", "seesaw", "slide"]) p.setActive(ride, step === ride); } };
  }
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
