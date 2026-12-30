/* ------------------------------------------------------------------ */
/* Tactile 3D celebration burst particles (warm hearts & golden        */
/* sparkles) spawned when tapping people, libie, or triggering acts.   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

export type BurstKind = "heart" | "sparkle";

interface Particle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  baseScale: number;
}

function makeIconTexture(kind: BurstKind): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 64, 64);
  if (kind === "heart") {
    ctx.fillStyle = "#ff7c9c";
    ctx.beginPath();
    ctx.moveTo(32, 52);
    ctx.bezierCurveTo(10, 38, 8, 18, 22, 14);
    ctx.bezierCurveTo(28, 12, 32, 18, 32, 22);
    ctx.bezierCurveTo(32, 18, 36, 12, 42, 14);
    ctx.bezierCurveTo(56, 18, 54, 38, 32, 52);
    ctx.fill();
  } else {
    ctx.fillStyle = "#ffd972";
    ctx.beginPath();
    ctx.moveTo(32, 6);
    ctx.quadraticCurveTo(34, 30, 58, 32);
    ctx.quadraticCurveTo(34, 34, 32, 58);
    ctx.quadraticCurveTo(30, 34, 6, 32);
    ctx.quadraticCurveTo(30, 30, 32, 6);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BurstFx {
  readonly group = new THREE.Group();
  private readonly items: Particle[] = [];
  private readonly tex: Record<BurstKind, THREE.CanvasTexture>;

  constructor() {
    this.group.name = "burst-fx";
    this.tex = { heart: makeIconTexture("heart"), sparkle: makeIconTexture("sparkle") };
  }

  emit(at: THREE.Vector3, kind: BurstKind = "heart", count = 5): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.tex[kind], transparent: true, depthWrite: false });
      const mesh = new THREE.Sprite(mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const spd = 0.25 + Math.random() * 0.3;
      mesh.position.set(at.x + (Math.random() - 0.5) * 0.16, at.y + 0.15, at.z + (Math.random() - 0.5) * 0.16);
      const baseScale = kind === "heart" ? 0.18 + Math.random() * 0.08 : 0.14 + Math.random() * 0.07;
      mesh.scale.setScalar(baseScale);
      mesh.raycast = () => undefined;
      this.group.add(mesh);
      this.items.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 0.7 + Math.random() * 0.45,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: 0.75 + Math.random() * 0.3,
        baseScale,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        p.mesh.removeFromParent();
        p.mesh.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      const u = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt * (1 - u * 0.5);
      p.mesh.position.z += p.vz * dt;
      const pop = u < 0.2 ? u / 0.2 : 1 - (u - 0.2) * 0.35;
      p.mesh.scale.setScalar(p.baseScale * pop);
      p.mesh.material.opacity = 1 - u * u;
    }
  }

  dispose(): void {
    for (const p of this.items) {
      p.mesh.removeFromParent();
      p.mesh.material.dispose();
    }
    this.items.length = 0;
    this.tex.heart.dispose();
    this.tex.sparkle.dispose();
  }
}
