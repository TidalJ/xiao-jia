/* ------------------------------------------------------------------ */
/* Floating name tags, floor walk-target ring & nearby item badge.    */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { Actors, AreaId, PersonActor } from "../actors";
import type { Clearing } from "../clearing";
import type { HomeBuild, HomeItem } from "../furnish";
import { Labels } from "../labels";
import { roomAt } from "../plan";
import { NEAR } from "./types";

export interface OverlayEnv {
  layer: HTMLElement;
  near: HTMLButtonElement;
  world3: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  reduced: boolean;
  getViewport: () => { width: number; height: number; inset: number; covered: boolean };
  getState: () => {
    actors: Actors | null;
    home: HomeBuild | null;
    area: AreaId;
    wholeView: boolean;
    followMode: boolean;
    controlled: PersonActor | null;
    clearing: Clearing | null;
  };
}

function findNearestItem(env: OverlayEnv): HomeItem | null {
  const { home, area, followMode, controlled, clearing } = env.getState();
  const { inset, covered } = env.getViewport();
  if (!home || !controlled || area !== "home" || !controlled.idle || !followMode || inset > 0 || covered) return null;
  let best: HomeItem | null = null;
  let bestD = NEAR;
  const { x, z } = controlled.pos;
  const room = roomAt(x, z);
  const fx = Math.sin(controlled.char.root.rotation.y);
  const fz = Math.cos(controlled.char.root.rotation.y);
  for (const id in home.items) {
    const it = home.items[id]!;
    if (!it.label || it.room !== room || !it.piece.visible) continue;
    let d = it.solid.length ? Infinity : Math.hypot(it.x - x, it.z - z);
    for (const r of it.solid) {
      d = Math.min(d, Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3])));
    }
    if (d > NEAR) continue;
    const dx = it.x - x;
    const dz = it.z - z;
    d += 0.35 * (1 - (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1));
    if (d < bestD && !clearing?.isGone(id)) { bestD = d; best = it; }
  }
  return best;
}

function createTapRing(world3: THREE.Scene) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.2, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.name = "walk-target";
  ring.visible = false;
  ring.renderOrder = 5;
  world3.add(ring);
  let ringLife = 0;
  return {
    markFloor: (x: number, z: number) => { ring.position.set(x, 0.045, z); ringLife = 1; },
    updateRing: (dt: number) => {
      ring.visible = ringLife > 0;
      if (!ring.visible) return;
      ringLife = Math.max(0, ringLife - dt / 1.1);
      const k = 1 - ringLife;
      ring.scale.setScalar(0.6 + 0.75 * (1 - (1 - k) ** 3));
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.min(1, ringLife * 1.6) * 0.9;
    },
  };
}

export function createOverlayController(env: OverlayEnv) {
  const labels = new Labels(env.layer, env.reduced);
  const { markFloor, updateRing } = createTapRing(env.world3);
  const v = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  let catNamed = 0;
  let nearItem: HomeItem | null = null;
  let nearCheck = 0;

  const onScreenPx = (p: THREE.Vector3): [number, number] => {
    const { width, height } = env.getViewport();
    p.project(env.camera);
    return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height];
  };

  const placeNames = (dt: number): void => {
    const { actors, area, wholeView } = env.getState();
    if (!actors) return;
    const { width, height } = env.getViewport();
    const unitPx = height / (2 * Math.tan(THREE.MathUtils.degToRad(env.camera.fov / 2)));
    const whole = area === "home" && wholeView;
    for (const [i, p] of actors.people.entries()) {
      const q = labels.heads[i]!;
      const d = p.char.headTop(v).distanceTo(env.camera.position);
      q.on = p.area === area && d > 4.2;
      if (!q.on) continue;
      q.depth = d;
      q.r = (0.27 * unitPx) / d;
      v2.copy(v);
      v2.y -= 0.3;
      [q.x, q.y] = onScreenPx(v);
      [q.faceX, q.faceY] = onScreenPx(v2);
    }
    catNamed = Math.max(0, catNamed - dt);
    const c = labels.catHead;
    c.on = catNamed > 0 && area === "home";
    if (c.on) {
      actors.cat.char.headTop(v);
      v.y += 0.05;
      [c.x, c.y] = onScreenPx(v);
    }
    labels.update(dt, env.camera, width, height, whole, c.on);
  };

  const updateNear = (dt: number): void => {
    nearCheck -= dt;
    if (nearCheck <= 0) {
      nearCheck = 0.25;
      const next = findNearestItem(env);
      if (next !== nearItem) {
        nearItem = next;
        if (next) env.near.firstElementChild!.textContent = next.label;
        env.near.style.display = next ? "flex" : "none";
        env.near.style.opacity = next ? "1" : "0";
        env.near.style.pointerEvents = next ? "auto" : "none";
        env.near.tabIndex = next ? 0 : -1;
      }
    }
    if (!nearItem) return;
    const { width, height } = env.getViewport();
    const yTop = nearItem.y + Math.min(1.5, nearItem.piece.userData.piece.height) + 0.12;
    v.set(nearItem.x, yTop, nearItem.z).project(env.camera);
    const x = THREE.MathUtils.clamp(((v.x + 1) / 2) * width, 56, width - 56);
    const y = THREE.MathUtils.clamp(labels.clearOf(x, ((1 - v.y) / 2) * height, env.near.offsetWidth, 26), 96, height - 120);
    env.near.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -35px)`;
  };

  return {
    labels, markFloor, updateRing, placeNames, updateNear,
    showCatName: (sec: number) => { catNamed = sec; },
    getNearItem: () => nearItem,
    resetNear: () => { nearCheck = 0; },
  };
}
