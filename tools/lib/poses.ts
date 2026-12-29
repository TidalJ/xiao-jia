/* A sheet of pictures of one person in the positions that show whether a figure is bound well. Runs in a browser page. */
import * as THREE from "three";
import { buildPerson, type OutfitId, type Person, type PersonKind } from "../../client/src/parts/characters";
import { figureOf } from "../../client/src/parts/characters/figure";

declare const SHEET: { kind: PersonKind; file?: string; only?: string; size: number; drawn?: boolean };
/** turn and up of the camera, height of the picture, height and depth of its middle */
type Look = { turn?: number; up?: number; tall?: number; at?: number; far?: number };
type Cell = [name: string, set: (p: Person) => void, seconds: number, look?: Look, speed?: number];

const seat = 0.4,
  wear = (id: OutfitId) => (p: Person) => p.setOutfit(id);
const CELLS: Cell[] = [
  ["stand", () => {}, 1],
  ["stand side", () => {}, 1, { turn: 1.57 }],
  ["stand back", () => {}, 1, { turn: 3.14 }],
  ["face", () => {}, 1, { tall: 0.62, at: 1.15 }],
  ["neck", () => {}, 1, { tall: 0.2, at: 0.97 }],
  ["neck side", () => {}, 1, { tall: 0.2, at: 0.97, turn: 0.7 }],
  ["walk 1", () => {}, 1.5, { turn: 1.2 }, 0.9],
  ["walk 2", () => {}, 1.72, { turn: 1.2 }, 0.9],
  ["walk front", () => {}, 1.6, { turn: 0.2 }, 0.9],
  ["cup", (p) => p.setAction("drink"), 2.4, { turn: 0.5 }],
  ["sit", (p) => p.setPose("sit", { surface: seat }), 2, { turn: 0.7 }],
  ["sit side", (p) => p.setPose("sit", { surface: seat }), 2, { turn: 1.57 }],
  ["lounge", (p) => p.setPose("lounge", { surface: seat }), 2, { turn: 0.9 }],
  [
    "eat",
    (p) => {
      p.setPose("sit", { surface: seat });
      p.setAction("eat");
    },
    3,
    { turn: 0.5 },
  ],
  ["tuck", (p) => p.setPose("tuck", { surface: seat }), 2, { turn: 0.5 }],
  ["crouch", (p) => p.setPose("crouch"), 2, { turn: 1.1 }],
  ["sleep", (p) => p.setPose("sleep", { surface: seat }), 2, { turn: 1.57, up: 0.5, at: 0.4 }],
  ["asleep", (p) => p.setPose("sleep", { surface: seat }), 2, { turn: 0, up: 1.45, at: 0.5, tall: 0.7, far: -0.52 }],
  ["phone", (p) => p.setAction("phone"), 2, { turn: 0.4 }],
  ["wave", (p) => p.setAction("wave"), 1.6],
  ["cheer", (p) => p.setAction("cheer"), 1.4],
  ["carry", (p) => p.setAction("carry"), 2, { turn: 0.6 }],
  ["outing", wear("outing"), 1, { turn: 0.4 }],
  ["sport", wear("sport"), 1, { turn: 0.4 }],
  ["pajamas", wear("pajamas"), 1, { turn: 0.4 }],
  ["formal", wear("formal"), 1, { turn: 0.4 }],
  ["mask", (p) => p.setEffects({ mask: true }), 1, { tall: 0.62, at: 1.15, turn: 0.4 }],
  ["tears", (p) => p.setEffects({ tears: true }), 1, { tall: 0.62, at: 1.15 }],
  ["swim", (p) => p.setEffects({ swim: true }), 1, { turn: 0.4 }],
  ["towel", (p) => p.setEffects({ towel: true, headTowel: true }), 1, { turn: 0.4 }],
];

async function draw() {
  const cells = SHEET.only ? CELLS.filter(([n]) => SHEET.only!.split(",").includes(n)) : CELLS,
    wide = Math.min(8, cells.length),
    S = SHEET.size,
    rows = Math.ceil(cells.length / wide);
  const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  gl.setSize(S * wide, S * rows);
  gl.setClearColor("#efe6d8");
  gl.autoClear = false;
  gl.setScissorTest(true);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
  document.body.append(gl.domElement);
  const figure = SHEET.drawn ? Promise.resolve(null) : figureOf(SHEET.kind, SHEET.file),
    names = document.createElement("div");
  let cost = "";
  document.body.append(names);
  await figure;
  for (const [i, [name, set, seconds, l = {}, speed = 0]] of cells.entries()) {
    const scene = new THREE.Scene(),
      p = buildPerson(SHEET.kind, { noTag: true, figure }),
      sun = new THREE.DirectionalLight("#fff3e0", 2.4);
    await figure;
    await Promise.resolve();
    scene.add(p.root, new THREE.HemisphereLight("#ffffff", "#c8b49c", 1.7), sun);
    set(p);
    if (seat && /sit|eat|lounge|tuck|sleep/.test(name)) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(name.includes("sleep") ? 0.7 : 0.6, seat, name.includes("sleep") ? 1.6 : 0.42),
        new THREE.MeshStandardMaterial({ color: "#9fb7a0" }),
      );
      b.position.set(0, seat / 2, name.includes("sleep") ? 0 : -0.1);
      scene.add(b);
    }
    for (let t = 0; t < seconds; t += 1 / 60) p.update(1 / 60, speed, 0);
    const h = l.tall ?? 1.7,
      turn = l.turn ?? 0,
      up = l.up ?? 0.08,
      c = new THREE.Vector3(0, l.at ?? 0.74, l.far ?? 0),
      cam = new THREE.OrthographicCamera(-h / 2, h / 2, h / 2, -h / 2, 0.01, 20);
    cam.position
      .set(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up))
      .multiplyScalar(6)
      .add(c);
    cam.lookAt(c);
    sun.position.set(Math.sin(turn + 0.6) * 4, 5, Math.cos(turn + 0.6) * 4);
    const x = (i % wide) * S,
      y = (rows - 1 - Math.floor(i / wide)) * S;
    gl.setViewport(x, y, S, S);
    gl.setScissor(x, y, S, S);
    gl.clear();
    gl.render(scene, cam);
    if (name === "stand") cost = `${gl.info.render.calls} draw calls, ${gl.info.render.triangles} triangles`;
    names.insertAdjacentHTML(
      "beforeend",
      `<b style="position:absolute;left:${x + 6}px;top:${Math.floor(i / wide) * S + 4}px;font:13px sans-serif">${name}</b>`,
    );
  }
  document.title = `done ${cost}`;
}
draw().catch((e: Error) => {
  document.title = `done! ${e.stack}`;
});
