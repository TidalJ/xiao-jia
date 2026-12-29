/* Walking in the shop: a small grid that knows what is solid, shortest paths, and smooth rails for the trolley. */
export type P2 = [number, number];
/** [centre x, centre z, width, depth] */
export type Rect = [number, number, number, number];
export interface Turned { x: number; z: number; w: number; d: number; ry: number }

export class Nav {
  readonly cols: number; readonly rows: number; private base: Uint8Array;
  constructor(readonly solid: Rect[], readonly x0: number, readonly z0: number, readonly x1: number, readonly z1: number, readonly r = 0.24, readonly cell = 0.12) {
    this.cols = Math.ceil((x1 - x0) / cell) + 1; this.rows = Math.ceil((z1 - z0) / cell) + 1; this.base = new Uint8Array(this.cols * this.rows);
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) { const [x, z] = this.at(i, j); this.base[j * this.cols + i] = this.hits(x, z, []) ? 1 : 0; }
  }
  private at(i: number, j: number): P2 { return [this.x0 + i * this.cell, this.z0 + j * this.cell]; }
  /** true when a body of radius r at (x, z) touches something solid */
  hits(x: number, z: number, extra: Turned[], r = this.r): boolean {
    for (const [cx, cz, w, d] of this.solid) { const dx = Math.max(0, Math.abs(x - cx) - w / 2), dz = Math.max(0, Math.abs(z - cz) - d / 2); if (dx * dx + dz * dz < r * r) return true; }
    for (const e of extra) { const c = Math.cos(e.ry), s = Math.sin(e.ry), px = x - e.x, pz = z - e.z, lx = px * c - pz * s, lz = px * s + pz * c, dx = Math.max(0, Math.abs(lx) - e.w / 2), dz = Math.max(0, Math.abs(lz) - e.d / 2); if (dx * dx + dz * dz < r * r) return true; }
    return false;
  }
  private clear(a: P2, b: P2, extra: Turned[]): boolean {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.06);
    for (let i = 0; i <= n; i++) { const k = n ? i / n : 0; if (this.hits(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, extra, this.r * 0.98)) return false; }
    return true;
  }
  /** Shortest walk from a to b around everything solid; null when there is none. */
  path(a: P2, b: P2, extra: Turned[] = []): P2[] | null {
    const { cols, rows, cell } = this, N = cols * rows;
    const blocked = (i: number, j: number) => this.base[j * cols + i] === 1 || (extra.length > 0 && (() => { const [x, z] = this.at(i, j); return extra.some((e) => Math.hypot(x - e.x, z - e.z) < 1.2) && this.hits(x, z, extra); })());
    const near = (p: P2) => { let best = -1, bd = 1e9; const ci = Math.round((p[0] - this.x0) / cell), cj = Math.round((p[1] - this.z0) / cell); for (let j = Math.max(0, cj - 4); j <= Math.min(rows - 1, cj + 4); j++) for (let i = Math.max(0, ci - 4); i <= Math.min(cols - 1, ci + 4); i++) if (!blocked(i, j)) { const [x, z] = this.at(i, j), d = Math.hypot(x - p[0], z - p[1]); if (d < bd) { bd = d; best = j * cols + i; } } return best; };
    const s = near(a), e = near(b); if (s < 0 || e < 0) return null;
    const g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), ei = e % cols, ej = (e / cols) | 0;
    const heap: [number, number][] = [[0, s]]; g[s] = 0;
    const push = (f: number, n: number) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; } };
    const pop = () => { const t = heap[0]!, l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]![0] < heap[c]![0]) c++; if (heap[i]![0] <= heap[c]![0]) break; [heap[c], heap[i]] = [heap[i]!, heap[c]!]; i = c; } } return t; };
    while (heap.length) {
      const [, n] = pop(); if (done[n]) continue; done[n] = 1; if (n === e) break;
      const i = n % cols, j = (n / cols) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || blocked(ni, nj)) continue;
        if (di && dj && (blocked(i, nj) || blocked(ni, j))) continue;
        const m = nj * cols + ni, c = g[n]! + (di && dj ? 1.414 : 1); if (c < g[m]!) { g[m] = c; from[m] = n; push(c + Math.hypot(ni - ei, nj - ej), m); }
      }
    }
    if (!done[e]) return null;
    const raw: P2[] = [b]; for (let n = e; n >= 0; n = from[n]!) raw.push(this.at(n % cols, (n / cols) | 0)); raw.push(a); raw.reverse();
    const out: P2[] = [raw[0]!]; let i = 0;
    while (i < raw.length - 1) { let k = raw.length - 1; while (k > i + 1 && !this.clear(raw[i]!, raw[k]!, extra)) k--; out.push(raw[k]!); i = k; }
    return out;
  }
}

/** A line with rounded corners that can be read by distance. */
export class Rail {
  private pts: P2[] = []; private acc: number[] = [0]; readonly length: number;
  constructor(p: P2[], bend = 0.5) {
    const out: P2[] = [p[0]!];
    for (let i = 1; i < p.length - 1; i++) {
      const c = p[i]!, cut = (q: P2): P2 => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1, k = Math.min(bend, l * 0.5) / l; return [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]; };
      const a = cut(p[i - 1]!), b = cut(p[i + 1]!); for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([a[0] * u * u + 2 * c[0] * u * t + b[0] * t * t, a[1] * u * u + 2 * c[1] * u * t + b[1] * t * t]); }
    }
    out.push(p[p.length - 1]!);
    for (const q of out) { const l = this.pts[this.pts.length - 1]; if (!l) { this.pts.push(q); continue; } const d = Math.hypot(q[0] - l[0], q[1] - l[1]); if (d < 1e-4) continue; this.pts.push(q); this.acc.push(this.acc[this.acc.length - 1]! + d); }
    this.length = this.acc[this.acc.length - 1]!;
  }
  at(s: number): P2 {
    if (this.pts.length < 2 || s <= 0) return this.pts[0]!; if (s >= this.length) return this.pts[this.pts.length - 1]!;
    let i = 1; while (this.acc[i]! < s) i++; const a = this.pts[i - 1]!, b = this.pts[i]!, k = (s - this.acc[i - 1]!) / (this.acc[i]! - this.acc[i - 1]!);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
}
