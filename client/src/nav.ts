import type { Point, Rect } from "./plan";

/* ------------------------------------------------------------------ */
/* Walking: a fine grid over the floor, A* on it, and a pass that       */
/* straightens the route. Obstacles are the real wall and furniture    */
/* footprints, so what can be walked always matches what is shown.     */
/* ------------------------------------------------------------------ */

/** Half the width a walking person needs. */
export const BODY_R = 0.28; // shoulders of the taller figures clear walls and door frames
const CELL = 0.15;
/** Pieces are looked up by the square metre they are near, so a check looks at three or four instead of all. */
const TILE = 1;
const TILE_REACH = 0.5;

export class NavGrid {
  private readonly cols: number;
  private readonly rows: number;
  private readonly solid: Uint8Array;
  private readonly tiles: Rect[][] = [];
  private readonly tileCols: number;

  constructor(readonly bounds: Rect, private readonly rects: readonly Rect[], readonly radius = BODY_R) {
    const [x1, z1, x2, z2] = bounds;
    this.tileCols = Math.ceil((x2 - x1) / TILE);
    const tileRows = Math.ceil((z2 - z1) / TILE);
    for (let i = 0; i < this.tileCols * tileRows; i++) this.tiles.push([]);
    for (const rect of rects) {
      const c1 = Math.max(0, Math.floor((rect[0] - TILE_REACH - x1) / TILE));
      const c2 = Math.min(this.tileCols - 1, Math.floor((rect[2] + TILE_REACH - x1) / TILE));
      const r1 = Math.max(0, Math.floor((rect[1] - TILE_REACH - z1) / TILE));
      const r2 = Math.min(tileRows - 1, Math.floor((rect[3] + TILE_REACH - z1) / TILE));
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) this.tiles[r * this.tileCols + c]!.push(rect);
    }
    this.cols = Math.ceil((x2 - x1) / CELL);
    this.rows = Math.ceil((z2 - z1) / CELL);
    this.solid = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const [x, z] = this.centre(c, r);
        if (this.blocked(x, z)) this.solid[r * this.cols + c] = 1;
      }
    }
  }

  private centre(c: number, r: number): Point {
    return [this.bounds[0] + (c + 0.5) * CELL, this.bounds[1] + (r + 0.5) * CELL];
  }
  private cell(x: number, z: number): [number, number] {
    return [Math.floor((x - this.bounds[0]) / CELL), Math.floor((z - this.bounds[1]) / CELL)];
  }

  /** True where a body cannot stand. */
  blocked(x: number, z: number, radius = this.radius): boolean {
    const [bx1, bz1, bx2, bz2] = this.bounds;
    if (x < bx1 + radius || x > bx2 - radius || z < bz1 + radius || z > bz2 - radius) return true;
    const tile = this.tiles[Math.floor((z - bz1) / TILE) * this.tileCols + Math.floor((x - bx1) / TILE)];
    for (const rect of radius <= TILE_REACH && tile ? tile : this.rects) {
      const dx = Math.max(rect[0] - x, 0, x - rect[2]);
      const dz = Math.max(rect[1] - z, 0, z - rect[3]);
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    return false;
  }

  /** True when a body can go straight from a to b. */
  clear(a: Point, b: Point): boolean {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / 0.07));
    for (let i = 0; i <= n; i++) {
      if (this.blocked(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, this.radius - 0.01)) return false;
    }
    return true;
  }

  /** The closest free floor to a point (which may be inside a piece). */
  nearestOpen(p: Point): Point | null {
    if (!this.blocked(p[0], p[1])) return p;
    const [c0, r0] = this.cell(p[0], p[1]);
    let best: Point | null = null;
    let bestD = Infinity;
    for (let ring = 1; ring < 40; ring++) {
      if (best && ring * CELL > bestD + CELL) break;
      for (let r = r0 - ring; r <= r0 + ring; r++) {
        for (let c = c0 - ring; c <= c0 + ring; c++) {
          if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== ring) continue;
          if (r < 0 || c < 0 || r >= this.rows || c >= this.cols || this.solid[r * this.cols + c]) continue;
          const q = this.centre(c, r);
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (d < bestD) { bestD = d; best = q; }
        }
      }
    }
    return best;
  }

  /** Corner points from start to goal (goal included), or null when there is no way. */
  findPath(start: Point, goal: Point): Point[] | null {
    const a = this.nearestOpen(start);
    const b = this.nearestOpen(goal);
    if (!a || !b) return null;
    if (this.clear(a, b)) return a === start ? [b] : [a, b];
    const { cols, rows, solid } = this;
    const [ac, ar] = this.cell(a[0], a[1]);
    const [bc, br] = this.cell(b[0], b[1]);
    const from = this.openCell(ac, ar);
    const to = this.openCell(bc, br);
    if (from < 0 || to < 0) return null;
    const cost = new Float32Array(cols * rows).fill(Infinity);
    const prev = new Int32Array(cols * rows).fill(-1);
    const heap: [number, number][] = [];
    const push = (f: number, i: number) => {
      heap.push([f, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const up = (k - 1) >> 1;
        if (heap[up]![0] <= heap[k]![0]) break;
        [heap[up], heap[k]] = [heap[k]!, heap[up]!];
        k = up;
      }
    };
    const pop = (): number => {
      const top = heap[0]![1];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1;
          if (l >= heap.length) break;
          const m = l + 1 < heap.length && heap[l + 1]![0] < heap[l]![0] ? l + 1 : l;
          if (heap[k]![0] <= heap[m]![0]) break;
          [heap[m], heap[k]] = [heap[k]!, heap[m]!];
          k = m;
        }
      }
      return top;
    };
    const guess = (i: number) => {
      const dc = Math.abs((i % cols) - (to % cols));
      const dr = Math.abs(Math.floor(i / cols) - Math.floor(to / cols));
      return Math.max(dc, dr) + 0.414 * Math.min(dc, dr);
    };
    cost[from] = 0;
    push(guess(from), from);
    const done = new Uint8Array(cols * rows);
    while (heap.length) {
      const i = pop();
      if (i === to) break;
      if (done[i]) continue;
      done[i] = 1;
      const c = i % cols;
      const r = Math.floor(i / cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
          const j = nr * cols + nc;
          if (solid[j] || done[j]) continue;
          // no squeezing diagonally past a corner
          if (dr && dc && (solid[r * cols + nc] || solid[nr * cols + c])) continue;
          const g = cost[i]! + (dr && dc ? 1.414 : 1);
          if (g < cost[j]!) {
            cost[j] = g;
            prev[j] = i;
            push(g + guess(j), j);
          }
        }
      }
    }
    if (prev[to]! < 0 && to !== from) return null;
    const cells: Point[] = [b];
    for (let i = prev[to]!; i >= 0 && i !== from; i = prev[i]!) cells.push(this.centre(i % cols, Math.floor(i / cols)));
    cells.push(a);
    cells.reverse();
    // straighten: keep only the corners that are needed
    const out: Point[] = a === start ? [] : [a];
    let k = 0;
    while (k < cells.length - 1) {
      let far = cells.length - 1;
      while (far > k + 1 && !this.clear(cells[k]!, cells[far]!)) far--;
      out.push(cells[far]!);
      k = far;
    }
    return out;
  }

  private openCell(c: number, r: number): number {
    for (let ring = 0; ring < 4; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const i = nr * this.cols + nc;
          if (!this.solid[i]) return i;
        }
      }
    }
    return -1;
  }
}
