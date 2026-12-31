import { Section } from "../../HomeUI";
import {
  VEHICLE_MODELS, energyLabel, vehicleModel, type Garage, type OwnedVehicle,
} from "../../vehicles";
import { moneyText } from "../../wallet";

export interface CarshopPageProps {
  money: number;
  carColors: Record<string, string>;
  setCarColors: (fn: (all: Record<string, string>) => Record<string, string>) => void;
  garage: Garage;
  activeVehicle: OwnedVehicle | null | undefined;
  buyVehicle: (modelId: string) => void;
  selectVehicle: (uid: string, name: string) => void;
  serviceVehicleFor: (uid: string, mode: "energy" | "wash") => void;
}

function OwnedGarageList({
  garage, activeVehicle, selectVehicle, serviceVehicleFor,
}: Pick<CarshopPageProps, "garage" | "activeVehicle" | "selectVehicle" | "serviceVehicleFor">) {
  if (!garage.owned.length) return null;
  return (
    <>
      <h3 className="mb-1.5 mt-3 text-sm font-bold">我們的車（停在家門口）</h3>
      <div className="grid gap-2">
        {garage.owned.map((v) => {
          const model = vehicleModel(v.modelId)!;
          const active = activeVehicle?.uid === v.uid;
          const isCar = model.kind === "car";
          return (
            <div key={v.uid} className="rounded-2xl bg-tile px-3 py-2.5">
              <span className="block text-sm font-semibold">
                <span
                  aria-hidden="true"
                  className="mr-1.5 inline-block h-3.5 w-3.5 rounded-full align-middle"
                  style={{ background: v.color }}
                />
                {model.name} · 車牌 {v.plate}{active ? " · 現在開這輛" : ""}
              </span>
              <span className="block text-[13px] text-dim">
                {energyLabel(v)} {Math.round(v.energy)}% · 清潔 {Math.round(v.clean)}%
                {v.energy < 25 ? ` · ${energyLabel(v)}低，快${isCar ? "加油" : "充電"}` : ""}
                {v.clean < 45 ? " · 有點髒，該洗車啦" : ""}
              </span>
              <span className="mt-1.5 flex gap-1.5">
                {!active && (
                  <button
                    type="button"
                    aria-label={`改開${model.name}`}
                    onClick={() => selectVehicle(v.uid, model.name)}
                    className="min-h-11 flex-1 rounded-full bg-sage-soft px-2 text-sm font-semibold text-sage-deep"
                  >
                    開這輛
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`${isCar ? "加油" : "充電"}${model.name}`}
                  onClick={() => serviceVehicleFor(v.uid, "energy")}
                  className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold"
                >
                  {isCar ? "加油 $38" : "充電 $22"}
                </button>
                <button
                  type="button"
                  aria-label={`洗車${model.name}`}
                  onClick={() => serviceVehicleFor(v.uid, "wash")}
                  className="min-h-11 flex-1 rounded-full bg-white px-2 text-sm font-semibold"
                >
                  洗車 $18
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function CarshopPage({
  money, carColors, setCarColors, garage, activeVehicle, buyVehicle, selectVehicle, serviceVehicleFor,
}: CarshopPageProps) {
  return (
    <Section title="車行 · 看車買車">
      <p className="mb-2 text-sm text-dim">
        選顏色買車，結帳扣錢包，車停在家門口車位；出門地圖選開車、開小電車或騎電瓶車。
        寶寶坐汽車和小電車的兒童座椅，電瓶車不載寶寶。錢包 {moneyText(money)}
      </p>
      <div className="grid gap-2">
        {VEHICLE_MODELS.map((model) => {
          const color = carColors[model.id] ?? model.colors[0]!;
          const owned = garage.owned.filter((v) => v.modelId === model.id);
          return (
            <div key={model.id} className="rounded-2xl bg-tile px-3 py-2.5">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-12 w-20 shrink-0 items-end justify-center rounded-xl"
                  style={{ background: color }}
                >
                  <span className="mb-1 flex gap-4">
                    <span className="h-3.5 w-3.5 rounded-full bg-[#26262c]" />
                    <span className="h-3.5 w-3.5 rounded-full bg-[#26262c]" />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {model.name} · {moneyText(model.price)}
                    {owned.length > 0 && (
                      <span className="ml-1.5 rounded-full bg-sage-soft px-2 py-0.5 text-[12px] font-bold text-sage-deep">
                        已有 {owned.length} 輛
                      </span>
                    )}
                  </span>
                  <span className="block text-[13px] text-dim">{model.blurb} · {model.seats} 座</span>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`${model.name}顏色`}>
                {model.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`${model.name}選這個顏色`}
                    aria-pressed={color === c}
                    onClick={() => setCarColors((all) => ({ ...all, [model.id]: c }))}
                    className={`h-11 w-11 rounded-full border-2 ${color === c ? "border-sage-deep" : "border-white"}`}
                    style={{ background: c }}
                  />
                ))}
                <button
                  type="button"
                  aria-label={`買${model.name}，${model.price} 元`}
                  onClick={() => buyVehicle(model.id)}
                  className="min-h-11 flex-1 rounded-full bg-sage px-3 text-sm font-bold text-white"
                >
                  買{model.name} {moneyText(model.price)}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <OwnedGarageList
        garage={garage}
        activeVehicle={activeVehicle}
        selectVehicle={selectVehicle}
        serviceVehicleFor={serviceVehicleFor}
      />
    </Section>
  );
}
