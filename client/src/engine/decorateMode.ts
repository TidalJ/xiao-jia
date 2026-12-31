/* ------------------------------------------------------------------ */
/* 3D Free-Decorate Mode Engine: lets the couple freely move & rotate  */
/* home furniture and plants right inside the 3D house, persisting     */
/* custom layouts in localStorage across sessions.                     */
/* ------------------------------------------------------------------ */

import type { HomeBuild, HomeItem } from "../furnish";

const STORAGE_KEY = "xiaojia-decor-layout-v1";

/** Furniture & plant item IDs kept unmerged so they can be moved/rotated freely in 3D. */
export const DECOR_IDS: ReadonlySet<string> = new Set([
  "coffee-table",
  "floor-lamp",
  "round-sofa",
  "round-sofa-lamp",
  "round-sofa-table",
  "bed-bench",
  "plant-master",
  "plant-master-2",
  "plant-living",
  "plant-living-3",
  "plant-reading",
  "plant-stand",
  "plant-wardrobe",
  "plant-bath",
  "plant-bath-2",
  "plant-bath-3",
]);

export interface DecorPlacement {
  x: number;
  z: number;
  ry: number;
}

type LayoutMap = Record<string, DecorPlacement>;

function loadLayout(): LayoutMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as LayoutMap) : {};
  } catch {
    return {};
  }
}

function saveLayout(map: LayoutMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* quota/private mode */
  }
}

export class DecorateManager {
  private originals = new Map<string, DecorPlacement>();
  private layout: LayoutMap = loadLayout();
  private home: HomeBuild | null = null;
  selectedId: string | null = null;

  attach(home: HomeBuild): void {
    this.home = home;
    this.originals.clear();
    for (const id of DECOR_IDS) {
      const item = home.items[id];
      if (!item) continue;
      this.originals.set(id, { x: item.x, z: item.z, ry: item.ry });
      const saved = this.layout[id];
      if (saved) this.applyItem(item, saved);
    }
  }

  private applyItem(item: HomeItem, p: DecorPlacement): void {
    item.x = Math.round(p.x * 100) / 100;
    item.z = Math.round(p.z * 100) / 100;
    item.ry = p.ry;
    item.piece.position.x = item.x;
    item.piece.position.z = item.z;
    item.piece.rotation.y = item.ry;
    item.piece.updateMatrixWorld(true);
  }

  canEdit(id: string): boolean {
    return DECOR_IDS.has(id) && Boolean(this.home?.items[id]);
  }

  select(id: string | null): HomeItem | null {
    if (!id || !this.canEdit(id)) {
      this.selectedId = null;
      return null;
    }
    this.selectedId = id;
    return this.home?.items[id] ?? null;
  }

  moveSelected(x: number, z: number): HomeItem | null {
    if (!this.selectedId || !this.home) return null;
    const item = this.home.items[this.selectedId];
    if (!item) return null;
    const next: DecorPlacement = { x, z, ry: item.ry };
    this.applyItem(item, next);
    this.layout[this.selectedId] = next;
    saveLayout(this.layout);
    return item;
  }

  rotateSelected(stepRad = Math.PI / 4): HomeItem | null {
    if (!this.selectedId || !this.home) return null;
    const item = this.home.items[this.selectedId];
    if (!item) return null;
    const next: DecorPlacement = { x: item.x, z: item.z, ry: item.ry + stepRad };
    this.applyItem(item, next);
    this.layout[this.selectedId] = next;
    saveLayout(this.layout);
    return item;
  }

  resetAll(): void {
    if (!this.home) return;
    for (const [id, orig] of this.originals) {
      const item = this.home.items[id];
      if (item) this.applyItem(item, orig);
    }
    this.layout = {};
    this.selectedId = null;
    saveLayout({});
  }
}
