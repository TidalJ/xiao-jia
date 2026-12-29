/* Few draws for a full office. Everything that keeps still against its neighbours becomes one mesh; each part that moves becomes one too.
   Colour goes into the vertices, roughness and metalness into the unused uv (x = roughness, y = metalness + 2 * lamp number), so one material draws
   wood, cloth, metal and the lamps that brighten and dim. A lamp keeps its own material as a dial: animate() turns it, sync() hands colour and glow to the shader. */
import * as THREE from "three";

const LAMPS = 32;
type Std = THREE.MeshStandardMaterial;
export interface Painter { material: Std; /** number of a lamp, 0 for plain colours */ lamp: (m: Std) => number; sync: () => void }
export function painter(): Painter {
  const lamps: Std[] = [], black = () => Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)), tint = { value: black() }, glow = { value: black() };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }); m.name = "office-paint"; m.customProgramCacheKey = () => "office-paint";
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = tint; s.uniforms.uGlow = glow;
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform vec3 uTint[${LAMPS}];\nuniform vec3 uGlow[${LAMPS}];\nvarying vec2 vPaint;\nvarying vec3 vGlow;`)
      .replace("#include <color_vertex>", "#include <color_vertex>\nint lampNo = int( floor( uv.y * 0.5 + 0.05 ) );\nvPaint = vec2( uv.x, uv.y - 2.0 * float( lampNo ) );\nvGlow = vec3( 0.0 );\nif ( lampNo > 0 ) { vColor.rgb = uTint[ lampNo - 1 ]; vGlow = uGlow[ lampNo - 1 ]; }");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPaint;\nvarying vec3 vGlow;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vPaint.x;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vPaint.y;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vGlow;");
  };
  return {
    material: m,
    lamp: (q) => { if (q.emissive.getHex() === 0) return 0; let i = lamps.indexOf(q); if (i < 0) i = lamps.push(q) - 1; if (i >= LAMPS) throw new Error("office: more lamps than LAMPS"); return i + 1; },
    sync: () => lamps.forEach((q, i) => { tint.value[i]!.copy(q.color); glow.value[i]!.copy(q.emissive).multiplyScalar(q.emissiveIntensity); }),
  };
}

/** radius of a part as it stands in the place */
const size = (o: THREE.Mesh) => { const g = o.geometry as THREE.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis(); };
interface Bit { o: THREE.Mesh; m: THREE.Matrix4 }
/** Which faces of still things nobody can ever see: they lie on the floor or a worktop, or lean on the back wall. y is the height in the place, n the direction. */
export type Hidden = (x: number, y: number, z: number, nx: number, ny: number, nz: number, /** throws a shadow: then its underside has to stay, because shadows are drawn from the faces turned away from the light */ cast: boolean) => boolean;
const N3 = new THREE.Matrix3();

/** One geometry from many. With `paint` the materials go into the vertices, without it uv stays what it was. */
function* join(list: Bit[], paint: Painter | null, hidden: Hidden | null, cast: boolean, clock: { n: number }): Generator<number, THREE.BufferGeometry> {
  let nv = 0, ni = 0; for (const { o } of list) { const g = o.geometry as THREE.BufferGeometry, n = g.attributes.position!.count; nv += n; ni += g.index ? g.index.count : n; }
  const pos = new Float32Array(nv * 3), nor = new Int16Array(nv * 4), uv = new Float32Array(nv * 2), col = paint ? new Uint16Array(nv * 4) : null, idx = new Uint32Array(ni), skip = new Uint8Array(nv);
  let b = 0, k = 0;
  for (const { o, m } of list) {
    const g = o.geometry as THREE.BufferGeometry, p = g.attributes.position!, n = g.attributes.normal!, u = g.attributes.uv, c = p.count, q = o.material as Std, lamp = paint ? paint.lamp(q) : 0; N3.getNormalMatrix(m);
    const e = m.elements, f = N3.elements, r = q.color ? Math.round(Math.min(1, q.color.r) * 65535) : 0, s = q.color ? Math.round(Math.min(1, q.color.g) * 65535) : 0, t = q.color ? Math.round(Math.min(1, q.color.b) * 65535) : 0;
    const pa = p.array as Float32Array, na = n.array as Float32Array;
    for (let i = 0; i < c; i++) {
      const j = b + i, x = pa[i * 3]!, y = pa[i * 3 + 1]!, z = pa[i * 3 + 2]!, a = na[i * 3]!, h = na[i * 3 + 1]!, d = na[i * 3 + 2]!;
      const X = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, Y = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, Z = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      let A = f[0]! * a + f[3]! * h + f[6]! * d, H = f[1]! * a + f[4]! * h + f[7]! * d, B = f[2]! * a + f[5]! * h + f[8]! * d; const l = Math.hypot(A, H, B) || 1; A /= l; H /= l; B /= l;
      pos[j * 3] = X; pos[j * 3 + 1] = Y; pos[j * 3 + 2] = Z; nor[j * 4] = A * 32767; nor[j * 4 + 1] = H * 32767; nor[j * 4 + 2] = B * 32767;
      if (col) { col[j * 4] = r; col[j * 4 + 1] = s; col[j * 4 + 2] = t; col[j * 4 + 3] = 65535; uv[j * 2] = q.roughness; uv[j * 2 + 1] = q.metalness + 2 * lamp; } else if (u) { uv[j * 2] = u.getX(i); uv[j * 2 + 1] = u.getY(i); }
      if (hidden) skip[j] = hidden(X, Y, Z, A, H, B, cast) ? 1 : 0;
    }
    const flip = m.determinant() < 0, src = g.index ? g.index.array : null, cnt = src ? src.length : c;
    for (let i = 0; i + 2 < cnt; i += 3) { const A = b + (src ? src[i]! : i), B = b + (src ? src[i + 1]! : i + 1), C = b + (src ? src[i + 2]! : i + 2); if (skip[A] && skip[B] && skip[C]) continue; idx[k++] = A; idx[k++] = flip ? C : B; idx[k++] = flip ? B : C; }
    b += c; if ((clock.n += c) > 6000) { clock.n = 0; yield 0; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 4, true));
  g.setIndex(new THREE.BufferAttribute(nv > 65535 ? idx.slice(0, k) : new Uint16Array(idx.subarray(0, k)), 1)); return g;
}

export interface FuseOpts { /** a named group that never moves although it is a mover or holds some (chairs, plants) */ rigid: (name: string) => boolean; /** part of the room a still piece belongs to; what is out of sight there is not drawn */ zone: (piece: THREE.Object3D) => string; hidden: Hidden }
/** Join `group` in steps. Only meshes that finish() marked are joined: whatever a piece added later moves by itself. */
export function* fuse(group: THREE.Group, still: THREE.Group, paint: Painter, o: FuseOpts): Generator<number, void> {
  group.updateMatrixWorld(true);
  const ONE = new THREE.Matrix4(), sets = new Map<string, { into: THREE.Object3D; list: Bit[]; mat: THREE.Material; paint: boolean; cast: boolean; receive: boolean; order: number; name: string }>();
  // `rel`: from q to `into`, taken along the way down, because a part that is shrunk to nothing at rest has no way back up
  const walk = (q: THREE.Object3D, piece: THREE.Object3D, into: THREE.Object3D, rigid: boolean, rel: THREE.Matrix4) => {
    if (q.name.startsWith("mv-") && !rigid) { into = q; rel = ONE; } rigid ||= o.rigid(q.name);
    if (q instanceof THREE.Mesh && q.userData.fixed) {
      const m = q.material as Std, plain = m.type === "MeshStandardMaterial" && !m.transparent && !m.map && m.side === THREE.FrontSide && !m.vertexColors, own = into === piece && (plain || m.userData.common) ? still : into;
      let cast = q.castShadow; if (cast && into !== piece) { if (size(q) < 0.1) cast = false; } // tiny moving bits throw no shadow
      const z = own === still && plain ? o.zone(piece) : "", key = plain ? `${own.uuid}|${z}|${own === still ? cast : ""}` : `${own.uuid}|${m.uuid}|${q.renderOrder}`;
      let s = sets.get(key); if (!s) sets.set(key, (s = { into: own, list: [], mat: plain ? paint.material : m, paint: plain, cast: false, receive: false, order: q.renderOrder, name: own === still && plain ? `still-${z}${cast ? "" : "-flat"}` : plain ? "paint" : m.name })); s.cast ||= cast; s.receive ||= q.receiveShadow;
      s.list.push({ o: q, m: own === still ? q.matrixWorld.clone() : rel });
    }
    for (const c of q.children) walk(c, piece, into, rigid, new THREE.Matrix4().multiplyMatrices(rel, c.matrix));
  };
  for (const p of [...group.children]) if (p !== still) walk(p, p, p, o.rigid(p.name), ONE);
  yield 0; const clock = { n: 0 };
  for (const s of sets.values()) {
    const g = yield* join(s.list, s.paint ? paint : null, s.paint && s.into === still ? o.hidden : null, s.cast, clock), mesh = new THREE.Mesh(g, s.mat); mesh.castShadow = s.cast; mesh.receiveShadow = s.receive; mesh.renderOrder = s.order; mesh.name = s.name; mesh.userData.keep = true; // joined already, nothing left to gain
    for (const e of s.list) e.o.removeFromParent(); s.into.add(mesh);
  }
  // groups that held nothing but still parts are empty now
  const prune = (q: THREE.Object3D) => { for (const c of [...q.children]) prune(c); if (!q.name && q.children.length === 0 && q.type === "Group" && q.parent) q.removeFromParent(); };
  for (const p of group.children) if (p !== still) prune(p);
  paint.sync();
}
