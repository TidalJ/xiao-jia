import type * as THREE from "three";
import type { BeachPlace } from "./parts/beach/place";
import type { Piece } from "./parts/shared/kit";
import { beachActs } from "./placesBeachActs";
import { thing, type Tap } from "./placesKit";
import type { Extra, RawPlace } from "./placesTypes";

/* The beach. */

const BEACH: Tap[] = [
  thing("travel", "花環拱門", "main", 0.54, 1.2, -0.8, 2.4, 2.4, 0.4),
  thing("travel", "沙灘浴巾", "rest", -4.1, 0.15, 2.35, 2.5, 0.3, 2.3), thing("travel", "遮陽傘", "sunbathe", -2.97, 1.9, 1.45, 2.8, 1, 2.8),
  thing("travel", "營火", "campfire", -4.69, 0.35, 7.04, 1.5, 0.7, 1.5), thing("travel", "椰子小攤", "stall", 5.9, 1.3, 3.7, 2, 2.6, 2.7),
  thing("travel", "沙堡", "sandcastle", -6.79, 0.45, 3.77, 1.3, 0.9, 1.3), thing("travel", "燈塔", "lighthouse", 5.66, 2.4, -6.54, 2.6, 4.8, 2.6),
  { ...thing("travel", "帆船", null, -0.53, 1.15, -6.98, 2, 2.6, 2), line: "帆船慢慢漂過去" }, thing("travel", "大海", "sea", 0, -0.2, -6.4, 18, 0.3, 7),
];

export function beachLife(raw: RawPlace, ox: number, oz: number): Extra {
  const p = raw as BeachPlace;
  const acts = beachActs(p, ox, oz);
  const fire = p.group.getObjectByName("campfire") as Piece | undefined;
  const flame = fire?.getObjectByName("mv-flame") as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  let last = 0;
  return {
    taps: BEACH,
    scripts: acts.scripts,
    meet: acts.meet,
    cast: acts.cast,
    begin: acts.begin,
    floorAt: (x, z) => p.heightAt(x - ox, z - oz),
    tick(t) {
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      acts.tick(t, dt);
      p.flash(acts.flash());
      // at night it burns anyway; by day only while somebody sits there
      const k = acts.fire();
      if (k > 0.02 && flame && flame.material.uniforms.k!.value < k) fire!.userData.animate?.(k, t);
    },
  };
}
