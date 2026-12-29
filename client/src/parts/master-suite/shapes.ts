/* Soft shapes for the master suite: everything a rounded toy house needs that a plain box can't give.
   All return BufferGeometry with position, normal and uv, so mergeStatic can merge them. */
import * as THREE from "three";

const cache = new Map<string, THREE.BufferGeometry>();
const memo = <T extends THREE.BufferGeometry>(k: string, make: () => T): T => {
  let g = cache.get(k) as T | undefined;
  if (!g) cache.set(k, (g = make()));
  return g;
};
const TAU = Math.PI * 2;
const finish = (pos: number[], idx: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

/** Plan outlines (seen from above), as points with outward normals. */
export type Outline = { pts: [number, number][]; nor: [number, number][]; key: string };
/** Rounded rectangle w (x) by d (z), corner radius r, `seg` points per corner. */
export function roundRect(w: number, d: number, r: number, seg = 6, side = 1): Outline {
  r = Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4);
  const pts: [number, number][] = [], nor: [number, number][] = [];
  const c: [number, number, number][] = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
  c.forEach(([cx, cz, q], i) => {
    for (let j = 0; j <= seg; j++) {
      const a = (q + j / seg) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); nor.push([Math.cos(a), Math.sin(a)]);
    }
    // extra points along the straight side (for folds and waves)
    const n = c[(i + 1) % 4]!, a = (q + 1) * (Math.PI / 2), nx = Math.cos(a), nz = Math.sin(a);
    for (let j = 1; j < side; j++) {
      const f = j / side;
      pts.push([(cx + (n[0] - cx) * f) + nx * r, (cz + (n[1] - cz) * f) + nz * r]); nor.push([nx, nz]);
    }
  });
  return { pts, nor, key: `rr${[w, d, r, seg, side]}` };
}
/** Superellipse: n = 2 is an ellipse, 3 to 4 a soft squircle. `egg` > 0 narrows the -z end. */
export function squircle(w: number, d: number, n = 2.6, seg = 32, egg = 0): Outline {
  const p = (a: number): [number, number] => {
    const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n);
    const z = s * k; return [c * k * (w / 2) * (1 + egg * z), z * (d / 2)];
  };
  const pts: [number, number][] = [], nor: [number, number][] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, [x1, z1] = p(a - 0.01), [x2, z2] = p(a + 0.01), l = Math.hypot(x2 - x1, z2 - z1) || 1;
    pts.push(p(a)); nor.push([(z2 - z1) / l, -(x2 - x1) / l]);
  }
  return { pts, nor, key: `sq${[w, d, n, seg, egg]}` };
}
/** The same outline with n points, close together in the bends and far apart on flat sides: smoother rims for fewer triangles. */
export function bends(o: Outline, n: number): Outline {
  const m = o.pts.length, run = [0];
  for (let i = 0; i < m; i++) {
    const a = o.pts[i]!, b = o.pts[(i + 1) % m]!, p = o.nor[i]!, q = o.nor[(i + 1) % m]!, s = Math.hypot(b[0] - a[0], b[1] - a[1]);
    run.push(run[i]! + s * (0.35 + Math.sqrt(Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1])) / Math.max(s, 1e-6))));
  }
  const pts: [number, number][] = [], nor: [number, number][] = [];
  for (let k = 0, i = 0; k < n; k++) {
    const s = (k / n) * run[m]!; while (run[i + 1]! < s) i++;
    const f = (s - run[i]!) / (run[i + 1]! - run[i]!), j = (i + 1) % m, a = o.pts[i]!, b = o.pts[j]!, p = o.nor[i]!, q = o.nor[j]!, x = p[0] + (q[0] - p[0]) * f, z = p[1] + (q[1] - p[1]) * f, l = Math.hypot(x, z);
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); nor.push([x / l, z / l]);
  }
  return { pts, nor, key: `be${o.key}|${n}` };
}
export const circle = (r: number, seg = 28): Outline => squircle(r * 2, r * 2, 2, seg);

/** Sweeps an outline through a profile, bottom to top (or round and back down the inside of a tub).
    profile = [offset outwards from the outline, y, scale = 1, shiftZ = 0]. `capA`/`capB` close the first/last ring.
    `wave` = [count, depth, y0, y1]: cloth-like folds that fade from y0 (full) to y1 (none). */
export function loft(o: Outline, profile: [number, number, number?, number?][], opt: { capA?: boolean; capB?: boolean; wave?: [number, number, number, number] } = {}): THREE.BufferGeometry {
  return memo(`lo${o.key}|${JSON.stringify(profile)}|${JSON.stringify(opt)}`, () => {
    const n = o.pts.length, pos: number[] = [], idx: number[] = [];
    let len = 0; const run = o.pts.map((p, i) => { const q = o.pts[(i + 1) % n]!; const v = len; len += Math.hypot(q[0] - p[0], q[1] - p[1]); return v; });
    for (const [off, y, sc = 1, sz = 0] of profile) {
      for (let i = 0; i < n; i++) {
        const [x, z] = o.pts[i]!, [nx, nz] = o.nor[i]!;
        let e = off;
        if (opt.wave) { const [cnt, dep, y0, y1] = opt.wave; const f = THREE.MathUtils.clamp((y - y1) / (y0 - y1), 0, 1); e += Math.sin((run[i]! / len) * TAU * cnt) * dep * f * f; }
        pos.push(x * sc + nx * e, y, z * sc + nz * e + sz);
      }
    }
    for (let r = 0; r < profile.length - 1; r++) for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n;
      idx.push(a, c, b, b, c, d);
    }
    const cap = (ring: number, up: boolean) => {
      // a separate fan so the cap has its own flat normal
      const base = pos.length / 3; let cx = 0, cz = 0;
      for (let i = 0; i < n; i++) { const k = (ring * n + i) * 3; pos.push(pos[k]!, pos[k + 1]!, pos[k + 2]!); cx += pos[k]!; cz += pos[k + 2]!; }
      pos.push(cx / n, pos[ring * n * 3 + 1]!, cz / n);
      for (let i = 0; i < n; i++) { const a = base + i, b = base + ((i + 1) % n), m = base + n; if (up) idx.push(a, m, b); else idx.push(a, b, m); }
    };
    if (opt.capA) cap(0, false);
    if (opt.capB) cap(profile.length - 1, true);
    return finish(pos, idx);
  });
}
/** Solid slab with rounded corners in plan and soft top (and bottom) edges: counters, seats, trays, table tops, bases. Origin at its bottom centre. */
export function slab(o: Outline, h: number, bevel = 0.02, bottom = 0.008, seg = 3): THREE.BufferGeometry {
  const p: [number, number][] = [];
  for (let i = 0; i <= 1; i++) p.push([-bottom * (1 - i), bottom * i]);
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * (Math.PI / 2); p.push([-bevel * (1 - Math.cos(a)), h - bevel + bevel * Math.sin(a)]); }
  return loft(o, p, { capA: true, capB: true });
}

/** Stuffed cushion or pillow lying flat, centred on its origin. pinch = how much the corners stick out like a real pillow (0 to 0.15); flat = fuller, squarer body. */
export function cushion(w: number, h: number, d: number, pinch = 0.07, flat = 3, seg = 10): THREE.BufferGeometry {
  return memo(`cu${[w, h, d, pinch, flat, seg]}`, () => {
    const pos: number[] = [], idx: number[] = [], id = new Map<string, number>();
    const at = (i: number, j: number, s: number) => {
      const edge = i === 0 || j === 0 || i === seg || j === seg, k = `${i},${j},${edge ? 0 : s}`;
      let v = id.get(k);
      if (v === undefined) {
        const e = (t: number) => Math.sin((t * 2 - 1) * Math.PI / 2), u = e(i / seg), q = e(j / seg);
        const y = Math.pow(Math.max(0, (1 - Math.pow(Math.abs(u), flat)) * (1 - Math.pow(Math.abs(q), flat))), 0.55) * (h / 2);
        const cr = 1 - 0.5 * Math.max(0, Math.abs(u) + Math.abs(q) - 1.72); // round the very tips
        id.set(k, (v = pos.length / 3));
        pos.push((w / 2) * u * (1 - pinch * (1 - q * q)) * cr, y * s, (d / 2) * q * (1 - pinch * (1 - u * u)) * cr);
      }
      return v;
    };
    for (const s of [1, -1]) for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) {
      const a = at(i, j, s), b = at(i + 1, j, s), c = at(i, j + 1, s), e = at(i + 1, j + 1, s);
      if (s > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
    }
    return finish(pos, idx);
  });
}

/** Round pipe through points (smooth curve): taps, handles, rails, chair legs. rEnd tapers it. Ends are closed with round caps.
    ends = [start, end]: 2 round cap, 1 simple cap for thin pipes, 0 open (when the end sits inside something). */
export function pipe(points: [number, number, number][], r: number, seg = 14, sides = 8, rEnd = r, tension = 0.5, ends: [0 | 1 | 2, 0 | 1 | 2] = [2, 2]): THREE.BufferGeometry {
  return memo(`pi${JSON.stringify([points, r, seg, sides, rEnd, tension, ends])}`, () => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "catmullrom", tension);
    const fr = curve.computeFrenetFrames(seg, false), pos: number[] = [], idx: number[] = [];
    const rings: { c: THREE.Vector3; r: number; k: number }[] = [];
    const caps: [number, number][][] = [[], [[0, 0.8]], [[1, 0.15], [0.72, 0.7], [0, 1]]];
    const t0 = curve.getTangentAt(0), t1 = curve.getTangentAt(1), P0 = curve.getPointAt(0), P1 = curve.getPointAt(1);
    for (const [a, b] of [...caps[ends[0]]!].reverse()) rings.push({ c: P0.clone().addScaledVector(t0, -r * b), r: r * a, k: 0 });
    for (let i = 0; i <= seg; i++) rings.push({ c: curve.getPointAt(i / seg), r: r + (rEnd - r) * (i / seg), k: i });
    for (const [a, b] of caps[ends[1]]!) rings.push({ c: P1.clone().addScaledVector(t1, rEnd * b), r: rEnd * a, k: seg });
    for (const g of rings) for (let j = 0; j < sides; j++) {
      const a = (j / sides) * TAU, N = fr.normals[g.k]!, B = fr.binormals[g.k]!;
      pos.push(g.c.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * g.r, g.c.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * g.r, g.c.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * g.r);
    }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
      idx.push(a, b, c, b, d, c);
    }
    return finish(pos, idx);
  });
}

/** Flat shape in the XY plane with thickness d (towards +Z) and soft edges: arched headboards, mirrors, door panels with a curved top.
    pts = outline counter-clockwise as seen from +Z. Origin stays where the points put it; back at z = 0. */
export function plate(shape: THREE.Shape, d: number, bevel = 0.015, seg = 2, curve = 10, key = ""): THREE.BufferGeometry {
  const make = () => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(d - bevel * 2, 0.001), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: curve });
    g.translate(0, 0, bevel); g.clearGroups(); return g as THREE.BufferGeometry;
  };
  return key ? memo(`pl${key}|${[d, bevel, seg, curve]}`, make) : make();
}
/** Rounded rectangle standing in XY, bottom edge at y = 0, centred on x. `arch` lifts the top into a soft arch. */
export function rrShape(w: number, h: number, r = 0.05, arch = 0): THREE.Shape {
  const s = new THREE.Shape(), a = w / 2; r = Math.min(r, a - 1e-3, h / 2 - 1e-3);
  s.moveTo(-a + r, 0); s.lineTo(a - r, 0); s.quadraticCurveTo(a, 0, a, r); s.lineTo(a, h - r);
  if (arch > 0) { s.bezierCurveTo(a, h - r + arch * 0.75, a * 0.55, h + arch, 0, h + arch); s.bezierCurveTo(-a * 0.55, h + arch, -a, h - r + arch * 0.75, -a, h - r); }
  else { s.quadraticCurveTo(a, h, a - r, h); s.lineTo(-a + r, h); s.quadraticCurveTo(-a, h, -a, h - r); }
  s.lineTo(-a, r); s.quadraticCurveTo(-a, 0, -a + r, 0);
  return s;
}
/** Same shape with a hole that leaves a rim of width `rim`: picture and mirror frames. */
export function rrFrame(w: number, h: number, r: number, rim: number, arch = 0): THREE.Shape {
  const s = rrShape(w, h, r, arch), inner = rrShape(w - rim * 2, h - rim * 2, Math.max(r - rim, 0.01), arch * ((w - rim * 2) / w));
  s.holes.push(new THREE.Path(inner.getPoints(8).map((p) => new THREE.Vector2(p.x, p.y + rim)).reverse()));
  return s;
}

export interface DrapeOpts {
  /** the thing it lies on: width x, z of the head end and the foot end, top height */ w: number; z0: number; z1: number; top: number;
  /** cloth thickness over the top, how far it hangs down at the sides and foot */ thick: number; drop: number;
  /** softness of the bend over the edge */ r?: number; /** fold depth at the hem */ fold?: number; folds?: number;
  nx?: number; nz?: number; puff?: number; /** hangs over the foot end too */ foot?: boolean;
  /** body mounds for morph targets: x of each sleeper, z from (shoulders) to (feet), height, half width */ mounds?: { x: number; from: number; to: number; h: number; hw: number }[];
}
/** A thick blanket lying over a mattress: rounded head edge, soft bend over the sides, folds at the hem.
    With `mounds`, morph target i lifts it over sleeper i (mesh.morphTargetInfluences[i]). */
export function drape(o: DrapeOpts): THREE.BufferGeometry {
  return memo(`dr${JSON.stringify(o)}`, () => {
    const { w, z0, z1, top, thick, drop, r = 0.09, fold = 0.018, folds = 4.2, nx = 24, nz = 20, puff = 0.018, foot = true } = o;
    const arc = (Math.PI / 2) * r, L = arc + drop, hem = 0.05, X = w / 2 - r + thick, rows: number[] = [], cols: number[] = [];
    // sample positions: denser at the bends
    const spread = (a: number, n: number, out: number[], neg: boolean, pos: boolean) => {
      const tail = [0.33, 0.66, 1].map((f) => a + arc * f).concat([0.4, 0.75, 1].map((f) => a + arc + drop * f), a + L + hem * 0.5, a + L + hem);
      if (neg) for (const v of [...tail].reverse()) out.push(-v);
      for (let i = 0; i <= n; i++) out.push(-a + (2 * a * i) / n);
      if (pos) out.push(...tail);
    };
    spread(X, nx, cols, true, true);
    const zEnd = foot ? z1 - r + thick : z1, zs: number[] = []; const half = (zEnd - z0) / 2, mid = (zEnd + z0) / 2;
    spread(half, nz, zs, false, foot);
    // rounded, closed head edge: extra rows that turn down onto the mattress
    const head = [[0.012, -0.95], [0, -0.7], [0.006, -0.38], [0.03, -0.1]] as const;
    for (const h of head) rows.push(-1000 + head.indexOf(h));
    rows.push(...zs.slice(0)); 
    const pos: number[] = [], idx: number[] = [], C = cols.length, bump: number[][] = (o.mounds ?? []).map(() => []);
    for (const zr of rows) {
      const hd = zr <= -900 ? head[zr + 1000]! : null, v = hd ? -half + hd[0] : zr;
      for (const u of cols) {
        const qx = THREE.MathUtils.clamp(u, -X, X), qz = foot ? Math.min(v, half) : v, dx = u - qx, dz = v - qz, dist = Math.hypot(dx, dz);
        const D = Math.min(dist, L + hem), ux = dist > 1e-6 ? dx / dist : 0, uz = dist > 1e-6 ? dz / dist : 0;
        let out = 0, down = 0;
        if (D <= arc) { const a = D / r; out = Math.sin(a) * r; down = (1 - Math.cos(a)) * r; }
        else if (D <= L) { out = r; down = r + D - arc; }
        else { const e = (D - L) / hem; out = r - 0.035 * e; down = r + drop + 0.012 * Math.sin(e * Math.PI) - 0.02 * e; }
        const f = THREE.MathUtils.clamp((down - r * 0.4) / (drop + r * 0.6), 0, 1), run = Math.abs(ux) > Math.abs(uz) ? qz * Math.sign(ux) : qx * Math.sign(uz) + 1.3;
        if (dist > 1e-6) out += (Math.sin(run * folds * Math.PI + (ux > 0 ? 0.6 : 0)) * 0.7 + Math.sin(run * folds * 1.7 * Math.PI + 1) * 0.3) * fold * Math.pow(f, 1.4);
        const inX = 1 - Math.pow(Math.abs(qx) / X, 4), inZ = 1 - Math.pow(Math.abs((qz) / half), 6);
        let y = top + thick - down + puff * inX * Math.max(inZ, 0) * (0.65 + 0.35 * Math.sin(qx * 5.1 + 0.4) * Math.sin(qz * 4.3 + 1.1));
        if (hd) y += hd[1] * thick * (1 - f);
        pos.push(qx + ux * out, y, mid + qz + uz * out);
        (o.mounds ?? []).forEach((m, i) => {
          const zz = mid + qz, sx = (qx - m.x) / m.hw, along = THREE.MathUtils.smoothstep(zz, m.from - 0.3, m.from + 0.02) * (1 - 0.45 * THREE.MathUtils.smoothstep(zz, m.from + 0.35, m.to - 0.1)) * (1 - THREE.MathUtils.smoothstep(zz, m.to - 0.05, m.to + 0.22));
          bump[i]!.push(0, m.h * Math.exp(-sx * sx * 0.9) * along * (1 - f), 0);
        });
      }
    }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < C - 1; j++) {
      const a = i * C + j, b = a + 1, c = a + C, d = c + 1; idx.push(a, c, b, b, c, d);
    }
    const g = finish(pos, idx);
    if (o.mounds?.length) {
      const base = g.getAttribute("normal"), mp: THREE.BufferAttribute[] = [], mn: THREE.BufferAttribute[] = [];
      bump.forEach((b) => {
        const t = finish(pos.map((v, k) => v + b[k]!), idx), tn = t.getAttribute("normal"), rel = new Float32Array(tn.array.length);
        for (let k = 0; k < rel.length; k++) rel[k] = tn.array[k]! - base.array[k]!;
        mp.push(new THREE.Float32BufferAttribute(b, 3)); mn.push(new THREE.BufferAttribute(rel, 3));
      });
      g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = true;
    }
    return g;
  });
}
/** Drops needle triangles (one side shorter than 0.12 mm): every turned shape leaves a ring of them at its middle point. Nothing visible changes. */
export function trim(root: THREE.Object3D): void {
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Object.keys(o.geometry.morphAttributes).length) return;
    const src = o.geometry as THREE.BufferGeometry; let g = done.get(src);
    if (!g) {
      const p = src.getAttribute("position"), n = src.index ? src.index.count : p.count, at = (i: number) => (src.index ? src.index.getX(i) : i), keep: number[] = [];
      for (let i = 0; i < n; i += 3) {
        const x = at(i), y = at(i + 1), z = at(i + 2); a.fromBufferAttribute(p, x); b.fromBufferAttribute(p, y); c.fromBufferAttribute(p, z);
        if (Math.min(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a)) > 1.44e-8) keep.push(x, y, z);
      }
      if (keep.length === n) g = src;
      else if (src.index) { g = src.clone(); g.setIndex(keep); }
      else {
        g = new THREE.BufferGeometry();
        for (const [k, t] of Object.entries(src.attributes)) { const s = t.itemSize, v = new Float32Array(keep.length * s); keep.forEach((q, i) => { for (let j = 0; j < s; j++) v[i * s + j] = t.getComponent(q, j); }); g.setAttribute(k, new THREE.BufferAttribute(v, s)); }
      }
      done.set(src, g);
    }
    o.geometry = g;
  });
}
