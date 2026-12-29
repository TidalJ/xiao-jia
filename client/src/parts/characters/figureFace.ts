/* What the painted face of a generated figure can do: lids shut the eyes, brows and corners of the mouth move a little,
   and an open mouth comes out for eating and talking. */
import * as THREE from "three";
import type { Figure } from "./figure";
import { openMouth, type Face } from "./head";

/** Hangs lids and mouth on the head bone and returns the face that Motion plays with. */
export function figureFace(f: Figure): Face {
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: f.skin.color });
  const group = new THREE.Group(),
    lids = f.lids && new THREE.Mesh(f.lids, skin),
    hole = openMouth(),
    { mouth } = f.marks;
  group.name = "face";
  if (lids) group.add(lids);
  hole.position.set(mouth.x, mouth.y, mouth.z - 0.001);
  hole.rotation.x = 0.12;
  group.add(hole);
  const at = f.head.attributes.position as THREE.BufferAttribute,
    { rest } = f;
  let smiled = 9,
    raised = 9;
  return {
    group,
    mouth: new THREE.Vector3(mouth.x, mouth.y - 0.003, mouth.z - 0.003),
    set(open, smile, wide, brow) {
      if (lids) lids.visible = open <= 0.3;
      const w = Math.max(0, Math.min(1, wide));
      hole.visible = w > 0.06;
      hole.scale.set(0.55 + w * 0.4, Math.max(0.12, w * 0.9), 1);
      if (Math.abs(smile - smiled) + Math.abs(brow - raised) < 0.03) return;
      smiled = smile;
      raised = brow;
      for (const [i, corner, inner, over] of f.marks.soft) {
        const x = rest[i * 3]!,
          y = rest[i * 3 + 1]!,
          z = rest[i * 3 + 2]!; // inner ends of the brows rise with a smile: dipping towards the nose they look cross
        at.setXYZ(
          i,
          x + Math.sign(x) * corner * smile * 0.002,
          y + (corner * 0.005 + inner * 0.008) * smile + over * brow * 0.006,
          z - corner * smile * 0.001,
        );
      }
      at.needsUpdate = true;
    },
  };
}
