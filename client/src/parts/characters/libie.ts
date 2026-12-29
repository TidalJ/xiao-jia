// @ts-nocheck -- a few names are left unused; runs as is
/* libie: a plump golden shaded British Longhair. One skinned body, small separate meshes for the face.
   Rests standing, faces +Z. Every movement is computed: a pose is a list of numbers, poses and actions blend,
   paws are placed by the ground, and the legs follow.
   - The game moves root.position.x/z (y = height of the floor, sofa or bed under the cat) and passes speed and heading.
   - Good speeds: 0.3 to 0.6 walk, 0.8 to 1.4 trot ("come"); "tunnel" about 0.4.
   - While it walks or turns far it stands up by itself and goes back to its pose afterwards.
   - "curl": the head lies on the cat's left (+X) and the face looks back to -Z: use heading + PI to show the face.
   - "side": the back is at -X, belly and paws at +X. "scratch": the post stands 0.2 in front of the origin, paws at 0.40 to 0.55 high.
   - "eat": the bowl's centre lies 0.33 in front of the origin, its rim up to 0.07 high.
   - jumpTo moves root itself; pass the same heading to update() afterwards, or the cat turns back. */
import * as THREE from "three";
import { blend, cut, egg, join, limb, mesh, mirror, ramp, strand, type Part, type Sdf, type Skin, type V3 } from "./sdf";
import { furry, type Furry } from "./near";
import type { CatAction, CatCharacter, CatPose } from "./types";

/* ---- colours ---- */
const CREAM = "#eec48c", PALE = "#fbe2bd", GOLD = "#dc9848", DEEP = "#b36f2c", PINK = "#ee9ba6";

/* ---- joints of the resting body ---- */
const BONES = ["hips", "spine", "chest", "neck", "head", "earL", "earR", "t1", "t2", "t3", "t4", "t5", "t6",
  "fuL", "flL", "fpL", "fuR", "flR", "fpR", "huL", "hlL", "hpL", "huR", "hlR", "hpR"] as const;
type B = (typeof BONES)[number];
const I = Object.fromEntries(BONES.map((n, i) => [n, i])) as Record<B, number>;
const TAIL: V3[] = [[0, 0.262, -0.232], [0, 0.275, -0.285], [0, 0.283, -0.34], [0, 0.287, -0.395], [0, 0.287, -0.45], [0, 0.282, -0.5], [0, 0.274, -0.545]];
const AT: Record<B, V3> = {
  hips: [0, 0.232, -0.13], spine: [0, 0.236, -0.02], chest: [0, 0.236, 0.085], neck: [0, 0.272, 0.165], head: [0, 0.372, 0.225],
  earL: [0.07, 0.452, 0.215], earR: [-0.07, 0.452, 0.215],
  t1: TAIL[0]!, t2: TAIL[1]!, t3: TAIL[2]!, t4: TAIL[3]!, t5: TAIL[4]!, t6: TAIL[5]!,
  fuL: [0.068, 0.198, 0.128], flL: [0.072, 0.115, 0.106], fpL: [0.068, 0.042, 0.13], fuR: [-0.068, 0.198, 0.128], flR: [-0.072, 0.115, 0.106], fpR: [-0.068, 0.042, 0.13],
  huL: [0.074, 0.205, -0.14], hlL: [0.088, 0.132, -0.1], hpL: [0.08, 0.066, -0.172], huR: [-0.074, 0.205, -0.14], hlR: [-0.088, 0.132, -0.1], hpR: [-0.08, 0.066, -0.172],
};
const PARENT: Record<B, B | null> = {
  hips: null, spine: "hips", chest: "spine", neck: "chest", head: "neck", earL: "head", earR: "head", t1: "hips", t2: "t1", t3: "t2", t4: "t3", t5: "t4", t6: "t5",
  fuL: "chest", flL: "fuL", fpL: "flL", fuR: "chest", flR: "fuR", fpR: "flR", huL: "hips", hlL: "huL", hpL: "hlL", huR: "hips", hlR: "huR", hpR: "hlR",
};
const HD = AT.head;

/* ---- the shape ---- */
const h = (x: number, y: number, z: number): V3 => [HD[0] + x, HD[1] + y, HD[2] + z];
/** squeezes a shape along Z around z0 */
const thin = (s: Sdf, z0: number, k: number): Sdf => (x, y, z) => s(x, y, z0 + (z - z0) * k) / k;
function shapes() {
  const lock = (pts: V3[], r: number, tip = 0.3) => strand(pts, pts.map((_, i) => (i === pts.length - 1 ? r * tip : i === 0 ? r * 0.8 : r)), 6);
  const legs = mirror(blend(0.024,
    limb([0.068, 0.17, 0.128], [0.068, 0.05, 0.13], 0.052, 0.038), egg([0.068, 0.028, 0.148], [0.04, 0.029, 0.05]),                  // front leg and paw
    egg([0.082, 0.18, -0.145], [0.062, 0.088, 0.09]), limb([0.084, 0.12, -0.125], [0.08, 0.062, -0.168], 0.046, 0.035),               // haunch, shin
    limb([0.08, 0.066, -0.17], [0.08, 0.032, -0.148], 0.033, 0.032), egg([0.08, 0.028, -0.128], [0.04, 0.029, 0.053])));
  const trunk = blend(0.07,
    egg([0, 0.232, -0.135], [0.132, 0.118, 0.115]), egg([0, 0.226, -0.02], [0.138, 0.12, 0.15]), egg([0, 0.236, 0.085], [0.126, 0.118, 0.11]),
    limb([0, 0.255, 0.115], [0, 0.34, 0.185], 0.1, 0.088));
  // long coat: a soft skirt along the belly, full breeches and a bib in three locks
  const coat = blend(0.018,
    mirror(lock([[0.095, 0.2, 0.06], [0.112, 0.145, 0.04], [0.098, 0.088, 0.018]], 0.042)), mirror(lock([[0.095, 0.2, -0.01], [0.114, 0.14, -0.025], [0.1, 0.082, -0.052]], 0.042)),
    mirror(lock([[0.08, 0.21, -0.2], [0.095, 0.15, -0.23], [0.08, 0.085, -0.236]], 0.046)), limb([0, 0.13, 0.05], [0, 0.125, -0.06], 0.05));
  const bib = blend(0.016,
    lock([[0, 0.3, 0.2], [0, 0.235, 0.228], [0, 0.14, 0.192]], 0.056), mirror(lock([[0.06, 0.31, 0.18], [0.07, 0.245, 0.2], [0.056, 0.158, 0.186]], 0.05)));
  const plume = strand([...TAIL, [0, 0.268, -0.62]], [0.034, 0.042, 0.053, 0.06, 0.058, 0.047, 0.03, 0.006], 16);
  const wisps: Sdf[] = [];
  for (let i = 1; i < 6; i++) { const [, y, z] = TAIL[i]!, w = [0, 0.75, 0.95, 1, 0.85, 0.55][i]!; for (const a of i % 2 ? [0.5, 2.6, 4.7] : [1.55, 3.65, 5.75]) wisps.push(lock([[Math.sin(a) * 0.022 * w, y + Math.cos(a) * 0.022 * w, z + 0.012], [Math.sin(a) * 0.045 * w, y + Math.cos(a) * 0.045 * w, z - 0.03], [Math.sin(a) * 0.05 * w, y + Math.cos(a) * 0.05 * w, z - 0.09]], 0.028 * w + 0.004, 0.16)); }
  const tail = blend(0.02, plume, ...wisps);
  const body = blend(0.022, blend(0.034, trunk, legs), coat, bib);
  // head: broad and round, full cheeks, short muzzle, small ears set wide
  const skull = blend(0.045, egg(h(0, 0.004, -0.006), [0.128, 0.108, 0.106]), mirror(egg(h(0.062, -0.036, 0.022), [0.074, 0.062, 0.07])));
  const muzzle = blend(0.016, mirror(egg(h(0.021, -0.043, 0.1), [0.03, 0.023, 0.028])), egg(h(0, -0.063, 0.088), [0.025, 0.018, 0.024]), egg(h(0, -0.014, 0.092), [0.021, 0.028, 0.018]));
  const ruff = blend(0.018,
    mirror(lock([h(0.08, 0.0, -0.01), h(0.124, -0.03, -0.002), h(0.164, -0.076, -0.008)], 0.044, 0.12)),
    mirror(lock([h(0.07, -0.035, 0.006), h(0.108, -0.075, 0.012), h(0.132, -0.128, 0.0)], 0.043, 0.12)),
    mirror(lock([h(0.035, -0.05, 0.02), h(0.064, -0.098, 0.032), h(0.076, -0.148, 0.016)], 0.037, 0.12)),
    lock([h(0, -0.06, 0.03), h(0, -0.1, 0.044), h(0, -0.146, 0.03)], 0.037, 0.14));
  const hollow = mirror(thin(limb(h(0.078, 0.066, 0.012), h(0.0965, 0.117, 0.007), 0.029, 0.0085), HD[2] + 0.012, 1.3));
  const ear = cut(0.006, mirror(thin(limb(h(0.072, 0.052, -0.014), h(0.099, 0.123, -0.018), 0.05, 0.0145), HD[2] - 0.014, 1.5)), hollow);
  const head = blend(0.022, blend(0.016, skull, muzzle), ruff);
  return { body, tail, head, skull, ear, hollow };
}

/* ---- which joint moves which point ---- */
const legNear = (x: number, y: number, z: number, front: boolean) => {
  const ax = Math.abs(x), foot = 1 - ramp(0.064, 0.088, y);                                                  // near the floor everything is paw
  if (front) return Math.max(foot * ramp(0.075, 0.095, z), (1 - ramp(0.036, 0.066, Math.hypot(ax - 0.068, z - 0.138))) * (1 - ramp(0.12, 0.205, y)) * ramp(0.012, 0.034, ax));
  const low = (1 - ramp(0.045, 0.075, Math.hypot(ax - 0.08, z + 0.145))) * (1 - ramp(0.095, 0.14, y));
  const thigh = (1 - ramp(0.75, 1.25, Math.hypot((ax - 0.085) / 0.066, (y - 0.165) / 0.092, (z + 0.145) / 0.1))) * ramp(0.02, 0.07, ax);
  return Math.max(low, thigh * 0.9, foot * ramp(-0.055, -0.075, z) * ramp(-0.215, -0.2, z));
};
const skinBody: Skin = (x, y, z) => {
  const s = x >= 0 ? "L" : "R";
  const tailK = ramp(-0.225, -0.265, z) * ramp(0.2, 0.24, y);
  const f = z > 0 ? legNear(x, y, z, true) : 0, b = z < 0 ? legNear(x, y, z, false) * (1 - tailK) : 0, t = 1 - f - b;
  const hi = 1 - ramp(-0.115, -0.02, z), ch = ramp(0.01, 0.11, z), sp = Math.max(0, 1 - hi - ch), nk = ch * ramp(0.255, 0.355, y + (z - 0.14) * 0.45) * ramp(0.07, 0.15, z);
  const fe = 1 - ramp(0.09, 0.14, y), fw = 1 - ramp(0.028, 0.056, y), kn = 1 - ramp(0.095, 0.155, y + (z + 0.13) * 0.25), hk = 1 - ramp(0.046, 0.076, y - (z + 0.17) * 0.5);
  return [
    [I.hips, t * hi * (1 - tailK)], [I.t1, t * hi * tailK], [I.spine, t * sp], [I.chest, t * (ch - nk)], [I.neck, t * nk],
    [I[`fu${s}`], f * (1 - fe)], [I[`fl${s}`], f * fe * (1 - fw)], [I[`fp${s}`], f * fe * fw],
    [I[`hu${s}`], b * (1 - kn)], [I[`hl${s}`], b * kn * (1 - hk)], [I[`hp${s}`], b * kn * hk],
  ];
};
const skinTail: Skin = (_x, _y, z) => {
  const q: [number, number][] = [[I.hips, 1 - ramp(-0.205, -0.25, z)]];
  let left = 1 - q[0]![1];
  for (let i = 1; i <= 6; i++) { const a = i < 6 ? ramp(TAIL[i]![2] + 0.028, TAIL[i]![2] - 0.028, z) : 0; q.push([I[`t${i}` as B], left * (1 - a)]); left *= a; }
  return q;
};
const skinHead: Skin = (x, y) => { const e = ramp(HD[1] + 0.078, HD[1] + 0.104, y) * ramp(0.03, 0.05, Math.abs(x)); return [[I.head, 1 - e], [x >= 0 ? I.earL : I.earR, e]]; };

/* ---- colouring: golden back and crown, cream sides, pale bib, cheeks and paws ---- */
const c = (s: string) => new THREE.Color(s);
const cCream = c(CREAM), cPale = c(PALE), cGold = c(GOLD), cDeep = c(DEEP), cPink = c(PINK), out = new THREE.Color();
/** soft streaks along the coat */
const streak = (a: number, b: number) => 0.5 + 0.5 * Math.sin(a * 95 + Math.sin(b * 38) * 1.7);
const paintBody = (x: number, y: number, z: number, n: V3) => {
  const back = ramp(-0.25, 0.6, n[1]) * ramp(0.15, 0.27, y), k = streak(x * 1.2 + y * 0.4, z);
  out.copy(cCream).lerp(cGold, back * (0.88 + k * 0.12)).lerp(cDeep, ramp(0.5, 1, n[1]) * ramp(0.27, 0.345, y) * (1 - ramp(0.08, 0.18, z)) * (0.6 + k * 0.25));
  const bib = ramp(0.13, 0.19, z + (0.25 - y) * 0.1) * ramp(-0.3, 0.35, n[2]) * (1 - 0.35 * ramp(0.05, 0.1, Math.abs(x)));
  const under = 1 - ramp(0.04, 0.16, y);
  return out.lerp(cPale, Math.max(bib, under * 0.9));
};
const paintTail = (x: number, y: number, z: number, n: V3) => out.copy(cGold).lerp(cDeep, ramp(0.0, 0.9, n[1]) * 0.7 + ramp(-0.48, -0.55, z) * 0.35).lerp(cCream, ramp(0.0, -0.8, n[1]) * 0.8 * (0.7 + 0.3 * streak(x * 2, y)));
const paintHead = (X: number, Y: number, Z: number, n: V3) => {
  const x = Math.abs(X), y = Y - HD[1], z = Z - HD[2];
  const top = ramp(0.0, 0.07, y + (z < 0 ? 0.04 : 0) - z * 0.1);
  out.copy(cCream).lerp(cGold, Math.max(top, ramp(0.03, -0.05, z) * ramp(-0.12, -0.02, y) * 0.9));
  out.lerp(cDeep, top * ramp(0.045, 0.095, y) * (0.5 + 0.28 * streak(x * 0.75, 0)));
  const cheek = z > 0.0 ? Math.max(1 - ramp(0.5, 1.15, Math.hypot((x - 0.06) / 0.085, (y + 0.06) / 0.058)), 1 - ramp(0.6, 1.15, Math.hypot(x / 0.055, (y + 0.045) / 0.04))) : 0;
  const lid = z > 0.03 ? 1 - ramp(0.95, 1.3, Math.hypot((x - 0.055) / 0.034, (y - 0.002) / 0.036)) : 0;       // pale rims round the eyes
  out.lerp(cPale, Math.max(cheek * 0.95, lid * 0.7, ramp(-0.06, -0.1, y) * 0.8));
  return out;
};

/** pink inside, pale fluff at the bottom, dark golden outside */
const paintEar = (hollow: Sdf) => (x: number, y: number, z: number) => { const y0 = y - HD[1], i = 1 - ramp(0.002, 0.0055, hollow(x, y, z)); return out.copy(cGold).lerp(cDeep, ramp(0.06, 0.13, y0) * 0.85).lerp(tmpEar.copy(cPink).lerp(cPale, 1 - ramp(0.062, 0.088, y0)), i); };
const tmpEar = new THREE.Color();

/* ---- the numbers of a pose ---- */
const KEYS = [
  "hx", "hy", "hz", "hrx", "hry", "hrz", "srx", "sry", "srz", "crx", "cry", "crz", "nrx", "nry", "nrz",
  /* head turn, measured from the floor and not from the neck */ "drx", "dry", "drz",
  "aLx", "aLy", "aLz", "aLp", "aRx", "aRy", "aRz", "aRp", "bLx", "bLy", "bLz", "bLp", "bRx", "bRy", "bRz", "bRp",
  /* tail: base up, curl up per piece, base sideways, curl sideways per piece */ "tu", "tc", "ts", "tw",
  /* ears back, eyes open, smile */ "ear", "eye", "joy",
] as const;
type K = (typeof KEYS)[number];
type P = Record<K, number>;
const STAND: P = {
  hx: 0, hy: 0.232, hz: -0.13, hrx: 0, hry: 0, hrz: 0, srx: 0, sry: 0, srz: 0, crx: 0, cry: 0, crz: 0, nrx: 0, nry: 0, nrz: 0, drx: 0, dry: 0, drz: 0,
  aLx: 0.064, aLy: 0, aLz: 0.134, aLp: 0, aRx: -0.064, aRy: 0, aRz: 0.134, aRp: 0, bLx: 0.078, bLy: 0, bLz: -0.165, bLp: 0, bRx: -0.078, bRy: 0, bRz: -0.165, bRp: 0,
  tu: 0.35, tc: 0.16, ts: 0, tw: 0, ear: 0, eye: 1, joy: 0.3,
};
const make = (o: Partial<P>, from: P = STAND): P => ({ ...from, ...o });
const both4 = (a: Partial<Record<"x" | "y" | "z" | "p", number>>, b: Partial<Record<"x" | "y" | "z" | "p", number>>): Partial<P> => {
  const r: Partial<P> = {};
  for (const q of ["x", "y", "z", "p"] as const) { if (a[q] !== undefined) { r[`aL${q}`] = a[q]; r[`aR${q}`] = q === "x" ? -a[q]! : a[q]; } if (b[q] !== undefined) { r[`bL${q}`] = b[q]; r[`bR${q}`] = q === "x" ? -b[q]! : b[q]; } }
  return r;
};
const POSES: Record<CatPose, P> = {
  stand: STAND,
  sit: make({ hy: 0.142, hz: -0.085, hrx: -0.56, srx: -0.16, crx: 0.14, nrx: 0.36, ...both4({ x: 0.05, z: 0.142 }, { x: 0.1, z: -0.05 }), tu: -0.22, tc: -0.03, ts: -1.05, tw: -0.5, joy: 0.5 }),
  loaf: make({ hy: 0.143, hz: -0.1, hrx: 0.0, srx: -0.05, crx: -0.05, nrx: 0.08, ...both4({ x: 0.05, y: 0.004, z: 0.128 }, { x: 0.078, z: -0.122 }), tu: -0.5, tc: 0.03, ts: -1.15, tw: -0.48, eye: 0.72, joy: 0.7 }),
  crouch: make({ hy: 0.168, hz: -0.13, hrx: 0.1, srx: -0.02, crx: -0.05, nrx: 0.12, drx: -0.02, ...both4({ z: 0.155 }, { x: 0.088, z: -0.13 }), tu: -0.12, tc: 0.03, ear: 0.1 }),
  side: make({ hy: 0.142, hx: -0.02, hz: -0.12, hrz: 1.32, srz: -0.05, crz: -0.18, nrz: -0.35, drz: 0.55, drx: 0.05, dry: 0.35,
    aLx: 0.17, aLy: 0.15, aLz: 0.18, aLp: 0.5, aRx: 0.17, aRy: 0.03, aRz: 0.11, aRp: 0.5, bLx: 0.18, bLy: 0.15, bLz: -0.13, bLp: 0.4, bRx: 0.19, bRy: 0.03, bRz: -0.2, bRp: 0.4, tu: 0.0, tc: 0, ts: 0.35, tw: 0.16, eye: 0.7, joy: 0.9 }),
  curl: make({ hy: 0.138, hx: -0.1, hz: -0.05, hry: 0.05, hrz: 0.25, srx: 0.02, sry: 1.0, crx: 0.1, cry: 1.0, nrx: 1.2, nry: 0.55, drx: 0.3, dry: 2.75, drz: 0.12,
    aLx: 0.02, aLy: 0.0, aLz: 0.09, aRx: 0.05, aRy: 0.0, aRz: 0.05, bLx: -0.01, bLy: 0.0, bLz: -0.04, bRx: -0.04, bRy: 0.0, bRz: -0.02, tu: -0.3, tc: 0.03, ts: -0.75, tw: -0.42, ear: 0.15, eye: 0, joy: 1 }),
};
/** paw joint above the floor: wrist and hock */
const WRIST = 0.042, HOCK = 0.066;

/* ---- small maths ---- */
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M = new THREE.Matrix4();
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, l: number, dt: number) => a + (b - a) * (1 - Math.exp(-l * dt));
const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const bump = (x: number) => (x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI));
const ax = V(), ay = V(), az = V();
/** frame of a bone: Y runs against its direction, X is the bending axis */
const frame = (dir: THREE.Vector3, n: THREE.Vector3, o: THREE.Quaternion) => { ay.copy(dir).multiplyScalar(-1).normalize(); az.crossVectors(n, ay).normalize(); ax.crossVectors(ay, az); return o.setFromRotationMatrix(M.makeBasis(ax, ay, az)); };

function tagSprite(): THREE.Sprite {
  const cv = document.createElement("canvas"); cv.width = 384; cv.height = 176; const x = cv.getContext("2d");
  if (x) {
    x.fillStyle = "rgba(255,248,236,0.96)"; x.beginPath(); x.roundRect(14, 20, 356, 136, 68); x.fill(); x.strokeStyle = "#d9a355"; x.lineWidth = 12; x.stroke();
    x.font = "800 84px 'PingFang TC','Microsoft JhengHei',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#3d2716"; x.fillText("libie", 192, 88);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false })); s.scale.set(0.34, 0.156, 1); s.renderOrder = 30; return s;
}

export function buildLibie(o: { lite?: boolean } = {}): CatCharacter {
  const root = new THREE.Group(); root.name = "libie"; root.userData.character = "libie";
  /* ---- mesh ---- */
  const S = shapes(), all = blend(0.001, S.body, S.head, S.tail), L = o.lite ? 1.35 : 1;
  const parts: Part[] = [
    mesh({ sdf: S.body, from: [-0.19, -0.014, -0.31], to: [0.19, 0.45, 0.31], cell: 0.0325 * L, paint: paintBody, skin: skinBody, occluder: all, shade: 0.5, hide: S.skull, hideDepth: 0.02 }),
    mesh({ sdf: S.tail, from: [-0.11, 0.15, -0.66], to: [0.11, 0.4, -0.18], cell: 0.0235 * L, paint: paintTail, skin: skinTail, shade: 0.5, hide: S.body, hideDepth: 0.02 }),
    mesh({ sdf: S.head, from: [-0.19, HD[1] - 0.17, HD[2] - 0.14], to: [0.19, HD[1] + 0.17, HD[2] + 0.14], cell: 0.021 * L, paint: paintHead, skin: skinHead, shade: 0.42 }),
    mesh({ sdf: S.ear, from: [-0.16, HD[1] + 0.015, HD[2] - 0.06], to: [0.16, HD[1] + 0.16, HD[2] + 0.03], cell: 0.0122 * L, paint: paintEar(S.hollow), skin: skinHead, shade: 0.25, hide: S.skull, hideDepth: 0.006 }),
  ];
  const geo = join(parts, true), fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  // fur that would sink into the floor or the sofa flattens against it
  fur.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace("#include <skinning_vertex>", "#include <skinning_vertex>\n\ttransformed.y = max(transformed.y, 0.002);"); };
  const bones = {} as Record<B, THREE.Bone>;
  for (const n of BONES) { const b = new THREE.Bone(), p = PARENT[n]; b.name = n; const a = AT[n], q = p ? AT[p] : [0, 0, 0]; b.position.set(a[0] - q[0]!, a[1] - q[1]!, a[2] - q[2]!); bones[n] = b; if (p) bones[p].add(b); }
  bones.hips.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(BONES.map((n) => bones[n])), body = new THREE.SkinnedMesh(geo, fur);
  body.castShadow = body.receiveShadow = true; body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 0.85);
  root.add(bones.hips, body); body.bind(skel, new THREE.Matrix4());

  /* ---- face ---- */
  const mats: THREE.Material[] = [fur];
  const m = (col: string, r: number) => { const q = new THREE.MeshStandardMaterial({ color: col, roughness: r }); mats.push(q); return q; };
  const amber = m("#d98a24", 0.25), amberIn = m("#f4bd4e", 0.25), dark = m("#23160f", 0.2), nosePink = m("#e58a95", 0.5), line = m("#8a4f45", 0.8), wh = new THREE.MeshBasicMaterial({ color: "#ffffff" }), whisk = m("#fffaf0", 0.9), tongueM = m("#ee8f92", 0.6);
  mats.push(wh);
  const disc = (rx: number, ry: number, rz: number, seg = 14) => { const e = new THREE.SphereGeometry(1, seg, 2, 0, Math.PI * 2, 0, Math.PI / 2); e.rotateX(Math.PI / 2); e.scale(rx, ry, rz); return e; };
  const face = new THREE.Group(); face.name = "face"; bones.head.add(face);
  const surf = (x: number, y: number, lift = 0) => {
    let z = 0.25; for (let i = 0; i < 48; i++) { const d = S.head(HD[0] + x, HD[1] + y, HD[2] + z); if (d < 0.0003) break; z -= d * 0.85; }
    const e = 0.004, f = (a: number, b: number, q: number) => S.head(HD[0] + a, HD[1] + b, HD[2] + q);
    const n = new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    return { p: new THREE.Vector3(x, y, z).addScaledVector(n, lift), n };
  };
  const eyes: { open: THREE.Group; look: THREE.Group; shut: THREE.Mesh }[] = [];
  for (const s of [-1, 1]) {
    const f = surf(s * 0.0565, -0.002, -0.0052), hold = new THREE.Group(); hold.position.copy(f.p); hold.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(f.n.x * 0.95, f.n.y * 0.8, f.n.z).normalize());
    const open = new THREE.Group(), look = new THREE.Group();
    open.add(new THREE.Mesh(disc(0.031, 0.0315, 0.0078, 20), dark), at(new THREE.Mesh(disc(0.0284, 0.0288, 0.0064, 20), amber), 0, -0.0008, 0.0037), at(new THREE.Mesh(disc(0.0222, 0.0125, 0.0025), amberIn), 0, -0.0138, 0.0076));
    look.add(at(new THREE.Mesh(disc(0.0212, 0.0232, 0.0032, 18), dark), 0, 0.0014, 0.0082), at(new THREE.Mesh(disc(0.0084, 0.009, 0.0013, 10), wh), 0.0078, 0.0105, 0.0107), at(new THREE.Mesh(disc(0.0042, 0.0042, 0.0011, 8), wh), -0.0085, -0.0095, 0.0105));
    open.add(look); hold.add(open);
    const arc = new THREE.TorusGeometry(0.0235, 0.0027, 4, 8, Math.PI * 0.8); arc.rotateZ(Math.PI * 0.1);
    const shut = new THREE.Mesh(arc, dark); shut.position.set(0, -0.012, 0.0035); shut.scale.y = 0.6; hold.add(shut);
    face.add(hold); eyes.push({ open, look, shut });
  }
  function at<T extends THREE.Object3D>(q: T, x: number, y: number, z: number): T { q.position.set(x, y, z); return q; }
  const nf = surf(0, -0.024, 0.0), nose = new THREE.Mesh(disc(0.0098, 0.0072, 0.0072, 10), nosePink); nose.position.copy(nf.p); face.add(nose);
  const mouthPts = (s: number) => [[0, -0.034], [s * 0.004, -0.0435], [s * 0.012, -0.0475], [s * 0.021, -0.0425]].map(([x, y]) => surf(x!, y!, 0.0014).p);
  for (const s of [-1, 1]) face.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mouthPts(s)), 7, 0.0017, 4), line));
  const lickF = surf(0, -0.055, 0), lick = new THREE.Mesh(disc(0.009, 0.0125, 0.005, 10), tongueM); lick.position.copy(lickF.p); lick.visible = false; face.add(lick);
  /* The little open mouth for meowing: a small dark oval with a tongue tip,
     scaled open only while she calls, the way she does in 小鼠的 video. */
  const mouthF = surf(0, -0.046, 0.0012), mouthOpen = new THREE.Group(); mouthOpen.position.copy(mouthF.p); face.add(mouthOpen);
  const mouthDark = new THREE.Mesh(disc(0.0105, 0.0125, 0.004, 12), m("#7c3b3a", 0.7)); mouthOpen.add(mouthDark);
  const mouthTongue = new THREE.Mesh(disc(0.0075, 0.006, 0.003, 10), tongueM); mouthTongue.position.set(0, -0.005, 0.0015); mouthOpen.add(mouthTongue);
  mouthOpen.visible = false;
  if (!o.lite) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = surf(s * 0.034, -0.034 - i * 0.007, -0.001).p, b = a.clone().add(new THREE.Vector3(s * 0.085, 0.012 - i * 0.016, 0.004)), mid = a.clone().lerp(b, 0.55).add(new THREE.Vector3(0, 0.006, 0.01));
    face.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, mid, b]), 3, 0.0008, 3), whisk));
  }
  face.traverse((q) => { q.castShadow = false; });

  const pick = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 3, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); pick.position.set(0, 0.28, 0.02); pick.userData.character = "libie"; root.add(pick); mats.push(pick.material as THREE.Material);
  const nameTag = tagSprite(); root.add(nameTag);

  /* ---- resting frames for the legs ---- */
  const NX = new THREE.Vector3(1, 0, 0), dirOf = (a: B, b: B) => new THREE.Vector3(...AT[b]).sub(new THREE.Vector3(...AT[a]));
  const mkLeg = (u: B, l: B, p: B, front: boolean) => { const du = dirOf(u, l), dl = dirOf(l, p); return { u, l, p, front, a: du.length(), b: dl.length(), ou: du.clone(), ol: dl.clone(), fu: frame(du, NX, Q()).invert(), fl: frame(dl, NX, Q()).invert() }; };
  const legs = [mkLeg("fuL", "flL", "fpL", true), mkLeg("fuR", "flR", "fpR", true), mkLeg("huL", "hlL", "hpL", false), mkLeg("huR", "hlR", "hpR", false)] as const;
  const FEET = ["aL", "aR", "bL", "bR"] as const;

  /* ---- state ---- */
  const cur: P = { ...STAND }, from: P = { ...STAND }, F: P = { ...STAND };
  let pose: CatPose = "stand", shown: CatPose = "stand", bk = 1, bl = 0.5;
  let act: CatAction | null = null, actT = 0; const wt = new Map<CatAction, number>();
  const actAt = V(); let hasAt = false; const lookAt = V(); let hasLook = false;
  let t = 0, phase = 0, go = 0, spd = 0, yawV = 0, yaw = 0, hopK = 0;
  let nextBlink = 2, blink = 0, nextEar = 3, earK = 0, earS = 1, wander = 0, wanderGoal = 0, nextLook = 2, tilt = 0, lkx = 0, lky = 0;
  let jump: { a: THREE.Vector3; b: THREE.Vector3; h: number; k: number; yaw: number; up: number; fly: number; land: number } | null = null;

  // the hand on her fur: how strongly she feels it, where along her body, from which side; flopped over; a stretch when it is over
  let felt = 0, feltU = 0.4, feltSide = 1, sideNow = 1, flop = 0, after = -1; const tops = [V(), V(), V(), V()];
  const start = (p: CatPose, s: number) => { if (p === shown && bk >= 1) return; Object.assign(from, cur); shown = p; bk = s <= 0 ? 1 : 0; bl = Math.max(0.01, s); };
  const mix = (k: K, v: number, w: number) => { F[k] += (v - F[k]) * w; };
  const lay = (x: Partial<P>, w: number) => { for (const k in x) mix(k as K, x[k as K]!, w); };

  /* ---- what each action adds on top of the pose ---- */
  /** rolls from her side towards her back, paws curled in the air */
  function belly(w: number, T: number) {
    F.hrz += Math.sign(F.hrz || 1) * 0.32 * w; F.drz += Math.sin(T * 1.6) * 0.2 * w; F.drx -= 0.18 * w; const a = Math.max(0, Math.sin(T * 2.7)), b = Math.max(0, -Math.sin(T * 2.7));
    F.aLy += (0.05 + 0.03 * a) * w; F.aRy += (0.05 + 0.03 * b) * w; F.aLp += 0.5 * w; F.aRp += 0.5 * w; F.bLy += 0.03 * w; F.bRy += 0.035 * w; F.tw += Math.sin(T * 1.9) * 0.2 * w;
  }
  function overlay(a: CatAction, w: number, T: number) {
    const bowl = Math.sin(T * 7.5), slow = Math.sin(T * 2.1);
    if (a === "eat") {
      // chest down, muzzle in the bowl, small bites, a look up now and then
      const up = ease((Math.sin(T * 0.7) - 0.86) / 0.1);
      lay({ ...POSES.stand, hy: 0.245, hrx: 0.2, srx: 0.08, crx: 0.12, nrx: 0.92 - up * 0.5, drx: 0.86 - up * 0.76 + bowl * 0.05 * (1 - up), aLx: 0.068, aRx: -0.068, aLz: 0.12, aRz: 0.12, tu: -0.1, tc: 0.1, eye: 0.62 + up * 0.38, joy: 0.8, tw: Math.sin(T * 1.6) * 0.1 }, w);
      F.nrx += (1 - up) * bowl * 0.03 * w;
    } else if (a === "pet") {
      // pushes the crown up into the hand, leans over to whoever strokes her, eyes shut; the rump comes up under the end of a stroke
      const push = 0.5 + 0.5 * Math.sin(T * 2.3), head = felt * ease((-0.15 - feltU) / 0.3), rump = felt * ease((feltU - 0.45) / 0.45), L = sideNow * felt, up = shown === "stand" || shown === "sit" ? 1 : 0.35;
      F.hy += (0.008 * push + 0.022 * rump * up) * w; F.hrx += 0.13 * rump * up * w; F.crx -= 0.1 * push * w; F.nrx -= (0.1 + 0.16 * push + 0.14 * head) * w; F.drx -= (0.12 + 0.2 * push + 0.2 * head) * w;
      F.drz += (Math.sin(T * 1.15) * 0.2 - L * (0.2 + 0.18 * head)) * w; F.dry += (Math.sin(T * 1.15 + 0.6) * 0.14 + L * 0.3) * w; F.hrz += (Math.sin(T * 1.15) * 0.05 - L * 0.07) * w; F.hx += L * 0.02 * w;
      mix("eye", 0, w); mix("joy", 1, w); if (shown === "stand") { mix("tu", 1.0 + 0.35 * rump, w); mix("tc", 0.2 + push * 0.08, w); } else if (shown === "side") belly(w * (0.55 + 0.45 * Math.sin(T * 0.9)), T); else F.tw += Math.sin(T * 1.7) * 0.18 * w;
    } else if (a === "brush") {
      const s = Math.sin(T * 2.2), rump = felt * ease((feltU - 0.45) / 0.45); if (shown === "stand") { F.hy += 0.018 * rump * w; F.hrx += 0.1 * rump * w; mix("tu", 0.9 + 0.35 * rump, w * 0.8); } F.hrz -= sideNow * felt * 0.05 * w;
      F.srx += s * 0.03 * w; F.drx -= (0.12 + 0.06 * s) * w; F.drz += Math.sin(T * 1.1) * 0.12 * w; mix("eye", 0.08, w); mix("joy", 1, w); F.tw += Math.sin(T * 2.2) * 0.12 * w;
      const kn = Math.max(0, Math.sin(T * 3.1)), kn2 = Math.max(0, -Math.sin(T * 3.1)); // kneading paws
      if (shown === "side") { F.aLx += kn * 0.03 * w; F.aRx += kn2 * 0.03 * w; } else { F.aLy += kn * 0.018 * w; F.aRy += kn2 * 0.018 * w; }
    } else if (a === "wand") {
      // 4.6 s: stalk and wiggle, pounce, bat left, bat right, back down
      const q = (T % 4.6) / 4.6, stalk = ease(q / 0.08) * (1 - ease((q - 0.4) / 0.04)), wig = stalk * ease((q - 0.2) / 0.08), leap = bump((q - 0.42) / 0.15), rear = ease((q - 0.55) / 0.07) * (1 - ease((q - 0.9) / 0.08));
      const b1 = bump((q - 0.6) / 0.09) + bump((q - 0.78) / 0.09), b2 = bump((q - 0.69) / 0.09);
      const dz = Math.sin(q * Math.PI) * 0.05;
      lay({ ...POSES.crouch, hy: 0.19, hrx: 0.2, nrx: 0.05, drx: -0.12, tu: 0.1, ear: 0 }, w * stalk);
      F.hx += Math.sin(T * 17) * 0.016 * wig * w; F.hrz += Math.sin(T * 17) * 0.06 * wig * w; F.tw += Math.sin(T * 8) * 0.14 * w;
      if (leap > 0) { F.hy += leap * 0.16 * w; F.hrx -= leap * 0.45 * w; for (const f of FEET) F[`${f}y`] += leap * (f[0] === "a" ? 0.3 : 0.13) * w; F.aLz += leap * 0.1 * w; F.aRz += leap * 0.1 * w; F.aLp += leap * -0.6 * w; F.aRp += leap * -0.6 * w; F.bLp += leap * 0.6 * w; F.bRp += leap * 0.6 * w; }
      lay({ hy: 0.17, hz: -0.09, hrx: -0.95, srx: -0.18, crx: 0.05, nrx: 0.5, drx: -0.35, aLx: 0.055, aRx: -0.055, aLy: 0.22 + b1 * 0.17, aRy: 0.22 + b2 * 0.17, aLz: 0.15 + b1 * 0.1, aRz: 0.15 + b2 * 0.1, aLp: 0.5 - b1 * 1.1, aRp: 0.5 - b2 * 1.1, bLx: 0.088, bRx: -0.088, bLz: -0.06, bRz: -0.06, bLp: -0.1, bRp: -0.1, tu: 0.55, tc: 0.16, drz: (b1 - b2) * 0.18 }, w * rear);
      F.hz += dz * w; mix("eye", 1.1, w); mix("joy", 0.8, w);
    } else if (a === "come") {
      mix("tu", 1.25, w); mix("tc", 0.1 + 0.05 * Math.sin(T * 5), w); F.ts += Math.sin(T * 3) * 0.12 * w; mix("joy", 1, w); F.drx -= 0.1 * w; F.ear -= 0.1 * w;
      if (go < 0.3) { F.nrx -= 0.08 * w; F.drz += slow * 0.1 * w; }
    } else if (a === "tunnel") {
      const low = POSES.crouch; mix("hy", low.hy, w); mix("hrx", 0.06, w); mix("nrx", 0.22, w); mix("drx", 0.02, w); mix("tu", -0.1, w); mix("tc", 0.02, w); mix("ear", 0.35, w);
    } else if (a === "scratch") {
      // up on the hind legs, paws pull down the post in turns
      const s1 = (T * 1.9) % 1, s2 = (T * 1.9 + 0.5) % 1, pull = (s: number) => (s < 0.62 ? 1 - ease(s / 0.62) : ease((s - 0.62) / 0.38)), away = (s: number) => bump((s - 0.62) / 0.38);
      lay({ hy: 0.235, hz: -0.085, hrx: -1.12, srx: -0.16, crx: 0.0, nrx: 0.72, drx: -0.42, ...both4({}, { x: 0.082, z: -0.1, p: 0 }), aLx: 0.055, aRx: -0.055, aLy: 0.4 + pull(s1) * 0.12, aRy: 0.4 + pull(s2) * 0.12, aLz: 0.205 - away(s1) * 0.05, aRz: 0.205 - away(s2) * 0.05, aLp: -1.15, aRp: -1.15, tu: 0.7, tc: 0.16, eye: 0.85, joy: 1, ear: 0.25 }, w);
      F.hrz += Math.sin(T * 1.9 * Math.PI * 2) * 0.05 * w; F.hx += Math.sin(T * 1.9 * Math.PI * 2) * 0.006 * w; F.tw += Math.sin(T * 4) * 0.12 * w;
    } else if (a === "groom") {
      const l = Math.sin(T * 6.2);
      lay({ ...POSES.sit, nrx: 0.62, nry: -0.12, drx: 0.4 + l * 0.13, dry: -0.16, drz: -0.12, aRx: -0.034, aRy: 0.262 - l * 0.008, aRz: 0.262, aRp: -0.75, eye: 0.12, joy: 0.7 }, w);
    } else if (a === "stretch") {
      // 5 s: bow with the front down, then one long lean forward
      const q = (T % 5) / 5, bow = ease(q / 0.18) * (1 - ease((q - 0.45) / 0.12)), lean = ease((q - 0.55) / 0.12) * (1 - ease((q - 0.85) / 0.12));
      lay({ hy: 0.275, hz: -0.17, hrx: 0.42, srx: 0.08, crx: -0.05, nrx: -0.35, drx: -0.32, aLz: 0.29, aRz: 0.29, tu: 0.95, tc: 0.16, eye: 0.05, joy: 0.8 }, w * bow);
      lay({ hy: 0.262, hz: -0.04, hrx: -0.06, srx: -0.05, nrx: -0.1, drx: -0.25, aLz: 0.2, aRz: 0.2, bLz: -0.27, bRz: -0.27, bLp: 0.55, bRp: 0.55, tu: 0.2, eye: 0.3 }, w * lean);
    } else if (a === "knead") {
      // 踩奶: front paws press in turn, eyes shut, head pushing in, tail up
      const kn = Math.max(0, Math.sin(T * 3.4)), kn2 = Math.max(0, -Math.sin(T * 3.4));
      F.aLy += kn * 0.035 * w; F.aRy += kn2 * 0.035 * w;
      F.aLz += kn * 0.02 * w; F.aRz += kn2 * 0.02 * w;
      F.aLp -= kn * 0.5 * w; F.aRp -= kn2 * 0.5 * w;
      F.hy += Math.abs(Math.sin(T * 3.4)) * 0.008 * w;
      F.nrx -= 0.16 * w; F.drx -= 0.2 * w; F.drz += Math.sin(T * 1.7) * 0.22 * w;
      mix("eye", 0, w); mix("joy", 1, w); mix("tu", 1.05, w); mix("tc", 0.18, w);
      F.tw += Math.sin(T * 2.4) * 0.14 * w;
    } else if (a === "rub") {
      // 蹭人求玩: body sways side to side, head tilts and rubs, tail high
      const sway = Math.sin(T * 2.6);
      F.hx += sway * 0.035 * w; F.hrz += sway * 0.14 * w;
      F.drz += sway * 0.42 * w; F.dry += Math.sin(T * 2.6 + 0.7) * 0.3 * w;
      F.nrx -= 0.1 * w; F.drx -= 0.14 * w;
      mix("eye", 0.25, w); mix("joy", 1, w); mix("tu", 1.3, w); mix("tc", 0.12 + 0.06 * Math.sin(T * 5), w);
      F.ts += Math.sin(T * 3.4) * 0.16 * w; F.tw += Math.sin(T * 4.2) * 0.16 * w;
      if (go < 0.3) { F.nrx -= 0.06 * w; }
    } else if (a === "meow") {
      // Sitting up looking at them, head raised, ears forward, tail wrapped;
      // the little mouth opens on each short meow (see apply()).
      lay({ ...POSES.sit, nrx: 0.18, drx: -0.3 + Math.sin(T * 2.2) * 0.03, drz: Math.sin(T * 1.1) * 0.06, ear: -0.12, eye: 1.08, joy: 0.85 }, w);
      F.tw += Math.sin(T * 2.8) * 0.08 * w;
    } else if (a === "watch") {
      F.nrx += 0.1 * w; F.drx += (0.22 + slow * 0.05) * w; F.drz += Math.sin(T * 0.8) * 0.16 * w; mix("eye", 1.08, w); F.ear -= 0.15 * w; F.tw += Math.sin(T * 2.6) * 0.1 * w;
    }
  }

  /* ---- one frame of the skeleton from the numbers ---- */
  const e = new THREE.Euler(), qh = Q(), qs = Q(), qc = Q(), qn = Q(), qd = Q(), q1 = Q(), q2 = Q(), q3 = Q(), ph = V(), ps = V(), pc = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), nrm = V(), pole = V();
  const off = (a: B, b: B) => new THREE.Vector3(...AT[b]).sub(new THREE.Vector3(...AT[a])), oHS = off("hips", "spine"), oSC = off("spine", "chest"), oLeg = legs.map((g) => off(g.front ? "chest" : "hips", g.u));
  const headLocal = V(), headUp = V();
  function apply(p: P) {
    ph.set(p.hx, p.hy, p.hz); qh.setFromEuler(e.set(p.hrx, p.hry, p.hrz, "YXZ"));
    bones.hips.position.copy(ph); bones.hips.quaternion.copy(qh);
    const breath = Math.sin(t * (shown === "curl" ? 1.5 : 2.2));
    q1.setFromEuler(e.set(p.srx, p.sry, p.srz, "YXZ")); bones.spine.quaternion.copy(q1); qs.multiplyQuaternions(qh, q1); ps.copy(oHS).applyQuaternion(qh).add(ph);
    q1.setFromEuler(e.set(p.crx, p.cry, p.crz, "YXZ")); bones.chest.quaternion.copy(q1); qc.multiplyQuaternions(qs, q1); pc.copy(oSC).applyQuaternion(qs).add(ps);
    bones.spine.scale.set(1 + breath * 0.012, 1 + breath * 0.012, 1);
    bones.chest.scale.set(1 / (1 + breath * 0.012), 1 / (1 + breath * 0.012), 1);
    q1.setFromEuler(e.set(p.nrx, p.nry, p.nrz, "YXZ")); bones.neck.quaternion.copy(q1); qn.multiplyQuaternions(qc, q1);
    qd.setFromEuler(e.set(p.drx, p.dry, p.drz, "YXZ")); bones.head.quaternion.copy(qn).invert().multiply(qd);
    for (const [i, g] of legs.entries()) {
      const f = FEET[i]!, par = g.front ? qc : qh, org = g.front ? pc : ph;
      v1.copy(oLeg[i]!).applyQuaternion(par).add(org);                                          // shoulder or hip joint
      const pitch = p[`${f}p`];
      // wrist and hock sit over the paw; a pitched paw turns around its toes' base
      if (g.front) v2.set(0, WRIST, -0.004); else v2.set(0, HOCK, -0.007);
      q3.setFromEuler(e.set(pitch, 0, Math.abs(p.hrz) > 0.9 ? p.hrz * (g.front ? 0.9 : 0.9) : 0, "YXZ"));
      if (g.front) v2.applyQuaternion(q3); else { v2.set(0, HOCK - 0.018, -0.047).applyQuaternion(q3); v2.y += 0.018; v2.z += 0.04; }
      v2.x += p[`${f}x`]; v2.y += p[`${f}y`]; v2.z += p[`${f}z`];
      v3.subVectors(v2, v1); let d = v3.length(); const st = Math.max(1, Math.min(g.front ? 1.42 : 1.15, d / ((g.a + g.b) * 0.985))), A = g.a * st, B2 = g.b * st; // short legs reach a little further when needed
      bones[g.l].position.copy(g.ou).multiplyScalar(st); bones[g.p].position.copy(g.ol).multiplyScalar(st);
      d = Math.max(Math.min(d, (A + B2) * 0.997), Math.abs(A - B2) + 0.012);
      v3.normalize();
      pole.set(0, 0, g.front ? -1 : 1).applyQuaternion(par); if (g.front) pole.addScaledVector(v4.set(0, 0.35, 0).applyQuaternion(par), 1);
      // bending axis: across the body, square to the leg
      nrm.set(1, 0, 0).applyQuaternion(par).addScaledVector(v3, -v3.dot(v4.set(1, 0, 0).applyQuaternion(par))).normalize();
      const side = v4.crossVectors(nrm, v3); if (side.dot(pole) < 0) side.negate();
      const ca = Math.max(-1, Math.min(1, (A * A + d * d - B2 * B2) / (2 * A * d))), sa = Math.sqrt(1 - ca * ca);
      const knee = v2.copy(v3).multiplyScalar(ca * A).addScaledVector(side, sa * A), endp = v3.multiplyScalar(d);
      frame(knee, nrm, q1).multiply(g.fu); bones[g.u].quaternion.copy(q2.copy(par).invert()).multiply(q1);
      const low = endp.sub(knee); frame(low, nrm, q2).multiply(g.fl);
      bones[g.l].quaternion.copy(q1.invert()).multiply(q2);
      bones[g.p].quaternion.copy(q2.invert()).multiply(q3);
    }
    for (let i = 1; i <= 6; i++) {
      const lag = i * 0.55, tip = i > 3 ? Math.sin(t * 1.7 - lag) * 0.09 * (i - 3) * 0.6 : 0;
      bones[`t${i}` as B].rotation.set(i === 1 ? p.tu : p.tc + Math.sin(t * 1.1 - lag) * 0.02, i === 1 ? p.ts : p.tw + tip, 0);
    }
    for (const s of ["L", "R"] as const) { const sg = s === "L" ? 1 : -1, tw = earS === sg ? earK : 0; bones[`ear${s}`].rotation.set(-p.ear * 0.5 - tw * 0.25, sg * (p.ear * 0.5 + tw * 0.45), sg * -(p.ear * 0.35)); }
    const open = Math.max(0, p.eye * (1 - blink));
    for (const q of eyes) { q.open.visible = open > 0.16; q.open.scale.set(1, Math.min(1.08, Math.max(0.14, open)), 1); q.shut.visible = open <= 0.16; q.look.position.set(lkx * 0.0055, lky * 0.0045, 0); }
    lick.visible = (wt.get("groom") ?? 0) > 0.6 && Math.sin(actT * 6.2) > -0.2;
    // Short little meows about once a second: mouth opens small, then closes.
    const meowW = wt.get("meow") ?? 0, meowCycle = (actT % 1.15) / 1.15;
    const meowOpen = meowW * Math.max(0, Math.sin(Math.min(1, meowCycle / 0.55) * Math.PI));
    mouthOpen.visible = meowOpen > 0.08;
    mouthOpen.scale.set(0.55 + meowOpen * 0.45, 0.25 + meowOpen * 0.95, 1);
    // positions for the tag and the hand
    headLocal.set(0, AT.neck[1] - AT.chest[1], AT.neck[2] - AT.chest[2]).applyQuaternion(qc).add(pc).add(v1.copy(off("neck", "head")).applyQuaternion(qn));
    headUp.set(0, 1, 0).applyQuaternion(qd);
    // where a stroking hand lies: crown, neck, middle, rump (always the side that is up)
    tops[0]!.copy(headLocal).addScaledVector(headUp, 0.08); tops[0]!.y += 0.045; tops[1]!.copy(pc); tops[1]!.y += 0.112; tops[2]!.copy(ps); tops[2]!.y += 0.117; tops[3]!.set(0, 0, -0.03).applyQuaternion(qh).add(ph); tops[3]!.y += 0.11;
    pick.position.set((ph.x + headLocal.x) / 2, (ph.y + headLocal.y) / 2, (ph.z + headLocal.z) / 2);
    nameTag.position.set(headLocal.x, headLocal.y + 0.26, headLocal.z);
  }

  const cat: CatCharacter = {
    kind: "libie", root, pickTargets: [pick], nameTag,
    get pose() { return pose; }, get action() { return act; }, get busy() { return jump !== null; },
    setPose(p, s = 0.55) { pose = p; start(p, s); },
    setAction(a, q) { hasAt = !!q?.at; if (q?.at) actAt.copy(q.at); if (a === act) return;
      if ((act === "pet" || act === "brush") && actT > 3 && (a === null || a === "come") && pose !== "curl" && pose !== "side") after = 0; flop = 0; act = a; actT = 0; if (a) wt.set(a, wt.get(a) ?? 0); },
    setLookAt(p) { hasLook = !!p; if (p) lookAt.copy(p); },
    hop() { if (!jump && hopK <= 0) hopK = 1; },
    jumpTo(p, heading) {
      const a = root.position.clone(), b = p.clone(), d = Math.hypot(b.x - a.x, b.z - a.z);
      jump = { a, b, h: Math.max(0.16, Math.max(0, b.y - a.y) * 0.35 + d * 0.16), k: 0, yaw: heading ?? (d > 0.05 ? Math.atan2(b.x - a.x, b.z - a.z) : yaw), up: 0.32, fly: 0.34 + Math.min(0.3, d * 0.14 + Math.abs(b.y - a.y) * 0.12), land: 0.34 };
      start("stand", 0.18);
    },
    snap(x, y, z, heading) { root.position.set(x, y, z); yaw = heading; root.rotation.y = heading; jump = null; go = 0; spd = 0; yawV = 0; bk = 1; flop = 0; after = -1; felt = 0; shown = pose; Object.assign(cur, POSES[pose]); for (const k of [...wt.keys()]) wt.set(k, k === act ? 1 : 0); hopK = 0; cat.update(0, 0, heading); },
    update(dt, speed, heading) {
      dt = Math.min(dt, 0.1); t += dt; actT += dt;
      let lift = 0, crouchK = 0, air = 0, airP = 0;
      if (jump) {
        const J = jump, pre = jump.k; J.k += dt; heading = J.yaw; speed = 0;
        if (J.k < J.up) crouchK = ease(J.k / J.up) ;
        else if (J.k < J.up + J.fly) { const q = (J.k - J.up) / J.fly; root.position.lerpVectors(J.a, J.b, q); root.position.y += 4 * J.h * q * (1 - q); air = Math.min(1, Math.min(q, 1 - q) * 6); airP = 1 - 2 * q; crouchK = 1 - ease(q * 5); }
        else { if (pre < J.up + J.fly) root.position.copy(J.b); const q = (J.k - J.up - J.fly) / J.land; crouchK = bump(Math.min(0.999, 0.12 + q * 0.88)) * 0.85; if (q >= 1) { jump = null; start(pose, 0.5); } }
      }
      /* turning */
      const want = wrap(heading - yaw), rate = speed > 0.05 || jump ? 9 : 5.2, v = Math.max(-rate, Math.min(rate, want * 8));
      yawV = damp(yawV, v, 14, dt); if (Math.abs(yawV * dt) > Math.abs(want)) yawV = dt > 0 ? want / dt : 0; yaw = wrap(yaw + yawV * dt); root.rotation.y = yaw;
      /* stroked: after a while she lets herself fall on her side, later she gets up again */
      felt = damp(felt, 0, 2.5, dt); sideNow = damp(sideNow, feltSide, 4, dt);
      if ((act === "pet" || act === "brush") && !jump && speed <= 0.04 && root.position.y < 0.75 && felt > 0.2) { const c = actT % 17; flop = c > 7 && c < 14.5 && (pose === "stand" || pose === "sit" || pose === "loaf") ? 1 : 0; } else if (act !== "pet" && act !== "brush") flop = 0;
      if (after >= 0) { after += dt; if (after > 3.1 || speed > 0.04 || jump || act) after = -1; }
      /* pose blend */
      const moving = speed > 0.04 || (Math.abs(want) > 0.12 && shown === "stand" && !jump);
      const goal: CatPose = jump || speed > 0.04 || Math.abs(want) > 0.6 ? "stand" : flop ? "side" : after >= 0 ? "stand" : pose; if (goal !== shown) start(goal, goal === "stand" ? (shown === "side" ? 0.6 : 0.28) : flop ? 0.8 : 0.55);
      bk = Math.min(1, bk + dt / bl);
      const k = ease(bk), to = POSES[shown], swap = bump(bk);
      for (const q of KEYS) F[q] = from[q] + (to[q] - from[q]) * k;
      // paws step to their new places in turn instead of sliding
      if (bk < 1) for (const [i, f] of FEET.entries()) if (Math.hypot(to[`${f}x`] - from[`${f}x`], to[`${f}z`] - from[`${f}z`]) > 0.015) F[`${f}y`] += bump((bk - 0.1 * (i % 2)) / 0.9) * 0.02;
      if (swap > 0) F.nrx += swap * 0.08;
      Object.assign(cur, F);
      /* walking: feet stay on their spot of the floor while the body passes over them */
      go = damp(go, moving && !air ? 1 : 0, moving ? 12 : 9, dt); spd = damp(spd, speed, 10, dt);
      if (go > 0.01) {
        const sp = Math.max(spd, 0), turn = Math.abs(yawV) * 0.12, hz = 1.15 + 1.65 * Math.max(sp, turn), duty = 0.64 - 0.14 * ease((sp - 0.3) / 0.8), trot = ease((sp - 0.35) / 0.45);
        phase = (phase + dt * hz) % 1;
        const low = wt.get("tunnel") ?? 0;
        for (const [i, f] of FEET.entries()) {
          const fr = i < 2, left = i % 2 === 0, walkP = fr ? (left ? 0.27 : 0.77) : left ? 0 : 0.5, trotP = fr ? (left ? 0.5 : 0) : left ? 0 : 0.5;
          let off0 = trotP - walkP; if (off0 > 0.5) off0 -= 1; if (off0 < -0.5) off0 += 1;
          const q = (phase + walkP + off0 * trot + 1) % 1, st = duty / hz;
          const rx = STAND[`${f}x`], rz = STAND[`${f}z`], vx = yawV * rz, vz = sp - yawV * rx;                     // floor speed under this paw
          let a: number, y = 0, pt = 0;
          if (q < duty) { a = 0.5 - q / duty; pt = fr ? 0.5 * ease((q / duty - 0.8) / 0.2) : 0.55 * ease((q / duty - 0.72) / 0.28); }
          else { const u = (q - duty) / (1 - duty), s = ease(u); a = -0.5 + s; y = Math.sin(u * Math.PI) * (0.026 + 0.03 * trot) * (1 - low * 0.4); pt = (fr ? 1.0 : 0.7) * bump(u * 0.9) * (1 - u * 0.5) - 0.25 * ease((u - 0.7) / 0.3); }
          const ex = Math.max(-0.2, Math.min(0.2, vz * st)), ey = Math.max(-0.1, Math.min(0.1, vx * st));
          mix(`${f}x`, rx * (1 - 0.18 * trot) + a * ey, go); mix(`${f}z`, rz + a * ex, go); mix(`${f}y`, y, go); mix(`${f}p`, pt, go);
        }
        const w2 = phase * Math.PI * 4, w1 = phase * Math.PI * 2, amp = go * Math.min(1, sp / 0.5 + turn);
        F.hy += (Math.sin(w2 + 0.6) * (0.005 + 0.007 * trot) - 0.006) * amp; F.hrz += Math.sin(w1) * 0.05 * amp; F.srz -= Math.sin(w1) * 0.05 * amp; F.crz += Math.sin(w1 + 1.6) * 0.05 * amp;
        F.hry += Math.sin(w1 + 0.4) * 0.09 * amp; F.sry -= Math.sin(w1 + 0.4) * 0.1 * amp; F.cry += Math.sin(w1 + 1.2) * 0.07 * amp; F.hrx += Math.sin(w2 + 1.8) * 0.02 * amp;
        F.nrx += (0.1 - 0.12 * trot + Math.sin(w2 + 2.2) * 0.03) * amp; F.drx += Math.sin(w2 + 2.4) * 0.02 * amp;
        const bend = Math.max(-0.5, Math.min(0.5, yawV * 0.09)) * go; F.sry += bend * 0.6; F.cry += bend * 0.6; F.nry += bend * 0.6; F.dry += bend * 1.5; F.ts -= bend * 1.2; F.hrz -= bend * 0.12;
        mix("tu", 0.72 + 0.2 * trot, go * 0.85); mix("tc", 0.17, go * 0.85); F.tw += Math.sin(w1) * 0.1 * amp;
      }
      /* actions fade in and out over each other */
      for (const [a, w0] of wt) { const g = a === act && !jump ? 1 : 0, w = damp(w0, g, g ? 7 : 9, dt); if (w < 0.004 && !g) wt.delete(a); else { wt.set(a, w); if (w > 0.003) overlay(a, ease(w) * (a !== "come" && a !== "tunnel" ? 1 - go * 0.9 : 1), actT); } }
      if (after >= 0 && !act) overlay("stretch", ease(after / 0.35) * (1 - ease((after - 2.6) / 0.5)) * (1 - go), after * 1.02);
      /* alive while doing nothing */
      const calm = shown === "curl" ? 0 : 1 - Math.min(1, [...wt.values()].reduce((s, x) => Math.max(s, x), 0));
      if (t > nextLook) { nextLook = t + 2.2 + Math.random() * 4; wanderGoal = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.1; }
      wander = damp(wander, hasLook ? 0 : wanderGoal * calm * (1 - go), 3, dt);
      let ly = wander, lx = 0;
      const tgt = act && hasAt ? actAt : hasLook ? lookAt : null;
      if (tgt && shown !== "curl" && act !== "eat" && act !== "groom") {
        v1.copy(tgt).sub(root.position); const cs = Math.cos(-yaw), sn = Math.sin(-yaw), X = v1.x * cs + v1.z * sn, Z = -v1.x * sn + v1.z * cs, Y = v1.y - headLocal.y;
        ly = Math.max(-1.15, Math.min(1.15, Math.atan2(X - headLocal.x, Z - headLocal.z))); lx = Math.max(-0.7, Math.min(0.7, -Math.atan2(Y, Math.hypot(X - headLocal.x, Z - headLocal.z) + 0.05)));
      }
      lkx = damp(lkx, Math.max(-1, Math.min(1, ly * 1.2)), 9, dt); lky = damp(lky, Math.max(-1, Math.min(1, -lx * 1.6)), 9, dt); tilt = damp(tilt, lx, 6, dt);
      const lw = shown === "side" ? 0.4 : 1; F.dry += lkx * 0.75 * lw; F.nry += lkx * 0.22 * lw; F.drx += tilt * 0.8 * lw;
      if (t > nextBlink) { blink = 1; nextBlink = t + 1.8 + Math.random() * 4.5; } blink = Math.max(0, blink - dt * 6.5);
      const bv = blink; blink = bump(1 - bv);
      if (t > nextEar) { earK = 1; earS = Math.random() < 0.5 ? 1 : -1; nextEar = t + 2 + Math.random() * 5; } earK = Math.max(0, earK - dt * 4); const ek = earK; earK = Math.abs(Math.sin(earK * 9)) * earK;
      if (shown === "stand") F.hx += Math.sin(t * 0.7) * 0.003 * calm;
      /* tap: a surprised little hop on the spot */
      if (hopK > 0) { hopK = Math.max(0, hopK - dt * 2.1); const q = 1 - hopK, u = bump((q - 0.16) / 0.6); lift = u * 0.17; crouchK = Math.max(crouchK, bump(q / 0.18) * 0.6, bump((q - 0.76) / 0.24) * 0.55); air = Math.max(air, u * 0.7); F.eye = Math.max(F.eye, 1); }
      if (crouchK > 0) { const d = 0.085 * crouchK; if (shown === "stand") { F.hy -= d; F.hrx += (jump && jump.k < jump.up ? -0.1 : 0.06) * crouchK; F.nrx += 0.12 * crouchK; } else F.hy -= d * 0.3; F.drx -= (jump && jump.k < jump.up ? 0.22 : 0) * crouchK; }
      if (air > 0) { const st = shown === "stand" ? 1 : 0.35; for (const f of FEET) { const fr = f[0] === "a"; F[`${f}y`] += air * (fr ? 0.05 : 0.045) * st; F[`${f}z`] += air * (fr ? 0.075 + airP * 0.05 : -0.05 - Math.max(0, airP) * 0.07) * st; F[`${f}p`] += air * (fr ? -0.35 + airP * 0.7 : 0.9) * st; } F.hrx -= air * airP * 0.42 * st; F.drx -= air * 0.05; F.tu += air * 0.35; F.ear += air * 0.3; }
      apply(F);
      earK = ek; blink = bv;
      if (lift > 0) for (const n of ["hips"] as const) bones[n].position.y += lift;
      if (lift > 0) nameTag.position.y += lift;
    },
    headTop(q) { root.updateWorldMatrix(true, false); return q.copy(headLocal).addScaledVector(headUp, 0.155).applyMatrix4(root.matrixWorld); },
    petPoint(q, where = "head") { root.updateWorldMatrix(true, false); if (where === "head") q.copy(headLocal).addScaledVector(headUp, 0.112); else q.set(0, 0.112, 0).applyQuaternion(qs).add(ps); return q.applyMatrix4(root.matrixWorld); },
    dispose() { furry.delete(fur3); geo.dispose(); for (const q of mats) q.dispose(); face.traverse((q) => (q as THREE.Mesh).geometry?.dispose()); pick.geometry.dispose(); nameTag.material.map?.dispose(); nameTag.material.dispose(); skel.dispose(); root.removeFromParent(); },
  };
  const fur3: Furry = {
    root,
    along(u, out) { root.updateWorldMatrix(true, false); if (u < 0) out.lerpVectors(tops[1]!, tops[0]!, Math.min(1, -u / 0.6)); else if (u < 0.5) out.lerpVectors(tops[1]!, tops[2]!, u * 2); else out.lerpVectors(tops[2]!, tops[3]!, Math.min(1.15, u * 2 - 1)); return out.applyMatrix4(root.matrixWorld); },
    touch(u, from) { felt = Math.min(1, felt + 0.12); feltU = u; v4.copy(from); root.worldToLocal(v4); feltSide = v4.x >= 0 ? 1 : -1; },
  };
  furry.add(fur3);
  cat.snap(0, 0, 0, 0);
  return cat;
}
