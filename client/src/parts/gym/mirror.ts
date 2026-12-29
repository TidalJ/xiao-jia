/* The mirror wall. It shows a true reflection without a second render and without a render target:
   a mirrored copy of what stands in front is drawn once more by its vertex shader, moved to where the mirror shows it
   and clipped to the panes. The gym's fixed pieces near the mirror cost one draw call together; a person costs one per material.
   setMode("light") is for phones: fixed things only, with the cheapest lit material. setMode("off") leaves plain, softly shaded glass.
   Uses only shader chunks that have had the same names for years. */
import * as THREE from "three";
import { mat, mergeStatic, piece, put, rbox, type Piece } from "../shared/kit";
import { weld, type Bit } from "./merge";

export interface MirrorOptions { w?: number; h?: number; panes?: number; /** lower edge above the floor */ y?: number }
export interface Mirror {
  piece: Piece;
  /** fixed things in front of the mirror; call once, everything ends up in one mesh. Groups must be placed (world matrices valid) and are not changed. */
  addFixed(objects: THREE.Object3D[]): void;
  /** the same in small slices */ fixedSteps(objects: THREE.Object3D[]): Generator<void, void>;
  /** things that move: a character's root, a dumbbell in the hand. Adds hidden twins of all its meshes that only the mirror shows. Returns a function that takes them off again. */
  addMoving(object: THREE.Object3D): () => void;
  /** full: fixed things and people. light: fixed things only, one cheap draw call. off: plain glass. */
  setMode(mode: MirrorMode): void;
  readonly mode: MirrorMode;
  /** the same as setMode("full") and setMode("off") */ reflect(on: boolean): void;
}
export type MirrorMode = "full" | "light" | "off";
/** light on phones and tablets, full elsewhere */
export const mirrorModeForDevice = (): MirrorMode => (typeof matchMedia === "function" && matchMedia("(pointer: coarse), (max-width: 820px)").matches ? "light" : "full");
const GAP = 0.03;

export function buildMirror(o: MirrorOptions = {}): Mirror {
  const { w = 6, h = 1.72, panes = 4, y = 0.2 } = o;
  const root = new THREE.Group(), pw = w / panes;
  // frame and thin posts between the panes
  const frame = mat("oak", "satin"), t = 0.07, dz = 0.06;
  put(root, rbox(w + t * 2, t, dz, 0.025), frame, { at: [0, y - t / 2, dz / 2] });
  put(root, rbox(w + t * 2, t, dz, 0.025), frame, { at: [0, y + h + t / 2, dz / 2] });
  for (const s of [-1, 1]) put(root, rbox(t, h + t * 2, dz, 0.025), frame, { at: [s * (w / 2 + t / 2), y + h / 2, dz / 2] });
  for (let i = 1; i < panes; i++) put(root, rbox(GAP, h, 0.03, 0.012, 1), frame, { at: [-w / 2 + i * pw, y + h / 2, 0.02] });
  mergeStatic(root);

  // the glass: a soft vertical gradient, so that it also looks like a mirror where nothing is reflected
  const pane = new THREE.PlaneGeometry(w, h, 1, 4).translate(0, y + h / 2, 0);
  const p = pane.attributes.position!, col = new Float32Array(p.count * 3), top = new THREE.Color("#eef6f7"), low = new THREE.Color("#c6dbe1"), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) c.lerpColors(low, top, (p.getY(i) - y) / h).toArray(col, i * 3);
  pane.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const glass = new THREE.Mesh(pane, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0, name: "mirror-glass" }));
  glass.name = "mv-glass"; glass.receiveShadow = false; glass.position.z = 0.012; root.add(glass);

  const u = { uMi: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3(0, 1, 9) }, uPane: { value: new THREE.Vector4(w, h, y, pw) }, uTint: { value: new THREE.Color("#dbe9ec") } };
  const sync = () => { glass.updateWorldMatrix(true, false); u.uMi.value.copy(glass.matrixWorld).invert(); };
  /** once per drawn mesh, instead of matrix work on every corner */
  const aim = (_r: unknown, _s: unknown, cam: THREE.Camera) => { sync(); u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(glass.matrixWorld); u.uEye.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(u.uMi.value); };
  const patched = new Map<THREE.Material, THREE.Material>();
  /** the same material, but drawn as its own mirror image */
  const patch = (m: THREE.Material): THREE.Material => {
    let q = patched.get(m); if (q) return q;
    q = m.clone(); q.name = `${m.name}|mirror`;
    q.side = m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : m.side; // a mirror image turns inside out
    q.shadowSide = THREE.DoubleSide;
    const before = m.onBeforeCompile;
    q.onBeforeCompile = (s, r) => {
      before?.call(m, s, r); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace("void main() {", "uniform mat4 uMi, uVP; uniform vec3 uEye; varying vec3 vImg;\nvoid main() {")
        .replace("#include <normal_vertex>", `#ifdef FLIP_SIDED
          transformedNormal = -transformedNormal; // the light falls on the real side
        #endif
        #include <normal_vertex>`)
        .replace("#include <project_vertex>", `#include <project_vertex>
        { // where the mirror shows this point
          vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          vec3 lp = (uMi * (modelMatrix * wp)).xyz; lp.z = -lp.z; vImg = lp;
          vec4 cp = uVP * vec4(lp, 1.0), cq = uVP * vec4(mix(uEye, lp, uEye.z / max(uEye.z - lp.z, 1e-4)), 1.0); // cq: the same pixel, but on the glass
          float zp = cp.z / cp.w, zq = cq.z / cq.w;
          gl_Position = uEye.z < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(cp.xy, (zq - 0.012 * (1.0 - zp)) * cp.w, cp.w);
        }`);
      s.fragmentShader = s.fragmentShader.replace("void main() {", "uniform vec4 uPane; uniform vec3 uTint, uEye; varying vec3 vImg;\nvoid main() {")
        .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        float mf = uEye.z / max(uEye.z - vImg.z, 1e-4); vec2 mq = mix(uEye, vImg, mf).xy;
        float mx = mq.x + uPane.x * 0.5, mc = mod(mx, uPane.w);
        if (mx < 0.0 || mx > uPane.x || mq.y < uPane.z || mq.y > uPane.z + uPane.y || (mc < ${(GAP / 2).toFixed(3)} && mx > uPane.w * 0.5) || (mc > uPane.w - ${(GAP / 2).toFixed(3)} && mx < uPane.x - uPane.w * 0.5)) discard;`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        { float sh = mc * 0.62 + (mq.y - uPane.z); // two soft diagonal gleams on every pane
          float gl = smoothstep(0.92, 0.95, sh) * (1.0 - smoothstep(1.18, 1.21, sh)) + 0.7 * smoothstep(1.27, 1.29, sh) * (1.0 - smoothstep(1.35, 1.37, sh));
          diffuseColor.rgb = mix(diffuseColor.rgb, uTint, 0.16 + 0.2 * gl); }`);
    };
    q.customProgramCacheKey = () => `mirror|${m.customProgramCacheKey?.() ?? ""}`;
    patched.set(m, q); return q;
  };
  const twins = new Set<THREE.Mesh>(), fixed = new Set<THREE.Mesh>(); let mode: MirrorMode = "full";
  const show = () => { for (const m of twins) m.visible = mode === "full"; for (const m of fixed) { m.visible = mode !== "off"; m.material = patch(mode === "light" ? fixedLight : fixedMat); } };
  const own = (m: THREE.Mesh) => { m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.onBeforeRender = aim; m.userData.mirrorTwin = true; m.raycast = () => {}; return m; };
  const fixedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, name: "mirror-fixed" }), fixedLight = new THREE.MeshLambertMaterial({ vertexColors: true, name: "mirror-fixed-light" });

  const mirror: Mirror = {
    piece: piece("mirror", root, { label: "鏡子", footprint: [0, 0], height: y + h + t, anchors: [], mount: "wall" }),
    addFixed(objects) { for (const _ of this.fixedSteps(objects)); },
    *fixedSteps(objects) {
      sync(); const inv = u.uMi.value.clone(), bits: Bit[] = [];
      for (const ob of objects) { ob.updateWorldMatrix(true, true); ob.traverse((n) => {
        if (!(n instanceof THREE.Mesh) || n instanceof THREE.InstancedMesh || Array.isArray(n.material) || n.material.transparent || n.userData.mirrorTwin) return;
        bits.push({ geometry: n.geometry, matrix: inv.clone().multiply(n.matrixWorld), color: (n.material as THREE.MeshStandardMaterial).color });
      }); }
      if (!bits.length) return;
      const m = own(new THREE.Mesh(yield* weld(bits, true), patch(fixedMat))); m.name = "mv-mirror-fixed"; root.add(m); fixed.add(m); show();
    },
    addMoving(object) {
      const made: THREE.Mesh[] = [], todo: THREE.Mesh[] = [];
      object.traverse((n) => { if (n instanceof THREE.Mesh && !n.userData.mirrorTwin && !(n as unknown as { isSprite?: boolean }).isSprite) todo.push(n); });
      for (const n of todo) {
        const m = Array.isArray(n.material) ? n.material.map(patch) : patch(n.material); let q: THREE.Mesh;
        if (n instanceof THREE.SkinnedMesh) { const s = new THREE.SkinnedMesh(n.geometry, m); s.bind(n.skeleton, n.bindMatrix); q = s; } else q = new THREE.Mesh(n.geometry, m);
        q.name = "mv-mirror-twin"; if (n.morphTargetInfluences) q.morphTargetInfluences = n.morphTargetInfluences;
        n.add(own(q)); twins.add(q); q.visible = mode === "full"; made.push(q);
      }
      return () => { for (const m of made) { m.removeFromParent(); twins.delete(m); } };
    },
    setMode(v) { mode = v; show(); }, get mode() { return mode; }, reflect(v) { this.setMode(v ? "full" : "off"); },
  };
  root.userData.mirror = mirror;
  return mirror;
}
/** plain piece for the preview sheet */
export const buildMirrorWall = (): Piece => buildMirror().piece;
