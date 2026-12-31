import { Section } from "../../HomeUI";
import { OUTINGS } from "../../scenes";
import type { PlaceId } from "../../sceneTypes";
import { DESTINATIONS, destinationById, type Destination } from "../../travel";
import { driveVerb, energyLabel, vehicleKind, vehicleName, type OwnedVehicle } from "../../vehicles";

const MAP_PINS: { place: PlaceId | "home"; label: string; x: number; y: number; color: string }[] = [
  { place: "home", label: "家", x: 50, y: 52, color: "#b34f38" },
  { place: "garden", label: "後花園", x: 50, y: 38, color: "#61805a" },
  { place: "clinic", label: "診所", x: 30, y: 34, color: "#33707f" },
  { place: "it", label: "公司", x: 70, y: 30, color: "#5b7fa6" },
  { place: "market", label: "超市", x: 24, y: 56, color: "#94661a" },
  { place: "hospital", label: "醫院", x: 76, y: 52, color: "#b04468" },
  { place: "tcm", label: "中醫院", x: 38, y: 20, color: "#41603b" },
  { place: "babyshop", label: "母嬰店", x: 62, y: 68, color: "#d27f86" },
  { place: "clothing", label: "衣服店", x: 16, y: 38, color: "#a06225" },
  { place: "jewelry", label: "首飾店", x: 84, y: 38, color: "#8a6d3b" },
  { place: "carshop", label: "車行", x: 84, y: 68, color: "#2c4a6e" },
  { place: "estate", label: "地產商", x: 16, y: 72, color: "#6b5a92" },
  { place: "play", label: "公園", x: 34, y: 72, color: "#5c9463" },
  { place: "pool", label: "游泳池", x: 66, y: 84, color: "#3fa7c9" },
  { place: "gym", label: "健身房", x: 48, y: 86, color: "#ad4b34" },
  { place: "travel", label: "海邊", x: 88, y: 88, color: "#33707f" },
];

export interface MapPageProps {
  pendingDest: PlaceId | null;
  setPendingDest: (place: PlaceId | null) => void;
  activeVehicle: OwnedVehicle | null | undefined;
  babyBorn: boolean;
  goHome: () => void;
  goOut: (place: PlaceId) => void;
  goTravel: (dest: Destination, mode: "walk" | "bus" | "vehicle") => void;
  depart: (place: PlaceId, mode: "walk" | "bus" | "vehicle") => void;
}

function PendingTransportBox({
  pendingDest, activeVehicle, babyBorn, setPendingDest, goOut, goTravel, depart,
}: Omit<MapPageProps, "goHome" | "pendingDest"> & { pendingDest: PlaceId }) {
  const dest = destinationById(pendingDest);
  const name = dest ? `${dest.label}（${dest.place}）` : OUTINGS.find((o) => o.id === pendingDest)?.label ?? "外面";
  const ebikeBlocked = !!activeVehicle && vehicleKind(activeVehicle) === "ebike" && babyBorn;
  return (
    <div className="mt-2 rounded-2xl bg-sage-soft px-3 py-2.5">
      <p className="mb-1.5 text-sm font-semibold">
        去{name}{dest ? ` · 旅費 $${dest.fee} · ${dest.blurb}` : ""}，選交通方式：
      </p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-label={`走路去${name}`}
          onClick={() => dest ? goTravel(dest, "walk") : depart(pendingDest, "walk")}
          className="min-h-11 rounded-full bg-white px-3.5 text-sm font-semibold">走路</button>
        <button type="button" aria-label={`坐車去${name}，車費 6 元`}
          onClick={() => dest ? goTravel(dest, "bus") : depart(pendingDest, "bus")}
          className="min-h-11 rounded-full bg-white px-3.5 text-sm font-semibold">坐車 $6</button>
        {activeVehicle ? (
          <button type="button" disabled={ebikeBlocked}
            aria-label={ebikeBlocked ? "電瓶車不載寶寶" : `${driveVerb(activeVehicle)}去${name}`}
            onClick={() => dest ? goTravel(dest, "vehicle") : depart(pendingDest, "vehicle")}
            className="min-h-11 rounded-full bg-sage px-3.5 text-sm font-bold text-white disabled:opacity-50">
            {driveVerb(activeVehicle)}（{vehicleName(activeVehicle)}）
          </button>
        ) : (
          <button type="button" aria-label="先去車行買車"
            onClick={() => { setPendingDest(null); goOut("carshop"); }}
            className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">開車（先去車行買車）</button>
        )}
        <button type="button" aria-label="取消出發" onClick={() => setPendingDest(null)}
          className="min-h-11 rounded-full bg-white/70 px-3.5 text-sm">取消</button>
      </div>
      {ebikeBlocked && (
        <p className="mt-1 text-[13px] text-coral">電瓶車不載寶寶，寶寶要坐汽車或小電車的兒童座椅。</p>
      )}
      {activeVehicle && (
        <p className="mt-1 text-[13px] text-dim">
          {vehicleName(activeVehicle)} {energyLabel(activeVehicle)} {Math.round(activeVehicle.energy)}% · 清潔 {Math.round(activeVehicle.clean)}% · 停在家門口
        </p>
      )}
    </div>
  );
}

export function MapPage(props: MapPageProps) {
  return (
    <Section title="地圖 · 點地點出發">
      <div className="relative overflow-hidden rounded-3xl" style={{ background: "#e9f2df", aspectRatio: "4 / 3.1" }}>
        <svg viewBox="0 0 400 310" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path d="M0 210 Q110 180 200 205 T400 190 V310 H0Z" fill="#bfe0ea" />
          <path d="M0 226 Q110 198 200 222 T400 208" stroke="#eaf7fc" strokeWidth="5" fill="none" />
          <ellipse cx="70" cy="70" rx="58" ry="40" fill="#cfe3c2" />
          <ellipse cx="330" cy="60" rx="64" ry="42" fill="#cfe3c2" />
          <ellipse cx="200" cy="272" rx="90" ry="34" fill="#f2ddae" />
          <g stroke="#ffffff" strokeWidth="13" strokeLinecap="round">
            <path d="M200 310 V20" /><path d="M10 160 H390" />
            <path d="M60 310 L200 160 L340 20" /><path d="M340 310 L200 160 L60 20" />
          </g>
          <g stroke="#e8dcc4" strokeWidth="2.4" strokeDasharray="9 8">
            <path d="M200 310 V20" /><path d="M10 160 H390" />
          </g>
          <circle cx="200" cy="160" r="17" fill="#fdf6ec" stroke="#e3cda8" strokeWidth="3" />
        </svg>
        {MAP_PINS.map((pin) => (
          <button
            key={pin.label} type="button" aria-label={`地圖去${pin.label}`}
            onClick={() => {
              if (pin.place === "home") { props.setPendingDest(null); props.goHome(); }
              else props.setPendingDest(pin.place);
            }}
            className="absolute flex min-h-11 -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
          >
            <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold text-white shadow"
              style={{ background: pin.color }}>{pin.label.slice(0, 1)}</span>
            <span className="mt-0.5 rounded-full bg-white/90 px-1.5 text-[11px] font-semibold text-ink">{pin.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="旅遊目的地">
        {DESTINATIONS.map((dest) => (
          <button key={dest.id} type="button" aria-label={`旅遊去${dest.label}，旅費 ${dest.fee} 元`}
            onClick={() => props.setPendingDest(dest.id)}
            className="min-h-11 rounded-full bg-tile px-3.5 text-sm font-semibold">
            {dest.label} ${dest.fee}
          </button>
        ))}
      </div>
      {props.pendingDest && <PendingTransportBox {...props} pendingDest={props.pendingDest} />}
    </Section>
  );
}
