/* What the painted face of a generated figure can do: lids shut the eyes, brows and corners of the mouth move a little,
   and an open mouth comes out for eating and talking. */
import * as THREE from "three";
import type { Figure } from "./figure";
import { openMouth, type Face } from "./head";

/** Hangs lids and mouth on the head bone and returns the face that Motion plays with. */
export function figureFace(f: Figure, headGeo: THREE.BufferGeometry = f.head): Face {
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, color: f.skin.color });
  const group = new THREE.Group(),
    lids = f.lids && new THREE.Mesh(f.lids, skin),
    hole = openMouth(),
    { mouth } = f.marks;
  group.name = "face";
  if (lids) {
    lids.visible = false;
    group.add(lids);
  }
  hole.position.set(mouth.x, mouth.y, mouth.z - 0.001);
  hole.rotation.x = 0.12;
  group.add(hole);
  const at = headGeo.attributes.position as THREE.BufferAttribute,
    { rest } = f;
  let smiled = 9,
    raised = 9,
    gazeY = 9;
  return {
    group,
    mouth: new THREE.Vector3(mouth.x, mouth.y - 0.003, mouth.z - 0.003),
    set(open, smile, wide, brow, _eyeX = 0, eyeY = 0) {
      if (lids) {
        const shut = Math.max(0, Math.min(1, 1 - open));
        lids.visible = shut > 0.06;
        if (lids.visible) lids.scale.set(1, 0.35 + shut * 0.65, 1);
      }
      const w = Math.max(0, Math.min(1, wide));
      hole.visible = w > 0.05;
      hole.scale.set(0.5 + w * 0.45, Math.max(0.1, w * 0.92), 1);
      const lift = brow + eyeY * 0.25;
      if (Math.abs(smile - smiled) + Math.abs(lift - raised) + Math.abs(eyeY - gazeY) < 0.025) return;
      smiled = smile;
      raised = lift;
      gazeY = eyeY;
      for (const [i, corner, inner, over] of f.marks.soft) {
        const x = rest[i * 3]!,
          y = rest[i * 3 + 1]!,
          z = rest[i * 3 + 2]!;
        at.setXYZ(
          i,
          x + Math.sign(x) * corner * smile * 0.0028,
          y + (corner * 0.0062 + inner * 0.009) * smile + over * lift * 0.0072,
          z - corner * smile * 0.0012,
        );
      }
      at.needsUpdate = true;
    },
  };
}
