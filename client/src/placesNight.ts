import type * as THREE from "three";
import { WALLS } from "./parts/clinic/plan";
import { Night, type Box4 } from "./parts/night/night";
import type { Rect } from "./plan";
import type { PlaceId } from "./sceneTypes";

/* ------------------------------------------------------------------ */
/* Evening outside the home: every lamp, sign and lit shelf of a place */
/* throws its light on what is near it (parts/night: one small picture */
/* of the floor, no real lights). Where there are no lamps, a soft     */
/* light without one, so that nobody disappears.                       */
/* ------------------------------------------------------------------ */

interface Evening {
  /** Strength of the lamps the place shows. */
  power: number;
  /** How much light every spot gets at least: 1 is a room lamp right above it. */
  least: number;
  /** Thick walls the light does not go through, in the place's own axes. */
  walls?: Box4[];
}
const EVENING: Record<PlaceId, Evening> = {
  it: { power: 0.85, least: 1 },
  clinic: { power: 0.9, least: 1.35, walls: WALLS.filter((w) => w.kind !== "glass").map((w): Box4 => [...w.a, ...w.b]) },
  tcm: { power: 0.9, least: 1.3 },
  clothing: { power: 0.9, least: 1.2 },
  jewelry: { power: 1.0, least: 1.3 },
  estate: { power: 0.95, least: 1.25 },
  hospital: { power: 0.95, least: 1.3 },
  babyshop: { power: 0.9, least: 1.25 },
  market: { power: 0.75, least: 1.25 },
  pool: { power: 1.1, least: 0.8 },
  gym: { power: 0.85, least: 1.4 },
  travel: { power: 0.5, least: 0.6 },
  mountain: { power: 0.55, least: 0.65 },
  onsen: { power: 0.7, least: 0.8 },
  oldtown: { power: 0.75, least: 0.85 },
  city: { power: 0.85, least: 0.95 },
  farm: { power: 0.5, least: 0.65 },
  island: { power: 0.5, least: 0.6 },
  carshop: { power: 0.9, least: 1.25 },
  garden: { power: 0.55, least: 0.7 },
  upstairs: { power: 0.9, least: 1.25 },
  play: { power: 0.55, least: 0.6 },
};
const STEP = 4.4;

export function* placeLamps(id: PlaceId, group: THREE.Group, bounds: Rect): Generator<void, Night> {
  const { power, least, walls } = EVENING[id];
  const { x: ox, z: oz } = group.position;
  const [x1, z1, x2, z2] = bounds;
  const night = new Night({ bounds: [x1, z1, x2, z2], walls: walls?.map(([a, b, c, d]): Box4 => [a + ox, b + oz, c + ox, d + oz]) }, { cell: 0.26 });
  yield;
  for (const part of [...group.children]) {
    night.scan(part, { power });
    yield;
  }
  const nx = Math.round((x2 - x1) / STEP);
  const nz = Math.round((z2 - z1) / STEP);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x = x1 + ((i + 0.5) / nx) * (x2 - x1);
      const z = z1 + ((j + 0.5) / nz) * (z2 - z1);
      let have = 0;
      for (const l of night.lamps) have += l.power * Math.max(0, 1 - Math.hypot(l.at[0] - x, l.at[2] - z) / 3.4);
      if (least - have > 0.12) night.add({ at: [x, 1.9, z], color: "#ffd2a0", power: least - have, reach: 4.8, size: 0 });
    }
  }
  yield;
  night.light(group);
  // the soft round glows know world places only
  night.group.position.set(-ox, 0, -oz);
  group.add(night.group);
  return night;
}
