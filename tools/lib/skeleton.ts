/* The app's own bones as plain numbers, for tools that run in Node. */
import * as THREE from "three";
import { DIMS, J, JOINTS, makeRig, REST } from "../../client/src/parts/characters/skeleton";

export function skeletonOf(kind: keyof typeof DIMS) {
  const rig = makeRig(DIMS[kind]);
  const bones = rig.list.map((b, i) => ({
    name: b.name,
    parent: rig.list.indexOf(b.parent as THREE.Bone),
    at: b.position.toArray(),
    turn: b.quaternion.toArray(),
    world: new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).toArray(),
    inverse: rig.skeleton.boneInverses[i]!.toArray(),
  }));
  return { dims: DIMS[kind], J, REST, JOINTS, bones };
}
