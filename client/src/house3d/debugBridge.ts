/* ------------------------------------------------------------------ */
/* Automated test / audit inspection bridge (`window.__HOME_DEBUG__`) */
/* extracted from House3D.tsx.                                        */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import type { Actors, AreaId, PersonActor } from "../actors";
import type { HouseCameraController } from "../camera";
import { setAnimationPaused } from "../capture";
import type { Clearing } from "../clearing";
import type { HomeBuild, HomeItem } from "../furnish";
import type { Point } from "../plan";
import { getPlace, placeIfBuilt, type PlaceBuild, type PlaceView } from "../places";
import type { Robot } from "../robot";
import type { PlaceId, Scene3D, SpotId, TapTarget, Who } from "../sceneTypes";
import type { Stage } from "../stage";
import type { Town } from "../town/town";
import type { HomeView, House3DProps } from "./types";

export interface DebugBridgeCtx {
  canvas: HTMLCanvasElement;
  world3: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  stage: Stage;
  rig: HouseCameraController;
  getView: () => HomeView;
  latest: { current: House3DProps };
  getState: () => {
    ready: boolean;
    covered: boolean;
    shown: boolean;
    wish: PlaceId | null;
    town: Town | null;
    stepMs: number[];
    area: AreaId;
    frames: number;
    actors: Actors | null;
    robot: Robot | null;
    home: HomeBuild | null;
    place: PlaceBuild | null;
    nearItem: HomeItem | null;
    clearing: Clearing | null;
    t: number;
  };
  setHurry: (on: boolean) => void;
  setProbe: (fn: House3DProps["onTarget"] | null) => void;
  setForced: (s: Scene3D | null) => void;
  setWalking: (on: boolean) => void;
  clearingOf: (p: PlaceBuild) => Clearing;
  useItem: (id: string) => void;
  targetAt: (x: number, y: number) => TapTarget | null;
  openWithView: (v: PlaceView | null) => void;
  drawSnap: () => void;
  tick: (sec: number) => void;
  skip: (sec: number) => void;
}

function describePerson(p: PersonActor) {
  return {
    x: +p.pos.x.toFixed(3), y: +p.pos.y.toFixed(3), z: +p.pos.z.toFixed(3),
    area: p.area, phase: p.phase, busy: p.char.busy,
    pose: p.char.pose, action: p.char.action, seated: p.seated,
    spot: p.at?.key ?? null, goal: p.goal?.key ?? null,
    way: p.bound, together: p.together, seen: p.char.root.visible,
    speed: +p.mover.speed.toFixed(2), left: +p.mover.left.toFixed(2),
    arrived: p.arrived, heading: +p.char.root.rotation.y.toFixed(2),
  };
}

export function attachHomeDebug(ctx: DebugBridgeCtx): void {
  const s = () => ctx.getState();
  (window as unknown as { __HOME_DEBUG__?: unknown }).__HOME_DEBUG__ = {
    get ready() { return s().ready && !s().covered && s().shown; },
    get veil() { return s().covered; },
    get wish() { return s().wish; },
    town: () => s().town,
    hurry: (on: boolean) => ctx.setHurry(on),
    build: () => {
      const wish = s().wish;
      if (wish && !placeIfBuilt(wish)) {
        const q = getPlace(wish);
        ctx.clearingOf(q);
        s().actors?.placeBuilt(q.id);
        while (!q.prepare());
      }
    },
    get loading() { return s().stepMs; },
    get area() { return s().area; },
    get frames() { return s().frames; },
    people: () => {
      const a = s().actors;
      return a && { tuan: describePerson(a.tuan), shu: describePerson(a.shu) };
    },
    cat: () => {
      const c = s().actors?.cat;
      return c && {
        x: +c.pos.x.toFixed(3), y: +c.pos.y.toFixed(3), z: +c.pos.z.toFixed(3),
        phase: c.phase, pose: c.char.pose, action: c.char.action,
      };
    },
    vacuum: () => { const r = s().robot; return r && { ...r.pose }; },
    near: () => s().nearItem?.id ?? null,
    gone: () => s().clearing?.gone() ?? [],
    blocks: () => s().clearing?.list() ?? [],
    look: (yaw: number, pitch?: number, dist?: number) => ctx.rig.point(yaw, pitch, dist),
    tap: (id: string) => ctx.useItem(id),
    target: (x: number, y: number) => {
      const box = ctx.canvas.getBoundingClientRect();
      return ctx.rig.isWhole ? null : ctx.targetAt(x - box.left, y - box.top);
    },
    onTarget: (fn: House3DProps["onTarget"] | null) => ctx.setProbe(fn),
    where: (t: TapTarget) => ctx.getView().project(t),
    items: () => Object.keys(s().home?.items ?? {}),
    spots: () => Object.keys(s().home?.spots ?? {}),
    item: (id: string) => { const it = s().home?.items[id]; return it ? [it.x, it.y, it.z, it.ry] : null; },
    taps: () => (s().place?.taps ?? []).map((q) => ({ label: q.label, at: q.box.getCenter(new THREE.Vector3()).toArray() })),
    path: (who: Who) => s().actors?.[who].mover.path,
    blocked: (x: number, z: number, r?: number) => s().actors?.world.area(s().area).nav.blocked(x, z, r),
    go: (who: Who, to: SpotId | Point) => s().actors?.order(who, to),
    scene: (patch: Partial<Scene3D> | null) => {
      const was = ctx.latest.current;
      ctx.setForced(null);
      const p = { ...was, scene: patch ? { ...was.scene, walk: undefined, ...patch } : was.scene };
      ctx.getView().set(p, was);
      ctx.latest.current = p;
      ctx.setForced(patch ? p.scene : null);
    },
    hold: (on: boolean, walk = false) => { ctx.setWalking(walk); setAnimationPaused(on, "debug-hold"); },
    open: (view: PlaceView | null = null) => ctx.openWithView(view),
    crowd: () => { const pl = s().place; while (pl && !pl.prepare()); },
    draw: () => ctx.drawSnap(),
    tick: (sec: number) => ctx.tick(sec),
    skip: (sec: number) => ctx.skip(sec),
    project: (x: number, y: number, z: number) => {
      const q = new THREE.Vector3(x, y, z).project(ctx.camera);
      const box = ctx.canvas.getBoundingClientRect();
      return [box.left + ((q.x + 1) / 2) * box.width, box.top + ((1 - q.y) / 2) * box.height];
    },
    three: { scene: ctx.world3, camera: ctx.camera, renderer: ctx.stage.renderer },
    heads: () => s().actors!.people.map((p) => p.char.headTop(new THREE.Vector3()).toArray().map((n) => +n.toFixed(2))),
  };
}
