// @ts-nocheck -- a few names are left unused; runs as is
/* Night light for the home and all outing places, made for a phone.
   One small picture seen from above holds, for every spot of the floor plan, how much lamp light arrives, in which colour and from where.
   It is worked out in code when a lamp or a door changes, and walls block it, so a lit bedroom doesn't shine into the hall unless the door is open.
   Every material then needs two texture reads to be lit by any number of lamps: no point lights, no extra shadow maps.
   Soft glows around the lamps are one draw call for all of them. See README.md. */
import * as THREE from "three";
import { C, type ColorName } from "../shared/kit";

export type Box4 = [x0: number, z0: number, x1: number, z1: number];
export interface LampSpec {
  /** world position of the light */ at: [number, number, number];
  /** palette colour name or hex; default glowWarm */ color?: ColorName | string;
  /** 0.3 small table light, 1 room lamp, 1.6 big ceiling light */ power?: number;
  /** how far it reaches on the floor; default grows with power */ reach?: number;
  /** size of the visible lamp, sets the glow around it; 0 = no glow */ size?: number;
  /** e.g. room id, for set() */ group?: string; id?: string;
  /** candle, campfire: 0..1 */ flicker?: number;
  /** the lamp follows this material: as bright as its emissiveIntensity. Found by scan() for lamps that the game switches. */ follow?: THREE.MeshStandardMaterial;
  /** burns by day too (candle, fire) */ always?: boolean;
}
export interface Lamp extends Required<Pick<LampSpec, "at" | "power" | "reach" | "size">> { spec: LampSpec; rgb: THREE.Color; on: number; goal: number; cells: Int32Array; data: Float32Array; seen: number }
export interface Opening { axis: "x" | "z"; at: number; from: number; to: number; /** lower and upper edge of the glass */ sill?: number; head?: number }
export interface Region {
  bounds: Box4;
  /** walls that block light, as lines [x0, z0, x1, z1]; leave gaps where a door stands open or for glass */ walls?: Box4[];
  /** glass that lets moonlight in */ windows?: Opening[];
}
/* ---- what every lit material shares ---- */
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };
const U = { nlA: { value: blank() as THREE.DataTexture }, nlB: { value: blank() as THREE.DataTexture }, nlBox: { value: new THREE.Vector4(0, 0, 1, 1) }, nlK: { value: 0 }, nlT: { value: 0 } };
const PEAK = 4;
/** Make a material react to the lamps. Works on MeshStandardMaterial and its relatives, keeps an onBeforeCompile that is already there. Call it before the first picture, or it compiles twice. */
export function lit(m: THREE.Material): void {
  const s = m as THREE.MeshStandardMaterial; if (!s.isMeshStandardMaterial || s.userData.nightLit) return; s.userData.nightLit = true;
  const before = s.onBeforeCompile, key = s.customProgramCacheKey; let k0 = ""; try { k0 = key.call(s); } catch { k0 = before.toString(); }
  s.onBeforeCompile = (sh, r) => {
    before.call(s, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 nlP;").replace("#include <project_vertex>", `#include <project_vertex>
      { vec4 w = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        nlP = (modelMatrix * w).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 nlP; uniform sampler2D nlA; uniform sampler2D nlB; uniform vec4 nlBox; uniform float nlK;")
      .replace("#include <lights_fragment_end>", /* glsl */ `#include <lights_fragment_end>
      if (nlK > 0.002) {
        vec3 nW = inverseTransformDirection(normal, viewMatrix);
        vec2 at = (nlP.xz + nW.xz * 0.16 - nlBox.xy) * nlBox.zw;
        if (at.x > 0.0 && at.y > 0.0 && at.x < 1.0 && at.y < 1.0) {
          vec3 e = texture2D(nlA, at).rgb; e *= e * ${PEAK.toFixed(1)}; e /= 1.0 + 0.30 * max(e.r, max(e.g, e.b));   // many lamps close together stay warm instead of white
          vec4 b = texture2D(nlB, at); vec3 to = b.xyz * 2.0 - 1.0; float len = length(to), h = b.w * 4.0;
          float face = mix(0.62, 0.22 + 0.90 * max(dot(nW, to / max(len, 0.01)) * 0.85 + 0.15, 0.0), smoothstep(0.0, 0.5, len));
          float dy = nlP.y - h; float tall = 1.25 / (1.0 + dy * dy * 0.85);
          reflectedLight.indirectDiffuse += e * face * tall * nlK * diffuseColor.rgb;
        }
      }`);
  };
  s.customProgramCacheKey = () => `${k0}|night`; s.needsUpdate = true;
}

const hash = (x: number, y: number, z: number) => `${x},${y},${z}`;
const isLamp = (m: THREE.MeshStandardMaterial) => { if (!m.isMeshStandardMaterial || !m.emissive || /glass|pane|mirror|glint|screen|skin|float|drops|pool-/i.test(m.name)) return false; const e = m.emissive; return (e.r > 0.5 && e.g > 0.25 && e.r >= e.b * 1.15) || (/glowCool\|/.test(m.name)); };

export class Night {
  /** glows; add it to the scene once */ readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  private region: Region = { bounds: [0, 0, 1, 1] }; private nx = 1; private nz = 1; private cell: number; private dirty = true; private k = 0; private goal = 0;
  private acc = new Float32Array(0); private moon = new Float32Array(0); private halos: THREE.InstancedMesh | null = null; private glowMats = new Set<THREE.MeshStandardMaterial>(); private last = NaN;
  private lampOn: (l: LampSpec) => boolean = () => true;
  /** direction the moon shines from (towards the moon) and its colour */ moonFrom = new THREE.Vector3(0.42, 0.62, -0.85).normalize(); moonColor = new THREE.Color("#7fa6ff"); moonPower = 0.55;
  constructor(region: Region, o: { /** grid size in units */ cell?: number } = {}) { this.cell = o.cell ?? 0.2; this.group.name = "mv-night-glow"; this.setRegion(region); }

  setRegion(r: Region): void {
    this.region = r; const [x0, z0, x1, z1] = r.bounds; this.nx = Math.max(2, Math.ceil((x1 - x0) / this.cell)); this.nz = Math.max(2, Math.ceil((z1 - z0) / this.cell));
    this.acc = new Float32Array(this.nx * this.nz * 7); this.moon = new Float32Array(this.nx * this.nz * 3); this.castMoon(); this.lamps.forEach((l) => this.cast(l)); this.dirty = true;
  }
  /** walls after a door opened or shut; only lamps near a change are worked out again */
  setWalls(walls: Box4[]): void {
    const old = new Set((this.region.walls ?? []).map(String)), now = new Set(walls.map(String)), diff = [...(this.region.walls ?? []).filter((w) => !now.has(String(w))), ...walls.filter((w) => !old.has(String(w)))];
    this.region = { ...this.region, walls }; for (const l of this.lamps) if (diff.some((w) => Math.hypot((w[0] + w[2]) / 2 - l.at[0], (w[1] + w[3]) / 2 - l.at[2]) < l.reach + 2)) this.cast(l); if (diff.length) this.dirty = true;
  }
  add(s: LampSpec): Lamp {
    const power = s.power ?? 1, l: Lamp = { spec: s, at: s.at, power, reach: s.reach ?? 1.9 + 2.5 * Math.sqrt(power), size: s.size ?? 0.25, rgb: new THREE.Color((C as Record<string, string>)[s.color ?? "glowWarm"] ?? s.color), on: 1, goal: 1, cells: new Int32Array(0), data: new Float32Array(0), seen: -1 };
    this.cast(l); this.lamps.push(l); this.dirty = true; this.halos = null; return l;
  }
  /** switch lamps by id or group, e.g. set("kitchen", 0) */
  set(name: string, on: number): void { for (const l of this.lamps) if (l.spec.id === name || l.spec.group === name) l.goal = on; }

  /** Finds the lamps in finished models by their glowing material, so nobody has to list them: every separate glowing shape becomes a lamp, long strips become several.
      Shapes smaller than `min` (little LEDs) are skipped. `groupAt` names the room of a point. */
  scan(root: THREE.Object3D, o: { min?: number; power?: number; groupAt?: (x: number, z: number) => string | undefined; skip?: (o: THREE.Object3D) => boolean } = {}): Lamp[] {
    root.updateMatrixWorld(true); const found: Lamp[] = [], min = o.min ?? 0.055, G = 0.11, v = new THREE.Vector3(), w = new THREE.Vector3(), M = new THREE.Matrix4();
    root.traverse((q) => {
      const mesh = q as THREE.Mesh; if (!mesh.isMesh || o.skip?.(q)) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      list.forEach((mm, mi) => {
        const m = mm as THREE.MeshStandardMaterial; if (!isLamp(m)) return;
        const shared = / *\|glow$/.test(m.name); if (shared) this.glowMats.add(m);
        const g = mesh.geometry, pos = g.attributes.position; if (!pos) return; const idx = g.index, rng = Array.isArray(mesh.material) ? g.groups.filter((e) => e.materialIndex === mi) : [{ start: 0, count: idx ? idx.count : pos.count }], n = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
        const cells = new Map<string, { s: THREE.Vector3; n: number; lo: THREE.Vector3; hi: THREE.Vector3; done?: boolean; c: [number, number, number] }>();
        for (let inst = 0; inst < n; inst++) {
          M.copy(mesh.matrixWorld); if (n > 1 || (mesh as THREE.InstancedMesh).isInstancedMesh) { const im = new THREE.Matrix4(); (mesh as THREE.InstancedMesh).getMatrixAt(inst, im); M.multiply(im); }
          const mark = (p: THREE.Vector3) => { const c: [number, number, number] = [Math.floor(p.x / G), Math.floor(p.y / G), Math.floor(p.z / G)], key = hash(...c), e = cells.get(key); if (e) { e.s.add(p); e.n++; e.lo.min(p); e.hi.max(p); } else cells.set(key, { s: p.clone(), n: 1, lo: p.clone(), hi: p.clone(), c }); };
          for (const r of rng) for (let i = r.start; i < r.start + r.count; i += 3) { const at = (k: number, out: THREE.Vector3) => out.fromBufferAttribute(pos, idx ? idx.getX(k) : k).applyMatrix4(M); for (let e = 0; e < 3; e++) { at(i + e, v); at(i + ((e + 1) % 3), w); const L = v.distanceTo(w), st = Math.max(1, Math.ceil(L / G)); for (let s = 0; s < st; s++) mark(v.clone().lerp(w, s / st)); } }
        }
        for (const c0 of cells.values()) {
          if (c0.done) continue; c0.done = true; const todo = [c0], sum = new THREE.Vector3(), lo = c0.lo.clone(), hi = c0.hi.clone(), all: typeof todo = []; let cnt = 0;
          while (todo.length) { const c = todo.pop()!; all.push(c); sum.add(c.s); cnt += c.n; lo.min(c.lo); hi.max(c.hi); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) { const e = cells.get(hash(c.c[0] + a, c.c[1] + b, c.c[2] + d)); if (e && !e.done) { e.done = true; todo.push(e); } } }
          const size = hi.clone().sub(lo), big = Math.max(size.x, size.y, size.z), mid = size.x + size.y + size.z - big - Math.min(size.x, size.y, size.z); if (big < min) continue;
          const parts = Math.max(1, Math.round(big / 0.95)), ax = big === size.x ? "x" : big === size.z ? "z" : "y", lum = m.emissive.clone(), pw = (o.power ?? 1) * Math.min(1.25, 0.26 + 1.35 * Math.sqrt(big * Math.max(mid, 0.05))) / Math.sqrt(parts);
          const mx = Math.max(lum.r, lum.g, lum.b); lum.multiplyScalar(1 / Math.max(mx, 0.01));
          for (let p = 0; p < parts; p++) { const at = lo.clone().add(hi).multiplyScalar(0.5); if (parts > 1) at[ax] = lo[ax] + ((p + 0.5) / parts) * size[ax]; found.push(this.add({ at: [at.x, at.y, at.z], color: `#${lum.getHexString()}`, power: /glowCool/.test(m.name) ? pw * 0.35 : pw, size: Math.min(big / parts, 0.6), group: o.groupAt?.(at.x, at.z), follow: shared ? undefined : m })); }
        }
      });
    });
    return found;
  }
  /** make everything below `root` react to the lamps */
  light(root: THREE.Object3D): void { root.traverse((q) => { const m = (q as THREE.Mesh).material; if (m && q.parent !== this.group) (Array.isArray(m) ? m : [m]).forEach(lit); }); }

  /** Every frame. t seconds, night true / false (or 0..1): fades over about a second. */
  update(t: number, night: boolean | number): void {
    const dt = Number.isFinite(this.last) ? Math.min(Math.max(t - this.last, 0), 0.1) : 10; this.last = t; this.goal = +night;
    const was = this.k; this.k += (this.goal - this.k) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(this.goal - this.k) < 0.004) this.k = this.goal;
    for (const m of this.glowMats) m.emissiveIntensity = 0.38 + 0.92 * this.k;
    for (const l of this.lamps) {
      const f = l.spec.follow, want = l.goal * (f ? Math.min(1, f.emissiveIntensity) * (l.spec.always ? 1 : 1) : 1); if (Math.abs(want - l.on) > 0.004) { l.on += (want - l.on) * (1 - Math.exp(-dt * 9)); if (Math.abs(want - l.on) < 0.01) l.on = want; } if (Math.abs(l.on - l.seen) > 0.012 || (l.on !== l.seen && l.on === want)) this.dirty = true;
    }
    if (this.dirty) this.compose();
    U.nlK.value = this.k * 0.94 + 0.06; if (U.nlA.value !== this.texA) this.show();
    this.glows(t); void was;
  }
  /** use this night's plan (one is active at a time: call it when the camera moves from the home to a place) */
  show(): void { const [x0, z0] = this.region.bounds; U.nlA.value = this.texA; U.nlB.value = this.texB; U.nlBox.value.set(x0, z0, 1 / (this.nx * this.cell), 1 / (this.nz * this.cell)); }
  private texA!: THREE.DataTexture; private texB!: THREE.DataTexture;

  /* ---- light seen from above ---- */
  private blocked(ax: number, az: number, bx: number, bz: number, walls: Box4[]): boolean {
    for (const w of walls) { const rx = bx - ax, rz = bz - az, sx = w[2] - w[0], sz = w[3] - w[1], d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) continue; const q = ((w[0] - ax) * sz - (w[1] - az) * sx) / d, u = ((w[0] - ax) * rz - (w[1] - az) * rx) / d; if (q > 0.0 && q < 1.0 && u >= 0 && u <= 1) return true; }
    return false;
  }
  private cast(l: Lamp): void {
    const [x0, z0] = this.region.bounds, R = l.reach, [lx, ly, lz] = l.at, c = this.cell, cells: number[] = [], data: number[] = [];
    const near = (this.region.walls ?? []).filter((w) => Math.min(w[0], w[2]) < lx + R && Math.max(w[0], w[2]) > lx - R && Math.min(w[1], w[3]) < lz + R && Math.max(w[1], w[3]) > lz - R);
    const i0 = Math.max(0, Math.floor((lx - R - x0) / c)), i1 = Math.min(this.nx - 1, Math.ceil((lx + R - x0) / c)), j0 = Math.max(0, Math.floor((lz - R - z0) / c)), j1 = Math.min(this.nz - 1, Math.ceil((lz + R - z0) / c));
    // a lamp is not a point: four points give soft edges at doors
    const s = Math.max(0.06, Math.min(l.size * 0.4, 0.16)), from = [[s, 0], [-s, 0], [0, s], [0, -s]].filter(([a, b]) => !this.blocked(lx, lz, lx + a!, lz + b!, near)); if (!from.length) from.push([0, 0]);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * c, z = z0 + (j + 0.5) * c, dx = lx - x, dz = lz - z, d2 = dx * dx + dz * dz; if (d2 > R * R) continue;
      let see = 0; for (const [a, b] of from) if (!near.length || !this.blocked(x, z, lx + a!, lz + b!, near)) see++; if (!see) continue; see /= from.length;
      const h = Math.max(ly - 0.35, 0.25), fall = 1 - d2 / (R * R), e = see * l.power * 1.45 * fall * fall / (1 + 0.55 * (d2 + h * h * 0.5)), len = Math.hypot(dx, h, dz);
      cells.push(j * this.nx + i); data.push(e, dx / len, h / len, dz / len);
    }
    l.cells = Int32Array.from(cells); l.data = Float32Array.from(data); l.seen = -1;
  }
  private castMoon(): void {
    const { windows, walls = [], bounds: [x0, z0] } = this.region, M = this.moonFrom, flat = Math.hypot(M.x, M.z), c = this.cell; this.moon.fill(0); if (!windows?.length || flat < 0.01) return;
    const dx = M.x / flat, dz = M.z / flat, rise = M.y / flat, S = [-0.33, 0, 0.33];
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      let hit = 0; for (const a of S) for (const b of S) { const x = x0 + (i + 0.5 + a) * c, z = z0 + (j + 0.5 + b) * c;
        for (const w of windows) { const s = w.axis === "x" ? (w.at - z) / dz : (w.at - x) / dx; if (!(s > 0.02) || s > 6) continue; const u = w.axis === "x" ? x + dx * s : z + dz * s, y = s * rise; if (u < w.from || u > w.to || y < (w.sill ?? 0.1) || y > (w.head ?? 2.0)) continue; if (this.blocked(x, z, x + dx * (s - 0.02), z + dz * (s - 0.02), walls)) continue; hit++; break; } }
      const q = (j * this.nx + i) * 3, e = (hit / 9) * this.moonPower; this.moon[q] = this.moonColor.r * e; this.moon[q + 1] = this.moonColor.g * e; this.moon[q + 2] = this.moonColor.b * e;
    }
  }
  private compose(): void {
    const n = this.nx * this.nz, A = this.acc; A.fill(0);
    for (const l of this.lamps) { l.seen = l.on; if (l.on < 0.004) continue; const { r, g, b } = l.rgb, D = l.data, h = l.at[1]; for (let i = 0, q = 0; i < l.cells.length; i++, q += 4) { const e = D[q]! * l.on, o = l.cells[i]! * 7; A[o] = A[o]! + e * r; A[o + 1] = A[o + 1]! + e * g; A[o + 2] = A[o + 2]! + e * b; A[o + 3] = A[o + 3]! + e * D[q + 1]!; A[o + 4] = A[o + 4]! + e * D[q + 2]!; A[o + 5] = A[o + 5]! + e * D[q + 3]!; A[o + 6] = A[o + 6]! + e * h; } }
    const make = (t: THREE.DataTexture | undefined): THREE.DataTexture => { if (t && t.image.width === this.nx && t.image.height === this.nz) return t; t?.dispose(); const q = new THREE.DataTexture(new Uint8Array(n * 4), this.nx, this.nz, THREE.RGBAFormat); q.magFilter = q.minFilter = THREE.LinearFilter; return q; };
    this.texA = make(this.texA); this.texB = make(this.texB); const a = this.texA.image.data as Uint8Array, b = this.texB.image.data as Uint8Array, by = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
    for (let i = 0; i < n; i++) {
      const o = i * 7, q = i * 4, m = i * 3, r = A[o]! + this.moon[m]!, g = A[o + 1]! + this.moon[m + 1]!, bl = A[o + 2]! + this.moon[m + 2]!, moon = this.moon[m + 2]!, w = Math.max(A[o]!, A[o + 1]!, A[o + 2]!) + moon;
      a[q] = by(Math.sqrt(r / PEAK)); a[q + 1] = by(Math.sqrt(g / PEAK)); a[q + 2] = by(Math.sqrt(bl / PEAK)); a[q + 3] = 255;
      if (w > 1e-5) { const M = this.moonFrom; b[q] = by(((A[o + 3]! + M.x * moon) / w) * 0.5 + 0.5); b[q + 1] = by(((A[o + 4]! + M.y * moon) / w) * 0.5 + 0.5); b[q + 2] = by(((A[o + 5]! + M.z * moon) / w) * 0.5 + 0.5); b[q + 3] = by((A[o + 6]! + 0.3 * moon) / w / 4); } else { b[q] = b[q + 2] = 128; b[q + 1] = 230; b[q + 3] = 50; }
    }
    this.texA.needsUpdate = this.texB.needsUpdate = true; this.dirty = false; this.show();
  }

  /* ---- soft glow around each lamp ---- */
  private glows(t: number): void {
    if (!this.halos) {
      this.group.clear(); const list = this.lamps.filter((l) => l.size > 0); if (!list.length) return;
      const g = new THREE.PlaneGeometry(1, 1), lv = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); lv.setUsage(THREE.DynamicDrawUsage); g.setAttribute("level", lv);
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
        vertexShader: /* glsl */ `attribute float level; varying vec2 vU; varying vec3 vC; varying float vL;
          void main() { vU = uv * 2.0 - 1.0; vC = instanceColor; vL = level; vec4 c = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0); float s = instanceMatrix[0].x * (0.7 + 0.3 * level);
            c.xyz *= 1.0 - (0.10 + s * 0.22) / max(length(c.xyz), 0.5); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
        fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vC; varying float vL; void main() { float d = length(vU); if (d > 1.0 || vL < 0.01) discard; float a = 1.0 - d; gl_FragColor = vec4(vC * (a * a * 0.19 + a * a * a * 0.09) * vL, 1.0);\n#include <colorspace_fragment>\n}` });
      const h = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(); h.frustumCulled = false; h.renderOrder = 20; h.name = "glows"; h.userData.lamps = list;
      list.forEach((l, i) => { const s = l.size * 2.6 + 0.42; M.makeScale(s, s, s).setPosition(...l.at); h.setMatrixAt(i, M); h.setColorAt(i, l.rgb); }); this.halos = h; this.group.add(h);
    }
    const h = this.halos, lv = h.geometry.attributes.level as THREE.InstancedBufferAttribute; let any = false;
    (h.userData.lamps as Lamp[]).forEach((l, i) => { const f = l.spec.flicker ?? 0, w = f ? 1 - f * (0.16 + 0.16 * Math.sin(t * 9.1 + i * 7) * Math.sin(t * 5.3 + i * 3)) : 1, v = l.on * (l.spec.always ? 0.35 + 0.65 * this.k : this.k) * w * Math.min(1, 0.45 + l.power * 0.5); if (v > 0.01) any = true; lv.setX(i, v); }); lv.needsUpdate = true; h.visible = any;
  }
  dispose(): void { this.texA?.dispose(); this.texB?.dispose(); this.halos?.geometry.dispose(); (this.halos?.material as THREE.Material | undefined)?.dispose(); this.group.removeFromParent(); }
}

/* ------------------------------------------------ the home ------------------------------------------------ */
interface RoomsFile { home: { x1: number; z1: number; x2: number; z2: number }; rooms: { id: string; rects: number[][] }[]; walls: { id: string; axis: string; at: number; from: number; to: number; kind: string; openings: { id: string; from: number; to: number; kind: string }[] }[] }
/** Region for shared/rooms.json. `open` lists the ids of doors that stand open; open passages and glass always let light through. */
export function homeRegion(rooms: RoomsFile, open: ReadonlySet<string> = new Set()): Region {
  const walls: Box4[] = [], windows: Opening[] = [], push = (ax: string, at: number, a: number, b: number) => { if (b - a > 0.01) walls.push(ax === "x" ? [a, at, b, at] : [at, a, at, b]); };
  for (const w of rooms.walls) {
    if (w.kind === "glass") { const n = Math.max(1, Math.round((w.to - w.from) / 1.5)), l = (w.to - w.from) / n; for (let i = 0; i < n; i++) windows.push({ axis: w.axis as "x", at: w.at, from: w.from + i * l + 0.2, to: w.from + (i + 1) * l - 0.2, sill: 0.35, head: 1.9 }); continue; } if (w.kind !== "solid") continue;
    const gaps = w.openings.filter((o) => o.kind === "open" || o.kind === "glass-slider" || open.has(o.id)).sort((a, b) => a.from - b.from); let at = w.from; for (const g of gaps) { push(w.axis, w.at, at, g.from); at = g.to; } push(w.axis, w.at, at, w.to);
  }
  const h = rooms.home; return { bounds: [h.x1 - 3, h.z1 - 3, h.x2 + 3, h.z2 + 4], walls, windows };
}
export const roomAt = (rooms: RoomsFile) => (x: number, z: number): string | undefined => rooms.rooms.find((r) => r.rects.some((q) => x >= q[0]! && x <= q[2]! && z >= q[1]! && z <= q[3]!))?.id;

/** Rooms with too little lamp light get one soft light under the ceiling, without a visible lamp, so that nobody disappears in the dark. Its group is the room id. Call it after scan(). */
export function fillRooms(night: Night, rooms: RoomsFile, o: { skip?: string[]; level?: number } = {}): Lamp[] {
  const out: Lamp[] = [], want = o.level ?? 0.045;
  for (const r of rooms.rooms) { if (o.skip?.includes(r.id) || r.id === "balcony") continue;
    for (const [a, b, c, d] of r.rects as Box4[]) { const area = (c - a) * (d - b), nx = Math.max(1, Math.round((c - a) / 5.5)), nz = Math.max(1, Math.round((d - b) / 5.5));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = a + ((i + 0.5) / nx) * (c - a), z = b + ((j + 0.5) / nz) * (d - b), have = night.lamps.reduce((s, l) => { const q = Math.hypot(l.at[0] - x, l.at[2] - z), inside = l.at[0] > a && l.at[0] < c && l.at[2] > b && l.at[2] < d; return s + (inside && q < 3.4 ? l.power * (1 - q / 3.4) : 0); }, 0), need = want * (area / (nx * nz)) - have * 0.8; if (need > 0.12) out.push(night.add({ at: [x, 1.9, z], color: "#ffd2a0", power: Math.min(need, 0.8), reach: 4.6, size: 0, group: r.id })); } } }
  return out;
}

/* ------------------------------------------------ sky, sun and air ------------------------------------------------ */
/** Values for the scene's own lights. k 0 = day, 1 = night; mix them with look(k). */
export const LOOK = {
  day: { background: "#efe4d2", hemiSky: "#fff6ea", hemiGround: "#cbb396", hemi: 0.7, sun: "#fff0d6", sunPower: 2.1, env: 0.45, exposure: 1.05 },
  night: { background: "#232a44", hemiSky: "#8a9de0", hemiGround: "#554a5e", hemi: 0.36, sun: "#8fadff", sunPower: 0.50, env: 0.08, exposure: 1.05 },
} as const;
export function look(k: number): { background: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; hemi: number; sun: THREE.Color; sunPower: number; env: number; exposure: number } {
  const a = LOOK.day, b = LOOK.night, c = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k), n = (x: number, y: number) => x + (y - x) * k;
  return { background: c(a.background, b.background), hemiSky: c(a.hemiSky, b.hemiSky), hemiGround: c(a.hemiGround, b.hemiGround), hemi: n(a.hemi, b.hemi), sun: c(a.sun, b.sun), sunPower: n(a.sunPower, b.sunPower), env: n(a.env, b.env), exposure: n(a.exposure, b.exposure) };
}
