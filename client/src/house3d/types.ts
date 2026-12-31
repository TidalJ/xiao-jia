/* ------------------------------------------------------------------ */
/* Shared types & view constants for House3D.                         */
/* ------------------------------------------------------------------ */

import type { RefObject } from "react";
import type { CameraFocus } from "../camera";
import type { DriveSpec } from "../engine/streetDrive";
import type { HomeThemeId } from "../engine/homeThemes";
import type { Look, OutfitId } from "../parts/characters/types";
import { HOME, type Rect, type RoomId } from "../plan";
import type { PlaceId, Scene3D, SpotId, TapTarget, Who } from "../sceneTypes";
import type { PcMode } from "../screens";
import { isInTown } from "../town/town";

export type Focus3D = CameraFocus;
export type VacuumMode = "docked" | "cleaning" | "paused" | "manual";
export type VacuumRoom = "master" | "living" | "kitchen" | "leisure" | "guest" | "hall";
export interface VacuumState {
  mode: VacuumMode;
  room: VacuumRoom;
  x: number;
  y: number;
}
export type FitnessMode = "dumbbell" | "hoop" | "scale";
export type DrinkKind =
  | "coffee-americano"
  | "coffee-latte"
  | "milktea"
  | "milktea-pearl"
  | "tea"
  | "wellness-tea";

/** Camera and view controls the interface can call. */
export interface HomeViewControls {
  rotate: (dYawDeg: number) => void;
  zoom: (factor: number) => void;
  vacuum: () => { x: number; z: number; running: boolean } | null;
  project: (t: TapTarget) => { x: number; y: number } | null;
  decorateRotate?: () => void;
  decorateReset?: () => void;
  startStreetDrive?: (spec: DriveSpec) => boolean;
}

export const OUTFITS: { id: OutfitId; label: string; tuan: string; shu: string; legs: string }[] = [
  { id: "home", label: "家居服", tuan: "#5b7fa6", shu: "#e58aa5", legs: "#5a4632" },
  { id: "outing", label: "出門裝", tuan: "#3fa7c9", shu: "#f2c14e", legs: "#3a4a6b" },
  { id: "sport", label: "運動裝", tuan: "#93ad8a", shu: "#ff8fab", legs: "#2e2e36" },
  { id: "pajamas", label: "睡衣", tuan: "#43307e", shu: "#8e6cc8", legs: "#5b4b9e" },
  { id: "formal", label: "正式裝", tuan: "#2e2e44", shu: "#a83a5a", legs: "#1c1c22" },
];

export interface House3DProps {
  scene: Scene3D;
  focus: Focus3D;
  controlWho: Who;
  followNonce: number;
  onFocusChange: (focus: Focus3D) => void;
  bottomInset?: number;
  viewRef?: RefObject<HomeViewControls | null>;
  onTarget?: (t: TapTarget, screen: { x: number; y: number }) => void;
  onPersonTap: (who: Who) => void;
  onBackgroundTap?: () => boolean;
  onRoomChange?: (room: RoomId | PlaceId | "out") => void;
  onArrive?: (who: Who, spot: SpotId) => void;
  onGroundClick: (x: number, z: number) => void;
  onItemTap?: (itemId: string, label: string) => void;
  night: boolean;
  golden?: number;
  rain?: boolean;
  theme?: HomeThemeId;
  residence?: string;
  decorating?: boolean;
  onDecorSelect?: (label: string | null) => void;
  vacuum: VacuumState;
  onVacuumClick: () => void;
  onSaleClick: (item: string) => void;
  onInteract: (label: string, line: string) => void;
  onTvClick: () => void;
  onPcClick: () => void;
  tvFilm: number;
  tvPlaying: boolean;
  callState?: { phase: "ringing" | "talking" | "photo"; video: boolean } | null;
  pcMode: PcMode;
  fitness: { tuan: number; shu: number };
  onFitnessClick: (mode: FitnessMode) => void;
  onDrinkClick: (kind: "coffee" | "milktea" | "kettle") => void;
  drink: { kind: DrinkKind; phase: number } | null;
  onWellnessClick: (kind: "foot" | "cupping") => void;
  onLaundryClick: () => void;
  outfits: { tuan: OutfitId; shu: OutfitId };
  looks?: { tuan: Look | null; shu: Look | null };
  onWardrobeClick: () => void;
}

export interface HomeView {
  set(p: House3DProps, was: House3DProps): void;
  rotate(deg: number): void;
  zoom(factor: number): void;
  vacuum(): { x: number; z: number; running: boolean } | null;
  project(t: TapTarget): { x: number; y: number } | null;
  decorateRotate(): void;
  decorateReset(): void;
  startStreetDrive(spec: DriveSpec): boolean;
  tapNear(): void;
  hurry(on: boolean): void;
  dispose(): void;
}

export const isPlace = (f: string): f is PlaceId => f !== "home" && isInTown(f);

export const WINGS: Partial<Record<Focus3D, RoomId[]>> = {
  suite: ["master", "wardrobe", "masterBath"],
  living: ["livingRoom", "kitchen"],
  east: ["leisure", "guest", "guestBath"],
  bed: ["master"],
};

export const HOME_RECT: Rect = [HOME.x1, HOME.z1, HOME.x2, HOME.z2];

export const STARTS_SOMETHING = new Set([
  "洗菜", "水槽水龍頭", "切菜區", "煮飯區", "電飯煲",
  "洗碗", "洗碗機", "大圓真皮轉椅", "大沙發", "陽台休閒椅",
]);

export const VIEW_FOV = 35;
export const OPEN_YAW = 12;
export const WAIST = 0.74;
export const TOGETHER = 3.1;
export const OWN_ANGLE_MS = 60_000;
export const LOOKS_INTO = new RegExp(
  "^(door|window):|^(laundry|fridge|wardrobe)\\.|^item:(washer|fridge|standing-mirror|"
  + "wardrobe-\\w+|guest-wardrobe|vanity-table|guest-vanity-table|dresser-master|"
  + "guest-dresser|linen-cabinet|bath-cabinet|guest-cabinet|shoe-cabinet|bookshelf|"
  + "bookshelf-master|leisure-shelf|buffet|sideboard|dressing-island)\\.",
);
export const FADE_MS = 170;
export const PEOPLE_MS = 700;
export const AWAY_MS = 60_000;
export const HURRY = 3;
export const STREET_VIEW = { yaw: 18, dist: 1.95, pitch: 30 };
export const NEAR = 1.2;
export const SALE_NAME: Record<string, string> = { "sale-chair": "Sihoo M57 椅子" };
