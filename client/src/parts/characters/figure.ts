/* Generated people. `node tools/xj.mjs bind` makes the file: `body` bound to the bones of skeleton.ts, `head`, `lids`
   and `mask` around the head joint. It is kept as text, so that it travels with the code; reading it needs no web request. */
import * as THREE from "three";
import shu from "../../models/shu.glb.txt";
import shuOuting from "../../models/shu-outing.glb.txt";
import tuan from "../../models/tuan.glb.txt";
import tuanOuting from "../../models/tuan-outing.glb.txt";
import xiaoxiaotuan from "../../models/xiaoxiaotuan.glb.txt";
import { SKIN } from "./head";
import type { PersonKind } from "./types";

export interface Figure {
  /** whole clothed body without the head */ body: THREE.BufferGeometry;
  /** head with hair, around the head joint: goes on any body */ head: THREE.BufferGeometry;
  /** where the points of the head are without any expression */ rest: Float32Array;
  /** closed eyes, lying over the open ones of the picture */ lids: THREE.BufferGeometry | null;
  /** sheet mask that fits the face */ mask: THREE.BufferGeometry | null;
  skin: THREE.MeshStandardMaterial;
  marks: Marks;
}
type RGB = [number, number, number];
/** found on the face, around the head joint: middle and half size of the eyes, the mouth, the colour of the skin */
export interface Marks {
  kind?: string;
  scale: number;
  eyes: { x: number; y: number; w: number; h: number }[];
  mouth: { x: number; y: number; z: number };
  skin: RGB;
  /** over the belly */ cloth: RGB;
  /** points of the head that move: number, how near a corner of the mouth, the inner end of a brow, a brow (0 to 1) */ soft: [
    number,
    number,
    number,
    number,
  ][];
}
/** clothes that have a generated body of their own besides "home"; one more = a file, an import, a word here */
export const SEWN = ["outing"] as const;
type FigureName = PersonKind | `${PersonKind}-${(typeof SEWN)[number]}` | "xiaoxiaotuan";
/** an empty file = no figure yet */
const FILES: Record<FigureName, string> = { shu, tuan, "shu-outing": shuOuting, "tuan-outing": tuanOuting, xiaoxiaotuan };
const loaded = new Map<string, Promise<Figure | null>>();

/** The generated figure of a person, read once. Null when there is none or it can't be read: then the drawn figure stays. */
export function figureOf(name: FigureName, file = FILES[name]): Promise<Figure | null> {
  if (!file || typeof createImageBitmap === "undefined") return Promise.resolve(null);
  if (!loaded.has(file))
    loaded.set(
      file,
      read(name, file).catch((e: unknown) => {
        console.warn("figure", name, e);
        return null;
      }),
    );
  return loaded.get(file)!;
}

const NUMBERS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 } as const;
interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: keyof typeof NUMBERS;
  count: number;
  type: keyof typeof WIDTH;
  normalized?: boolean;
}
interface Primitive {
  attributes: Record<string, number>;
  indices: number;
}
interface Gltf {
  accessors: Accessor[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
  meshes: { name: string; primitives: Primitive[] }[];
  images: { name?: string; bufferView: number; mimeType: string }[];
  asset: unknown;
  extras?: Marks;
}
const NAMES: Record<string, string> = {
  POSITION: "position",
  NORMAL: "normal",
  TEXCOORD_0: "uv",
  JOINTS_0: "skinIndex",
  WEIGHTS_0: "skinWeight",
  COLOR_0: "color",
};

async function decodeImage(
  gltf: Gltf,
  image: Gltf["images"][number] | undefined,
  bytes: Uint8Array,
  start: number,
  srgb: boolean,
): Promise<THREE.Texture | null> {
  if (!image) return null;
  const view = gltf.bufferViews[image.bufferView]!,
    from = start + (view.byteOffset ?? 0);
  const tex = new THREE.Texture(
    await createImageBitmap(new Blob([bytes.slice(from, from + view.byteLength)], { type: image.mimeType })),
  );
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = false;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

async function read(name: FigureName, file: string): Promise<Figure> {
  const bytes = Uint8Array.from(atob(file.replace(/\s/g, "")), (c) => c.charCodeAt(0)),
    long = new DataView(bytes.buffer).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + long))) as Gltf,
    start = 28 + long;
  const shape = (name: string) => {
    const m = gltf.meshes.find((q) => q.name === name);
    return m ? shapeOf(gltf, m.primitives[0]!, bytes, start) : null;
  };
  const byName = (n: string) => gltf.images.find((im) => im.name === n);
  const [map, normalMap, mrMap] = await Promise.all([
    decodeImage(gltf, byName("skin") ?? gltf.images[0], bytes, start, true),
    decodeImage(gltf, byName("normal"), bytes, start, false),
    decodeImage(gltf, byName("mr"), bytes, start, false),
  ]);
  const head = shape("head")!,
    marks = gltf.extras!,
    skin = new THREE.MeshStandardMaterial({
      map: map!,
      normalMap: normalMap ?? undefined,
      normalScale: normalMap ? new THREE.Vector2(0.8, 0.8) : undefined,
      roughnessMap: mrMap ?? undefined,
      metalnessMap: mrMap ?? undefined,
      roughness: mrMap ? 0.95 : 0.8,
      metalness: mrMap ? 0.85 : 0,
      name: "figure",
    });
  brighten(skin, marks);
  const lids = shape("lids"),
    mask = shape("mask");
  const body = shape("body")!;
  growHead(name, head, lids, mask, marks, body);
  return {
    body,
    head,
    rest: head.attributes.position!.array.slice() as Float32Array,
    lids,
    mask,
    marks,
    skin,
  };
}
/** A realistic-proportion generated head is tiny beside the drawn bodies and 小鼠's chibi head:
    grow it around the chin until the head-to-body ratio matches the home. */
function growHead(name: FigureName, head: THREE.BufferGeometry, lids: THREE.BufferGeometry | null, mask: THREE.BufferGeometry | null, marks: Marks, body: THREE.BufferGeometry): void {
  const at = head.attributes.position!;
  let top = -9;
  for (let i = 0; i < at.count; i++) top = Math.max(top, at.getY(i));
  if (top > 0.06) {
    // 小鼠's chibi head scaled down around the chin, face unchanged in
    // shape, hair with it: at 0.60 her hair is only a touch wider than
    // 小團's grown head (was 1.44x at 0.76, "我頭好大"), so the couple
    // reads as a couple beside him
    if (name.startsWith("shu")) scaleHead(head, lids, mask, marks, 0.6, [0, -0.17, 0.01]);
    return;
  }
  // the drawn skeleton is broader than the reference youth: slim the generated body to match
  const bp = body.attributes.position!;
  for (let i = 0; i < bp.count; i++) bp.setXYZ(i, bp.getX(i) * 0.9, bp.getY(i), bp.getZ(i) * 0.94);
  bp.needsUpdate = true;
  body.computeBoundingSphere();
  scaleHead(head, lids, mask, marks, 1.35, [0, -0.195, 0.01]);
}

/** Scale a generated head (and its lids, mask and face marks) around the chin. */
function scaleHead(head: THREE.BufferGeometry, lids: THREE.BufferGeometry | null, mask: THREE.BufferGeometry | null, marks: Marks, k: number, pivot: number[]): void {
  for (const g of [head, lids, mask]) {
    if (!g) continue;
    const p = g.attributes.position!,
      kk = g === mask ? k * 1.05 : k, // the sheet mask sits a little proud of the face, hair stays under it
      dz = g === mask ? 0.01 : 0;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, pivot[0]! + (p.getX(i) - pivot[0]!) * kk, pivot[1]! + (p.getY(i) - pivot[1]!) * kk, pivot[2]! + (p.getZ(i) - pivot[2]!) * kk + dz);
    p.needsUpdate = true;
    g.computeBoundingSphere();
  }
  for (const e of marks.eyes) {
    e.x *= k;
    e.y = pivot[1]! + (e.y - pivot[1]!) * k;
    e.w *= k;
    e.h *= k;
  }
  marks.mouth.x *= k;
  marks.mouth.y = pivot[1]! + (marks.mouth.y - pivot[1]!) * k;
  marks.mouth.z = pivot[2]! + (marks.mouth.z - pivot[2]!) * k;
}
/** Pictures of the generator are slightly darker than our palette: lift gently without clipping highlights. */
function brighten(m: THREE.MeshStandardMaterial, marks: Marks): void {
  const light = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  m.color.setScalar(Math.min(1.18, Math.max(1, light(new THREE.Color(SKIN)) / light(painted(marks.skin)))));
}
/** a colour of the picture; with the figure: as it looks on her */
export function painted([r, g, b]: RGB, f?: Figure): THREE.Color {
  const c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return f ? c.multiply(f.skin.color) : c;
}
function shapeOf(gltf: Gltf, p: Primitive, bytes: Uint8Array, start: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(),
    { scale } = gltf.extras!;
  for (const [name, i] of Object.entries(p.attributes))
    if (NAMES[name]) {
      const a = numbers(gltf, i, bytes, start);
      if (name === "POSITION") a.array = Float32Array.from(a.array, (v) => (v / 32767) * scale); // the camera's box and the taps want real lengths
      g.setAttribute(NAMES[name], new THREE.BufferAttribute(a.array, a.width, name !== "POSITION" && a.normalized));
    }
  g.setIndex(new THREE.BufferAttribute(numbers(gltf, p.indices, bytes, start).array, 1));
  return g;
}
/** one list of numbers, close together (in the file they may stand in steps of four bytes) */
function numbers(gltf: Gltf, i: number, bytes: Uint8Array, start: number) {
  const a = gltf.accessors[i]!,
    v = gltf.bufferViews[a.bufferView]!,
    Kind = NUMBERS[a.componentType],
    width = WIDTH[a.type],
    size = width * Kind.BYTES_PER_ELEMENT;
  const step = v.byteStride ?? size,
    from = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
    tight = new Uint8Array(a.count * size);
  for (let k = 0; k < a.count; k++) tight.set(bytes.subarray(from + k * step, from + k * step + size), k * size);
  return { array: new Kind(tight.buffer) as THREE.TypedArray, width, normalized: !!a.normalized };
}
