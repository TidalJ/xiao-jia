/* ------------------------------------------------------------------ */
/* Multi-Residence 3D Interior Remodeling:                             */
/* transforms the house's real 3D architectural surfaces (wall plaster,*/
/* hardwood flooring, trims & accent textiles) whenever the couple     */
/* moves into a different purchased home in `estate`.                  */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

interface InteriorPalette {
  wallTint: string;
  floorTint: string;
  accentTint: string;
  strength: number;
}

const PALETTES: Record<string, InteriorPalette> = {
  home: { wallTint: "#ffffff", floorTint: "#ffffff", accentTint: "#ffffff", strength: 0 },
  "glenelg-cottage": { wallTint: "#fff6e8", floorTint: "#f2dfbe", accentTint: "#b8dce6", strength: 0.42 },
  "norwood-terrace": { wallTint: "#fbf2e8", floorTint: "#d4b392", accentTint: "#e2bfd0", strength: 0.45 },
  "mawson-lakes-house": { wallTint: "#eef4f8", floorTint: "#d6dce2", accentTint: "#9eb8cf", strength: 0.44 },
  "stirling-hills": { wallTint: "#f5e8d4", floorTint: "#b88a5c", accentTint: "#8ea884", strength: 0.48 },
  "cbd-apartment": { wallTint: "#f0f2f4", floorTint: "#c8cdd2", accentTint: "#8c9aa8", strength: 0.45 },
  "henley-villa": { wallTint: "#fffaf2", floorTint: "#e8d8c0", accentTint: "#8ec6d8", strength: 0.46 },
  "torrens-apartment": { wallTint: "#f4f7f9", floorTint: "#e4d8c4", accentTint: "#a2bdd4", strength: 0.42 },
  "unley-flat": { wallTint: "#f8f4e8", floorTint: "#d2b896", accentTint: "#a8c49e", strength: 0.42 },
  "mawson-studio": { wallTint: "#f9f1e6", floorTint: "#d8bd96", accentTint: "#e6b8c4", strength: 0.44 },
};

const baseColors = new WeakMap<THREE.MeshStandardMaterial, THREE.Color>();
const tmpColor = new THREE.Color();

function classify(m: THREE.MeshStandardMaterial): "wall" | "floor" | "accent" | null {
  if (m.transparent || m.opacity < 0.99 || m.emissiveIntensity > 0.25) return null;
  const n = m.name.toLowerCase();
  if (/wall|plaster|cream|ceiling|trim|mould/.test(n)) return "wall";
  if (/floor|plank|oak|wood|tile|terracotta/.test(n)) return "floor";
  if (/sofa|rug|curtain|fabric|velvet|linen|sage/.test(n)) return "accent";
  return null;
}

/** Smoothly remaps 3D shell & home interior material palettes for the active residence. */
export function applyResidenceInterior(
  residenceId: string,
  ...roots: (THREE.Object3D | null | undefined)[]
): void {
  const pal = PALETTES[residenceId] ?? PALETTES.home!;
  const seen = new Set<THREE.Material>();

  for (const root of roots) {
    if (!root) continue;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of list) {
        if (!mat || seen.has(mat) || !(mat instanceof THREE.MeshStandardMaterial)) continue;
        seen.add(mat);
        const role = classify(mat);
        if (!role) continue;
        let orig = baseColors.get(mat);
        if (!orig) {
          orig = mat.color.clone();
          baseColors.set(mat, orig);
        }
        if (pal.strength <= 0) {
          mat.color.copy(orig);
        } else {
          const hex = role === "wall" ? pal.wallTint : role === "floor" ? pal.floorTint : pal.accentTint;
          tmpColor.set(hex);
          mat.color.copy(orig).lerp(tmpColor, pal.strength);
        }
      }
    });
  }
}
