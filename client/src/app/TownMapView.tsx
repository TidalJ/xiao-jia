/* ------------------------------------------------------------------ */
/* Interactive 2D Illustrated Big Town Map rendered from the real      */
/* world coordinates in town/plan.ts: streets, crossings, beach,       */
/* back garden, and all 16 town buildings + live location highlight.   */
/* ------------------------------------------------------------------ */

import type { PlaceId } from "../sceneTypes";
import { ALLEY, CROSSINGS, PLACE_ORIGIN, STREETS, TOWN_BOUNDS, type TownId } from "../town/plan";

interface TownPin {
  id: TownId;
  label: string;
  color: string;
}

const TOWN_PINS: readonly TownPin[] = [
  { id: "home", label: "小家", color: "#5e8f68" },
  { id: "garden", label: "後花園", color: "#689f5c" },
  { id: "travel", label: "海邊", color: "#4f96b8" },
  { id: "play", label: "公園", color: "#76a85e" },
  { id: "market", label: "超市", color: "#d98c46" },
  { id: "pool", label: "泳池", color: "#4da3c4" },
  { id: "carshop", label: "車行", color: "#6d7f96" },
  { id: "tcm", label: "中醫館", color: "#8c7258" },
  { id: "it", label: "公司", color: "#5f789c" },
  { id: "clinic", label: "診所", color: "#c96c7e" },
  { id: "gym", label: "健身房", color: "#c97458" },
  { id: "babyshop", label: "母嬰店", color: "#d98ca3" },
  { id: "estate", label: "地產", color: "#8a7866" },
  { id: "clothing", label: "服裝店", color: "#d4859d" },
  { id: "jewelry", label: "珠寶店", color: "#c79a4a" },
  { id: "hospital", label: "醫院", color: "#c45b68" },
];

const [MIN_X, MIN_Z, MAX_X, MAX_Z] = TOWN_BOUNDS;
const PAD = 6;
const W = MAX_X - MIN_X + PAD * 2;
const H = MAX_Z - MIN_Z + PAD * 2;
const sx = (x: number) => x - MIN_X + PAD;
const sy = (z: number) => z - MIN_Z + PAD;

interface Props {
  active: PlaceId | null;
  onGo: (id: PlaceId) => void;
  onHome: () => void;
}

export function TownMapView({ active, onGo, onHome }: Props) {
  return (
    <div className="mb-3 overflow-hidden rounded-2xl border border-[#e6dfd1] bg-[#dce8cf] p-2">
      <div className="mb-1 flex items-center justify-between px-1 text-[12px] font-semibold text-dim">
        <span>小鎮全景大地圖（點建築直接走過去）</span>
        <span>{active ? "外出中" : "在家裡"}</span>
      </div>
      <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full rounded-xl">
          <rect x={0} y={0} width={W} height={H} fill="#d7e6c8" />
          {/* West beach & coastline */}
          <rect x={0} y={0} width={sx(-46)} height={sy(16.5)} fill="#f2dfc0" />
          <rect x={0} y={0} width={sx(-58)} height={sy(16.5)} fill="#9ed2e6" />
          {/* Streets & alley */}
          {STREETS.map((s) =>
            s.axis === "x" ? (
              <g key={s.id}>
                <rect x={sx(s.from)} y={sy(s.a)} width={s.to - s.from} height={s.d - s.a} fill="#ebe4d5" />
                <rect x={sx(s.from)} y={sy(s.b)} width={s.to - s.from} height={s.c - s.b} fill="#9ca4ab" />
              </g>
            ) : (
              <g key={s.id}>
                <rect x={sx(s.a)} y={sy(s.from)} width={s.d - s.a} height={s.to - s.from} fill="#ebe4d5" />
                <rect x={sx(s.b)} y={sy(s.from)} width={s.c - s.b} height={s.to - s.from} fill="#9ca4ab" />
              </g>
            ),
          )}
          <rect
            x={sx(ALLEY[0])}
            y={sy(ALLEY[1])}
            width={ALLEY[2] - ALLEY[0]}
            height={ALLEY[3] - ALLEY[1]}
            fill="#ebe4d5"
          />
          {CROSSINGS.map((c, i) => (
            <rect key={i} x={sx(c[0])} y={sy(c[1])} width={c[2] - c[0]} height={c[3] - c[1]} fill="#f7f4ec" opacity={0.85} />
          ))}
        </svg>
        {TOWN_PINS.map((pin) => {
          const [ox, oz] = pin.id === "home" ? [0, 0] : PLACE_ORIGIN[pin.id];
          const isHere = pin.id === "home" ? !active : active === pin.id;
          return (
            <button
              key={pin.id}
              type="button"
              aria-label={`地圖去${pin.label}`}
              onClick={() => (pin.id === "home" ? onHome() : onGo(pin.id))}
              style={{
                left: `${(sx(ox) / W) * 100}%`,
                top: `${(sy(oz) / H) * 100}%`,
                backgroundColor: isHere ? pin.color : "#fffdf8",
                color: isHere ? "#ffffff" : "#2f2a24",
                borderColor: pin.color,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-2 px-1.5 py-0.5 text-[10px] font-bold shadow-sm transition active:scale-95"
            >
              {pin.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
