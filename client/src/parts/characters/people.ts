/* 小團 and 小鼠 (and anyone else on the same skeleton): puts head, hair, clothes, face and movement together. */
import * as THREE from "three";
import { shapeOf, torsoSdf } from "./body";
import { figureOf, painted, SEWN, type Figure } from "./figure";
import { figureFace } from "./figureFace";
import { ownSkin, roomForHair, slimDrawn, wornAt } from "./figureWear";
import { ears as earSdf, HAIR, hairPart, hairSdf, headPart, headSdf, makeFace, mouseEars, onFace, skull, type Face } from "./head";
import { defaultSurface, isLying, Motion } from "./motion";
import { dress, type Dressed, type Feet, type Look, type Wear } from "./outfits";
import { buildProp, type Prop } from "./props";
import { blend, both, cut, egg, grow, half, join, mesh, type Part, type Sdf } from "./sdf";
import { DIMS, makeRig, rigid } from "./skeleton";
import { CharacterClipLayer } from "../../engine/clipBlender";
import type { ActionOptions, Effects, Expression, Held, OutfitId, PersonAction, PersonCharacter, PersonKind, PersonPose, PoseOptions, WorldAnchor } from "./types";

export interface PersonOptions {
  outfit?: OutfitId; weight?: number; name?: string;
  /** background people: own clothes and head on the same skeleton (`kind` then only chooses the build) */
  clothes?: (id: Wear) => Dressed;
  /** parts around the head joint: skull, hair, hat. `cap` is true when the clothes bring a hat */
  head?: (cap: boolean) => Part[];
  /** own face, or null for none (far-away people) */ face?: Face | null;
  noTag?: boolean; /** picked as this name, default = kind */ pick?: string;
  /** seconds of head start so that people do not breathe in step */ phase?: number;
  /** a generated figure instead of the drawn one; default: ours for our own two, none for everybody else */ figure?: Promise<Figure | null>;
}

/** one material for all skin and cloth: colour and soft shading sit in the vertices */
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, name: "people" });
const cache = new Map<string, { g: THREE.BufferGeometry; hat: boolean }>(); const users = new Map<string, number>();

const lift = (p: Part, y: number) => { for (let i = 1; i < p.pos.length; i += 3) p.pos[i]! += y; return p; };
const headParts = (kind: PersonKind, cap: boolean, press?: (hair: Sdf) => Sdf): Part[] => {
  const sk = rigid("head"), h0: Sdf = kind === "tuan" ? (cap ? hairSdf.tuanCap : hairSdf.tuan) : hairSdf.shu, hs = press ? press(h0) : h0;
  return [headPart(sk, blend(0.001, headSdf, hs)), hairPart(hs, HAIR[kind], sk), ...(kind === "shu" ? mouseEars(sk) : [])];
};

/** 小團 70 kg / 小鼠 54 kg are the starting weights; the game slims them down with every workout */
export const girthOf = (kind: PersonKind, kg: number) => 1.14 - Math.min(60, Math.max(0, kind === "tuan" ? (70 - kg) / 0.08 : (54 - kg) / 0.06)) * 0.0045;

export function nameplate(name: string, kind: PersonKind): THREE.Sprite {
  const canvas = document.createElement("canvas"); canvas.width = 576; canvas.height = 240;
  const x = canvas.getContext("2d");
  if (x) {
    x.scale(2, 2); x.fillStyle = "rgba(255,248,236,0.96)"; x.beginPath(); x.roundRect(7, 10, 274, 100, 50); x.fill();
    x.strokeStyle = kind === "tuan" ? "#3f6d9e" : "#d45d84"; x.lineWidth = 9; x.stroke();
    x.font = "900 64px 'PingFang TC','PingFang SC','Microsoft JhengHei','Noto Sans CJK TC',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    x.strokeStyle = "rgba(255,255,255,0.95)"; x.lineWidth = 10; x.strokeText(name, 144, 63, 240); x.fillStyle = "#3d2716"; x.fillText(name, 144, 63, 240);
  }
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })); s.scale.set(0.42, 0.175, 1); s.renderOrder = 30; s.name = "name-tag"; return s;
}

/** sheet mask: a thin white layer over the face with holes for eyes, nose tip and mouth */
let maskGeo: THREE.BufferGeometry | null = null;
function faceMask(f: Figure | null) {
  if (f?.mask) return new THREE.Mesh(f.mask, new THREE.MeshStandardMaterial({ color: "#fbfaf6", roughness: 0.45 }));
  if (!maskGeo) {
    const eye = (s: number): Sdf => egg([s * 0.074, -0.012, 0.17], [0.034, 0.03, 0.07]), mouth: Sdf = egg([0, -0.094, 0.18], [0.036, 0.017, 0.06]);
    const s = cut(0.004, both(0.008, grow(skull, 0.0055), egg([0, -0.045, 0.16], [0.142, 0.138, 0.13]), half([0, 0, 0.055], [0, 0, -1])), eye(1), eye(-1), mouth, egg([0, -0.058, 0.2], [0.012, 0.008, 0.03]));
    maskGeo = join([mesh({ sdf: s, from: [-0.17, -0.2, 0.03], to: [0.17, 0.12, 0.22], cell: 0.0105, paint: "#fbfaf6", hide: skull, hideDepth: 0.003, shade: 0.25 })], false);
  }
  const m = new THREE.Mesh(maskGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })); m.name = "sheet-mask"; return m;
}

export class Person implements PersonCharacter {
  root = new THREE.Group(); pickTargets: THREE.Object3D[]; nameTag: THREE.Sprite; motion: Motion; clips: CharacterClipLayer;
  private skin: THREE.SkinnedMesh; private outfit: OutfitId; private look: Look | null = null; private lookSig = ""; private wear: Wear | null = null; private feet: Feet = "shoes"; private keys = new Set<string>(); private pick: THREE.Mesh; private fx: Effects = {}; private bits = new Map<string, THREE.Object3D>(); private ticks = new Map<string, Prop>(); private wearGoal: Wear; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private figure: Figure | null = null; private sewn = new Map<Wear, Figure>(); cloth?: string; private gone = false;
  constructor(public kind: PersonKind, private o: PersonOptions = {}) {
    const rig = makeRig(DIMS[kind]); this.root.name = o.pick ?? kind; this.outfit = o.outfit ?? "home"; this.wearGoal = this.outfit;
    this.skin = new THREE.SkinnedMesh(new THREE.BufferGeometry(), bodyMat); this.skin.castShadow = this.skin.receiveShadow = true; this.skin.frustumCulled = false; this.skin.name = "body";
    this.root.add(rig.bones.hips, this.skin); this.skin.bind(rig.skeleton, new THREE.Matrix4());
    const face = o.face === undefined ? makeFace(kind, HAIR[kind], kind === "shu") : o.face; if (face) rig.bones.head.add(face.group);
    this.motion = new Motion(rig, this.root, kind, face, { phase: o.phase, main: !o.clothes && !o.head && !o.pick });
    this.clips = new CharacterClipLayer(rig);
    this.motion.setGirth(o.weight ? girthOf(kind, o.weight) : 1.04, true);
    this.pick = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.8, 3, 8), new THREE.MeshBasicMaterial({ visible: false })); this.pick.userData.character = o.pick ?? kind; this.pick.name = "pick"; this.root.add(this.pick); this.pickTargets = [this.pick];
    this.nameTag = o.noTag ? new THREE.Sprite() : nameplate(o.name ?? (kind === "tuan" ? "小團" : "小鼠"), kind); this.nameTag.visible = !o.noTag; this.root.add(this.nameTag);
    this.put(this.outfit); this.motion.update(0, 0, 0);
    const own = !o.clothes && !o.head && o.face === undefined;
    void (o.figure ?? (own ? figureOf(kind) : Promise.resolve(null))).then((f) => f && !this.gone && this.become(f, face));
  }
  /** the generated figure takes over: its head for good, its body for the clothes it was made with */
  private become(f: Figure, drawn: Face | null) {
    const bone = this.motion.rig.bones.head,
      headGeo = f.head.clone(),
      head = new THREE.Mesh(headGeo, f.skin),
      face = figureFace(f, headGeo);
    head.name = "head"; head.castShadow = head.receiveShadow = true;
    drawn?.group.removeFromParent();
    bone.add(head, face.group);
    this.figure = f; this.motion.face = face; this.sewn.set("home", f);
    for (const w of SEWN) void figureOf(`${this.kind}-${w}`).then((g) => { if (g && !this.gone) { this.sewn.set(w, g); this.wear = null; this.dressNow(); } });
    // what is worn on the head was made around the drawn one: a little further down and out now
    for (const [id, p] of this.ticks) p.obj.position.add(wornAt(f, id));
    this.wear = null; this.dressNow();
  }
  /* ---- clothes ---- */
  private put(w: Wear, feet: Feet = this.feet) {
    const sig = w === this.outfit ? this.lookSig : "";
    if (w === this.wear && feet === this.feet && sig === (this as unknown as { putSig?: string }).putSig) return;
    this.wear = w; this.feet = feet; (this as unknown as { putSig?: string }).putSig = sig;
    const f = this.figure,
      // 小團's generated body is realistic-proportioned: on the drawn chibi bodies his head looked
      // tiny, his neck thick and hats clipped his hair, so every outfit wears the generated body
      // (cream jacket) except swim/towel. 小鼠 keeps her drawn outfits as before.
      whole = this.kind === "tuan" && w !== "swim" && w !== "towel" ? (this.sewn.get(w) ?? this.sewn.get("home")) : sig ? undefined : this.sewn.get(w);
    this.skin.material = whole ? whole.skin : bodyMat;
    this.cloth = whole ? `#${painted(whole.marks.cloth, whole).getHexString()}` : undefined;
    if (whole) { this.skin.geometry = whole.body; return; }
    const own = this.o.clothes || this.o.head, key = f ? `${this.kind}|figure|${w}|${feet}|${sig}` : own ? `${this.root.uuid}|${w}` : `${this.kind}|${w}|${w === "swim" || w === "towel" ? "bare" : feet}|${sig}`; let c = cache.get(key);
    if (!c) {
      const look = w === this.outfit ? this.look : null;
      const d = (this.o.clothes ?? ((id: Wear) => dress(this.kind, id, { feet, look })))(w), h = f ? [] : this.o.head ? this.o.head(d.hat) : headParts(this.kind, d.hat, d.press);
      if (f) for (const p of d.parts) { if (this.kind === "tuan") slimDrawn(p); roomForHair(p, f, DIMS[this.kind].head); ownSkin(p, f); }
      c = { g: join([...d.parts, ...h.map((p) => lift(p, DIMS[this.kind].head))], true), hat: d.hat }; cache.set(key, c);
    }
    if (!this.keys.has(key)) { this.keys.add(key); users.set(key, (users.get(key) ?? 0) + 1); }
    this.skin.geometry = c.g;
  }
  /** shoes come off for the bed and the deep round sofa, once the person sits */
  private unshod() { const m = this.motion, p = m["inner"] as string; return p === "sleep" || p === "side" || p === "prone" || p === "longsit" || (p === "tuck" && m["k"] > 0.55); }
  private dressNow() {
    const m = this.motion, bare = !!(this.fx.cupping || this.fx.cupMarks || this.fx.guasha || this.fx.shaMarks || this.fx.needles), w: Wear = this.fx.towel ? "towel" : bare || this.fx.swim || m.pose === "spa" || m.pose === "swim" ? "swim" : this.outfit; this.wearGoal = w; this.put(w, this.unshod() ? "socks" : "shoes");
  }
  setOutfit(id: OutfitId) { this.outfit = id; this.dressNow(); }
  /** Exact wardrobe pieces (colours, skirt, outer layer, shoes, jewellery) over the base outfit. */
  setLook(look: Look | null) { const sig = look ? JSON.stringify(look) : ""; if (sig === this.lookSig) return; this.look = look; this.lookSig = sig; this.dressNow(); }
  setWeight(kg: number) { this.motion.setGirth(girthOf(this.kind, kg)); }
  /* ---- commands ---- */
  get pose() { return this.motion.pose; } get action() { return this.motion.action; } get busy() { return this.motion.busy; }
  setPose(p: PersonPose, o?: PoseOptions) { this.motion.setPose(p, o); this.dressNow(); }
  setAction(a: PersonAction | null, o?: ActionOptions) { this.motion.setAction(a, o); }
  setCarry(h: Held | null) { this.motion.setCarry(h); } get touching() { return this.motion.touching; }
  enter(a: WorldAnchor, blend?: number) { this.motion.enter(a, blend); this.dressNow(); }
  retargetApproach(x: number, z: number) { this.motion.retargetApproach(x, z); }
  leave(blend?: number) { this.motion.leave(blend); if (this.wearGoal !== "swim") this.dressNow(); }
  setLookAt(p: THREE.Vector3 | null) { this.motion.setLookAt(p); }
  setExpression(e: Expression | null) { this.motion.expression = e; }
  hop() { if (this.motion.hopT < 0) this.motion.hopT = 0; }
  snap(x: number, z: number, heading: number) { this.root.position.x = x; this.root.position.z = z; this.motion.snap(heading); this.motion.update(1e-4, 0, heading); }
  /* ---- extras worn or floating ---- */
  setEffects(e: Effects) {
    this.fx = { ...this.fx, ...e }; const f = this.fx, h = this.motion.rig.bones.head;
    const prop = (id: "sweat" | "zzz" | "sparkles" | "hairFoam" | "headTowel" | "tears" | "heart", on: boolean) => { let p = this.ticks.get(id); if (!p && on) { p = buildProp(id, this.kind); this.ticks.set(id, p); (id === "zzz" ? this.root : h).add(p.obj); /* Zzz anchored to headPos in update, not the head bone */ if (this.figure) p.obj.position.add(wornAt(this.figure, id)); } if (p) p.obj.visible = on; };
    prop("sweat", !!f.sweat); prop("zzz", !!f.zzz); prop("sparkles", !!f.sparkles); prop("hairFoam", !!f.foam); prop("headTowel", !!f.headTowel); prop("tears", !!f.tears); prop("heart", !!f.hearts);
    let m = this.bits.get("mask"); if (!m && f.mask) { m = faceMask(this.figure); this.bits.set("mask", m); h.add(m); } if (m) m.visible = !!f.mask;
    this.cups(); this.dressNow();
  }
  /** glass cups, or the round marks they leave, on back, neck, waist or leg */
  private cups() {
    const f = this.fx, on = f.cupping || f.cupMarks || f.guasha || f.shaMarks || f.needles, part = f.cupPart ?? "back", key = "cups"; const old = this.bits.get(key); if (old) { old.removeFromParent(); this.bits.delete(key); } if (!on) return;
    const d = DIMS[this.kind], B = this.motion.rig.bones, s = torsoSdf(this.kind), g = new THREE.Group(), n = f.cupCount ?? 5, bone = part === "leg" ? B.legL : part === "waist" ? B.spine : B.chest, by = part === "leg" ? d.hip : part === "waist" ? d.waist : d.chest;
    const spots: [number, number][] = part === "back" ? [[0, 0.07], [-0.062, 0.055], [0.062, 0.055], [-0.045, -0.02], [0.045, -0.02], [-0.085, -0.0], [0.085, -0.0]] : part === "neck" ? [[0, 0.115], [-0.052, 0.1], [0.052, 0.1], [-0.095, 0.092], [0.095, 0.092], [-0.03, 0.055], [0.03, 0.055]] : part === "waist" ? [[-0.04, 0.02], [0.04, 0.02], [0, -0.035], [-0.08, 0.0], [0.08, 0.0], [-0.045, -0.06], [0.045, -0.06]] : [[0, -0.06], [0, -0.13], [0, -0.2], [0.03, -0.095], [-0.03, -0.095], [0.03, -0.165], [-0.03, -0.165]];
    const Z = new THREE.Vector3(0, 0, 1);
    const MARK_COLORS = ["#6e2a5e", "#c93b3b", "#e8a0a8", "#4a2438", "#9e4a6e", "#d96a4a", "#b88aa0"];
    spots.slice(0, n).forEach(([x, y], spotIndex) => {
      const e = 0.002; let z = -0.3; const q = (a: number, b: number, c: number) => (part === "leg" ? Math.hypot(a, c) - shapeOf(this.kind).thigh * (1 + b * 0.8) : s(a, by + b, c)); for (let i = 0; i < 40; i++) { const v = q(x, y, z); if (v < 0.0005) break; z += v * 0.9; }
      const nrm = new THREE.Vector3(q(x + e, y, z) - q(x - e, y, z), q(x, y + e, z) - q(x, y - e, z), q(x, y, z + e) - q(x, y, z - e)).normalize();
      if (f.needles) {
        // a fine needle standing in the acupoint, silver shaft and coiled handle
        const needle = new THREE.Group();
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0016, 0.0008, 0.055, 6),
          new THREE.MeshStandardMaterial({ color: "#d8dde2", metalness: 0.85, roughness: 0.3 }),
        );
        shaft.position.y = 0.027;
        const handle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.004, 0.004, 0.02, 8),
          new THREE.MeshStandardMaterial({ color: "#c9a24a", metalness: 0.7, roughness: 0.4 }),
        );
        handle.position.y = 0.062;
        needle.add(shaft, handle);
        needle.position.set(x, y, z).addScaledVector(nrm, 0.002);
        needle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
        needle.name = "needle";
        g.add(needle);
        const dot = new THREE.Mesh(
          new THREE.CircleGeometry(0.006, 12),
          new THREE.MeshStandardMaterial({ color: "#c93b3b", roughness: 0.8, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }),
        );
        dot.position.set(x, y, z).addScaledVector(nrm, 0.0022);
        dot.quaternion.setFromUnitVectors(Z, nrm);
        dot.name = "mark";
        g.add(dot);
      } else if (f.guasha || f.shaMarks) {
        // 出痧: red-purple streaks along the scrape, slowly showing through
        const streak = new THREE.Mesh(
          new THREE.CircleGeometry(0.02, 16),
          new THREE.MeshStandardMaterial({
            color: spotIndex % 3 === 0 ? "#7e2a4e" : spotIndex % 3 === 1 ? "#b03050" : "#d94f5f",
            roughness: 0.8, transparent: true, opacity: 0.12, polygonOffset: true, polygonOffsetFactor: -2,
          }),
        );
        streak.scale.set(0.55, 2.6, 1);
        streak.position.set(x, y - 0.03, z).addScaledVector(nrm, 0.0022);
        streak.quaternion.setFromUnitVectors(Z, nrm);
        streak.name = "sha";
        g.add(streak);
      } else if (f.cupping) {
        // the glass cup pressed on, skin sucked up inside it, tinted by what it finds
        const c = buildProp("cuppingCup", this.kind).obj;
        c.scale.setScalar(0.82);
        c.position.set(x, y, z).addScaledVector(nrm, 0.026);
        c.quaternion.setFromUnitVectors(Z, nrm.clone().negate());
        g.add(c);
        const bump = new THREE.Mesh(
          new THREE.SphereGeometry(0.021, 14, 10),
          new THREE.MeshStandardMaterial({ color: MARK_COLORS[spotIndex % MARK_COLORS.length], roughness: 0.55, transparent: true, opacity: 0.92 }),
        );
        bump.scale.set(1, 1, 0.62);
        bump.position.set(x, y, z).addScaledVector(nrm, 0.006);
        bump.quaternion.setFromUnitVectors(Z, nrm);
        bump.name = "mark";
        g.add(bump);
      } else {
        // the round mark left behind, each spot its own colour
        const m = new THREE.Mesh(
          new THREE.CircleGeometry(0.027, 20),
          new THREE.MeshStandardMaterial({ color: MARK_COLORS[spotIndex % MARK_COLORS.length], roughness: 0.75, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }),
        );
        m.position.set(x, y, z).addScaledVector(nrm, 0.0022);
        m.quaternion.setFromUnitVectors(Z, nrm);
        m.name = "mark";
        g.add(m);
        const rim = new THREE.Mesh(
          new THREE.RingGeometry(0.027, 0.031, 20),
          new THREE.MeshStandardMaterial({ color: MARK_COLORS[spotIndex % MARK_COLORS.length], roughness: 0.8, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }),
        );
        rim.position.set(x, y, z).addScaledVector(nrm, 0.002);
        rim.quaternion.setFromUnitVectors(Z, nrm);
        rim.name = "mark";
        g.add(rim);
      }
    });
    bone.add(g); this.bits.set(key, g);
  }
  /* ---- every frame ---- */
  update(dt: number, speed: number, heading: number) {
    const m = this.motion;
    m.update(dt, speed, heading);
    this.clips.apply(dt, m.t, speed, m.pose, m.busy);
    if (this.wearGoal !== this.wear || this.unshod() !== (this.feet !== "shoes") || (this.wear === "swim" && m.pose === "stand" && !m.busy && !(this.fx.cupping || this.fx.cupMarks || this.fx.swim))) this.dressNow();
    for (const p of this.ticks.values()) if (p.obj.visible) p.tick?.(m.t, 1);
    if (this.fx.cupMarks && !this.fx.cupping) for (const c of this.bits.get("cups")?.children ?? []) { const q = (c as THREE.Mesh).material as THREE.MeshStandardMaterial; if (q.opacity > 0.22) q.opacity = Math.max(0.22, q.opacity - dt * 0.012); }
    // 痧痕慢慢顯出來: the sha streaks deepen while scraping, then hold
    if (this.fx.shaMarks) for (const c of this.bits.get("cups")?.children ?? []) {
      if (c.name !== "sha") continue;
      const q = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (q.opacity < 0.88) q.opacity = Math.min(0.88, q.opacity + dt * 0.05);
    }
    // tap target from the hips up to the head, name tag above it
    const lying = isLying(m.pose), a = this.a.copy(m.hipsPos), b = this.b.copy(m.headPos); if (!lying) a.y = Math.max(0.3, a.y - 0.25);
    this.pick.position.addVectors(a, b).multiplyScalar(0.5); b.sub(a); const len = b.length() || 1; this.pick.quaternion.setFromUnitVectors(UP, b.multiplyScalar(1 / len)); this.pick.scale.set(1, (len + 0.42) / 1.34, 1);
    if (this.nameTag.visible) this.nameTag.position.set(m.headPos.x, m.headPos.y + this.above(), m.headPos.z);
    /* Zzz anchors directly above the head in world space, same offset
       for both sleepers, just clear of the nameplate top edge; letters
       render over the plate (renderOrder 40 > 30, no depth test). */
    const zp = this.ticks.get("zzz"); if (zp?.obj.visible) zp.obj.position.set(m.headPos.x, m.headPos.y + this.above() + 0.14, m.headPos.z);
  }
  private above() { return isLying(this.motion.pose) ? 0.36 : this.kind === "shu" || this.outfit === "pajamas" ? 0.46 : 0.45; }
  headTop(out: THREE.Vector3) { const h = this.motion.headPos; return out.set(h.x, h.y + this.above() - 0.1, h.z).applyAxisAngle(UP, this.motion.yaw).add(this.root.position); }
  dispose() {
    this.gone = true;
    this.clips.dispose();
    for (const k of this.keys) { const n = (users.get(k) ?? 1) - 1; users.set(k, n); if (n <= 0) { cache.get(k)?.g.dispose(); cache.delete(k); users.delete(k); } }
    this.motion.dispose(); this.pick.geometry.dispose(); this.nameTag.material.map?.dispose(); this.nameTag.material.dispose(); this.root.removeFromParent();
  }
}
const UP = new THREE.Vector3(0, 1, 0);
void earSdf; void onFace;
export const buildPerson = (kind: PersonKind, o: PersonOptions = {}): Person => new Person(kind, o);
export const buildTuan = (o: PersonOptions = {}) => buildPerson("tuan", { phase: 0, ...o });
export const buildShu = (o: PersonOptions = {}) => buildPerson("shu", { phase: 1.7, ...o });
export { defaultSurface };
