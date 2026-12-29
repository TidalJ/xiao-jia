import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* ------------------------------------------------------------------ */
/* Surfaces: which materials carry a pattern, and at what size.        */
/*                                                                     */
/* Only wood, floor planks and bathroom tile are patterned; every      */
/* other surface is plain. Patterns are measured in world units (the   */
/* geometry's uv is written in world units by worldUv below), so a     */
/* table leg and a wardrobe show the same grain instead of the same    */
/* picture squeezed or stretched to fit.                                */
/* ------------------------------------------------------------------ */

export type Pattern = "wood" | "plank" | "tile";

/** World size one repeat of the picture covers. */
const PATTERN_SIZE: Record<Pattern, number> = { wood: 1.3, plank: 3.2, tile: 3.6 };

/* Deterministic noise, so the home looks the same every time. */
const rnd = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/* Lines that leave one edge re-enter at the other, so repeats join. */
function grainLine(
  ctx: CanvasRenderingContext2D, size: number, y: number, seed: number, wave: number,
  x0 = 0, x1 = size,
) {
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 8) {
    const a = (x / size) * Math.PI * 2;
    const yy = y + Math.sin(a + seed) * wave + Math.sin(a * 2 + seed * 1.7) * wave * 0.5;
    if (x === x0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
}

function paint(kind: Pattern, small: boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const size = kind === "wood" ? 512 : small ? 1024 : 2048;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  if (kind === "wood") {
    for (let i = 0; i < 9; i++) {
      ctx.strokeStyle = `rgba(120,78,40,${0.03 + rnd(i) * 0.03})`;
      ctx.lineWidth = 18 + rnd(i + 20) * 34;
      grainLine(ctx, size, rnd(i + 40) * size, i * 2.1, 7);
    }
    for (let i = 0; i < 30; i++) {
      ctx.strokeStyle = `rgba(110,68,32,${0.05 + rnd(i + 60) * 0.07})`;
      ctx.lineWidth = 1.2 + rnd(i + 90) * 1.6;
      grainLine(ctx, size, (i + rnd(i + 120)) * (size / 30), i * 1.3, 5);
    }
  } else if (kind === "plank") {
    const rows = 8;
    const h = size / rows;
    for (let row = 0; row < rows; row++) {
      const cut = (0.15 + rnd(row + 7) * 0.7) * size;
      /* Two boards per row; the joint sits somewhere different each row
         and the second board wraps around the edge. */
      [[cut, size, row * 2], [0, cut, row * 2 + 1]].forEach(([x0, x1, id]) => {
        const tone = rnd(id! + 3);
        ctx.fillStyle = tone > 0.5
          ? `rgba(150,100,50,${(tone - 0.5) * 0.16})`
          : `rgba(255,250,240,${(0.5 - tone) * 0.3})`;
        ctx.fillRect(x0!, row * h, x1! - x0!, h);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0!, row * h, x1! - x0!, h);
        ctx.clip();
        for (let i = 0; i < 5; i++) {
          ctx.strokeStyle = `rgba(120,76,36,${0.03 + rnd(id! * 9 + i) * 0.04})`;
          ctx.lineWidth = (1.5 + rnd(id! * 5 + i) * 3) * (size / 1024);
          grainLine(ctx, size, row * h + ((i + 0.5 + rnd(id! + i)) / 6) * h, id! + i, 3 * (size / 1024));
        }
        ctx.restore();
        ctx.fillStyle = "rgba(96,60,28,0.2)";
        ctx.fillRect(x0!, row * h, 1.6 * (size / 1024), h);
      });
      ctx.fillStyle = "rgba(96,60,28,0.22)";
      ctx.fillRect(0, row * h, size, 1.8 * (size / 1024));
    }
  } else {
    const n = 4;
    const s = size / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        ctx.fillStyle = `rgba(90,120,115,${rnd(r * n + c) * 0.045})`;
        ctx.fillRect(c * s, r * s, s, s);
      }
    }
    ctx.fillStyle = "rgba(110,130,125,0.2)";
    for (let i = 0; i < n; i++) {
      ctx.fillRect(i * s, 0, 3 * (size / 1024), size);
      ctx.fillRect(0, i * s, size, 3 * (size / 1024));
    }
  }
  return canvas;
}

const patterns = new Map<Pattern, THREE.CanvasTexture>();
let maxAnisotropy = 8;
export function setMaxAnisotropy(value: number): void {
  maxAnisotropy = Math.min(8, Math.max(1, value));
  for (const tex of patterns.values()) tex.anisotropy = maxAnisotropy;
}

export function patternTexture(kind: Pattern, small: boolean): THREE.CanvasTexture {
  let tex = patterns.get(kind);
  if (!tex) {
    tex = new THREE.CanvasTexture(paint(kind, small));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.setScalar(1 / PATTERN_SIZE[kind]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = maxAnisotropy;
    patterns.set(kind, tex);
  }
  return tex;
}

/* Furniture wood tones; a colour not listed here is painted, fabric,
   metal or ceramic and stays plain. */
const WOOD = new Set([
  "#b98d5a", "#d3ac7c", "#dcbd94", "#e2c69e", "#b98a55", "#a37c4e",
  "#c89f6d", "#d9b686", "#e4c9a0", "#a97e52",
]);
export function patternFor(color: string): Pattern | null {
  return WOOD.has(color.toLowerCase()) ? "wood" : null;
}

/**
 * Rewrite a box's uv in world units, grain running along its longest
 * side on every face. Works for plain and rounded boxes: both keep
 * their six faces in the order +x -x +y -y +z -z.
 */
export function worldUvBox<T extends THREE.BufferGeometry>(geo: T, w: number, h: number, d: number): T {
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  if (!pos || !uv) return geo;
  const perFace = pos.count / 6;
  const dims = [w, h, d];
  /* A per-size offset keeps neighbouring pieces from showing the
     very same stretch of grain. */
  const ou = rnd(w * 13.1 + h * 7.7 + d * 3.3) * 5;
  const ov = rnd(w * 5.9 + h * 17.3 + d * 11.9) * 5;
  for (let i = 0; i < pos.count; i++) {
    const face = Math.min(5, Math.floor(i / perFace));
    const normalAxis = face >> 1;
    const [a, b] = normalAxis === 0 ? [1, 2] : normalAxis === 1 ? [0, 2] : [0, 1];
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const along = dims[a!]! >= dims[b!]! ? a! : b!;
    const across = along === a ? b! : a!;
    uv.setXY(i, p[along]! + ou, p[across]! + ov);
  }
  uv.needsUpdate = true;
  return geo;
}

/** World-unit uv for a cylinder: grain runs around the side and across the caps. */
export function worldUvCylinder<T extends THREE.BufferGeometry>(geo: T, r: number, h: number, sideCount: number): T {
  const uv = geo.getAttribute("uv");
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    if (i < sideCount) uv.setXY(i, uv.getY(i) * h, uv.getX(i) * Math.PI * 2 * r);
    else uv.setXY(i, uv.getX(i) * 2 * r, uv.getY(i) * 2 * r);
  }
  uv.needsUpdate = true;
  return geo;
}

/* ------------------------------------------------------------------ */
/* Merging: the home is thousands of small parts. Parts that never     */
/* move are drawn together, a handful of draw calls per piece of       */
/* furniture. The originals stay in the scene on a layer the camera    */
/* does not draw, so tapping still finds exactly the object touched.   */
/* ------------------------------------------------------------------ */

export const PICK_LAYER = 1;

const bucketOf = (rough: number) => (rough >= 0.68 ? 0.88 : rough >= 0.42 ? 0.55 : 0.3);

export function mergeParts(
  parent: THREE.Object3D,
  parts: THREE.Mesh[],
  makeMaterial: (opts: { map: THREE.Texture | null; rough: number; side: THREE.Side }) => THREE.Material,
  exact?: (material: THREE.Material) => THREE.Material,
): THREE.Mesh[] {
  if (parts.length < 2) return [];
  parent.updateWorldMatrix(true, false);
  const inverse = parent.matrixWorld.clone().invert();
  const buckets = new Map<string, { parts: THREE.Mesh[]; material: () => THREE.Material }>();
  for (const part of parts) {
    const m = part.material as THREE.MeshStandardMaterial;
    const rough = bucketOf(m.roughness ?? 0.9);
    const key = `${m.map?.uuid ?? "plain"}|${rough}|${m.side}|${part.castShadow}|${part.receiveShadow}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { parts: [], material: () => (exact ? exact(m) : makeMaterial({ map: m.map, rough, side: m.side })) };
      buckets.set(key, bucket);
    }
    bucket.parts.push(part);
  }
  const made: THREE.Mesh[] = [];
  const matrix = new THREE.Matrix4();
  for (const bucket of buckets.values()) {
    const geos = bucket.parts.map((part) => {
      const src = part.geometry as THREE.BufferGeometry;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", src.getAttribute("position").clone());
      geo.setAttribute("normal", src.getAttribute("normal").clone());
      const count = src.getAttribute("position").count;
      const uv = src.getAttribute("uv");
      geo.setAttribute("uv", uv ? uv.clone() : new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      const color = (part.material as THREE.MeshStandardMaterial).color;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.setIndex(src.index ? src.index.clone() : [...Array(count).keys()]);
      part.updateWorldMatrix(true, false);
      geo.applyMatrix4(matrix.multiplyMatrices(inverse, part.matrixWorld));
      return geo;
    });
    const geometry = mergeGeometries(geos, false);
    for (const geo of geos) geo.dispose();
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, bucket.material());
    mesh.castShadow = bucket.parts[0]!.castShadow;
    mesh.receiveShadow = bucket.parts[0]!.receiveShadow;
    mesh.userData.merged = true;
    parent.add(mesh);
    made.push(mesh);
    for (const part of bucket.parts) {
      part.layers.set(PICK_LAYER);
      part.castShadow = false;
      part.userData.mergedAway = true;
    }
  }
  return made;
}

/* ------------------------------------------------------------------ */
/* Contact shadows: a soft darkening where furniture and walls meet    */
/* the floor, so nothing looks as if it floats. All of them are one    */
/* instanced draw call.                                                 */
/* ------------------------------------------------------------------ */

export interface ContactPatch {
  x: number; z: number;
  halfW: number; halfD: number;
  soft: number;
  strength: number;
}

export function contactShadows(patches: ContactPatch[], y: number): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const info = new Float32Array(patches.length * 4);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: `
      attribute vec4 patchInfo;
      varying vec2 vP; varying vec4 vInfo;
      void main() {
        vInfo = patchInfo;
        vP = position.xz * (patchInfo.xy + patchInfo.z);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vP; varying vec4 vInfo;
      void main() {
        vec2 q = abs(vP) - max(vInfo.xy - vInfo.z * 0.35, vec2(0.0));
        float d = length(max(q, 0.0));
        float a = 1.0 - smoothstep(0.0, vInfo.z * 1.35, d);
        gl_FragColor = vec4(0.23, 0.16, 0.10, a * a * vInfo.w);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, patches.length));
  const m = new THREE.Matrix4();
  patches.forEach((p, i) => {
    info.set([p.halfW, p.halfD, p.soft, p.strength], i * 4);
    m.makeScale(p.halfW + p.soft, 1, p.halfD + p.soft).setPosition(p.x, y, p.z);
    mesh.setMatrixAt(i, m);
  });
  geo.setAttribute("patchInfo", new THREE.InstancedBufferAttribute(info, 4));
  mesh.count = patches.length;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}
