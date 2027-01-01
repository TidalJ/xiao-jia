/* The drawn clothes, hats and effects on a generated figure: they were made around the drawn head and its skin colour. */
import * as THREE from "three";
import { painted, type Figure } from "./figure";
import { SKIN } from "./head";
import type { Part } from "./sdf";
import { J } from "./skeleton";

/** the drawn eyes and the size of the drawn hairdo, around the head joint */
const EYES = { y: -0.012, z: 0.17 },
  HAIR = { side: 0.222, top: 0.236 };

const rooms = new Map<Figure, number>();
/** how much bigger the hair is than the drawn one, from the ears upwards (single locks don't count) */
function room(f: Figure): number {
  if (!rooms.has(f)) {
    const at = f.head.attributes.position!,
      all: number[] = [];
    for (let i = 0; i < at.count; i++)
      if (at.getY(i) > 0.06) all.push(Math.hypot(at.getX(i) / HAIR.side, at.getY(i) / HAIR.top, at.getZ(i) / HAIR.side));
    rooms.set(f, Math.max(1, all.sort((a, b) => a - b)[Math.floor(all.length * 0.96)] ?? 1));
  }
  return rooms.get(f)!;
}
/** Hats and hairbands hang on the head alone: they grow with the hair, and shrink onto a smaller
    generated head (a realistic-proportion model beside the drawn chibi one). `y` = head joint height. */
export function roomForHair(p: Part, f: Figure, y: number): void {
  for (let i = 0; i < p.si.length; i += 4) if (p.si[i] !== J.head || p.sw[i]! < 0.99) return;
  let k = room(f),
    shift = 0;
  if (k === 1) {
    const at = f.head.attributes.position!;
    let top = -9,
      side = 0;
    for (let i = 0; i < at.count; i++) {
      top = Math.max(top, at.getY(i));
      side = Math.max(side, Math.abs(at.getX(i)));
    }
    if (top < 0.06) {
      k = Math.min(1, Math.max(0.35, side / 0.214));
      shift = top + 0.01 - 0.254 * k; // the drawn crown top sits 0.254 above the joint
    }
  }
  for (let i = 0; i < p.pos.length; i += 3) {
    p.pos[i]! *= k;
    p.pos[i + 1] = y + (p.pos[i + 1]! - y) * k + shift;
    p.pos[i + 2]! *= k;
  }
}

const drawn = new THREE.Color(SKIN);
/** Arms, legs and hands of the drawn bodies take the colour of the generated face. */
export function ownSkin(p: Part, f: Figure): void {
  const to = painted(f.marks.skin, f),
    c = p.col;
  const k = [to.r / drawn.r, to.g / drawn.g, to.b / drawn.b];
  for (let i = 0; i < c.length; i += 3) {
    const bright = c[i]!,
      isSkin = Math.abs(c[i + 1]! / bright - drawn.g / drawn.r) < 0.09 && Math.abs(c[i + 2]! / bright - drawn.b / drawn.r) < 0.09;
    if (isSkin) for (let j = 0; j < 3; j++) c[i + j]! *= k[j]!;
  }
}

/** how far an effect (tears, foam, a towel …) moves to sit right on this head */
export function wornAt(f: Figure, id: string): THREE.Vector3 {
  const { eyes, mouth } = f.marks,
    low = (eyes[0]?.y ?? EYES.y) - EYES.y;
  if (id === "headTowel" || id === "hairFoam") {
    const at = f.head.attributes.position!;
    let top = -9;
    for (let i = 0; i < at.count; i++) top = Math.max(top, at.getY(i));
    return new THREE.Vector3(0, top - HAIR.top, 0); // on this head, not the drawn one
  }
  return id === "tears" ? new THREE.Vector3(0, low, mouth.z - 0.178) : new THREE.Vector3();
}

/** The drawn swim/towel body is chibi-broad with a thick neck beside 小團's generated head:
    slim it toward the reference youth (hat parts keep their own fit in roomForHair). */
export function slimDrawn(p: Part): void {
  for (let i = 0; i < p.si.length; i += 4) if (p.si[i] === J.head && p.sw[i]! >= 0.99) return;
  for (let i = 0; i < p.pos.length; i += 3) {
    p.pos[i]! *= 0.82;
    p.pos[i + 2]! *= 0.88;
  }
}
