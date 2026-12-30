import * as THREE from "three";
import { KEY_DIR, SKY } from "./stage";

/* ------------------------------------------------------------------ */
/* The house is two meshes: one solid, one glass. Every vertex carries */
/* its colour, finish and the number of the part it belongs to; a part */
/* (a stretch of wall, a door leaf, a tree) moves by changing two      */
/* numbers in a list instead of being an object of its own.            */
/* ------------------------------------------------------------------ */

const MAX_PARTS = 86;

const VERT_HEAD = `
attribute float aPart; attribute vec3 aSurf; varying vec3 vSurf; varying float vShellY;
uniform vec4 uMove[${MAX_PARTS}]; uniform vec4 uPivot[${MAX_PARTS}];
`;
const VERT_NORMAL = `
{ float a = uMove[int(aPart + 0.5)].w; float c = cos(a), s = sin(a);
  objectNormal = vec3(c * objectNormal.x + s * objectNormal.z, objectNormal.y, c * objectNormal.z - s * objectNormal.x); }
`;
const VERT_POS = `
{ int pi = int(aPart + 0.5); vec4 o = uMove[pi]; vec4 p = uPivot[pi]; float c = cos(o.w), s = sin(o.w);
  vec3 q = (transformed - p.xyz) * p.w;
  transformed = p.xyz + vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x) + o.xyz; }
`;

/** Light walls throw back light: without it they would look grey, most of all the ones turned away from the key light. */
const BOUNCE = `(0.17 + 0.2 * clamp(0.5 - dot(wallN, vec3(${KEY_DIR.toArray().map((v) => v.toFixed(4)).join(", ")})), 0.0, 1.0))
  * (1.0 - abs(wallN.y)) * vec3(1.0, 0.97, 0.92) * (1.0 - 0.65 * uNight)`;

export class Parts {
  readonly move: THREE.Vector4[] = Array.from({ length: MAX_PARTS }, () => new THREE.Vector4(0, 0, 0, 0));
  readonly pivot: THREE.Vector4[] = Array.from({ length: MAX_PARTS }, () => new THREE.Vector4(0, 0, 0, 1));
  /** Part 0 never moves. */
  private used = 1;
  private readonly uniforms = { uMove: { value: this.move }, uPivot: { value: this.pivot }, uNight: SKY.night };

  /** Turning and growing happen around the pivot. */
  add(x = 0, y = 0, z = 0): number {
    if (this.used >= MAX_PARTS) throw new Error("too many moving parts");
    this.pivot[this.used]!.set(x, y, z, 1);
    return this.used++;
  }

  private inject(material: THREE.Material, fragment?: (src: string) => string, extra = ""): void {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = VERT_HEAD + shader.vertexShader
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${VERT_NORMAL}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_POS} vSurf = aSurf; ${extra}`);
      if (fragment) shader.fragmentShader = fragment(`varying vec3 vSurf; uniform float uNight;\n${shader.fragmentShader}`);
    };
  }

  /**
   * aSurf = roughness, metalness, glow (lamps: faint by day, bright at night).
   * Indoors gets a warm lamp glow at night, the garden a deeper dark.
   */
  solid(indoors: boolean): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true });
    const name = indoors ? "shell-solid" : "shell-garden";
    m.name = name;
    this.inject(
      m,
      (f) => f
        .replace("#include <common>", "#include <common>\nvarying float vShellY;")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.x;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = max(0.0, vSurf.y);")
        .replace("#include <emissivemap_fragment>", `vec3 wallN = inverseTransformDirection(normal, viewMatrix);
          totalEmissiveRadiance += diffuseColor.rgb * (vSurf.z * mix(0.15, 1.5, uNight)${
          indoors ? ` + vec3(0.05, 0.035, 0.02) * uNight + ${BOUNCE}` : ""});${indoors ? "" : " diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.68, 0.92), uNight);"}`)
        .replace(
          "#include <dithering_fragment>",
          `${indoors ? "float seamAo = mix(0.89, 1.0, smoothstep(0.0, 0.28, vShellY)); gl_FragColor.rgb *= mix(1.0, seamAo, 1.0 - abs(wallN.y));" : ""}
          #include <dithering_fragment>`,
        ),
      "vShellY = transformed.y;",
    );
    m.customProgramCacheKey = () => `${name}-v2`;
    return m;
  }
  /** aSurf.z = 1 for window panes: pale by day, deep blue in the evening. */
  glass(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.name = "shell-glass";
    this.inject(m, (f) => f
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor = mix(diffuseColor, vec4(0.05, 0.085, 0.16, 0.6), vSurf.z * uNight);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.x;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * mix(0.22, 0.5, uNight);"));
    m.customProgramCacheKey = () => "shell-glass";
    return m;
  }
  /** For the shadow of the solid mesh, so it moves along. Faces with metalness below 0 cast none. */
  depth(): THREE.MeshDepthMaterial {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.inject(m, undefined, "if (aSurf.y < -0.5) transformed = vec3(0.0, -60.0, 0.0);");
    m.customProgramCacheKey = () => "shell-depth";
    return m;
  }
}

export interface Finish { rough?: number; metal?: number; glow?: number; alpha?: number }
type P2 = [number, number];
type P3 = [number, number, number];

/** Collects triangles with their colour, finish and part, and turns them into one geometry. */
export class Soup {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly surf: number[] = [];
  private readonly part: number[] = [];
  private readonly idx: number[] = [];
  private readonly v = new THREE.Vector3();
  private readonly nm = new THREE.Matrix3();
  private readonly tint = new THREE.Color();
  get triangles(): number { return this.idx.length / 3; }

  /** One flat polygon given as corners in order (counter-clockwise seen from its front). */
  poly(m: THREE.Matrix4, part: number, pts: P3[], normal: P3, colour: THREE.ColorRepresentation | THREE.Color[], f: Finish = {}): void {
    const base = this.pos.length / 3;
    this.nm.getNormalMatrix(m);
    const n = this.v.set(...normal).applyMatrix3(this.nm).normalize().clone();
    pts.forEach((p, i) => {
      this.v.set(...p).applyMatrix4(m);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.nor.push(n.x, n.y, n.z);
      this.paint(Array.isArray(colour) ? colour[i]! : colour, f, part);
    });
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(base, base + i, base + i + 1);
  }
  private paint(colour: THREE.ColorRepresentation | THREE.Color, f: Finish, part: number): void {
    this.tint.set(colour as THREE.ColorRepresentation);
    this.col.push(this.tint.r, this.tint.g, this.tint.b, f.alpha ?? 1);
    this.surf.push(f.rough ?? 0.9, f.metal ?? 0, f.glow ?? 0);
    this.part.push(part);
  }

  /** Whole geometry; `shade` may change the colour per vertex (position in the geometry's own space, normal). */
  mesh(
    g: THREE.BufferGeometry, m: THREE.Matrix4, part: number | ((x: number) => number), colour: THREE.ColorRepresentation, f: Finish = {},
    o: { both?: boolean; shade?: (c: THREE.Color, x: number, y: number, z: number, ny: number) => void } = {},
  ): void {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const c = g.getAttribute("color");
    const own = new THREE.Color(colour);
    const index = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
    this.nm.getNormalMatrix(m);
    const mirrored = m.determinant() < 0;
    for (const side of o.both ? [1, -1] : [1]) {
      const base = this.pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        this.v.fromBufferAttribute(p, i).applyMatrix4(m);
        this.pos.push(this.v.x, this.v.y, this.v.z);
        this.v.fromBufferAttribute(n, i).applyMatrix3(this.nm).normalize().multiplyScalar(side);
        this.nor.push(this.v.x, this.v.y, this.v.z);
        this.tint.copy(own);
        if (c) this.tint.setRGB(own.r * c.getX(i), own.g * c.getY(i), own.b * c.getZ(i));
        o.shade?.(this.tint, p.getX(i), p.getY(i), p.getZ(i), n.getY(i));
        this.col.push(this.tint.r, this.tint.g, this.tint.b, f.alpha ?? 1);
        this.surf.push(f.rough ?? 0.9, f.metal ?? 0, f.glow ?? 0);
        this.part.push(typeof part === "number" ? part : part(p.getX(i)));
      }
      const flip = mirrored !== (side < 0);
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, d] = [index[i]! + base, index[i + 1]! + base, index[i + 2]! + base];
        if (flip) this.idx.push(a, d, b);
        else this.idx.push(a, b, d);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute("aSurf", new THREE.Float32BufferAttribute(this.surf, 3));
    g.setAttribute("aPart", new THREE.Float32BufferAttribute(this.part, 1));
    g.setIndex(this.idx);
    return g;
  }
}

/**
 * Takes a finished piece apart into the two soups. Groups whose name starts with "mv-" can go to another part
 * (or be left out) through `partOf`.
 */
export function bakePiece(
  piece: THREE.Object3D, m: THREE.Matrix4, solid: Soup, glass: Soup, part: number,
  o: { partOf?: (name: string) => { part: number; m: THREE.Matrix4 } | null; /** Only the side that faces the room (cloth in front of a wall). */ oneSided?: boolean;
    /** The two halves of a curtain (x below and above 0) go to these parts. */ sides?: { left: number; right: number } } = {},
): void {
  piece.updateMatrixWorld(true);
  const inv = piece.matrixWorld.clone().invert();
  const walk = (node: THREE.Object3D, to: { part: number; m: THREE.Matrix4 }) => {
    if (!node.visible) return;
    let here = to;
    if (node !== piece && node.name.startsWith("mv-") && o.partOf) {
      const other = o.partOf(node.name);
      if (!other) return;
      here = other;
    }
    if (node instanceof THREE.Mesh) {
      const mat = node.material as THREE.MeshStandardMaterial;
      const at = new THREE.Matrix4().multiplyMatrices(here.m, new THREE.Matrix4().multiplyMatrices(inv, node.matrixWorld));
      const f: Finish = { rough: mat.roughness, metal: mat.metalness };
      if (mat.transparent) {
        const pane = mat.name === "window-glass" || mat.name === "window-shine";
        glass.mesh(node.geometry, at, here.part, mat.color, {
          rough: 0.12, alpha: Math.min(mat.opacity, 0.34), glow: pane ? 1 : 0,
        });
      } else {
        if (mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.getHex() !== 0) f.glow = 1;
        const to = o.sides && mat.name === "curtain-cloth" ? (x: number) => (x < 0 ? o.sides!.left : o.sides!.right) : here.part;
        solid.mesh(node.geometry, at, to, mat.color, f, { both: mat.side === THREE.DoubleSide && !o.oneSided });
      }
    }
    for (const c of node.children) walk(c, here);
  };
  walk(piece, { part, m });
}

/** Quarter-circle steps used by walls and caps: [sin, cos]. */
export const quarter = (n: number): P2[] =>
  Array.from({ length: n + 1 }, (_, i): P2 => [Math.sin((i / n) * (Math.PI / 2)), Math.cos((i / n) * (Math.PI / 2))]);

/**
 * Box with softened edges out of 44 triangles, centred: the flat faces keep their own normals and the narrow
 * edge strips blend between them, so it looks rounded.
 */
const boxes = new Map<string, THREE.BufferGeometry>();
export function softBox(w: number, h: number, d: number, r = 0.02): THREE.BufferGeometry {
  const id = [w, h, d, r].map((v) => v.toFixed(3)).join("|");
  let g = boxes.get(id);
  if (g) return g;
  const half = [w / 2, h / 2, d / 2];
  const e = Math.min(r, half[0]! * 0.96, half[1]! * 0.96, half[2]! * 0.96);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  /* Three vertices per corner, one on each of the three faces that meet there. */
  const at = (c: number, face: number) => c * 3 + face;
  for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    for (let face = 0; face < 3; face++) {
      for (let a = 0; a < 3; a++) {
        pos.push(s[a]! * (half[a]! - (a === face ? 0 : e)));
        nor.push(a === face ? s[a]! : 0);
      }
    }
  }
  const v = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b: number, c: number) => {
    const [p, q, t] = [v(a), v(b), v(c)];
    const out = q.clone().sub(p).cross(t.clone().sub(p)).dot(p.clone().add(q).add(t)) > 0;
    if (out) idx.push(a, b, c);
    else idx.push(a, c, b);
  };
  for (let a = 0; a < 3; a++) {
    const [b, k] = [(a + 1) % 3, (a + 2) % 3];
    for (const side of [0, 1 << a]) {
      const q = [0, 1 << b, (1 << b) | (1 << k), 1 << k].map((c) => at(c | side, a));
      tri(q[0]!, q[1]!, q[2]!);
      tri(q[0]!, q[2]!, q[3]!);
      for (const other of [0, 1 << b]) {
        /* Edge along k between the faces a and b. */
        const [c0, c1] = [side | other, side | other | (1 << k)];
        tri(at(c0, a), at(c1, a), at(c1, b));
        tri(at(c0, a), at(c1, b), at(c0, b));
      }
    }
  }
  for (let c = 0; c < 8; c++) tri(at(c, 0), at(c, 1), at(c, 2));
  g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  boxes.set(id, g);
  return g;
}
