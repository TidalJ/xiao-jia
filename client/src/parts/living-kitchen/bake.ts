/* Fewer draw calls: everything in a piece that shares a mover becomes ONE mesh, with colour, roughness and metalness stored per vertex.
   All plain kit materials of all pieces then share a single material ("baked"). Moving parts, glass, glow and screens stay their own. */
import * as THREE from "three";
import type { Piece } from "../shared/kit";

let M: THREE.MeshStandardMaterial | null = null;
/** The one shared material. Attributes: color (linear rgb), rm (roughness, metalness). */
export function bakedMaterial(): THREE.MeshStandardMaterial {
  if (M) return M;
  M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, name: "baked" });
  M.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 rm; varying vec2 vRM; varying float vWorldY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRM = rm; vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vRM; varying float vWorldY;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * vRM.x;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalness * vRM.y;")
      .replace(
        "#include <dithering_fragment>",
        `float floorAo = mix(0.86, 1.0, smoothstep(0.0, 0.24, vWorldY));
        float sheen = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
        float cloth = smoothstep(0.68, 0.92, vRM.x) * (1.0 - vRM.y);
        gl_FragColor.rgb = gl_FragColor.rgb * floorAo + vec3(0.055, 0.05, 0.045) * sheen * cloth;
        #include <dithering_fragment>`,
      );
  };
  M.customProgramCacheKey = () => "baked-rm-v2";
  return M;
}
const PLAIN = /^(\w+\|(matte|satin|gloss|metal|fabric)|food-\w+)$/; // shared materials that nobody changes at run time
type Item = { mesh: THREE.Mesh; mx: THREE.Matrix4 };
const c3 = new THREE.Vector3(), nm = new THREE.Matrix3();

/** No area: turned shapes and spheres have one such triangle per segment at each pole. */
function thin(p: Float32Array, a: number, b: number, c: number): boolean {
  a *= 3; b *= 3; c *= 3;
  const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
  return (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 < 1e-16;
}
function join(items: Item[], bakedOne: boolean): THREE.BufferGeometry {
  let nv = 0, ni = 0;
  for (const { mesh: { geometry: g } } of items) { nv += g.attributes.position!.count; ni += g.index ? g.index.count : g.attributes.position!.count; }
  const uvs = !bakedOne, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), full = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const col = bakedOne ? new Float32Array(nv * 3) : null, rm = bakedOne ? new Float32Array(nv * 2) : null, uv = uvs ? new Float32Array(nv * 2) : null;
  let v = 0, k = 0;
  for (const { mesh, mx } of items) {
    const g = mesh.geometry, P = g.attributes.position!, N = g.attributes.normal!, U = g.attributes.uv, m = mesh.material as THREE.MeshStandardMaterial, own = m === M, n = P.count;
    nm.getNormalMatrix(mx);
    for (let i = 0; i < n; i++) {
      c3.fromBufferAttribute(P, i).applyMatrix4(mx).toArray(pos, (v + i) * 3);
      c3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, (v + i) * 3);
      if (uv && U) { uv[(v + i) * 2] = U.getX(i); uv[(v + i) * 2 + 1] = U.getY(i); }
      if (col && rm) {
        if (own) { const a = g.attributes.color!, b = g.attributes.rm!; col.set([a.getX(i), a.getY(i), a.getZ(i)], (v + i) * 3); rm.set([b.getX(i), b.getY(i)], (v + i) * 2); }
        else { col.set([m.color.r, m.color.g, m.color.b], (v + i) * 3); rm.set([m.roughness, m.metalness], (v + i) * 2); }
      }
    }
    const I = g.index, cnt = I ? I.count : n, flip = mx.determinant() < 0;
    for (let i = 0; i < cnt; i += 3) { const a = v + (I ? I.getX(i) : i), b = v + (I ? I.getX(i + 1) : i + 1), c = v + (I ? I.getX(i + 2) : i + 2); if (thin(pos, a, b, c)) continue; full[k++] = a; full[k++] = flip ? c : b; full[k++] = flip ? b : c; }
    v += n;
  }
  const idx = k < ni ? full.slice(0, k) : full, out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (uv) out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (col && rm) { out.setAttribute("color", new THREE.BufferAttribute(col, 3)); out.setAttribute("rm", new THREE.BufferAttribute(rm, 2)); }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

const plainMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh) && !Array.isArray(o.material);
/** Merge every mesh under `root` into its nearest "anchor" (an object for which isAnchor is true, or root). */
function mergeInto(root: THREE.Object3D, isAnchor: (o: THREE.Object3D) => boolean, skip: (o: THREE.Object3D) => boolean) {
  root.updateWorldMatrix(true, true);
  const jobs: { anchor: THREE.Object3D; by: Map<THREE.Material, Item[]> }[] = [];
  const walk = (o: THREE.Object3D, anchor: THREE.Object3D, inv: THREE.Matrix4, by: Map<THREE.Material, Item[]>) => {
    for (const c of o.children) {
      if (skip(c)) continue;
      const own = isAnchor(c);
      if (own) { const b = new Map<THREE.Material, Item[]>(); jobs.push({ anchor: c, by: b }); walk(c, c, c.matrixWorld.clone().invert(), b); continue; }
      if (plainMesh(c)) {
        const m = c.material as THREE.Material, key = m === M || (m instanceof THREE.MeshStandardMaterial && PLAIN.test(m.name) && !m.map && !m.transparent && m.side === THREE.FrontSide) ? bakedMaterial() : m;
        const l = by.get(key) ?? []; l.push({ mesh: c, mx: inv.clone().multiply(c.matrixWorld) }); by.set(key, l);
      }
      walk(c, anchor, inv, by);
    }
  };
  const top = new Map<THREE.Material, Item[]>(); jobs.push({ anchor: root, by: top });
  walk(root, root, root.matrixWorld.clone().invert(), top);
  for (const { anchor, by } of jobs) for (const [m, items] of by) {
    if (items.length === 1 && m !== M) continue;
    const mesh = new THREE.Mesh(join(items, m === M), m);
    mesh.castShadow = items.some((i) => i.mesh.castShadow); mesh.receiveShadow = items.some((i) => i.mesh.receiveShadow);
    mesh.renderOrder = items[0]!.mesh.renderOrder;
    for (const i of items) { const p = i.mesh.parent; if (i.mesh.children.length) { const h = new THREE.Group(); h.position.copy(i.mesh.position); h.quaternion.copy(i.mesh.quaternion); h.scale.copy(i.mesh.scale); h.add(...i.mesh.children); p?.add(h); } i.mesh.removeFromParent(); }
    anchor.add(mesh);
  }
  const prune = (o: THREE.Object3D) => { for (const c of [...o.children]) { prune(c); if (c.type === "Group" && !c.children.length && !isAnchor(c)) c.removeFromParent(); } };
  prune(root);
}

/** Drop-in for kit's mergeStatic: same rule (children named "mv-…" are left alone), but keeps indices and uses the shared material. */
export function mergeStatic<T extends THREE.Object3D>(root: T): T {
  mergeInto(root, () => false, (o) => o.name.startsWith("mv-"));
  return root;
}

/** Set amount to 0 before building to leave the soft shading out. */
export const AO = { amount: 0.6 };
/** Soft shading in corners, under edges and near the floor, worked out once from a voxel copy of the piece and stored in the vertex colours.
    No cost while playing. amount 0 = off. */
export function occlude(root: THREE.Object3D, amount = 0.6, floor = true): void {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), solid: { g: THREE.BufferGeometry; m: THREE.Matrix4; own: boolean }[] = [], box = new THREE.Box3(), b = new THREE.Box3();
  root.traverseVisible((o) => {
    if (!plainMesh(o)) return;
    const mt = o.material as THREE.Material; if (mt.transparent) return;
    const m = inv.clone().multiply(o.matrixWorld); o.geometry.computeBoundingBox(); box.union(b.copy(o.geometry.boundingBox!).applyMatrix4(m)); solid.push({ g: o.geometry, m, own: mt === M });
  });
  if (!solid.length) return;
  const size = box.getSize(new THREE.Vector3()), cell = Math.min(0.05, Math.max(0.008, Math.max(size.x, size.y, size.z) / 72)), pad = 3;
  const nx = Math.ceil(size.x / cell) + pad * 2, ny = Math.ceil(size.y / cell) + pad * 2, nz = Math.ceil(size.z / cell) + pad * 2, V = new Uint8Array(nx * ny * nz), o0 = box.min;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), nmx = new THREE.Matrix3();
  for (const { g, m } of solid) {
    const P = g.attributes.position!, I = g.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      A.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m); B.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(m); C.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(m);
      const k = Math.min(160, Math.ceil(Math.sqrt(Math.max(A.distanceToSquared(B), B.distanceToSquared(C), C.distanceToSquared(A))) / cell) + 1);
      for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
        const a = u / k, c = v / k, e = 1 - a - c;
        V[(((A.x * e + B.x * a + C.x * c - o0.x) / cell + pad) | 0) * ny * nz + (((A.y * e + B.y * a + C.y * c - o0.y) / cell + pad) | 0) * nz + (((A.z * e + B.z * a + C.z * c - o0.z) / cell + pad) | 0)] = 1;
      }
    }
  }
  const R = Math.min(0.3, Math.max(size.x, size.y, size.z) * 0.4), dirs: number[][] = [], ring = 14;
  for (let i = 0; i < ring; i++) { const y = 1 - (i + 0.5) / ring * 2, q = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
  const dist: number[] = []; for (let d = cell * 1.8; d < R; d *= 1.5) dist.push(d);
  for (const { g, m, own } of solid) {
    if (!own || g.userData.ao) continue;
    g.userData.ao = true; nmx.getNormalMatrix(m);
    const P = g.attributes.position!, Q = g.attributes.normal!, col = g.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      A.fromBufferAttribute(P, i).applyMatrix4(m); N.fromBufferAttribute(Q, i).applyMatrix3(nmx).normalize();
      const sx = A.x + N.x * cell * 1.7, sy = A.y + N.y * cell * 1.7, sz = A.z + N.z * cell * 1.7;
      let hit = 0, all = 0;
      for (const [dx, dy, dz] of dirs as [number, number, number][]) {
        const w = dx * N.x + dy * N.y + dz * N.z; if (w <= 0.08) continue; all += w;
        for (const d of dist) {
          const y = sy + dy * d; if (floor && y < 0) { hit += w * (1 - d / R) * 0.8; break; }
          const X = ((sx + dx * d - o0.x) / cell + pad) | 0, Y = ((y - o0.y) / cell + pad) | 0, Z = ((sz + dz * d - o0.z) / cell + pad) | 0;
          if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) break;
          if (V[X * ny * nz + Y * nz + Z]) { hit += w * (1 - (d / R) * 0.7); break; }
        }
      }
      const f = 1 - amount * (all ? hit / all : 0);
      col.setXYZ(i, col.getX(i) * f, col.getY(i) * f * (0.5 + f * 0.5) ** 0.35, col.getZ(i) * f * (0.5 + f * 0.5) ** 0.6); // shade turns a little warm
    }
    col.needsUpdate = true;
  }
}

type Act = (k: number, t: number) => void;
/** Finish a whole piece: finds out by trying its acts what really moves, and merges the rest around it. */
export function bake(p: Piece): Piece {
  const u = p.userData as Record<string, unknown>, tries: (() => void)[] = [], rest: (() => void)[] = [];
  const acts = [...Object.values((u.acts ?? {}) as Record<string, Act>), ...(typeof u.animate === "function" ? [u.animate as Act] : [])];
  for (const a of acts) { rest.push(() => a(0, 0)); for (const [k, t] of [[0.35, 0.4], [1, 1.3], [1, 3.1]] as const) tries.push(() => a(k, t)); tries.push(() => a(0, 0)); }
  if (typeof u.setDrink === "function") { const f = u.setDrink as (k: string | null, ph: number, t: number) => void; for (const k of ["coffee-americano", "coffee-latte", "milktea", "milktea-pearl", "tea", "wellness-tea"]) for (const ph of [0.2, 0.5, 0.8, 1]) tries.push(() => f(k, ph, ph * 7)); rest.push(() => f(null, 0, 0)); }
  if (typeof u.fill === "function") { const f = u.fill as (k: number) => void; const back = p.userData.fillRest ?? 1; tries.push(() => f(0.4), () => f(0)); rest.push(() => f(back as number)); }
  const state = (o: THREE.Object3D) => { o.updateMatrix(); return `${o.visible}|${o.matrix.elements.map((e) => e.toFixed(5))}`; };
  const all: THREE.Object3D[] = []; p.traverse((o) => { if (o !== p) all.push(o); });
  const first = all.map(state), moves = new Set<THREE.Object3D>();
  all.forEach((o) => { if (!o.visible) moves.add(o); });
  for (const f of tries) { f(); all.forEach((o, i) => { if (!moves.has(o) && state(o) !== first[i]) moves.add(o); }); }
  rest.forEach((f) => f());
  const kept = new Set<THREE.Object3D>();
  const scan = (v: unknown, d: number) => { if (v instanceof THREE.Object3D) kept.add(v); else if (d && v && typeof v === "object") for (const x of Object.values(v)) scan(x, d - 1); };
  scan({ ...u, acts: 0 }, 3); kept.delete(p);
  mergeInto(p, (o) => moves.has(o) || kept.has(o) || o.name.startsWith("mv-"), () => false);
  if (AO.amount > 0) occlude(p, AO.amount, (p.userData.piece.mount ?? "floor") === "floor");
  return p;
}
/** Wrap a builder so that it returns the baked piece. */
export const baked = <A extends unknown[]>(f: (...a: A) => Piece) => (...a: A): Piece => bake(f(...a));
