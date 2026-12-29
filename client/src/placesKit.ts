import * as THREE from "three";
import type { LimbTargets } from "./parts/characters/types";
import { PLACE_ACTS } from "./placeActs";
import type { Drive, Extra } from "./placesTypes";
import type { Who } from "./sceneTypes";

/* Small helpers that several places use. */

/** Doors, drawers and wheels nobody uses here stand still, so they can be joined with the rest. */
export function freeze(p: THREE.Object3D): void {
  p.traverse((o) => { if (o.name.startsWith("mv-")) o.name = `at-rest-${o.name.slice(3)}`; });
}

export const WHO: readonly Who[] = ["tuan", "shu"];
export const newDrive = (): Drive => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, action: null, look: null });
export const nodes = (root: THREE.Object3D, name: string): THREE.Object3D[] => { const out: THREE.Object3D[] = []; root.traverse((o) => { if (o.name === name) out.push(o); }); return out; };
export const nearest = (list: THREE.Object3D[], x: number, z: number): THREE.Object3D | undefined =>
  list.reduce<THREE.Object3D | undefined>((a, b) => (!a || Math.hypot(b.position.x - x, b.position.z - z) < Math.hypot(a.position.x - x, a.position.z - z) ? b : a), undefined);
export const grips = (bike: THREE.Object3D): LimbTargets => ({
  handL: bike.getObjectByName("pt-hand-l"), handR: bike.getObjectByName("pt-hand-r"), footL: bike.getObjectByName("pt-foot-l"), footR: bike.getObjectByName("pt-foot-r"),
});
/** A saddle point of a bike in the place's axes: x, y, z. */
export const saddle = (bike: THREE.Object3D): [number, number, number] | null => {
  const s = (bike.userData as { seat?: [number, number, number] }).seat;
  if (!s) return null;
  const c = Math.cos(bike.rotation.y);
  const n = Math.sin(bike.rotation.y);
  return [bike.position.x + s[0] * c + s[2] * n, bike.position.y + s[1], bike.position.z - s[0] * n + s[2] * c];
};

export type Tap = NonNullable<Extra["taps"]>[number];
/** The parts of the beach and the park name no pieces to tap: these are read off their floor plans. */
export const thing = (id: "travel" | "play", label: string, step: string | null, ...box: Tap["box"]): Tap =>
  ({ label, line: PLACE_ACTS[id].find((a) => a.step === step)?.toast ?? label, step: step ?? undefined, box });
