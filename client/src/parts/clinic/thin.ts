/* Takes points out of a shape where nobody can tell: the middle row of a small bevel, a cut in the middle of a flat face, the fifth step of a tiny corner.
   A point only goes when the surface stays within TOL of where it was, so outlines move by less than a pixel from the nearest view and the shading runs on. */
const TOL = 0.0035, PASSES = 4;

/** pos and nor hold 3 numbers a point, tri 3 points a triangle; points that share a place but not a normal are separate. Gives the triangles that are left; no point is moved. */
export function thin(pos: Float32Array, nor: Float32Array, n: number, tri: Uint32Array): Uint32Array {
  let m = tri.length; if (m < 120) return tri;
  /* one number per place */
  const size = 1 << Math.ceil(Math.log2(n * 2)), slot = new Int32Array(size).fill(-1), at = new Int32Array(n), next = new Int32Array(n).fill(-1), head: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!; let h = (Math.imul(Math.round(x * 2e4), 73856093) ^ Math.imul(Math.round(y * 2e4), 19349663) ^ Math.imul(Math.round(z * 2e4), 83492791)) & (size - 1);
    for (;;) { const q = slot[h]!; if (q < 0) { slot[h] = head.length; at[i] = head.length; head.push(i); break; } const j = head[q]! * 3; if (Math.abs(pos[j]! - x) < 2e-5 && Math.abs(pos[j + 1]! - y) < 2e-5 && Math.abs(pos[j + 2]! - z) < 2e-5) { at[i] = q; next[i] = next[head[q]!]!; next[head[q]!] = i; break; } h = (h + 1) & (size - 1); }
  }
  const np = head.length, start = new Int32Array(np + 1), T = Uint32Array.from(tri), lock = new Uint8Array(np), ring: number[] = [], open: number[] = [];
  const P = (p: number, k: number) => pos[head[p]! * 3 + k]!;
  for (let pass = 0; pass < PASSES; pass++) {
    start.fill(0); for (let i = 0; i < m; i++) start[at[T[i]!]! + 1]!++; for (let i = 0; i < np; i++) start[i + 1]! += start[i]!;
    const list = new Uint32Array(m), fill = start.slice(0, np); for (let i = 0; i < m; i++) list[fill[at[T[i]!]!]!++] = (i / 3) | 0;
    lock.fill(0); let gone = 0;
    for (let v = 0; v < np; v++) {
      const s0 = start[v]!, s1 = start[v + 1]!; if (lock[v] || s1 === s0 || s1 - s0 > 14) continue;
      /* neighbours; one that belongs to a single triangle lies on an open rim */
      ring.length = open.length = 0; let bad = false;
      for (let q = s0; q < s1; q++) for (let k = 0; k < 3; k++) { const u = at[T[list[q]! * 3 + k]!]!; if (u === v) continue; const i = ring.indexOf(u); if (i < 0) { ring.push(u); open.push(1); } else open[i]!++; }
      let rim = 0; for (const c of open) { if (c === 1) rim++; else if (c > 2) bad = true; } if (bad || (rim && rim !== 2)) continue;
      const vx = P(v, 0), vy = P(v, 1), vz = P(v, 2); let best = -1, cost = 1e9;
      for (let i = 0; i < ring.length; i++) {
        const u = ring[i]!; if (rim && open[i] !== 1) continue; const ux = P(u, 0), uy = P(u, 1), uz = P(u, 2);
        if (rim) { // stays on the line of the rim?
          let w = -1; for (let j = 0; j < ring.length; j++) if (j !== i && open[j] === 1) w = ring[j]!; const ax = P(w, 0) - ux, ay = P(w, 1) - uy, az = P(w, 2) - uz, bx = vx - ux, by = vy - uy, bz = vz - uz, cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, l = ax * ax + ay * ay + az * az;
          if (l < 1e-10 || cx * cx + cy * cy + cz * cz > TOL * TOL * 0.4 * l) continue;
        }
        let worst = 0, was = 0, will = 0, held = false; // area before and after; is there still a face where the point was?
        for (let q = s0; q < s1; q++) {
          const t = list[q]! * 3; let k = 0, a = at[T[t]!]!, b = at[T[t + 1]!]!, c = at[T[t + 2]!]!; if (b === v) { k = 1; [a, b, c] = [b, c, a]; } else if (c === v) { k = 2; [a, b, c] = [c, a, b]; }
          const bx = P(b, 0), by = P(b, 1), bz = P(b, 2), ex = P(c, 0) - bx, ey = P(c, 1) - by, ez = P(c, 2) - bz;
          let px = vx - bx, py = vy - by, pz = vz - bz; const ox = ey * pz - ez * py, oy = ez * px - ex * pz, oz = ex * py - ey * px;
          const lo = Math.sqrt(ox * ox + oy * oy + oz * oz); was += lo; if (b === u || c === u) continue;
          const qx = ux - bx, qy = uy - by, qz = uz - bz, nx = ey * qz - ez * qy, ny = ez * qx - ex * qz, nz = ex * qy - ey * qx;
          const ln = Math.sqrt(nx * nx + ny * ny + nz * nz); will += ln; if (ln < 1e-8 || (ox * nx + oy * ny + oz * nz) < 0.88 * lo * ln) { worst = 1; break; }
          const d = Math.abs(px * nx + py * ny + pz * nz) / ln; if (d > worst) { worst = d; if (d > TOL) break; }
          /* a sliver looks torn where its corners are lit differently */
          const e2 = ex * ex + ey * ey + ez * ez, q2 = qx * qx + qy * qy + qz * qz; if (ln < 0.02 * Math.max(e2, q2) && lo > 0.02 * e2) { worst = 1; break; }
          /* the corner takes over the normal at u that is nearest to its own */
          const w = T[t + k]! * 3; let near = -1, g = 0; for (let j = head[u]!; j >= 0; j = next[j]!) { const f = nor[j * 3]! * nor[w]! + nor[j * 3 + 1]! * nor[w + 1]! + nor[j * 3 + 2]! * nor[w + 2]!; if (f > near) { near = f; g = j * 3; } } if (near < 0.8) { worst = 1; break; }
          /* where the point was, the light may hardly change: the larger the face, the less */
          const l2 = ln * ln, wu = (ox * nx + oy * ny + oz * nz) / l2, wc = ((qy * pz - qz * py) * -nx + (qz * px - qx * pz) * -ny + (qx * py - qy * px) * -nz) / l2, wb = 1 - wu - wc;
          if (wu > -0.02 && wb > -0.02 && wc > -0.02) {
            held = true; const B = T[t + ((k + 1) % 3)]! * 3, D = T[t + ((k + 2) % 3)]! * 3; let ix = 0, iy = 0, iz = 0; for (const [q, r] of [[wu, g], [wb, B], [wc, D]] as const) { ix += q * nor[r]!; iy += q * nor[r + 1]!; iz += q * nor[r + 2]!; }
            const dot = (ix * nor[w]! + iy * nor[w + 1]! + iz * nor[w + 2]!) / (Math.sqrt(ix * ix + iy * iy + iz * iz) || 1), most = 0.04 + Math.min(0.35, 0.01 / Math.sqrt(ln)); if (dot < 1 - most * most / 2) { worst = 1; break; }
          }
        }
        if (worst > TOL || !held || was - will > TOL * 2 * Math.sqrt(was)) continue; const l = (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2, c = worst * 4 + Math.sqrt(l) * 0.02; if (c < cost) { cost = c; best = u; }
      }
      if (best < 0) continue;
      for (let q = s0; q < s1; q++) {
        const t = list[q]! * 3; let k = -1, both = false; for (let j = 0; j < 3; j++) { const p = at[T[t + j]!]!; if (p === v) k = j; else if (p === best) both = true; }
        if (both) { T[t] = T[t + 1] = T[t + 2] = 0xffffffff; continue; }
        const w = T[t + k]! * 3; let near = -2, to = 0; for (let j = head[best]!; j >= 0; j = next[j]!) { const f = nor[j * 3]! * nor[w]! + nor[j * 3 + 1]! * nor[w + 1]! + nor[j * 3 + 2]! * nor[w + 2]!; if (f > near) { near = f; to = j; } } T[t + k] = to;
      }
      for (const u of ring) lock[u] = 1; lock[v] = 1; gone++;
    }
    let w = 0; for (let i = 0; i < m; i += 3) if (T[i] !== 0xffffffff) { T[w] = T[i]!; T[w + 1] = T[i + 1]!; T[w + 2] = T[i + 2]!; w += 3; } m = w; if (gone < np * 0.01) break;
  }
  return T.slice(0, m);
}
