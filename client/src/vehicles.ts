/* 車輛: cars, a small EV and e-bikes from the 車行. Bought with the
   wallet, parked at the front door, driven (or ridden) to outings from
   the map. Fuel/charge is used per trip; refuel, charge and wash at
   the 車行. Babies ride in a child seat in cars and the small EV —
   never on an e-bike. */

export type VehicleKind = "car" | "ev" | "ebike";
export interface VehicleModel {
  id: string;
  name: string;
  kind: VehicleKind;
  /** Body shape for the 3D builder. */
  shape: "sedan" | "suv" | "hatch" | "mini" | "scooter" | "bike";
  price: number;
  colors: string[];
  blurb: string;
  seats: number;
}

export const VEHICLE_MODELS: VehicleModel[] = [
  {
    id: "sedan", name: "舒適轎車", kind: "car", shape: "sedan", price: 6800, seats: 5,
    colors: ["#f2ede2", "#2c4a6e", "#8a2432", "#3a3f44", "#7fb3b0"],
    blurb: "流線車身，後備箱大，買菜旅遊都方便",
  },
  {
    id: "suv", name: "家庭 SUV", kind: "car", shape: "suv", price: 9200, seats: 5,
    colors: ["#e8e2d2", "#41603b", "#5a4632", "#2e2c34", "#b9c9d6"],
    blurb: "高底盤大空間，寶寶座椅和行李都裝得下",
  },
  {
    id: "hatch", name: "靈活掀背車", kind: "car", shape: "hatch", price: 5400, seats: 5,
    colors: ["#e88ca0", "#f2c14e", "#a9cbd9", "#f2ede2", "#c8694a"],
    blurb: "小巧好停，市區穿梭靈活",
  },
  {
    id: "mini-ev", name: "小電車", kind: "ev", shape: "mini", price: 4600, seats: 4,
    colors: ["#f6c9d4", "#bfe3d8", "#fdeec9", "#d6e6f5", "#f2ede2"],
    blurb: "圓潤可愛，充電便宜，寶寶座椅也能裝",
  },
  {
    id: "scooter", name: "電瓶車", kind: "ebike", shape: "scooter", price: 1600, seats: 2,
    colors: ["#e58aa5", "#7fb3b0", "#f2c14e", "#f2ede2", "#5b7fa6"],
    blurb: "兩個人騎剛好，買菜有車筐（不載寶寶）",
  },
  {
    id: "ebike", name: "電動單車", kind: "ebike", shape: "bike", price: 980, seats: 2,
    colors: ["#9db59a", "#c98a6a", "#a9cbd9", "#e8e2d2"],
    blurb: "輕便省電，後座能坐一個人（不載寶寶）",
  },
];

export const vehicleModel = (id: string): VehicleModel | undefined =>
  VEHICLE_MODELS.find((m) => m.id === id);

export interface OwnedVehicle {
  /** Unique per purchase. */
  uid: string;
  modelId: string;
  color: string;
  plate: string;
  /** 0..100 fuel or charge. */
  energy: number;
  /** 0..100 cleanliness. */
  clean: number;
  boughtAt: number;
}

export interface Garage {
  owned: OwnedVehicle[];
  activeUid: string;
}

export const vehicleName = (v: OwnedVehicle): string =>
  vehicleModel(v.modelId)?.name ?? "車";
export const vehicleKind = (v: OwnedVehicle): VehicleKind =>
  vehicleModel(v.modelId)?.kind ?? "car";
/** 開車 / 開小電車 / 騎電瓶車 */
export const driveVerb = (v: OwnedVehicle): string => {
  const kind = vehicleKind(v);
  return kind === "car" ? "開車" : kind === "ev" ? "開小電車" : "騎電瓶車";
};
export const energyLabel = (v: OwnedVehicle): string =>
  vehicleKind(v) === "car" ? "油量" : "電量";
/** Energy one trip uses, by vehicle kind. */
export const tripEnergy = (v: OwnedVehicle): number =>
  vehicleKind(v) === "car" ? 9 : vehicleKind(v) === "ev" ? 7 : 5;

let plateSeq = 0;
export const newPlate = (): string => {
  plateSeq += 1;
  const letters = "ABCDEFGHJKLMNPRSTUVWXYZ";
  const a = letters[Math.floor(Math.random() * letters.length)];
  const b = letters[Math.floor(Math.random() * letters.length)];
  return `${a}${b}${100 + Math.floor(Math.random() * 900)}`;
};
