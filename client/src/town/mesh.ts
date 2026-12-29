import * as THREE from "three";
import { cyl, sph, type ColorName, C } from "../parts/shared/kit";
import { softBox } from "../shellMesh";
import { SKY } from "../stage";

/* ------------------------------------------------------------------ */
/* What the town is made of: triangles with a colour, a finish and a    */
/* number for the house and for the door leaf they belong to. One       */
/* material draws all of it, so a house is one draw call. A house opens */
/* like a doll's house by cutting it away from the top; what stands     */
/* between the camera and the two gets a soft round hole.               */
/* ------------------------------------------------------------------ */

export const MAX_LEAVES = 40;
export const MAX_HOUSES = 20;
/** Finish: roughness, metalness, light. `glow` 1 = a lamp; `pane` = a window, 0..1 = how brightly lit in the evening. */
export interface Finish { rough?: number; metal?: number; glow?: number; pane?: number }
export type Paint = ColorName | `#${string}`;
type P3 = readonly [number, number, number];
/** Height above which a house that is all there is cut: nothing is that high. */
export const WHOLE = 30;

const VERT = `
attribute vec3 aSurf; attribute vec2 aPart; varying vec3 vSurf; varying vec3 vAt; varying float vCut;
uniform vec4 uMove[${MAX_LEAVES}]; uniform vec4 uPivot[${MAX_LEAVES}]; uniform float uCut[${MAX_HOUSES}];
`;
const VERT_NORMAL = `
{ float a = uMove[int(aPart.x + 0.5)].w; float c = cos(a), s = sin(a);
  objectNormal = vec3(c * objectNormal.x + s * objectNormal.z, objectNormal.y, c * objectNormal.z - s * objectNormal.x); }
`;
const VERT_POS = `
{ int pi = int(aPart.x + 0.5); vec4 o = uMove[pi]; vec3 p = uPivot[pi].xyz; float c = cos(o.w), s = sin(o.w);
  vec3 q = transformed - p; transformed = p + vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x) + o.xyz;
  vSurf = aSurf; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vCut = uCut[int(aPart.y + 0.5)]; }
`;
const FRAG = `
varying vec3 vSurf; varying vec3 vAt; varying float vCut; uniform float uNight; uniform vec4 uFocus; uniform vec3 uSky;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
/** The world ends softly: grass and roads turn into the sky some way outside the town. */
export const EDGE = "smoothstep(2.0, 30.0, length(max(abs(AT - vec2(1.0, 13.0)) - vec2(64.0, 42.0), 0.0)))";
/** The round hole: only what is clearly nearer than the people, and only close to the line of sight. */
const HOLE = `
if (vAt.y > vCut) discard;
if (uFocus.w > 0.0) {
  vec4 f = viewMatrix * vec4(uFocus.xyz, 1.0); vec4 q = viewMatrix * vec4(vAt, 1.0);
  float nearer = smoothstep(1.4, 2.6, q.z - f.z);
  float off = length(q.xy / max(-q.z, 0.05) - f.xy / max(-f.z, 0.05)) / min(uFocus.w, 3.4 / max(-f.z, 0.05));
  float gone = nearer * (1.0 - smoothstep(0.55, 1.0, off)) * smoothstep(0.03, 0.5, vAt.y) * (1.0 - smoothstep(38.0, 50.0, -f.z));
  if (gone > 0.02 && grain(gl_FragCoord.xy) < gone * 0.94) discard;
}
`;

export class TownPaint {
  readonly move = Array.from({ length: MAX_LEAVES }, () => new THREE.Vector4(0, 0, 0, 0));
  readonly pivot = Array.from({ length: MAX_LEAVES }, () => new THREE.Vector4(0, 0, 0, 0));
  readonly cut = Array.from({ length: MAX_HOUSES }, () => WHOLE);
  /** x, y, z of the people somebody looks at; w = half the width of the hole (as part of the distance), 0 = none. */
  readonly focus = new THREE.Vector4();
  private readonly uniforms = { uMove: { value: this.move }, uPivot: { value: this.pivot }, uCut: { value: this.cut }, uFocus: { value: this.focus },
    uNight: SKY.night, uSky: SKY.colour };
  readonly solid: THREE.MeshStandardMaterial;
  /** The same for what lies on the ground: nobody ever has to see through it, and the graphics chip can skip what is hidden behind it. */
  readonly flat: THREE.MeshStandardMaterial;
  readonly depth: THREE.MeshDepthMaterial;
  private leaves = 1; // leaf 0 never moves

  constructor(readonly signs: SignSheet) {
    this.solid = this.surface(HOLE, "town");
    this.flat = this.surface("", "town-ground");
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.depth.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = VERT + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_POS}`);
      sh.fragmentShader = `varying vec3 vAt; varying float vCut;\n${sh.fragmentShader}`.replace("#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif (vAt.y > vCut) discard;");
    };
    this.depth.customProgramCacheKey = () => "town-depth";
  }
  private surface(hole: string, name: string): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.signs.texture });
    m.name = name;
    m.shadowSide = THREE.DoubleSide; // the houses are hollow
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = VERT + sh.vertexShader
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${VERT_NORMAL}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_POS}`);
      sh.fragmentShader = FRAG + sh.fragmentShader
        .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${hole}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          float lit = max(0.0, vSurf.z - 2.0); float pane = step(1.9, vSurf.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.07, 0.1, 0.17), vec3(1.0, 0.72, 0.4), lit), pane * uNight);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.x;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurf.y;")
        .replace("#include <emissivemap_fragment>", `
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          totalEmissiveRadiance += diffuseColor.rgb * (min(vSurf.z, 1.0) * (1.0 - pane) * mix(0.15, 1.5, uNight) + pane * mix(0.12, 0.15 + lit, uNight));
          totalEmissiveRadiance += diffuseColor.rgb * 0.14 * (1.0 - abs(up.y)) * (1.0 - 0.7 * uNight);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.7, 0.94), uNight * (1.0 - pane));`)
        .replace("#include <colorspace_fragment>", `#include <colorspace_fragment>
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, ${EDGE.replace("AT", "vAt.xz")});`);
    };
    m.customProgramCacheKey = () => name;
    return m;
  }
  /** A door leaf that turns around this point, or slides. */
  leaf(x: number, y: number, z: number): number {
    if (this.leaves >= MAX_LEAVES) throw new Error("too many doors");
    this.pivot[this.leaves]!.set(x, y, z, 0);
    return this.leaves++;
  }
  mesh(b: Bricks, name: string, flat = false): THREE.Mesh {
    const m = new THREE.Mesh(b.build(), flat ? this.flat : this.solid);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = this.depth;
    m.raycast = () => undefined; // taps are looked up by the door, not by triangles
    return m;
  }
}

/* ---- signs: one picture for all of them ---- */
const FONT = `"PingFang TC","PingFang SC","Microsoft JhengHei","Noto Sans TC","WenQuanYi Zen Hei",sans-serif`;
export interface SignLook { bg: string; fg: string; /** thin line inside the edge */ line?: string; /** second, smaller row */ sub?: string;
  /** round corners in px, default 0 */ round?: number; draw?: (g: CanvasRenderingContext2D, w: number, h: number) => void }
export class SignSheet {
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private x = 16;
  private y = 0;
  private row = 0;
  /** Width and height of the picture. */
  static readonly SIZE = 1024;
  static readonly HIGH = 1280;
  constructor() {
    const c = document.createElement("canvas");
    c.width = SignSheet.SIZE; c.height = SignSheet.HIGH;
    this.g = c.getContext("2d")!;
    this.g.fillStyle = "#ffffff"; // everything that is no sign takes its colour from here
    this.g.fillRect(0, 0, SignSheet.SIZE, SignSheet.HIGH);
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }
  /** Writes a sign of this shape (width by height, any unit) and returns where it is in the picture: u1, v1, u2, v2. */
  add(text: string, w: number, h: number, look: SignLook): [number, number, number, number] {
    const N = SignSheet.SIZE, M = SignSheet.HIGH, k = Math.min(420 / w, 128 / h), pw = Math.round(w * k), ph = Math.round(h * k);
    if (this.x + pw + 6 > N) { this.x = 16; this.y += this.row + 6; this.row = 0; }
    if (this.y + ph > M) throw new Error("the sheet of signs is full");
    const { g, x, y } = this;
    g.save();
    g.translate(x, y);
    g.beginPath(); g.rect(-2, -2, pw + 4, ph + 4); g.clip();
    g.fillStyle = look.bg; g.fillRect(-2, -2, pw + 4, ph + 4);
    if (look.line) { g.strokeStyle = look.line; g.lineWidth = Math.max(2, ph * 0.035); const e = ph * 0.075; g.strokeRect(e, e, pw - 2 * e, ph - 2 * e); }
    look.draw?.(g, pw, ph);
    g.fillStyle = look.fg; g.textAlign = "center"; g.textBaseline = "middle";
    const write = (s: string, size: number, cy: number) => { let q = size; do {
        g.font = `700 ${q}px ${FONT}`; q -= 2; } while (q > 8 && g.measureText(s).width > pw * 0.86); g.fillText(s, pw / 2, cy); };
    if (text) write(text, ph * (look.sub ? 0.5 : 0.62), ph * (look.sub ? 0.4 : 0.53));
    if (look.sub) write(look.sub, ph * 0.2, ph * 0.79);
    g.restore();
    this.texture.needsUpdate = true;
    this.x += pw + 6;
    this.row = Math.max(this.row, ph);
    return [x / N, 1 - (y + ph) / M, (x + pw) / N, 1 - y / M];
  }
}

/* ---- triangles ---- */
const tint = new THREE.Color();
export const paint = (c: Paint): THREE.Color => tint.set(c.startsWith("#") ? c : C[c as ColorName]);
const V = new THREE.Vector3();
const NM = new THREE.Matrix3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();

/** Collects one house (or the street). Positions are in its own axes and moved by `origin`. */
export class Bricks {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly surf: number[] = [];
  private readonly uv: number[] = [];
  private readonly part: number[] = [];
  private readonly idx: number[] = [];
  /** Door leaf everything that follows belongs to; 0 = fixed. */
  leaf = 0;
  constructor(readonly house = 0, readonly origin: readonly [number, number] = [0, 0]) {}
  get triangles(): number { return this.idx.length / 3; }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, f: Finish, u = 0.004, v = 0.996): void {
    this.pos.push(x + this.origin[0], y, z + this.origin[1]);
    this.nor.push(nx, ny, nz);
    this.col.push(c.r, c.g, c.b);
    this.surf.push(f.rough ?? 0.85, f.metal ?? 0, f.pane !== undefined ? 2 + f.pane : f.glow ?? 0);
    this.uv.push(u, v);
    this.part.push(this.leaf, this.house);
  }
  static at(at: P3, rot: P3 = [0, 0, 0], scale: P3 | number = 1): THREE.Matrix4 {
    return new THREE.Matrix4().compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(rot[0], rot[1], rot[2])),
      typeof scale === "number" ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale));
  }
  /** Any shape. `shade` may change the colour per vertex (position in the shape's own space). */
  put(g: THREE.BufferGeometry, m: THREE.Matrix4, colour: Paint, f: Finish = {}, shade?: (c: THREE.Color, x: number, y: number, z: number) => void): this {
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), base = this.pos.length / 3, own = paint(colour).clone(), c = new THREE.Color(),
      nor = new THREE.Vector3();
    NM.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i);
      c.copy(own);
      shade?.(c, V.x, V.y, V.z);
      V.applyMatrix4(m);
      nor.fromBufferAttribute(n, i).applyMatrix3(NM).normalize();
      this.vertex(V.x, V.y, V.z, nor.x, nor.y, nor.z, c, f);
    }
    const flip = m.determinant() < 0, ix = g.index, count = ix ? ix.count : p.count;
    for (let i = 0; i < count; i += 3) {
      const a = base + (ix ? ix.getX(i) : i), b = base + (ix ? ix.getX(i + 1) : i + 1), d = base + (ix ? ix.getX(i + 2) : i + 2);
      if (flip) this.idx.push(a, d, b); else this.idx.push(a, b, d);
    }
    return this;
  }
  /** Box with soft edges, 44 triangles; `at` is its middle. */
  box(w: number, h: number, d: number, at: P3, colour: Paint, f: Finish = {}, r = 0.03, rot?: P3): this {
    return this.put(softBox(w, h, d, r), Bricks.at(at, rot), colour, f);
  }
  /** Box standing on the height y. */
  block(w: number, h: number, d: number, x: number, y: number, z: number, colour: Paint, f: Finish = {}, r = 0.03): this {
    return this.box(w, h, d, [x, y + h / 2, z], colour, f, r); }
  rod(r: number, h: number, at: P3, colour: Paint, f: Finish = {}, rot?: P3, r2 = r, seg = 10): this {
    return this.put(cyl(r2, r, h, seg), Bricks.at(at, rot), colour, f); }
  ball(r: number, at: P3, colour: Paint, f: Finish = {}, scale: P3 | number = 1, seg = 12): this {
    return this.put(sph(r, seg, Math.max(6, Math.round(seg * 0.7))), Bricks.at(at, [0, 0, 0], scale), colour, f); }
  /** One flat polygon, corners counter-clockwise seen from its front. */
  face(pts: readonly P3[], colour: Paint, f: Finish = {}, uvs?: readonly (readonly [number, number])[]): this {
    const base = this.pos.length / 3, c = paint(colour).clone();
    const [a, b, d] = pts as [P3, P3, P3];
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    pts.forEach((p, i) => this.vertex(p[0], p[1], p[2], n.x, n.y, n.z, c, f, uvs?.[i]?.[0], uvs?.[i]?.[1]));
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(base, base + i, base + i + 1);
    return this;
  }
  /** Flat rectangle on the ground, seen from above. */
  floor(x1: number, z1: number, x2: number, z2: number, y: number, colour: Paint, f: Finish = {}): this {
    return this.face([[x1, y, z2], [x2, y, z2], [x2, y, z1], [x1, y, z1]], colour, f); }
  /** The written face of a sign: middle, size, turned by `ry` (0 = towards the street). Put a board behind it yourself. */
  sign(uv: readonly [number, number, number, number], w: number, h: number, at: P3, ry = 0, f: Finish = { rough: 0.6, glow: 0.35 }): this {
    const c = Math.cos(ry), s = Math.sin(ry), q = (dx: number, dy: number): P3 => [at[0] + dx * c, at[1] + dy, at[2] - dx * s];
    const [u1, v1, u2, v2] = uv;
    return this.face([q(-w / 2, -h / 2), q(w / 2, -h / 2), q(w / 2, h / 2), q(-w / 2, h / 2)], "#ffffff", f, [[u1, v1], [u2, v1], [u2, v2], [u1, v2]]);
  }
  build(): THREE.BufferGeometry {
    const { pos, nor, col, surf, uv, part } = this;
    return toGeometry([["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["aSurf", surf, 3], ["uv", uv, 2], ["aPart", part, 2]], this.idx);
  }
}
function toGeometry(lists: readonly (readonly [string, number[], number])[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of lists) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Round lights on the ground under the lamps: one see-through layer, there in the evening only. */
export function lightDiscs(spots: readonly (readonly [number, number, number])[], y: (x: number, z: number) => number): THREE.Mesh {
  const pos: number[] = [], rim: number[] = [], idx: number[] = [], N = 14;
  for (const [x, z, r] of spots) {
    const o = pos.length / 3, h = y(x, z) + 0.02;
    pos.push(x, h, z); rim.push(0);
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; pos.push(x + Math.cos(a) * r, h, z + Math.sin(a) * r); rim.push(1);
      if (i) idx.push(o, o + i + 1, o + i); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aRim", new THREE.Float32BufferAttribute(rim, 1));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: SKY.night },
    vertexShader: "attribute float aRim; varying float vRim; void main() { vRim = aRim; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying float vRim; uniform float uNight; void main() { float k = 1.0 - vRim; gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * k * k * 0.42 * uNight, 1.0); }",
  });
  m.name = "town-light";
  const mesh = new THREE.Mesh(g, m);
  mesh.name = "town-lights";
  mesh.renderOrder = 2;
  mesh.raycast = () => undefined;
  return mesh;
}
