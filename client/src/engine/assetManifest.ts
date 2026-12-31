/* ------------------------------------------------------------------ */
/* Zero-code Hot-Swap Asset Manifest for Google AI Pro + Colab assets. */
/* Register compressed PBR furniture .glb files, Flow Music .mp3 BGM   */
/* tracks, or Flow Video .mp4 clips here to replace procedural assets  */
/* automatically with zero extra code changes.                         */
/* ------------------------------------------------------------------ */

import type { AmbientKind } from "./ambient";
import coffeeTableGlb from "../models/coffee-table.glb.txt";
import floorLampGlb from "../models/floor-lamp.glb.txt";
import sideTableGlb from "../models/side-table.glb.txt";
import tableLampGlb from "../models/table-lamp.glb.txt";
import poufGlb from "../models/pouf-cushion.glb.txt";
import armchairGlb from "../models/armchair-boucle.glb.txt";
import monsteraGlb from "../models/monstera-planter.glb.txt";
import bookshelfGlb from "../models/bookshelf-oak.glb.txt";
import catNestGlb from "../models/cat-nest.glb.txt";

export interface FurnitureAsset {
  /** URL or imported asset path to a Meshopt/WebP compressed PBR .glb. */
  url: string;
  /** Optional extra Y rotation in degrees to align the GLB front (+Z). */
  yawDeg?: number;
  /** Optional scale multiplier applied after auto-fitting to item.bounds. */
  scale?: number;
  /** Optional vertical fine-tuning in meters. */
  yOffset?: number;
}

/**
 * Furniture pieces swapped with real PBR .glb models when present.
 * Keys match item `id` in `furnishTable.ts` (e.g. "sofa", "bed", "round-sofa",
 * "coffee-table", "fridge", "floor-lamp", "plant-master-2", "cat-tree").
 */
export const FURNITURE_MODELS: Partial<Record<string, FurnitureAsset>> = {
  "coffee-table": { url: coffeeTableGlb, scale: 1.0 },
  "floor-lamp": { url: floorLampGlb, scale: 1.0 },
  "reading-lamp": { url: floorLampGlb, scale: 1.0 },
  "side-table": { url: sideTableGlb, scale: 1.0 },
  "reading-table": { url: sideTableGlb, scale: 1.0 },
  "round-sofa-table": { url: sideTableGlb, scale: 1.0 },
  "leisure-side-table": { url: sideTableGlb, scale: 1.0 },
  "side-table-lamp": { url: tableLampGlb, scale: 1.0 },
  "sideboard-lamp": { url: tableLampGlb, scale: 1.0 },
  "buffet-lamp": { url: tableLampGlb, scale: 1.0 },
  "pouf-living": { url: poufGlb, scale: 1.0 },
  armchair: { url: armchairGlb, scale: 1.0 },
  "plant-reading": { url: monsteraGlb, scale: 1.0 },
  "plant-living": { url: monsteraGlb, scale: 1.0 },
  "plant-kitchen": { url: monsteraGlb, scale: 1.0 },
  bookshelf: { url: bookshelfGlb, scale: 1.0 },
  "cat-nest": { url: catNestGlb, scale: 1.0 },
};

/**
 * Streaming Google Flow Music BGM tracks by atmosphere mood.
 * When empty for a mood, the procedural AmbientBed continues seamlessly.
 */
export const BGM_TRACKS: Partial<Record<Exclude<AmbientKind, "off">, string>> = {};

/**
 * Looping Google Flow Video clips for 3D screens (living-room TV & park cinema).
 */
export const VIDEO_CLIPS: Partial<Record<"tv" | "cinema", string>> = {};
