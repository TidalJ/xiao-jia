/* Public-domain (CC0) models by Kay Lousberg, KayKit Furniture Bits 1.0 and Restaurant Bits 1.0.
   Names: furniture as is ("couch", "bed_double_A"), kitchen with "k:" ("k:fridge_A", "k:stove_multi").
   Data is registered once: registerCc0(data) with cc0-all.json while developing, or with the smaller file
   that `python3 subset.py name1 name2 …` writes for the release. */
import * as THREE from "three";
type Prim = { q: number; v: string; o: string; u: string; i: string };
type Node = { n: string; t: number[]; r: number[]; s: number[]; p: number; m: Prim[] };
export type Cc0Data = { models: Record<string, Node[]>; tex: { furniture: string; kitchen: string } };
let data: Cc0Data | null = null;
const mats: Partial<Record<"furniture" | "kitchen", THREE.MeshStandardMaterial>> = {};
export function registerCc0(d: Cc0Data) { data = d; }
export const cc0Names = () => Object.keys(data?.models ?? {});
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function atlas(k: "furniture" | "kitchen") {
  let m = mats[k];
  if (!m) {
    const img = new Image();
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    img.onload = () => { tex.needsUpdate = true; };
    img.src = `data:image/png;base64,${data!.tex[k]}`;
    m = mats[k] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, metalness: 0, name: `cc0-${k}` });
  }
  return m;
}
const geos = new Map<string, THREE.BufferGeometry>();
/** A fresh group of the model. `size` scales it so that its height (default) or width becomes that many units.
    Doors come as children named "mv-<node name>" with the pivot on the hinge: turn them with rotation.y (or x for the oven). */
export function cc0(name: string, size?: number, by: "height" | "width" | "depth" | "scale" = "height"): THREE.Group {
  const nodes = data?.models[name];
  if (!nodes) throw new Error(`cc0 model not registered: ${name}`);
  const m = atlas(name.startsWith("k:") ? "kitchen" : "furniture");
  const objs = nodes.map((n, i) => {
    const o = new THREE.Group();
    o.name = n.p >= 0 ? `mv-${n.n}` : n.n;
    o.position.fromArray(n.t); o.quaternion.fromArray(n.r as [number, number, number, number]); o.scale.fromArray(n.s);
    n.m.forEach((p, j) => {
      const key = `${name}|${i}|${j}`;
      let g = geos.get(key);
      if (!g) {
        g = new THREE.BufferGeometry();
        const v = new Int16Array(bytes(p.v)), pos = new Float32Array(v.length), uv16 = new Uint16Array(bytes(p.u)), uv = new Float32Array(uv16.length);
        for (let k = 0; k < v.length; k++) pos[k] = (v[k]! / 32767) * p.q;
        for (let k = 0; k < uv.length; k++) uv[k] = uv16[k]! / 65535;
        const n8 = new Int8Array(bytes(p.o)), nor = new Float32Array(n8.length);
        for (let k = 0; k < nor.length; k++) nor[k] = n8[k]! / 127;
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(p.i)), 1));
        geos.set(key, g);
      }
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; o.add(mesh);
    });
    return o;
  });
  const root = new THREE.Group(); root.name = name;
  nodes.forEach((n, i) => (n.p >= 0 ? objs[n.p]! : root).add(objs[i]!));
  if (size !== undefined) {
    const b = new THREE.Box3().setFromObject(root), s = b.getSize(new THREE.Vector3());
    root.scale.setScalar(by === "scale" ? size : size / (by === "height" ? s.y : by === "width" ? s.x : s.z));
  }
  return root;
}
