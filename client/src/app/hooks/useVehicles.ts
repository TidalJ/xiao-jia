/* ------------------------------------------------------------------ */
/* Garage & Vehicle Domain Hook: purchase & service vehicles.         */
/* ------------------------------------------------------------------ */

import type { Dispatch, SetStateAction } from "react";
import { pickLine } from "../homeConstants";
import { PLACE_ACTS } from "../../placeActs";
import type { PlaceId } from "../../sceneTypes";
import { driveVerb, newPlate, vehicleModel, type Garage, type OwnedVehicle } from "../../vehicles";

export interface VehicleHookInput {
  activeVehicle: OwnedVehicle | null;
  carColors: Record<string, string>;
  setGarage: Dispatch<SetStateAction<Garage>>;
  spend: (amount: number, label: string, place?: string, who?: string) => boolean;
  doThere: (place: PlaceId, step: number, keepTry?: boolean) => void;
  say: (text: string) => void;
}

export function useVehicles(ctx: VehicleHookInput) {
  const buyVehicle = (modelId: string) => {
    const model = vehicleModel(modelId);
    if (!model) return;
    if (!ctx.spend(model.price, `買${model.name}`, "車行", "小團小鼠")) return;
    const vehicle: OwnedVehicle = {
      uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      modelId,
      color: ctx.carColors[modelId] ?? model.colors[0]!,
      plate: newPlate(),
      energy: 100,
      clean: 100,
      boughtAt: Date.now(),
    };
    ctx.setGarage((g) => ({ owned: [...g.owned, vehicle], activeUid: vehicle.uid }));
    const step = PLACE_ACTS.carshop.findIndex((a) => a.step === "pay");
    if (step >= 0) ctx.doThere("carshop", step, true);
    ctx.say(pickLine("buy-vehicle", [
      `${model.name}買好啦！車牌 ${vehicle.plate}，停在家門口車位，出門地圖選${driveVerb(vehicle)}就能開`,
      `簽約完成，${model.name}是小團小鼠的啦，車牌 ${vehicle.plate}，已經停在家門口`,
      `${model.name}到手！以後出門不用走路啦，記得加油充電和洗車哦`,
    ]));
  };

  const serviceVehicle = (kind: "energy" | "wash") => {
    const v = ctx.activeVehicle;
    if (!v) { ctx.say("還沒有車，先在車行挑一輛買回家"); return; }
    const model = vehicleModel(v.modelId)!;
    const price = kind === "wash" ? 18 : model.kind === "car" ? 38 : 22;
    const label = kind === "wash"
      ? `洗車：${model.name}`
      : model.kind === "car" ? `加油：${model.name}` : `充電：${model.name}`;
    if (!ctx.spend(price, label, "車行", "小團小鼠")) return;
    ctx.setGarage((g) => ({
      ...g,
      owned: g.owned.map((x) => (x.uid === v.uid
        ? { ...x, ...(kind === "wash" ? { clean: 100 } : { energy: 100 }) } : x)),
    }));
    const step = PLACE_ACTS.carshop.findIndex((a) => a.step === "service");
    if (step >= 0) ctx.doThere("carshop", step, true);
    ctx.say(kind === "wash"
      ? pickLine("wash-car", ["洗得亮晶晶，泡沫沖掉像新車一樣", "洗車完成，車身閃閃發亮", "乾乾淨淨，libie 都想坐上去"])
      : model.kind === "car"
        ? pickLine("fuel-car", ["油加滿啦，跑長途也不怕", "加滿油，油表滿格出發", "油箱滿滿，安心開"])
        : pickLine("charge-car", ["電充滿啦，續航滿格", "充電完成，拔下充電槍出發", "電量 100%，安安靜靜地開"]));
  };

  return { buyVehicle, serviceVehicle };
}
