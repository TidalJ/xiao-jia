import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createAtmosphereParticles } from "./engine/atmosphere";
import { themeOf, type HomeThemeId } from "./engine/homeThemes";
import { createPostFx } from "./engine/postfx";
import { createResidenceBackdrop } from "./engine/residenceBackdrop";
import { createSkyDome } from "./engine/sky";
import { SunShafts } from "./engine/sunShafts";
import { createRainSystem } from "./engine/weather";
import { contactShadows, setMaxAnisotropy } from "./surfaces";

/* ------------------------------------------------------------------ */
/* Renderer, light, sky and picture quality.                           */
/*                                                                     */
/* One warm key light with a soft shadow, a cool fill and a sky light  */
/* without one, and a faint reflection of a room. The number of lights */
/* never changes: night only turns their colour and strength, so no    */
/* shader is ever rebuilt while playing.                               */
/* ------------------------------------------------------------------ */

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setNight(night: boolean, snap?: boolean): void;
  /** Warm late-afternoon golden hour factor (0..1). */
  setGolden(k: number, snap?: boolean): void;
  /** Cozy rain weather toggle. */
  setRain(on: boolean): void;
  /** Interior atmosphere color theme. */
  setTheme(id: HomeThemeId): void;
  /** Active residence ID transforming the 3D horizon backdrop (sea/lake/city/hills). */
  setResidence(id: string): void;
  /** At home the lamps light the evening, so the rest is darker; the places outside have only this light. */
  setLamps(on: boolean): void;
  /** Both asleep: lights out, only moonlight — much darker than lamplit evening. */
  setAsleep(on: boolean): void;
  /** Size of the host element changed. */
  resize(width: number, height: number): void;
  /** Every frame before render: keeps the shadow area around the target, watches the frame time and adapts the quality. */
  update(dt: number, t: number, target: THREE.Vector3, distance: number): void;
  render(): void;
  /** Frame-time watching starts here (after loading). */
  ready(): void;
  dispose(): void;
}

/** Shared with every material that draws the surroundings: sky colour as shown on screen, and how much night it is (0..1). */
export const SKY = { colour: { value: new THREE.Color() }, night: { value: 0 } };

interface Mood {
  sky: string;
  hemi: [string, string, number];
  key: [string, number];
  fill: [string, number];
  env: number;
  exposure: number;
}
const DAY: Mood = {
  sky: "#e3ecdc", hemi: ["#fffaf2", "#e4d6c2", 0.84], key: ["#fff0da", 2.34], fill: ["#e5edfe", 0.66], env: 0.44, exposure: 1.02,
};
const GOLDEN: Mood = {
  sky: "#f3cfb2", hemi: ["#ffebd2", "#cfa180", 0.86], key: ["#ffb56b", 2.48], fill: ["#c8b9eb", 0.58], env: 0.4, exposure: 1.04,
};
const NIGHT: Mood = {
  sky: "#2c3b57", hemi: ["#b9bfe0", "#c4a47c", 1], key: ["#ffd8a2", 1.32], fill: ["#a3b2e6", 0.62], env: 0.22, exposure: 1.02,
};
/** Indoors with the lamps on: cool and low, the lamps do the rest. */
const LAMPLIT: Mood = {
  sky: "#27344f", hemi: ["#aeb9ea", "#8d7a86", 0.72], key: ["#ffe6c8", 0.74], fill: ["#8fa4ea", 0.36], env: 0.16, exposure: 1.05,
};
/** Lights out and both asleep: deep blue night, moonlight only. */
const ASLEEP: Mood = {
  sky: "#1b2742", hemi: ["#8fa0cc", "#5d5468", 0.36], key: ["#b9c8ee", 0.28], fill: ["#7286b8", 0.18], env: 0.08, exposure: 0.96,
};
/** From the south-east and high: shadows fall short, to the back left. */
export const KEY_DIR = new THREE.Vector3(7.2, 11, 5).normalize();

/* Quality steps, best first. A step changes one thing, so a drop is never seen as a jump. */
interface Step { every: number; shadow: number; ratio: number }

export function createStage(host: HTMLElement, opts: { inspect: boolean }): Stage {
  const { inspect } = opts;
  const phone = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new THREE.WebGLRenderer({
    antialias: !inspect, alpha: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: inspect,
  });
  const dpr = window.devicePixelRatio || 1;
  const cap = (r: number) => Math.min(dpr, r);
  const big = phone ? 1536 : 2048;
  const steps: Step[] = [
    { every: 1, shadow: big, ratio: cap(2.75) },
    { every: 1, shadow: big, ratio: cap(2.25) },
    { every: 2, shadow: big, ratio: cap(2.25) },
    { every: 2, shadow: big, ratio: cap(2) },
    { every: 3, shadow: 1024, ratio: cap(2) },
    { every: 3, shadow: 1024, ratio: cap(1.75) },
    { every: 4, shadow: 1024, ratio: cap(1.5) },
  ];
  const START = phone ? 2 : 1;
  let level = START;

  renderer.setPixelRatio(inspect ? 1 : steps[level]!.ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  /* Neutral keeps whites white and pastel colours as picked, and only rolls off the brightest spots. */
  renderer.toneMapping = inspect ? THREE.NoToneMapping : THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !inspect;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  const el = renderer.domElement;
  el.style.cssText = "display:block;width:100%;height:100%;touch-action:none;outline:none";
  host.appendChild(el);

  const scene = new THREE.Scene();
  const sky = new THREE.Color(DAY.sky);
  scene.background = sky;
  const fog = new THREE.Fog(sky, 60, 200);
  scene.fog = fog;
  const skyDome = createSkyDome(sky, SKY.night);
  const rain = createRainSystem();
  const atmo = createAtmosphereParticles();
  const backdrop = createResidenceBackdrop();
  const shafts = new SunShafts();
  scene.add(skyDome.mesh, rain.mesh, atmo.mesh, backdrop.group, shafts.mesh);
  let env: THREE.WebGLRenderTarget | null = null;
  const reflect = () => {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    env = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = env.texture;
  };
  if (!inspect) reflect(); // one static frame needs no room reflections; PMREM is slow on software GL
  // after the phone took the graphics memory away three uploads models and pictures again, but not what was only drawn there
  el.addEventListener("webglcontextrestored", reflect);

  const hemi = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  const fill = new THREE.DirectionalLight();
  fill.position.set(-8, 5, -6);
  key.castShadow = !inspect;
  key.shadow.mapSize.setScalar(steps[level]!.shadow);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 90;
  scene.add(hemi, key, key.target, fill, fill.target);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.25, 260);
  const postfx = inspect ? null : createPostFx(renderer, scene, camera, 1, 1);

  /* ---- day, golden hour, rain and night ---- */
  const moods = [DAY, GOLDEN, NIGHT, LAMPLIT, ASLEEP].map((m) => ({
    sky: new THREE.Color(m.sky), hs: new THREE.Color(m.hemi[0]), hg: new THREE.Color(m.hemi[1]), hi: m.hemi[2],
    kc: new THREE.Color(m.key[0]), ki: m.key[1], fc: new THREE.Color(m.fill[0]), fi: m.fill[1], env: m.env, ex: m.exposure,
  }));
  const [day, gold, outside, indoors, asleepMood] = moods as [
    (typeof moods)[0], (typeof moods)[0], (typeof moods)[0], (typeof moods)[0], (typeof moods)[0],
  ];
  let dark = indoors;
  const mix = THREE.MathUtils.lerp;
  let nightK = 0;
  let nightTo = 0;
  let goldenK = 0;
  let goldenTo = 0;
  let rainK = 0;
  let rainTo = 0;
  const tmpDay = new THREE.Color();
  const mood = (k: number) => {
    const g = goldenK * (1 - rainK * 0.7);
    tmpDay.lerpColors(day.sky, gold.sky, g);
    sky.lerpColors(tmpDay, dark.sky, k);
    fog.color.copy(sky);
    hemi.color.copy(tmpDay.lerpColors(day.hs, gold.hs, g)).lerp(dark.hs, k);
    hemi.groundColor.copy(tmpDay.lerpColors(day.hg, gold.hg, g)).lerp(dark.hg, k);
    hemi.intensity = mix(mix(day.hi, gold.hi, g), dark.hi, k) * (1 - rainK * 0.12);
    key.color.copy(tmpDay.lerpColors(day.kc, gold.kc, g)).lerp(dark.kc, k);
    key.intensity = mix(mix(day.ki, gold.ki, g), dark.ki, k) * (1 - rainK * 0.25);
    fill.color.copy(tmpDay.lerpColors(day.fc, gold.fc, g)).lerp(dark.fc, k);
    fill.intensity = mix(mix(day.fi, gold.fi, g), dark.fi, k);
    scene.environmentIntensity = mix(mix(day.env, gold.env, g), dark.env, k);
    renderer.toneMappingExposure = mix(mix(day.ex, gold.ex, g), dark.ex, k);
    SKY.night.value = k;
    sky.getRGB(SKY.colour.value as unknown as THREE.RGB, THREE.SRGBColorSpace);
    skyDome.setGolden(g);
    shafts.setMood(k, g, rainK > 0.3, dark !== outside);
    postfx?.setNight(k);
  };
  mood(0);

  /* ---- the shadow area follows the view ---- */
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), KEY_DIR).normalize();
  const up = new THREE.Vector3().crossVectors(KEY_DIR, right).normalize();
  const spot = new THREE.Vector3();
  let half = 0;
  let shadowDirty = true;
  const aimShadow = (target: THREE.Vector3, distance: number) => {
    const want = THREE.MathUtils.clamp(distance * 0.72 + 2, 6, 24);
    /* The size only changes in clear steps, otherwise the shadow edges would crawl while zooming. */
    if (!half || want > half || want < half * 0.72) half = Math.min(24, Math.ceil((want * 1.12) / 1.5) * 1.5);
    const texel = (half * 2) / key.shadow.mapSize.x;
    const a = Math.round(target.dot(right) / texel) * texel;
    const b = Math.round(target.dot(up) / texel) * texel;
    const c = target.dot(KEY_DIR);
    spot.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(KEY_DIR, c);
    key.target.position.copy(spot);
    key.position.copy(spot).addScaledVector(KEY_DIR, 45);
    const cam = key.shadow.camera;
    if (cam.right !== half) {
      cam.left = cam.bottom = -half;
      cam.right = cam.top = half;
      cam.updateProjectionMatrix();
      shadowDirty = true;
    }
    key.shadow.normalBias = texel * 1.6;
    key.shadow.bias = -0.00035;
  };

  /* ---- size ---- */
  let width = 1;
  let height = 1;
  const applySize = () => {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    postfx?.setSize(width, height, inspect ? 1 : steps[level]!.ratio);
  };
  const applyLevel = () => {
    const s = steps[level]!;
    if (!inspect && renderer.getPixelRatio() !== s.ratio) renderer.setPixelRatio(s.ratio);
    if (postfx) {
      postfx.enabled = level < 5;
      postfx.setSize(width, height, s.ratio);
    }
    if (key.shadow.mapSize.x !== s.shadow) {
      key.shadow.mapSize.setScalar(s.shadow);
      key.shadow.map?.dispose();
      key.shadow.map = null;
      shadowDirty = true;
    }
  };

  /* ---- frame-time watch ---- */
  let watching = false;
  let quietUntil = 0;
  let last = 0;
  let count = 0;
  let slow = 0;
  let sum = 0;
  let goodFor = 0;
  let wait = 10; // seconds of good frames before a step up; grows after every step up that did not hold
  let steppedUpAt = -1e9;
  /** The best step that is still worth a try: what was too slow twice is left alone. */
  let best = 0;
  let failed = 0;
  /* Some phones cap pages at 30 pictures a second, and some are slow for other reasons: when three steps down
     bring next to nothing, the quality goes back up and that frame time counts as normal. */
  let limit = 25;
  let firstAvg = 0;
  let downs = 0;
  const restart = (now: number, pause: number) => { count = slow = sum = 0; quietUntil = now + pause; };
  const watch = (now: number) => {
    const ms = now - last;
    last = now;
    if (!watching || document.hidden || now < quietUntil) return;
    if (ms > 400) return restart(now, 600); // the tab was away, or something was loading
    count++;
    sum += ms;
    if (ms > limit * 1.05) slow++;
    if (count < 60) return;
    const avg = sum / count;
    const share = slow / count;
    if ((avg > limit || share > 0.45) && level < steps.length - 1) {
      if (now - steppedUpAt < 15000) {
        wait = Math.min(120, wait * 3);
        if (++failed > 1) best = level + 1;
      }
      if (!downs) firstAvg = avg;
      if (++downs > 3 && avg > firstAvg * 0.9) {
        level = START;
        limit = avg * 1.3;
        downs = 0;
        goodFor = 0;
        applyLevel();
        return restart(now, 900);
      }
      level++;
      goodFor = 0;
      applyLevel();
      return restart(now, 900);
    }
    goodFor = avg < limit * 0.74 && share < 0.06 ? goodFor + sum / 1000 : 0;
    if (goodFor > wait && level > best) {
      level--;
      downs = 0;
      goodFor = 0;
      steppedUpAt = now;
      applyLevel();
      return restart(now, 900);
    }
    restart(now, 0);
  };

  let frame = 0;
  return {
    renderer, scene, camera,
    setLamps(on) {
      const next = on ? indoors : outside;
      if (next === dark || dark === asleepMood) return;
      dark = next;
      mood(nightK * nightK * (3 - 2 * nightK));
    },
    setAsleep(on) {
      const next = on ? asleepMood : indoors;
      if (next === dark) return;
      dark = next;
      mood(nightK * nightK * (3 - 2 * nightK));
    },
    setNight(night, snap = false) {
      nightTo = night ? 1 : 0;
      if (snap || inspect) mood((nightK = nightTo));
    },
    setGolden(k, snap = false) {
      goldenTo = THREE.MathUtils.clamp(k, 0, 1);
      if (snap || inspect) {
        goldenK = goldenTo;
        mood(nightK * nightK * (3 - 2 * nightK));
      }
    },
    setRain(on) {
      rainTo = on ? 1 : 0;
      if (inspect) {
        rainK = rainTo;
        mood(nightK * nightK * (3 - 2 * nightK));
      }
    },
    setTheme(id) {
      postfx?.setThemeTint(themeOf(id).tint);
    },
    setResidence(id) {
      backdrop.set(id);
    },
    resize(w, h) {
      if (w < 1 || h < 1) return;
      width = w;
      height = h;
      applySize();
    },
    update(dt, t, target, distance) {
      let dirty = false;
      if (nightK !== nightTo) {
        const step = dt / 0.9;
        nightK = nightTo > nightK ? Math.min(nightTo, nightK + step) : Math.max(nightTo, nightK - step);
        dirty = true;
      }
      if (goldenK !== goldenTo) {
        const step = dt / 1.4;
        goldenK = goldenTo > goldenK ? Math.min(goldenTo, goldenK + step) : Math.max(goldenTo, goldenK - step);
        dirty = true;
      }
      if (rainK !== rainTo) {
        const step = dt / 1.2;
        rainK = rainTo > rainK ? Math.min(rainTo, rainK + step) : Math.max(rainTo, rainK - step);
        dirty = true;
      }
      if (dirty) mood(nightK * nightK * (3 - 2 * nightK));
      skyDome.update(t, target);
      rain.update(t, target, rainK);
      atmo.update(t, target, nightK, goldenK, renderer.getPixelRatio());
      fog.near = distance * 1.3 + 28;
      fog.far = distance * 1.6 + 95;
      if (!inspect) {
        watch(performance.now());
        aimShadow(target, distance);
        if (shadowDirty || frame % steps[level]!.every === 0) renderer.shadowMap.needsUpdate = true;
        shadowDirty = false;
      }
      frame++;
    },
    render() {
      // three brings a skeleton up to date once per frame number, and counts the shadow pass as the next one: without
      // this step the picture after a new shadow shows last picture's body under this picture's face.
      renderer.info.render.frame++;
      if (postfx) postfx.render();
      else renderer.render(scene, camera);
    },
    ready() {
      watching = true;
      last = performance.now();
      restart(last, 2000);
    },
    dispose() {
      postfx?.dispose();
      skyDome.dispose();
      rain.dispose();
      atmo.dispose();
      backdrop.dispose();
      shafts.dispose();
      key.shadow.map?.dispose();
      el.removeEventListener("webglcontextrestored", reflect);
      env?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Soft dark patches where things meet the floor, one draw call.       */
/* ------------------------------------------------------------------ */

/** Floor rectangles [x1, z1, x2, z2] (the obstacles of the furniture) that get a soft patch under and around them. */
export function contactPatches(
  rects: readonly (readonly [number, number, number, number])[],
  o: { y?: number; soft?: number; strength?: number } = {},
): THREE.InstancedMesh {
  const { y = 0.006, soft = 0.3, strength = 0.27 } = o;
  const mesh = contactShadows(rects.map(([x1, z1, x2, z2]) => ({
    x: (x1 + x2) / 2, z: (z1 + z2) / 2, halfW: Math.max(0.02, (x2 - x1) / 2), halfD: Math.max(0.02, (z2 - z1) / 2),
    soft: Math.min(soft, 0.08 + Math.min(x2 - x1, z2 - z1) * 0.35), strength,
  })), y);
  mesh.name = "contact-patches";
  mesh.raycast = () => undefined;
  return mesh;
}
