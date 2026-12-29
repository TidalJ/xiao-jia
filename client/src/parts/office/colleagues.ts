/* The twelve colleagues: same skeleton, faces and movement as 小團 and 小鼠, with their own hair, clothes, glasses and badge. */
import * as THREE from "three";
import { buildPerson, type Person, type PersonAction } from "../characters";
import { hairPart, hairSdf, headPart, headSdf, SKIN } from "../characters/head";
import { dress, type Wear } from "../characters/outfits";
import { blend, type Part } from "../characters/sdf";
import { rigid } from "../characters/skeleton";
import { C, mat, type ColorName } from "./lod";
import { FONT, tube, pad, upright } from "./util";
import type { OfficePerson, OfficePlace } from "./place";

/** Swap one cloth colour for another and keep the baked soft shading. */
function recolour(parts: Part[], swaps: [from: string, to: string][]): Part[] {
  const s = swaps.map(([a, b]) => { const x = new THREE.Color(a), l = Math.hypot(x.r, x.g, x.b); return { d: [x.r / l, x.g / l, x.b / l] as const, l, to: new THREE.Color(b) }; });
  for (const p of parts) for (let i = 0; i < p.col.length; i += 3) {
    const r = p.col[i]!, g = p.col[i + 1]!, b = p.col[i + 2]!, l = Math.hypot(r, g, b); if (l < 1e-5) continue;
    for (const q of s) if ((r * q.d[0] + g * q.d[1] + b * q.d[2]) / l > 0.982 && l < q.l * 1.9) { const k = Math.min(1.35, l / q.l); p.col[i] = Math.min(1, q.to.r * k); p.col[i + 1] = Math.min(1, q.to.g * k); p.col[i + 2] = Math.min(1, q.to.b * k); break; }
  }
  return parts;
}
const HOME = { tuan: "#5b7fa6", shu: "#e58aa5" } as const, PANTS = "#5a4632";
export type HairStyle = "short" | "knot" | "bob";
export interface ColleagueLook { build: "tuan" | "shu"; shirt: ColorName; hair: string; style?: HairStyle; pants?: ColorName; suit?: boolean; glasses?: ColorName; badge?: boolean; weight?: number; skin?: string }

/** One colleague. Use it like 小團: snap(), setPose(), setAction(), update(). */
export function buildColleague(o: ColleagueLook, seed = 0): Person {
  const style = o.style ?? (o.build === "shu" ? "bob" : "short"), hs = style === "bob" ? hairSdf.shu : style === "knot" ? hairSdf.tuan : hairSdf.tuanCap, sk = rigid("head");
  const p = buildPerson(o.build, {
    outfit: o.suit ? "formal" : "home", noTag: true, pick: `colleague-${seed}`, phase: seed * 0.77, weight: o.weight,
    clothes: (w: Wear) => { const d = dress(o.build, w === "swim" || w === "towel" ? "home" : w); return { hat: false, parts: recolour(d.parts, [...(o.skin ? [[SKIN, o.skin] as [string, string]] : []), ...(o.suit ? [] : [[HOME[o.build], C[o.shirt]], [PANTS, C[o.pants ?? "charcoal"]]] as [string, string][])]) }; },
    head: () => [headPart(sk, blend(0.001, headSdf, hs), o.skin), hairPart(hs, o.hair, sk)],
  });
  const B = p.motion.rig.bones;
  if (o.glasses) {
    const g = new THREE.Group(), m = mat(o.glasses, "satin"); g.name = "glasses";
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0055, 6, 20), m); r.position.set(s * 0.066, -0.014, 0.206); r.rotation.y = s * 0.3; g.add(r); g.add(new THREE.Mesh(tube([[s * 0.107, -0.008, 0.196], [s * 0.165, -0.004, 0.12], [s * 0.198, -0.006, 0.0]], 0.0048, 6, 5), m)); }
    g.add(new THREE.Mesh(tube([[-0.026, -0.008, 0.217], [0, -0.002, 0.222], [0.026, -0.008, 0.217]], 0.005, 4, 5), m)); B.head.add(g);
  }
  if (o.badge !== false && !o.suit) { // company badge on a ribbon
    const g = new THREE.Group(), z = o.build === "shu" ? 0.128 : 0.134; g.name = "badge";
    const top = p.motion.rig.dims.chest; void top;
    for (const s of [-1, 1]) g.add(new THREE.Mesh(tube([[s * 0.062, 0.135, 0.045], [s * 0.05, 0.09, z - 0.022], [s * 0.022, 0.02, z + 0.008], [0, -0.03, z + 0.012]], 0.0042, 8, 5), mat("pine", "satin")));
    const card = new THREE.Mesh(upright(pad(0.052, 0.07, 0.007, 0.01, 0.003, { n: 2, edgeSeg: 1 })), mat("porcelain", "satin")); card.position.set(0, -0.062, z + 0.013); g.add(card);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), mat(o.shirt, "satin")); face.position.set(0, -0.052, z + 0.0175); g.add(face); B.chest.add(g);
  }
  p.root.name = `colleague-${seed}`; return p;
}

/** Speech bubble, always facing the camera. */
export function bubble(text: string): THREE.Sprite {
  const c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = 640; c.height = 200; x.font = `700 62px ${FONT}`; const w = Math.min(600, x.measureText(text).width + 90);
  x.translate(320 - w / 2, 12); x.fillStyle = "rgba(255,250,240,.97)"; x.strokeStyle = "#e6d3b1"; x.lineWidth = 7;
  x.beginPath(); x.moveTo(60, 0); x.arcTo(w, 0, w, 130, 58); x.arcTo(w, 130, 0, 130, 58); x.lineTo(w / 2 + 26, 130); x.lineTo(w / 2, 172); x.lineTo(w / 2 - 26, 130); x.arcTo(0, 130, 0, 0, 58); x.arcTo(0, 0, w, 0, 58); x.closePath(); x.fill(); x.stroke();
  x.fillStyle = "#4a3a30"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, w / 2, 68, w - 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); s.scale.set(1.15, 0.36, 1); s.renderOrder = 20; return s;
}

export interface OfficeCrew { group: THREE.Group; people: Person[]; /** every frame, seconds. Builds one colleague per call until all are there, so that entering the place never freezes the phone */ update: (t: number, dt: number) => void; /** all at once, behind a loading screen */ loadAll: () => void }
/** Everybody at their place, doing what they did in the old game: typing, listening, presenting, sipping coffee, waiting for the microwave, eating and chatting. */
export function buildCrew(place: OfficePlace): OfficeCrew {
  const group = new THREE.Group(); group.name = "office-crew"; const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]), h = new THREE.Vector3();
  const says: { s: THREE.Sprite; at: Person }[] = [], people: Person[] = [], stage = place.people.find((q) => q.kind === "presenter")!.at.at;
  const next = () => {
    const i = people.length, q: OfficePerson | undefined = place.people[i]; if (!q) return false;
    const p = buildColleague(q.look, i + 1), a = q.at; p.snap(a.at[0], a.at[2], a.facing); p.setPose(a.pose === "sit" ? "sit" : "stand", { surface: a.pose === "sit" ? a.at[1] : 0, blend: 0 });
    if (q.does === "listen") { p.setLookAt(v([stage[0], 1.2, stage[2]])); p.setExpression(i % 2 ? "smile" : "neutral"); } else if (q.does === "wait") p.setAction("phone");
    else p.setAction(q.does as PersonAction, q.does === "drink" ? { drink: "coffee" } : { intensity: 0.8 + (i % 3) * 0.15 });
    if (q.says) { const s = bubble(q.says); group.add(s); says.push({ s, at: p }); }
    group.add(p.root); people.push(p); return true;
  };
  return { group, people, loadAll: () => { while (next()); }, update(t, dt) {
    next(); people.forEach((p, i) => p.update(dt, 0, place.people[i]!.at.facing));
    says.forEach(({ s, at }, i) => { const on = (t % 9 < 4.5) === (i === 0), k = Math.min(1, Math.min(t % 4.5, 4.5 - (t % 4.5)) * 5); s.visible = on; if (on) { at.headTop(h); s.position.set(h.x, h.y + 0.26, h.z); s.scale.set(1.15 * k, 0.36 * k, 1); } });
  } };
}
