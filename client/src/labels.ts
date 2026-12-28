import * as THREE from "three";
import { HOME_ROOMS, roomBox, type RoomId } from "./plan";

/* ------------------------------------------------------------------ */
/* Names over the picture: the two people, libie for a moment, and the */
/* rooms when the whole house is in view. They are ordinary page text, */
/* so they are as sharp as the buttons at every distance, and they     */
/* make room for each other and for faces.                             */
/* ------------------------------------------------------------------ */

const FONT = "'PingFang TC','Noto Sans TC','Noto Sans CJK TC','Microsoft JhengHei',system-ui,sans-serif";
const TAG_H = 22;
const ROOM_H = 26;

const make = (layer: HTMLElement, text: string, css: string): HTMLDivElement => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;opacity:0;will-change:transform;transition:opacity 180ms;
    border-radius:99px;color:#433b31;font-family:${FONT};${css}`;
  el.textContent = text;
  layer.appendChild(el);
  return el;
};

/** Someone with a name: where the top and the middle of the head are on screen, and how large it is there. */
export interface HeadOnScreen { on: boolean; x: number; y: number; faceX: number; faceY: number; r: number; depth: number }

class Tag {
  readonly el: HTMLDivElement;
  readonly head: HeadOnScreen = { on: false, x: 0, y: 0, faceX: 0, faceY: 0, r: 0, depth: 0 };
  w = 44;
  /** Where the tag is wanted, and where it is, from the top of the head. */
  gx = 0;
  gy = 0;
  ox = 0;
  oy = 0;
  x = 0;
  y = 0;
  shown = false;
  constructor(layer: HTMLElement, name: string, dot: string) {
    this.el = make(layer, name, `height:${TAG_H}px;line-height:${TAG_H}px;padding:0 8px 0 7px;font-size:12.5px;font-weight:650;letter-spacing:.02em;
      background:rgb(255 253 248 / .95);box-shadow:0 0 0 .5px rgb(67 59 49 / .12),0 1px 4px rgb(67 59 49 / .18)`);
    const d = document.createElement("span");
    d.style.cssText = `display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:50%;background:${dot};vertical-align:1px`;
    this.el.prepend(d);
  }
  set(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.el.style.opacity = on ? "1" : "0";
  }
}

export class Labels {
  private readonly people: [Tag, Tag];
  private readonly cat: Tag;
  /** All who have a name: everybody makes room for everybody. */
  private readonly everyone: Tag[];
  private readonly pins: HTMLDivElement[];
  private readonly rooms: { id: RoomId; el: HTMLDivElement; at: THREE.Vector3; w: number; x: number; y: number }[];
  private roomsOn = false;
  private readonly v = new THREE.Vector3();
  private measured = false;
  readonly heads: [HeadOnScreen, HeadOnScreen];
  readonly catHead: HeadOnScreen;

  constructor(private readonly layer: HTMLElement, private readonly quick: boolean) {
    this.rooms = HOME_ROOMS.map((r) => {
      const b = roomBox(r.id);
      return {
        id: r.id, at: new THREE.Vector3(b.x, 0, b.z), w: 60, x: 0, y: 0,
        el: make(layer, r.label, `height:${ROOM_H}px;line-height:${ROOM_H}px;padding:0 11px;font-size:13.5px;font-weight:650;letter-spacing:.03em;
          background:rgb(255 253 248 / .93);box-shadow:0 0 0 .5px rgb(67 59 49 / .1),0 1px 5px rgb(67 59 49 / .2)`),
      };
    });
    const pin = (colour: string) => make(layer, "", `width:13px;height:13px;box-sizing:border-box;background:${colour};border:2.5px solid #fffdf8;box-shadow:0 1px 4px rgb(67 59 49 / .45)`);
    this.pins = [pin("#3f6fa8"), pin("#d9628b")];
    this.people = [new Tag(layer, "小團", "#4a7ab5"), new Tag(layer, "小鼠", "#e07a9c")];
    this.cat = new Tag(layer, "libie", "#d98a3c");
    this.heads = [this.people[0].head, this.people[1].head];
    this.catHead = this.cat.head;
    this.everyone = [...this.people, this.cat];
  }

  private measure(): void {
    // the text has its own width in every browser; asked once, when it is laid out
    for (const t of [...this.people, this.cat]) t.w = t.el.offsetWidth || t.w;
    for (const r of this.rooms) r.w = r.el.offsetWidth || r.w;
    this.measured = this.people[0].el.offsetWidth > 0;
  }

  /** Too much on top of something else: 0 when the tag is free here. */
  private clash(t: Tag, dx: number, dy: number, others: readonly Tag[]): number {
    const x = t.head.x + dx;
    const y1 = t.head.y + dy - TAG_H;
    let bad = 0;
    for (const o of others) {
      if (o === t || !o.head.on) continue;
      const { faceX, faceY, r } = o.head;
      const nx = Math.max(x - t.w / 2, Math.min(faceX, x + t.w / 2));
      const ny = Math.max(y1, Math.min(faceY, y1 + TAG_H));
      bad += Math.max(0, r - Math.hypot(nx - faceX, ny - faceY));
      if (!o.shown || o.head.depth > t.head.depth) continue; // the nearer one keeps its place
      const ex = (t.w + o.w) / 2 + 3 - Math.abs(x - (o.head.x + o.gx));
      const ey = TAG_H + 3 - Math.abs(y1 - (o.head.y + o.gy - TAG_H));
      if (ex > 0 && ey > 0) bad += Math.min(ex, ey);
    }
    return bad;
  }
  private place(t: Tag, on: boolean, dt: number, w: number, h: number, others: readonly Tag[]): void {
    const { head } = t;
    const show = on && head.on && head.x > -10 && head.x < w + 10 && head.y > 88 && head.y < h - 70;
    if (show) {
      let best = Infinity;
      let bx = 0;
      let by = 0;
      for (let k = 0; k <= 5; k++) for (let i = -3; i <= 3; i++) {
        const dx = i * 11;
        const dy = -k * 10;
        const cost = this.clash(t, dx, dy, others) * 8 + Math.abs(dx) * 0.9 + Math.abs(dy) + (dx === t.gx && dy === t.gy ? -7 : 0);
        if (cost < best) { best = cost; bx = dx; by = dy; }
      }
      const jump = !t.shown || this.quick;
      t.gx = bx;
      t.gy = by;
      const a = jump ? 1 : 1 - Math.exp(-9 * dt);
      t.ox += (bx - t.ox) * a;
      t.oy += (by - t.oy) * a;
      t.x = Math.min(w - t.w / 2 - 6, Math.max(t.w / 2 + 6, head.x + t.ox));
      t.y = head.y + t.oy - TAG_H;
      t.el.style.transform = `translate3d(${(t.x - t.w / 2).toFixed(1)}px,${t.y.toFixed(1)}px,0)`;
    }
    t.set(show);
  }

  /** Every frame. `whole`: the entire house is on screen, names of rooms instead of names of people. */
  update(dt: number, camera: THREE.Camera, w: number, h: number, whole: boolean, catOn: boolean): void {
    if (!this.measured) this.measure();
    const both = this.people;
    // the nearer one first, the other makes room
    const [a, b] = both[0].head.depth <= both[1].head.depth ? both : [both[1], both[0]];
    this.place(a, !whole, dt, w, h, this.everyone);
    this.place(b, !whole, dt, w, h, this.everyone);
    this.place(this.cat, catOn && !whole, dt, w, h, this.everyone);
    this.pins.forEach((el, i) => {
      const { head } = both[i]!;
      const on = whole && head.on;
      el.style.opacity = on ? "1" : "0";
      if (on) el.style.transform = `translate3d(${(head.x - 6.5).toFixed(1)}px,${(head.y - 13).toFixed(1)}px,0)`;
    });
    if (whole !== this.roomsOn) {
      this.roomsOn = whole;
      if (!whole) for (const r of this.rooms) r.el.style.opacity = "0";
    }
    if (!whole) return;
    for (const r of this.rooms) {
      this.v.copy(r.at).project(camera);
      r.x = ((this.v.x + 1) / 2) * w;
      r.y = ((1 - this.v.y) / 2) * h;
    }
    // apart from each other and from the pins of the people
    for (let pass = 0; pass < 4; pass++) {
      for (const r of this.rooms) {
        for (const q of this.rooms) {
          if (q === r) continue;
          const ex = (r.w + q.w) / 2 + 4 - Math.abs(r.x - q.x);
          const ey = ROOM_H + 4 - Math.abs(r.y - q.y);
          if (ex <= 0 || ey <= 0) continue;
          const d = (r.y < q.y || (r.y === q.y && r.x < q.x) ? -1 : 1) * ey * 0.5;
          r.y += d;
          q.y -= d;
        }
        for (const p of both) {
          if (!p.head.on) continue;
          const ey = ROOM_H / 2 + 10 - Math.abs(r.y - (p.head.y - 5));
          if (Math.abs(r.x - p.head.x) < r.w / 2 + 9 && ey > 0) r.y += (r.y < p.head.y - 5 ? -1 : 1) * ey;
        }
      }
    }
    for (const r of this.rooms) {
      // rooms beyond the edge, or under the buttons at the top and bottom, have no name on screen
      r.el.style.opacity = r.x > 8 && r.x < w - 8 && r.y > 70 && r.y < h - 84 ? "1" : "0";
      r.x = Math.min(w - r.w / 2 - 6, Math.max(r.w / 2 + 6, r.x));
      r.el.style.transform = `translate3d(${(r.x - r.w / 2).toFixed(1)}px,${(r.y - ROOM_H / 2).toFixed(1)}px,0)`;
    }
  }

  /** The height for another label at x, y so that it does not lie on a name. */
  clearOf(x: number, y: number, w: number, h: number): number {
    for (let k = 0; k < 2; k++) {
      for (const t of this.people) {
        if (t.shown && Math.abs(x - t.x) < (w + t.w) / 2 + 4 && y > t.y - 4 && y - h < t.y + TAG_H + 4) y = t.y - 5;
      }
    }
    return y;
  }
  /** Which person's name is at this point of the screen: 0, 1 or null. */
  personAt(x: number, y: number): 0 | 1 | null {
    for (const i of [0, 1] as const) {
      const t = this.people[i];
      if (t.shown && Math.abs(x - t.x) < t.w / 2 + 6 && Math.abs(y - t.y - TAG_H / 2) < TAG_H / 2 + 8) return i;
    }
    return null;
  }
  roomAt(x: number, y: number): RoomId | null {
    if (!this.roomsOn) return null;
    for (const r of this.rooms) if (Math.abs(x - r.x) < r.w / 2 + 4 && Math.abs(y - r.y) < ROOM_H / 2 + 6) return r.id;
    return null;
  }
  dispose(): void {
    this.layer.replaceChildren();
  }
}
