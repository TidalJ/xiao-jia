/* ------------------------------------------------------------------ */
/* Dynamic 3D Residence Horizon Backdrop: moving into a seaside villa, */
/* city penthouse, lakeside house, or mountain chalet visibly          */
/* transforms the 3D horizon outside the home's windows and balcony.   */
/* Placed safely outside TOWN_BOUNDS (r = 85..155m) with zero impact   */
/* on town streets or navigation.                                      */
/* ------------------------------------------------------------------ */

import * as THREE from "three";
import { disposeTree } from "./dispose";

export type BackdropKind = "none" | "sea" | "lake" | "city" | "hills";

export function backdropKindOf(residenceId: string): BackdropKind {
  if (/glenelg|henley|sea|beach/i.test(residenceId)) return "sea";
  if (/lake/i.test(residenceId)) return "lake";
  if (/cbd|city|apart/i.test(residenceId)) return "city";
  if (/hill|stirling|mountain/i.test(residenceId)) return "hills";
  return "none";
}

function buildWater(isSea: boolean): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.RingGeometry(74, 175, 48);
  ring.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: isSea ? "#4ca5cc" : "#5da8b8",
    roughness: 0.22,
    metalness: 0.15,
  });
  const water = new THREE.Mesh(ring, mat);
  water.position.y = -0.24;
  water.raycast = () => undefined;
  g.add(water);
  if (isSea) {
    // Distant coastal lighthouse tower on the north-west sea horizon
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 14, 12),
      new THREE.MeshStandardMaterial({ color: "#fff8ee", roughness: 0.7 }),
    );
    tower.position.set(-68, 6.8, -68);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 10, 10),
      new THREE.MeshStandardMaterial({ color: "#ffe49e", emissive: "#ffc95e", emissiveIntensity: 1.8 }),
    );
    beacon.position.set(-68, 14.5, -68);
    g.add(tower, beacon);
  }
  return g;
}

function buildCity(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: "#8e9eb2", roughness: 0.55, metalness: 0.2 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: "#ffe6a8",
    emissive: "#ffc966",
    emissiveIntensity: 1.15,
  });
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 96 + (i % 3) * 14;
    const h = 16 + ((i * 17) % 28);
    const w = 5 + (i % 4) * 1.8;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bodyMat);
    b.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r);
    b.raycast = () => undefined;
    g.add(b);
    if (i % 2 === 0) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.8, w * 0.7), glowMat);
      cap.position.set(b.position.x, h - 1.5, b.position.z);
      cap.raycast = () => undefined;
      g.add(cap);
    }
  }
  return g;
}

function buildHills(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: "#689265", roughness: 0.92 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 104 + (i % 2) * 16;
    const rad = 18 + (i % 4) * 6;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, 16 + (i % 3) * 8, 7), mat);
    hill.position.set(Math.cos(a) * r, 5, Math.sin(a) * r);
    hill.raycast = () => undefined;
    g.add(hill);
  }
  return g;
}

export interface ResidenceBackdrop {
  group: THREE.Group;
  set(residenceId: string): void;
  dispose(): void;
}

export function createResidenceBackdrop(): ResidenceBackdrop {
  const group = new THREE.Group();
  group.name = "residence-backdrop";
  let current: BackdropKind = "none";

  const clear = () => {
    while (group.children.length) {
      const child = group.children[0]!;
      group.remove(child);
      disposeTree(child);
    }
  };

  return {
    group,
    set(residenceId) {
      const next = backdropKindOf(residenceId);
      if (next === current) return;
      current = next;
      clear();
      if (next === "sea") group.add(buildWater(true));
      else if (next === "lake") group.add(buildWater(false));
      else if (next === "city") group.add(buildCity());
      else if (next === "hills") group.add(buildHills());
    },
    dispose() {
      clear();
      current = "none";
    },
  };
}
