/* The newborn baby, one model everywhere: hospital nursery cribs,
   classroom practice dolls, the crib at home, and the baby held in
   arms on the way home. A cute round face (big eyes with lashes,
   pink cheeks, tiny nose and mouth, wispy hair under a soft cap),
   little arms that wave and legs that kick out of the blanket wrap,
   a onesie under the blanket, breathing that rises and falls, and
   moods that cycle — sleeping, awake and kicking, a short cry —
   each baby on its own clock. Lying along z, head at -z, face
   turned up and toward +z so whoever stands at the crib sees the
   face, never the back of a coloured ball. */
import * as THREE from "three";

export type BabyMood = "sleep" | "awake" | "cry";
export interface BabyFigure {
  group: THREE.Group;
  /** Advance the animation; t in seconds (any clock). */
  tick: (t: number) => void;
  setBlanket: (hex: string) => void;
  /** Force a mood, or null to go back to the baby's own cycle. */
  setMood: (mood: BabyMood | null) => void;
}

const mat = (hex: string, rough = 0.9) => new THREE.MeshStandardMaterial({ color: hex, roughness: rough });
const sph = (r: number, m: THREE.Material, at: [number, number, number], scale?: [number, number, number]) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), m);
  mesh.position.set(...at);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  return mesh;
};

export function buildBaby(opts: { blanket?: string; skin?: string; hair?: string; seed?: number } = {}): BabyFigure {
  const seed = opts.seed ?? 1;
  const skin = mat(opts.skin ?? "#ffd9b8", 0.75);
  const hairM = mat(opts.hair ?? "#4a3220", 0.95);
  const blanketM = mat(opts.blanket ?? "#e8a0a8", 0.95);
  const onesieM = mat("#fdf6ec", 0.95);
  const dark = mat("#2e2c34", 0.55);
  const cheekM = mat("#f4a9a9", 0.9);
  const lipM = mat("#c96a72", 0.7);

  const group = new THREE.Group();
  group.userData.keep = true; // animated: never merged into the still scene
  const body = new THREE.Group();
  group.add(body);

  /* ---- torso in a onesie, breathing; blanket wrap over the legs ---- */
  const chest = sph(0.14, onesieM, [0, 0.13, -0.04], [1.08, 0.8, 0.95]);
  body.add(chest);
  // onesie collar + two snap buttons down the front
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 20), blanketM);
  collar.position.set(0, 0.2, -0.13); collar.rotation.x = 1.15; collar.castShadow = true;
  body.add(collar);
  for (const bz of [-0.07, 0.0]) body.add(sph(0.014, blanketM, [0, 0.235, bz]));
  const wrap = sph(0.15, blanketM, [0, 0.11, 0.06], [1.05, 0.75, 0.95]);
  body.add(wrap);
  // blanket fold stripes, a lighter band across the wrap
  const foldM = mat("#ffffff", 0.95);
  for (const fz of [-0.02, 0.06, 0.14]) {
    const fold = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.012, 8, 24), foldM);
    fold.position.set(0, 0.11, fz); fold.scale.set(1.02, 0.72, 1); fold.castShadow = true;
    body.add(fold);
  }

  /* ---- head: round face turned up toward whoever looks in ---- */
  const head = new THREE.Group();
  head.position.set(0, 0.2, -0.23); head.scale.setScalar(1.02); // newborn: big head, short body
  head.rotation.x = -0.42; // face tips up and toward the crib side
  body.add(head);
  head.add(sph(0.145, skin, [0, 0, 0], [1, 0.96, 0.98]));
  // ears
  for (const sd of [-1, 1]) head.add(sph(0.032, skin, [sd * 0.14, -0.01, 0], [0.55, 1, 0.8]));
  // soft cap covering the whole crown (no bare scalp), face clear;
  // wispy hair tufts peek out under the band
  const cap = sph(0.152, blanketM, [0, 0.052, -0.022], [1.02, 0.66, 1.02]);
  head.add(cap);
  const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.016, 8, 24), foldM);
  capBand.position.set(0, 0.045, -0.005); capBand.rotation.x = 1.32; capBand.castShadow = true;
  head.add(capBand);
  for (let i = 0; i < 5; i++) {
    const a = -0.7 + i * 0.35;
    const tuft = sph(0.026, hairM, [Math.sin(a) * 0.1, 0.125 - Math.abs(i - 2) * 0.012, 0.055 + Math.cos(a) * 0.03], [1, 0.7, 1]);
    head.add(tuft);
  }
  const curl = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 8, 16, Math.PI * 1.5), hairM);
  curl.position.set(0.02, 0.155, 0.02); curl.rotation.set(0.4, 0.3, 1.2); curl.castShadow = true;
  head.add(curl);

  /* eyes: big, with white, iris, highlight and lashes; closed arcs for sleep */
  const eyesOpen = new THREE.Group();
  const eyesClosed = new THREE.Group();
  const brows: THREE.Mesh[] = [];
  for (const sd of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(sd * 0.056, 0.018, 0.128);
    eye.add(sph(0.027, mat("#ffffff", 0.4), [0, 0, 0], [1, 1.15, 0.55]));
    eye.add(sph(0.018, mat("#4a3220", 0.35), [0, 0.002, 0.012], [1, 1.1, 0.5]));
    eye.add(sph(0.009, dark, [0, 0.002, 0.02], [1, 1.1, 0.5]));
    const glint = sph(0.006, mat("#ffffff", 0.3), [sd * -0.007, 0.01, 0.026]);
    glint.castShadow = false;
    eye.add(glint);
    for (let l = 0; l < 3; l++) { // lashes fanning from the outer corner
      const lash = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0016, 0.026, 5), dark);
      lash.position.set(sd * (0.02 + l * 0.006), 0.024 - l * 0.007, 0.012);
      lash.rotation.z = sd * (0.9 - l * 0.35);
      eye.add(lash);
    }
    eyesOpen.add(eye);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 6, 14, Math.PI), dark);
    lid.position.set(sd * 0.056, 0.02, 0.136);
    lid.rotation.z = Math.PI; // arc curving down: a closed, content eye
    eyesClosed.add(lid);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 12, Math.PI * 0.8), hairM);
    brow.position.set(sd * 0.056, 0.062, 0.13);
    brow.rotation.z = Math.PI * 0.1;
    brows.push(brow);
    head.add(brow);
    // pink cheek, soft and round
    const cheek = sph(0.034, cheekM, [sd * 0.09, -0.038, 0.105], [1, 0.72, 0.45]);
    cheek.castShadow = false;
    head.add(cheek);
  }
  head.add(eyesOpen, eyesClosed);
  // tiny nose
  head.add(sph(0.013, mat("#f2bd96", 0.8), [0, -0.018, 0.142], [1, 0.85, 0.7]));
  /* mouths: a small smile, a sleepy pout, an open crying mouth */
  const mouthSmile = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 14, Math.PI), lipM);
  mouthSmile.position.set(0, -0.052, 0.132); mouthSmile.rotation.z = Math.PI;
  const mouthSleep = sph(0.011, lipM, [0, -0.06, 0.134], [1, 0.8, 0.5]);
  const mouthCry = new THREE.Group();
  mouthCry.position.set(0, -0.062, 0.13);
  mouthCry.add(sph(0.026, mat("#8a3a44", 0.6), [0, 0, 0], [0.9, 1.15, 0.5]));
  mouthCry.add(sph(0.015, mat("#e58a96", 0.6), [0, -0.012, 0.008], [1, 0.7, 0.5])); // tongue
  head.add(mouthSmile, mouthSleep, mouthCry);
  // tears that only show while crying
  const tears = new THREE.Group();
  for (const sd of [-1, 1]) {
    const tear = sph(0.011, mat("#a9d3e8", 0.3), [sd * 0.085, -0.03, 0.125], [0.8, 1.3, 0.6]);
    tear.castShadow = false;
    tears.add(tear);
  }
  head.add(tears);

  /* ---- little arms in onesie sleeves, hands with fingers, waving ---- */
  const arms: { g: THREE.Group; sd: number }[] = [];
  for (const sd of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sd * 0.135, 0.17, -0.09);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.032, 0.15, 12), onesieM);
    upper.position.y = -0.07; upper.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.01, 8, 16), blanketM);
    cuff.position.y = -0.14; cuff.rotation.x = Math.PI / 2;
    const hand = sph(0.036, skin, [0, -0.185, 0], [0.9, 1.05, 0.9]);
    arm.add(upper, cuff, hand);
    for (let f = 0; f < 4; f++) { // tiny fingers
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.032, 6), skin);
      finger.position.set(-0.018 + f * 0.012, -0.225, 0.004);
      finger.rotation.x = 0.25;
      arm.add(finger);
    }
    arm.rotation.z = sd * 0.85; // arms up beside the head, the newborn way
    arm.rotation.x = -0.5;
    body.add(arm);
    arms.push({ g: arm, sd });
  }

  /* ---- legs kicking out of the blanket end, feet with toes ---- */
  const legs: { g: THREE.Group; sd: number }[] = [];
  for (const sd of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sd * 0.065, 0.12, 0.16);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.16, 12), onesieM);
    thigh.rotation.x = Math.PI / 2 - 0.35;
    thigh.position.set(0, 0.025, 0.05); thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.027, 0.14, 12), skin);
    shin.rotation.x = Math.PI / 2 + 0.55;
    shin.position.set(0, 0.08, 0.12); shin.castShadow = true;
    const foot = sph(0.037, skin, [0, 0.055, 0.175], [0.85, 0.7, 1.25]);
    leg.add(thigh, shin, foot);
    for (let toe = 0; toe < 4; toe++)
      leg.add(sph(0.0095, skin, [-0.02 + toe * 0.013, 0.065, 0.215]));
    body.add(leg);
    legs.push({ g: leg, sd });
  }

  let forced: BabyMood | null = null;
  const phase = (seed * 3.7) % 14;
  const moodAt = (t: number): BabyMood => {
    if (forced) return forced;
    const c = (t + phase) % 14;
    if (c < 6) return "sleep";
    if (c < 11.4) return "awake";
    return seed % 3 === 0 ? "awake" : "cry"; // some babies just keep playing
  };

  return {
    group,
    setBlanket: (hex) => blanketM.color.set(hex),
    setMood: (mood) => { forced = mood; },
    tick: (t) => {
      const mood = moodAt(t);
      const sleep = mood === "sleep", cry = mood === "cry";
      eyesOpen.visible = !sleep;
      eyesClosed.visible = sleep;
      mouthSmile.visible = mood === "awake";
      mouthSleep.visible = sleep;
      mouthCry.visible = cry;
      tears.visible = cry;
      brows.forEach((b, i) => { b.rotation.z = cry ? (i === 0 ? 0.55 : Math.PI - 0.55) : Math.PI * 0.1; });
      // breathing: slow and deep asleep, quicker awake; the chest rises
      const breath = Math.sin(t * (sleep ? 2.4 : 3.6) + phase);
      chest.scale.set(1.08 + breath * 0.02, 0.8 + breath * 0.045, 0.95);
      wrap.scale.set(1.05, 0.75 + breath * 0.02, 0.95);
      const energy = sleep ? 0.12 : cry ? 1.25 : 0.8;
      for (const { g, sd } of arms) {
        g.rotation.z = sd * (0.85 + Math.sin(t * (cry ? 7 : 3.2) + phase + (sd > 0 ? 0 : 1.7)) * 0.3 * energy);
        g.rotation.x = -0.5 + Math.cos(t * (cry ? 6 : 2.6) + phase + (sd > 0 ? 0.9 : 0)) * 0.28 * energy;
      }
      for (const { g, sd } of legs) {
        g.rotation.x = Math.sin(t * (cry ? 8 : 4.4) + phase + (sd > 0 ? 0 : Math.PI)) * 0.34 * energy;
        g.rotation.z = sd * 0.1 + Math.sin(t * 3.1 + phase) * 0.05 * energy;
      }
      head.rotation.z = Math.sin(t * (sleep ? 0.5 : 1.3) + phase) * (sleep ? 0.04 : 0.12);
      head.position.y = 0.2 + (cry ? Math.abs(Math.sin(t * 9)) * 0.012 : breath * 0.004);
      body.rotation.z = cry ? Math.sin(t * 13) * 0.03 : Math.sin(t * 1.8 + phase) * 0.015 * energy;
      body.position.y = cry ? Math.abs(Math.sin(t * 7)) * 0.01 : 0;
    },
  };
}
