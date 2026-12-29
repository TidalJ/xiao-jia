import * as THREE from "three";
import type { HomeBuild, HomeItem } from "./furnish";
import { fillRooms, homeRegion, Night } from "./parts/night/night";
import { HOME, HOME_ROOMS, WALLS } from "./plan";

/* ------------------------------------------------------------------ */
/* Lamp light in the evening: warm pools round every lamp, moonlight   */
/* through the glass front, dark enough in between to look like night. */
/* The light is worked out once as a small picture of the floor plan   */
/* (parts/night); no real lights, no more shadows to draw.             */
/* ------------------------------------------------------------------ */

const PLAN = {
  home: { x1: HOME.x1, z1: HOME.z1, x2: HOME.x2, z2: HOME.z2 }, rooms: HOME_ROOMS, walls: WALLS,
} as unknown as Parameters<typeof homeRegion>[0];

/** Pieces that shine: where the light sits (height above the floor), how strong it is and how large the lamp looks. */
const SHINES: Record<string, { y: number; power: number; size: number; at?: [number, number][] }> = {
  "bed-lamp-l": { y: 0.82, power: 0.5, size: 0.3 },
  "bed-lamp-r": { y: 0.82, power: 0.5, size: 0.3 },
  "round-sofa-lamp": { y: 1.35, power: 0.85, size: 0.3 },
  "side-table-lamp": { y: 0.72, power: 0.55, size: 0.28 },
  "floor-lamp": { y: 1.32, power: 0.95, size: 0.34 },
  "guest-nightstand": { y: 0.62, power: 0.5, size: 0.26 },
  "vanity-mirror": { y: 1.5, power: 0.55, size: 0, at: [[-0.6, 0.3], [0.6, 0.3]] },
  "guest-mirror": { y: 1.5, power: 0.45, size: 0, at: [[0, 0.3]] },
  "kitchen-run": { y: 1.35, power: 0.5, size: 0, at: [[-1.2, 0.35], [0, 0.35], [1.3, 0.35]] },
  "wardrobe-tuan": { y: 1.3, power: 0.35, size: 0, at: [[0, 0.5]] },
  "wardrobe-shu": { y: 1.3, power: 0.35, size: 0, at: [[0, 0.5]] },
  desk: { y: 1.2, power: 0.45, size: 0, at: [[0, 0.1]] },
  "string-lights": { y: 1.7, power: 0.32, size: 0.1, at: [[-3, 0], [-1.5, 0], [0, 0], [1.5, 0], [3, 0]] },
};
/** The lamp's own glowing material, when it has one: then it goes on and off with it. */
function glowOf(it: HomeItem): THREE.MeshStandardMaterial | undefined {
  let found: THREE.MeshStandardMaterial | undefined;
  it.piece.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (found || !m?.isMeshStandardMaterial || !/lamp|glow|light|bulb|shade/i.test(m.name) || /\|glow$/.test(m.name)) return;
    if (m.emissive.r > 0.4) found = m;
  });
  return found;
}

export class HomeLamps {
  readonly night = new Night(homeRegion(PLAN), { cell: 0.3 });

  constructor(home: HomeBuild) {
    for (const [id, s] of Object.entries(SHINES)) {
      const it = home.items[id];
      if (!it) continue;
      const follow = glowOf(it);
      const c = Math.cos(it.ry);
      const n = Math.sin(it.ry);
      const mid = it.bounds.isEmpty() ? [0, 0] as const : [(it.bounds.min.x + it.bounds.max.x) / 2, (it.bounds.min.z + it.bounds.max.z) / 2] as const;
      for (const [x, z] of s.at ?? [mid]) {
        this.night.add({
          at: [it.x + x * c + z * n, s.y, it.z + z * c - x * n], power: s.power * 1.2, size: s.size, group: it.room, id, follow, color: "#ffc98a",
        });
      }
    }
    // a soft light without a lamp, so that nobody disappears in the middle of a large room
    fillRooms(this.night, PLAN, { level: 0.056 });
  }
  /** No fading: every lamp is as bright as it should be by now. */
  settle(): void {
    for (const l of this.night.lamps) l.on = l.goal * Math.min(1, l.spec.follow?.emissiveIntensity ?? 1);
  }
  /** Bedroom light goes down while they sleep. */
  dim(room: string, on: number): void {
    this.night.set(room, on);
  }
  private glowWas = new Map<THREE.MeshStandardMaterial, number>();
  /** Lights out: every lamp in the home off, glowing shades and bulbs
      included (moonlight still comes in); restored when they wake. */
  lightsOut(on: number): void {
    for (const l of this.night.lamps) {
      l.goal = on;
      const follow = l.spec.follow;
      if (!follow) continue;
      if (on < 0.5) {
        if (!this.glowWas.has(follow)) this.glowWas.set(follow, follow.emissiveIntensity);
        follow.emissiveIntensity = 0.015;
      } else if (this.glowWas.has(follow)) {
        follow.emissiveIntensity = this.glowWas.get(follow)!;
        this.glowWas.delete(follow);
      }
    }
  }
}
