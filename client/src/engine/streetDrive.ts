/* ------------------------------------------------------------------ */
/* Real 3D Street Driving Engine:                                      */
/* mounts the couple's actual chosen 3D vehicle from carModel.ts and   */
/* drives it smoothly along the town's street grid from the home       */
/* driveway to any town destination with chase-camera tracking,        */
/* steering yaw interpolation, suspension bob & glowing headlights.    */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import { buildVehicle, type CarShape } from "../parts/car/carModel";
import { PLACE_ORIGIN, ROAD_Y, isInTown, type TownPlace } from "../town/plan";
import type { PlaceId } from "../sceneTypes";

export interface DriveSpec {
  shape: CarShape;
  color: string;
  dest: PlaceId;
  onArrive: () => void;
}

const FIRST_Z = 20.25;
const SECOND_Z = 43.35;
const THIRD_Z = 62.4;
const WEST_X = -37.25;
const EAST_X = 51.55;
const HOME_DRIVE: readonly [number, number] = [5.85, FIRST_Z];

function buildStreetRoute(dest: TownPlace): [number, number][] {
  const [tx, tz] = PLACE_ORIGIN[dest];
  const pts: [number, number][] = [[HOME_DRIVE[0], HOME_DRIVE[1]]];
  if (tz < 24) {
    // First street or garden
    pts.push([tx, FIRST_Z]);
    pts.push([tx, Math.min(FIRST_Z, tz + 9.5)]);
    return pts;
  }
  const avenueX = tx < -8 ? WEST_X : EAST_X;
  const targetStreetZ = tz < 46 ? SECOND_Z : THIRD_Z;
  pts.push([avenueX, FIRST_Z]);
  pts.push([avenueX, targetStreetZ]);
  pts.push([tx, targetStreetZ]);
  return pts;
}

function stepAlongSegment(
  pos: THREE.Vector3,
  yaw: number,
  target: [number, number],
  step: number,
  dt: number,
): { yaw: number; reached: boolean } {
  const dx = target[0] - pos.x;
  const dz = target[1] - pos.z;
  const dist = Math.hypot(dx, dz);
  const diff = ((Math.atan2(dx, dz) - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const nextYaw = yaw + diff * Math.min(1, dt * 8);
  if (dist <= step) {
    pos.set(target[0], ROAD_Y, target[1]);
    return { yaw: nextYaw, reached: true };
  }
  pos.x += (dx / dist) * step;
  pos.z += (dz / dist) * step;
  return { yaw: nextYaw, reached: false };
}

export class StreetDriver {
  readonly group = new THREE.Group();
  private car: THREE.Group | null = null;
  private route: [number, number][] = [];
  private seg = 0;
  private speed = 9.5;
  private time = 0;
  private onArrive: (() => void) | null = null;
  readonly pos = new THREE.Vector3();
  yaw = Math.PI / 2;

  constructor() {
    this.group.name = "street-driver";
    this.group.visible = false;
  }

  get active(): boolean { return this.car !== null && this.group.visible; }

  start(spec: DriveSpec): boolean {
    if (!isInTown(spec.dest) || spec.dest === "garden") return false;
    this.stop();
    const car = buildVehicle(spec.shape, spec.color);
    car.position.set(0, 0, 0);
    this.car = car;
    this.group.add(car);
    this.route = buildStreetRoute(spec.dest);
    this.seg = 0;
    this.time = 0;
    this.onArrive = spec.onArrive;
    const [sx, sz] = this.route[0]!;
    this.pos.set(sx, ROAD_Y, sz);
    this.group.position.copy(this.pos);
    if (this.route.length > 1) {
      const [nx, nz] = this.route[1]!;
      this.yaw = Math.atan2(nx - sx, nz - sz);
      this.group.rotation.y = this.yaw;
    }
    this.group.visible = true;
    return true;
  }

  update(dt: number): boolean {
    if (!this.active || !this.car) return false;
    this.time += dt;
    const target = this.route[this.seg + 1];
    if (!target) {
      const cb = this.onArrive;
      this.stop();
      cb?.();
      return false;
    }
    const res = stepAlongSegment(this.pos, this.yaw, target, this.speed * dt, dt);
    this.yaw = res.yaw;
    if (res.reached) this.seg += 1;
    this.group.position.set(this.pos.x, ROAD_Y + Math.sin(this.time * 18) * 0.015, this.pos.z);
    this.group.rotation.y = this.yaw;
    return true;
  }

  stop(): void {
    if (this.car) { this.group.remove(this.car); this.car = null; }
    this.group.visible = false;
    this.route = [];
    this.onArrive = null;
  }

  dispose(): void { this.stop(); }
}
