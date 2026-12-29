/* 地產商 — a real-estate office with a real show home beside it.
   Left: listing boards, model houses, the agent's desk.
   Right: a walk-through home whose rooms match the listing being viewed:
   living room, kitchen, dining room, bathroom, dressing room and four
   rooms down a corridor — as many of them are real bedrooms as the layout
   says (2房 = two bedrooms), the rest become study / dressing / gym.
   Everything is luxury-finished: marble, gold trim, chandeliers, velvet.
   公寓單位 / 別墅 / 平層 each get their own dressing (balcony city view,
   fireplace + piano + wine cabinet, garden terrace). */
import * as THREE from "three";
import { LISTINGS, bedroomsOf, bathsOf, floorsOf, getSelectedListing, type Listing } from "../../estate";
import { cyl, mat, put, rbox, sph, torus, type Anchor } from "../shared/kit";

const PI = Math.PI;

const hexMats = new Map<string, THREE.MeshStandardMaterial>();
function paint(hex: string): THREE.MeshStandardMaterial {
  let m = hexMats.get(hex);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 }); hexMats.set(hex, m); }
  return m;
}
const marble = () => paint("#f4efe6");
const gold = () => mat("brass", "metal");
const velvet = (hex: string) => paint(hex);

function textTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 640; c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = bg; g.fillRect(0, 0, 640, 160);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, 628, 148);
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `700 ${Math.min(84, 560 / Math.max(2, text.length))}px "PingFang TC","PingFang SC","Microsoft JhengHei",sans-serif`;
  g.fillText(text, 320, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
function sign(parent: THREE.Object3D, text: string, w: number, at: [number, number, number], ry = 0, bg = "#fff8ec", fg = "#433b31"): THREE.Group {
  const board = new THREE.Group(); board.position.set(...at); board.rotation.y = ry; parent.add(board);
  put(board, rbox(w + 0.08, w / 4 + 0.08, 0.045, 0.02), mat("walnut", "satin"), { at: [0, 0, -0.012] });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshStandardMaterial({ map: textTexture(text, bg, fg), roughness: 0.7 }));
  face.position.z = 0.014; board.add(face);
  return board;
}

/** A little house: walls, pitched roof, door, windows, a tree. */
function modelHouse(parent: THREE.Object3D, x: number, y: number, z: number, s: number, color: string, roof: string, ry = 0): void {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); parent.add(g);
  put(g, rbox(1.1, 0.72, 0.9, 0.03), paint(color), { at: [0, 0.36, 0] });
  for (const sd of [-1, 1])
    put(g, rbox(0.78, 0.07, 1.06, 0.02), paint(roof), { at: [sd * 0.3, 0.88, 0], rot: [0, 0, -sd * 0.62] });
  put(g, rbox(0.24, 0.44, 0.04, 0.015), mat("walnut", "satin"), { at: [0, 0.22, 0.46] });
  put(g, sph(0.03, 8, 6), gold(), { at: [0.08, 0.22, 0.49] });
  for (const sd of [-1, 1]) {
    put(g, rbox(0.26, 0.26, 0.03, 0.01), mat("glass", "glass"), { at: [sd * 0.34, 0.45, 0.46], shadow: false });
    put(g, rbox(0.3, 0.04, 0.05, 0.01), mat("porcelain", "satin"), { at: [sd * 0.34, 0.6, 0.46] });
  }
  put(g, cyl(0.035, 0.045, 0.34, 8), mat("walnut"), { at: [0.78, 0.17, 0.3] });
  put(g, sph(0.24, 12, 9), mat("leaf"), { at: [0.78, 0.52, 0.3] });
  put(g, rbox(1.7, 0.05, 1.3, 0.02), mat("sage", "fabric"), { at: [0.1, 0.025, 0.05] });
}

/** Crystal chandelier: gold rings, hanging crystals, warm glow. */
function chandelier(parent: THREE.Object3D, x: number, z: number, s = 1): void {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  put(g, cyl(0.014, 0.014, 0.5, 6), gold(), { at: [0, 2.1, 0], shadow: false });
  put(g, torus(0.42, 0.025, 8, 28), gold(), { at: [0, 1.82, 0], rot: [PI / 2, 0, 0] });
  put(g, torus(0.27, 0.02, 8, 24), gold(), { at: [0, 1.98, 0], rot: [PI / 2, 0, 0] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    put(g, sph(0.035, 8, 6), paint("#eaf6ff"), { at: [Math.cos(a) * 0.42, 1.7, Math.sin(a) * 0.42], shadow: false });
    put(g, sph(0.045, 8, 6), mat("glowWarm", "glow"), { at: [Math.cos(a) * 0.42, 1.9, Math.sin(a) * 0.42], shadow: false });
  }
  put(g, sph(0.09, 10, 8), mat("glowWarm", "glow"), { at: [0, 1.78, 0], shadow: false });
}

export interface EstatePlace {
  group: THREE.Group; size: [number, number];
  obstacles: [number, number, number, number][];
  spots: Record<string, Anchor>;
  people: { kind: string; at: Anchor; does: string }[];
  /** Rearrange the show home to this listing's real layout and type. */
  setListing: (l: Listing) => void;
  /** Floor height: stairs and the upper floor of a two-storey villa. */
  floorAt: (x: number, z: number) => number;
}

/* The four rooms down the corridor; centres in z. */
const CELL_Z = [-3.675, -1.225, 1.225, 3.675];
type RoomKind = "bedroom" | "study" | "dressing" | "gym";
const FLEX: RoomKind[] = ["study", "dressing", "gym"];
const ROOM_LABEL: Record<RoomKind, string> = { bedroom: "睡房", study: "書房", dressing: "衣帽間", gym: "健身房" };

export function buildEstate(): EstatePlace {
  const group = new THREE.Group(); group.name = "estate";
  const obstacles: [number, number, number, number][] = [];
  const wall = (x: number, z: number, len: number, ry: number, h = 2.2) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    put(g, rbox(len, h, 0.16, 0.03), paint("#f7f0e2"), { at: [0, h / 2, 0] });
    put(g, rbox(len, 0.06, 0.22, 0.02), gold(), { at: [0, h + 0.02, 0] });
    put(g, rbox(len, 0.09, 0.2, 0.01), paint("#e8dcc4"), { at: [0, 0.045, 0] }); // skirting
    obstacles.push(ry === 0 ? [x, z, len, 0.26] : [x, z, 0.26, len]);
  };
  const lamp = (x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); group.add(g);
    put(g, cyl(0.012, 0.012, 0.55, 6), gold(), { at: [0, 2.05, 0], shadow: false });
    put(g, cyl(0.09, 0.24, 0.18, 16, true), gold(), { at: [0, 1.74, 0] });
    put(g, sph(0.085, 12, 9), mat("glowWarm", "glow"), { at: [0, 1.66, 0], shadow: false });
  };
  const plant = (x: number, z: number, s = 1) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); group.add(g);
    put(g, cyl(0.2, 0.15, 0.36, 14), gold(), { at: [0, 0.18, 0] });
    put(g, cyl(0.03, 0.04, 0.5, 8), mat("walnut"), { at: [0, 0.55, 0] });
    put(g, sph(0.36, 12, 9), mat("leaf"), { at: [0, 1.0, 0] });
    put(g, sph(0.26, 10, 8), mat("leafDark"), { at: [0.22, 0.82, 0.1] });
    obstacles.push([x, z, 0.55 * s, 0.55 * s]);
  };

  /* floors: office carpet, show-home marble with gold inlay */
  put(group, rbox(21.2, 0.08, 10.6, 0.02), paint("#e9dfc9"), { at: [0, -0.04, 0] });
  put(group, rbox(13.2, 0.03, 10.0, 0.01), marble(), { at: [3.85, 0.012, 0], shadow: false });
  for (let i = 0; i < 7; i++)
    put(group, rbox(0.035, 0.012, 10.0, 0.004), gold(), { at: [-2.2 + i * 2.05, 0.03, 0], shadow: false });
  for (let i = 0; i < 5; i++)
    put(group, rbox(13.2, 0.012, 0.035, 0.004), gold(), { at: [3.85, 0.03, -4 + i * 2], shadow: false });

  /* outer walls; south side low with the entrance gap into the living room */
  wall(0, -4.9, 21.2, 0);
  wall(-10.4, 0, 10.6, PI / 2);
  wall(10.4, 0, 10.6, PI / 2);
  wall(-5.7, 4.9, 9.4, 0, 1.05);
  wall(5.7, 4.9, 9.4, 0, 1.05);
  sign(group, "地產商", 2.6, [-6.9, 2.62, -4.72], 0, "#fdf3e6", "#8a5a3c");
  lamp(-6.9, -1.2); lamp(-6.9, 2.2);

  /* partitions (collision = the wall segments; door gaps stay open) */
  wall(-3.5, -0.8, 8.2, PI / 2);                    // office | hall, gap south z>3.3
  wall(-2.5, -2.75, 4.3, PI / 2, 1.95);             // hall | kitchen, door z-0.6..0.4
  wall(-2.5, 2.15, 2.9, PI / 2, 1.95);              // hall | living, door z3.6..4.6
  wall(-0.95, 0.7, 3.1, 0, 1.95);                   // kitchen | living, door x0.6..1.6
  wall(1.45, -4.15, 1.5, PI / 2, 1.95);              // kitchen | corridor
  wall(1.45, 0, 4.4, PI / 2, 1.95);
  wall(1.45, 4.15, 1.5, PI / 2, 1.95);               // living | corridor, doors z-3.4..-2.2 / 2.2..3.4
  wall(2.55, -3.25, 3.3, PI / 2, 1.95);              // corridor | dining, door z-1.6..-0.6
  wall(2.55, 0, 1.2, PI / 2, 1.95);
  wall(2.55, 2.4, 1.6, PI / 2, 1.95);                // corridor | dining door z0.6..1.6
  wall(2.55, 4.55, 0.7, PI / 2, 1.95);               // corridor | bath door z3.2..4.2
  wall(3.8, -0.4, 2.8, 0, 1.95);                    // dressing | dining
  wall(3.8, 2.4, 2.8, 0, 1.95);                     // dining | bath
  wall(5.05, -2.15, 5.5, PI / 2, 1.95);              // middle | bedroom corridor, door z0.6..1.6
  wall(5.05, 3.25, 3.3, PI / 2, 1.95);
  for (const [zc, len] of [[-4.54, 0.72], [-2.45, 1.45], [0, 1.45], [2.45, 1.45], [4.54, 0.72]] as const)
    wall(6.05, zc, len, PI / 2, 1.95);               // corridor | rooms, door gap at each room centre
  for (const z of [-2.45, 0, 2.45]) wall(8.22, z, 4.35, 0, 1.95); // between the four rooms

  sign(group, "客廳", 0.8, [-0.95, 1.72, 0.82]);
  sign(group, "廚房", 0.8, [-0.95, 1.72, 0.58], PI);
  sign(group, "餐廳", 0.8, [3.8, 1.72, -0.52], PI);
  sign(group, "浴室", 0.8, [3.8, 1.72, 2.28]);
  sign(group, "衣帽間", 0.9, [3.8, 1.72, 2.52], PI);

  /* which listing is on show: a board over the living-room TV wall */
  const listingSigns = new Map<string, THREE.Group>();
  for (const l of LISTINGS) {
    const s = sign(group, `${l.development} ${l.type} ${l.layout}`, 2.9, [-0.45, 2.05, 0.8], 0, "#2e4a3a", "#f3d48a");
    s.visible = false;
    listingSigns.set(l.id, s);
  }

  /* ---- office (left) ---- */
  LISTINGS.forEach((listing, i) => {
    const x = -9.25 + (i % 3) * 2.35;
    const y = [1.95, 1.22, 0.5][Math.floor(i / 3)] ?? 0.5;
    const card = new THREE.Group(); card.position.set(x, y, -4.72); group.add(card);
    put(card, rbox(2.1, 0.66, 0.05, 0.02), mat("porcelain", "satin"), { at: [0, 0, 0] });
    modelHouse(card, -0.58, -0.28, 0.1, 0.44, listing.color, listing.roof);
    sign(card, `${listing.type} ${listing.layout}`, 0.95, [0.5, 0.16, 0.045], 0, "#e5ede0", "#41603b");
    sign(card, `$${listing.price.toLocaleString("en-AU")}`, 0.95, [0.5, -0.14, 0.045], 0, "#fdf3e6", "#b34f38");
  });
  obstacles.push([-6.9, -4.65, 7.2, 0.4]);

  const table = new THREE.Group(); table.position.set(-6.9, 0, -2.0); group.add(table);
  put(table, rbox(3.6, 0.07, 1.15, 0.02), marble(), { at: [0, 0.62, 0] });
  for (const [lx, lz] of [[-1.65, -0.45], [1.65, -0.45], [-1.65, 0.45], [1.65, 0.45]] as const)
    put(table, cyl(0.035, 0.035, 0.62, 8), gold(), { at: [lx, 0.31, lz] });
  LISTINGS.slice(0, 3).forEach((listing, i) =>
    modelHouse(table, -1.15 + i * 1.15, 0.66, 0, 0.62, listing.color, listing.roof, (i - 1) * 0.18));
  sign(group, "房源模型", 1.1, [-6.9, 1.45, -2.0]);
  obstacles.push([-6.9, -2.0, 3.75, 1.3]);

  const desk = new THREE.Group(); desk.position.set(-6.9, 0, 0.75); group.add(desk);
  put(desk, rbox(2.7, 0.08, 0.95, 0.02), mat("walnut", "satin"), { at: [0, 0.72, 0] });
  put(desk, rbox(2.5, 0.6, 0.8, 0.03), paint("#5a4632"), { at: [0, 0.36, 0] });
  put(desk, rbox(0.62, 0.02, 0.44, 0.005), mat("porcelain"), { at: [-0.45, 0.77, 0.05], rot: [0, 0.14, 0] });
  put(desk, rbox(0.62, 0.02, 0.44, 0.005), mat("porcelain"), { at: [0.35, 0.77, -0.08], rot: [0, -0.1, 0] });
  put(desk, cyl(0.012, 0.012, 0.3, 6), gold(), { at: [-0.2, 0.79, 0.18], rot: [PI / 2, 0, 0.5] });
  sign(desk, "已售", 0.55, [0.95, 0.95, 0.1], -0.25, "#b34f38", "#fff8ec");
  obstacles.push([-6.9, 0.75, 2.85, 1.1]);
  for (const dx of [-0.6, 0.6]) {
    const chair = new THREE.Group(); chair.position.set(-6.9 + dx, 0, 1.75); group.add(chair);
    put(chair, rbox(0.52, 0.09, 0.5, 0.04), velvet("#2e6e5e"), { at: [0, 0.42, 0] });
    put(chair, rbox(0.52, 0.55, 0.08, 0.03), velvet("#2e6e5e"), { at: [0, 0.72, 0.24] });
    for (const [lx, lz] of [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]] as const)
      put(chair, cyl(0.025, 0.025, 0.42, 8), gold(), { at: [lx, 0.21, lz] });
    obstacles.push([-6.9 + dx, 1.75, 0.58, 0.58]);
  }
  const wait = new THREE.Group(); wait.position.set(-9.55, 0, 2.7); wait.rotation.y = PI / 2; group.add(wait);
  put(wait, rbox(1.9, 0.42, 0.8, 0.09), velvet("#c9859b"), { at: [0, 0.32, 0] });
  put(wait, rbox(1.9, 0.55, 0.22, 0.08), velvet("#c9859b"), { at: [0, 0.62, -0.32] });
  for (const sd of [-1, 1]) put(wait, rbox(0.24, 0.3, 0.8, 0.08), velvet("#b06a82"), { at: [sd * 0.95, 0.58, 0] });
  obstacles.push([-9.55, 2.7, 1.05, 2.15]);
  plant(-4.4, 4.45, 1.0);

  /* ---- living room: emerald velvet, marble, gold, chandelier ---- */
  chandelier(group, -0.45, 2.55, 1.15);
  put(group, rbox(3.1, 0.035, 2.5, 0.03), paint("#7a2e3a"), { at: [-0.45, 0.045, 2.55], shadow: false });
  put(group, rbox(2.8, 0.04, 2.2, 0.03), paint("#8a2432"), { at: [-0.45, 0.05, 2.55], shadow: false });
  const sofa = new THREE.Group(); sofa.position.set(-0.45, 0, 3.6); sofa.rotation.y = PI; group.add(sofa);
  put(sofa, rbox(2.5, 0.45, 0.95, 0.1), velvet("#1f5c4d"), { at: [0, 0.34, 0] });
  put(sofa, rbox(2.5, 0.62, 0.24, 0.09), velvet("#1f5c4d"), { at: [0, 0.68, -0.38] });
  for (const sd of [-1, 1]) {
    put(sofa, rbox(0.28, 0.34, 0.95, 0.09), velvet("#17473b"), { at: [sd * 1.25, 0.62, 0] });
    put(sofa, rbox(0.46, 0.46, 0.15, 0.07), velvet(sd < 0 ? "#d6a757" : "#8a2432"), { at: [sd * 0.68, 0.68, -0.2], rot: [-0.25, 0, sd * 0.1] });
    put(sofa, cyl(0.03, 0.03, 0.14, 8), gold(), { at: [sd * 1.15, 0.07, 0.38] });
  }
  obstacles.push([-0.45, 3.6, 2.5, 1.15]);
  // marble coffee table with gold legs, tea set, flowers
  const coffee = new THREE.Group(); coffee.position.set(-0.45, 0, 2.45); group.add(coffee);
  put(coffee, rbox(1.5, 0.07, 0.8, 0.02), marble(), { at: [0, 0.42, 0] });
  for (const [lx, lz] of [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]] as const)
    put(coffee, cyl(0.028, 0.028, 0.42, 8), gold(), { at: [lx, 0.21, lz] });
  put(coffee, cyl(0.09, 0.12, 0.16, 12), gold(), { at: [-0.4, 0.54, 0] });
  put(coffee, sph(0.15, 10, 8), paint("#d27f86"), { at: [-0.4, 0.74, 0] });
  put(coffee, sph(0.1, 10, 8), paint("#eab6b4"), { at: [-0.28, 0.68, 0.1] });
  put(coffee, rbox(0.4, 0.05, 0.3, 0.01), paint("#2e4a3a"), { at: [0.35, 0.48, 0.05], rot: [0, 0.2, 0] });
  obstacles.push([-0.45, 2.45, 1.65, 0.95]);
  // TV wall with gold frame + marble bench
  put(group, rbox(2.0, 1.1, 0.07, 0.02), gold(), { at: [-0.45, 1.12, 0.8] });
  put(group, rbox(1.9, 1.0, 0.05, 0.01), mat("screenOff", "gloss"), { at: [-0.45, 1.12, 0.83] });
  put(group, rbox(1.74, 0.86, 0.02, 0.01), mat("glowCool", "glow"), { at: [-0.45, 1.12, 0.87], shadow: false });
  put(group, rbox(2.2, 0.42, 0.45, 0.03), marble(), { at: [-0.45, 0.21, 1.05] });
  obstacles.push([-0.45, 1.05, 2.3, 0.55]);
  // art + fireplace on the west wall
  sign(group, "豪華裝修", 1.15, [-2.36, 1.55, 2.2], PI / 2, "#2e4a3a", "#f3d48a");
  const fire = new THREE.Group(); fire.position.set(-2.28, 0, 3.6); fire.rotation.y = PI / 2; group.add(fire);
  put(fire, rbox(1.15, 1.15, 0.32, 0.03), marble(), { at: [0, 0.58, 0] });
  put(fire, rbox(0.72, 0.62, 0.1, 0.02), paint("#2e2c34"), { at: [0, 0.42, 0.14] });
  put(fire, sph(0.2, 10, 8), mat("glowWarm", "glow"), { at: [0, 0.34, 0.18], scale: [1.4, 0.8, 0.5], shadow: false });
  put(fire, rbox(1.3, 0.07, 0.42, 0.02), marble(), { at: [0, 1.19, 0] });
  obstacles.push([-2.28, 3.6, 0.5, 1.3]);
  plant(1.25, 4.45, 0.75);

  /* type dressing, toggled by setListing */
  const villaDecor = new THREE.Group(); group.add(villaDecor);       // 別墅： piano + wine cabinet
  const piano = new THREE.Group(); piano.position.set(0.95, 0, 1.95); piano.rotation.y = -0.5; villaDecor.add(piano);
  put(piano, rbox(1.35, 0.22, 0.95, 0.06), paint("#23262e"), { at: [0, 0.68, 0] });
  put(piano, rbox(1.1, 0.05, 0.3, 0.01), mat("porcelain"), { at: [0, 0.72, 0.55] });
  for (const [lx, lz] of [[-0.55, -0.35], [0.55, -0.35], [0, 0.42]] as const)
    put(piano, cyl(0.035, 0.045, 0.58, 8), paint("#23262e"), { at: [lx, 0.29, lz] });
  const wine = new THREE.Group(); wine.position.set(-2.15, 0, -1.6); wine.rotation.y = PI / 2; villaDecor.add(wine);
  put(wine, rbox(1.5, 1.9, 0.4, 0.03), paint("#4a3220"), { at: [0, 0.95, 0] });
  for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++)
    put(wine, cyl(0.045, 0.045, 0.3, 8), paint(i % 2 ? "#5e1f2a" : "#2e4a3a"), { at: [-0.55 + i * 0.27, 0.42 + r * 0.42, 0.22] });

  const aptDecor = new THREE.Group(); group.add(aptDecor);           // 公寓單位： balcony city view
  sign(aptDecor, "陽台城市景", 1.5, [1.48, 1.5, 3.1], -PI / 2, "#a9cbd9", "#2c4a6e");
  for (let i = 0; i < 5; i++)
    put(aptDecor, rbox(0.16, 0.5 + (i % 3) * 0.28, 0.05, 0.01), paint("#5b7fa6"), { at: [1.44, 0.55 + (i % 3) * 0.14, 2.55 + i * 0.28] });

  const flatDecor = new THREE.Group(); group.add(flatDecor);         // 平層： garden terrace
  for (const [px, pz] of [[1.15, 1.6], [-2.1, 1.35]] as const) {
    put(flatDecor, rbox(0.7, 0.4, 0.5, 0.04), marble(), { at: [px, 0.2, pz] });
    put(flatDecor, sph(0.34, 12, 9), mat("leaf"), { at: [px, 0.72, pz] });
    put(flatDecor, sph(0.12, 8, 6), paint("#d27f86"), { at: [px + 0.2, 0.88, pz + 0.1] });
    put(flatDecor, sph(0.1, 8, 6), paint("#f3d48a"), { at: [px - 0.18, 0.85, pz - 0.08] });
  }
  sign(flatDecor, "花園露台", 1.15, [1.48, 1.55, 2.2], -PI / 2, "#e5ede0", "#41603b");

  /* ---- kitchen: marble counters, gold tap, island with stools ---- */
  chandelier(group, -0.45, -2.3, 0.9);
  const counter = new THREE.Group(); counter.position.set(-0.45, 0, -4.45); group.add(counter);
  put(counter, rbox(3.9, 0.8, 0.7, 0.03), paint("#2e4a3a"), { at: [0, 0.4, 0] });
  put(counter, rbox(4.0, 0.07, 0.78, 0.02), marble(), { at: [0, 0.84, 0] });
  for (let i = 0; i < 4; i++) put(counter, cyl(0.12, 0.12, 0.02, 14), mat("charcoal"), { at: [-1.35 + (i % 2) * 0.34, 0.89, -0.16 + Math.floor(i / 2) * 0.34] });
  put(counter, rbox(0.7, 0.05, 0.45, 0.02), mat("steel", "metal"), { at: [0.85, 0.88, 0] });
  put(counter, torus(0.1, 0.018, 6, 14, PI), gold(), { at: [0.85, 0.98, -0.2] });
  for (let i = 0; i < 5; i++) put(counter, sph(0.03, 8, 6), gold(), { at: [-1.6 + i * 0.8, 0.55, 0.37] });
  put(counter, rbox(3.9, 0.75, 0.4, 0.03), paint("#2e4a3a"), { at: [0, 1.85, -0.18] }); // wall cabinets
  obstacles.push([-0.45, -4.45, 4.05, 0.9]);
  put(group, rbox(0.95, 1.95, 0.8, 0.04), mat("steel", "satin"), { at: [-2.0, 0.98, -3.55] }); // fridge
  put(group, rbox(0.04, 0.55, 0.05, 0.01), gold(), { at: [-1.5, 1.2, -3.25] });
  obstacles.push([-2.0, -3.55, 1.05, 0.9]);
  const island = new THREE.Group(); island.position.set(-0.45, 0, -2.55); group.add(island);
  put(island, rbox(2.3, 0.09, 1.0, 0.02), marble(), { at: [0, 0.88, 0] });
  put(island, rbox(2.05, 0.84, 0.8, 0.03), paint("#2e4a3a"), { at: [0, 0.42, 0] });
  put(island, cyl(0.16, 0.2, 0.1, 14), gold(), { at: [0.55, 0.98, 0] });
  for (let i = 0; i < 4; i++) put(island, sph(0.075, 8, 6), paint(["#c8694a", "#f3d48a", "#d27f86", "#9db59a"][i] ?? "#c8694a"), { at: [0.42 + (i % 2) * 0.24, 1.06, -0.12 + Math.floor(i / 2) * 0.24] });
  for (const dx of [-0.7, 0, 0.7]) {
    put(island, cyl(0.19, 0.19, 0.07, 14), velvet("#8a2432"), { at: [dx, 0.62, 0.85] });
    put(island, cyl(0.03, 0.06, 0.6, 8), gold(), { at: [dx, 0.3, 0.85] });
  }
  obstacles.push([-0.45, -2.55, 2.45, 1.95]);

  /* ---- dressing room (middle north): rails, mirror, drawers ---- */
  sign(group, "餐廳", 0.8, [3.8, 1.72, -4.72]);
  for (const [rx, rz, ry] of [[3.8, -0.02, 0]] as const) {
    const rail = new THREE.Group(); rail.position.set(rx, 0, rz); rail.rotation.y = ry; group.add(rail);
    put(rail, rbox(2.2, 2.0, 0.5, 0.03), paint("#5a4632"), { at: [0, 1.0, 0] });
    put(rail, cyl(0.02, 0.02, 2.0, 8), gold(), { at: [0, 1.72, 0.3], rot: [0, 0, PI / 2] });
    const cols = ["#d27f86", "#a9cbd9", "#f3d48a", "#9db59a", "#b9a8d0", "#eab6b4"];
    cols.forEach((c, i) => put(rail, rbox(0.26, 0.95, 0.09, 0.03), paint(c), { at: [-0.85 + i * 0.34, 1.15, 0.3] }));
  }
  obstacles.push([3.8, -0.02, 2.2, 0.75]);
  // shoe shelves in the south corners, clear of both doors
  for (const sx of [3.0, 4.6]) {
    put(group, rbox(0.8, 1.1, 0.45, 0.03), paint("#5a4632"), { at: [sx, 0.55, 2.05] });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++)
      put(group, rbox(0.2, 0.09, 0.28, 0.02), paint(["#8a2432", "#2e2c34", "#d6a757"][(r + i) % 3] ?? "#8a2432"), { at: [sx - 0.24 + i * 0.24, 0.28 + r * 0.34, 1.8] });
    obstacles.push([sx, 2.05, 0.95, 0.6]);
  }
  put(group, rbox(1.1, 0.75, 0.6, 0.03), marble(), { at: [3.8, 0.38, 1.35] }); // island drawers
  put(group, rbox(0.7, 1.5, 0.05, 0.02), gold(), { at: [3.8, 0.95, 2.12] });   // full mirror
  put(group, rbox(0.6, 1.4, 0.03, 0.01), paint("#cfe6ec"), { at: [3.8, 0.95, 2.08] });
  obstacles.push([3.8, 1.35, 1.1, 0.75], [3.8, 2.12, 0.85, 0.3]);

  /* ---- dining room: marble table, velvet chairs, chandelier ---- */
  chandelier(group, 3.8, -2.65, 0.95);
  const dining = new THREE.Group(); dining.position.set(3.8, 0, -2.65); group.add(dining);
  put(dining, rbox(2.0, 0.08, 1.1, 0.02), marble(), { at: [0, 0.74, 0] });
  for (const [lx, lz] of [[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]] as const)
    put(dining, cyl(0.035, 0.035, 0.74, 8), gold(), { at: [lx, 0.37, lz] });
  put(dining, cyl(0.07, 0.1, 0.2, 12), gold(), { at: [0, 0.88, 0] });
  put(dining, sph(0.16, 10, 8), paint("#d27f86"), { at: [0, 1.1, 0] });
  for (const dx of [-0.65, 0, 0.65]) for (const sd of [-1, 1]) {
    put(dining, cyl(0.17, 0.17, 0.03, 14), mat("porcelain", "gloss"), { at: [dx, 0.8, sd * 0.34] });
    const ch = new THREE.Group(); ch.position.set(dx, 0, sd * 0.85); ch.rotation.y = sd < 0 ? 0 : PI; dining.add(ch);
    put(ch, rbox(0.48, 0.09, 0.46, 0.04), velvet("#1f5c4d"), { at: [0, 0.45, 0] });
    put(ch, rbox(0.48, 0.6, 0.08, 0.04), velvet("#1f5c4d"), { at: [0, 0.78, -0.22] });
    for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]] as const)
      put(ch, cyl(0.022, 0.022, 0.45, 8), gold(), { at: [lx, 0.23, lz] });
  }
  obstacles.push([3.8, -2.65, 2.15, 1.7]);

  /* ---- bathroom: freestanding tub, marble vanity, shower ---- */
  const tub = new THREE.Group(); tub.position.set(3.55, 0, 4.32); group.add(tub);
  put(tub, rbox(1.85, 0.58, 0.88, 0.14), mat("porcelain", "gloss"), { at: [0, 0.32, 0] });
  put(tub, rbox(1.65, 0.1, 0.68, 0.1), mat("water", "gloss"), { at: [0, 0.56, 0], shadow: false });
  put(tub, torus(0.1, 0.018, 6, 14, PI), gold(), { at: [-0.88, 0.72, 0], rot: [0, PI / 2, 0] });
  for (const sd of [-1, 1]) put(tub, cyl(0.035, 0.05, 0.14, 8), gold(), { at: [sd * 0.7, 0.07, 0.28] });
  obstacles.push([3.55, 4.32, 2.0, 0.95]);
  const vanity = new THREE.Group(); vanity.position.set(3.35, 0, 2.8); group.add(vanity);
  put(vanity, rbox(1.7, 0.78, 0.6, 0.03), paint("#2e4a3a"), { at: [0, 0.39, 0] });
  put(vanity, rbox(1.8, 0.06, 0.68, 0.02), marble(), { at: [0, 0.81, 0] });
  const sink2 = new THREE.Group(); vanity.add(sink2);
  for (const [dx, parent] of [[-0.42, vanity], [0.42, sink2]] as const) {
    put(parent, cyl(0.24, 0.18, 0.15, 16), mat("porcelain", "gloss"), { at: [dx, 0.9, 0] });
    put(parent, torus(0.08, 0.015, 6, 14, PI), gold(), { at: [dx, 1.0, -0.22] });
    put(parent, cyl(0.3, 0.3, 0.04, 20), gold(), { at: [dx, 1.5, -0.32], rot: [PI / 2, 0, 0] });
    put(parent, cyl(0.26, 0.26, 0.02, 20), paint("#cfe6ec"), { at: [dx, 1.5, -0.29], rot: [PI / 2, 0, 0] });
  }
  obstacles.push([3.35, 2.8, 1.9, 0.7]);
  put(group, cyl(0.22, 0.17, 0.44, 14), mat("porcelain", "gloss"), { at: [4.75, 0.22, 3.0] });
  put(group, rbox(0.48, 0.58, 0.18, 0.03), mat("porcelain", "gloss"), { at: [4.75, 0.58, 2.72] });
  obstacles.push([4.75, 3.0, 0.6, 0.8]);
  // glass shower, east side
  put(group, rbox(0.04, 1.9, 1.1, 0.01), mat("glass", "glass"), { at: [4.55, 0.95, 4.15], shadow: false });
  put(group, cyl(0.16, 0.16, 0.04, 16), gold(), { at: [4.95, 1.95, 4.15] });
  put(group, cyl(0.02, 0.02, 0.5, 6), gold(), { at: [5.05, 1.7, 4.15] });
  obstacles.push([4.85, 4.15, 0.75, 1.25]);

  /* ---- the four rooms: bedroom / study / dressing / gym sets ---- */
  const cellSets: Record<RoomKind, THREE.Group>[] = [];
  const cellSigns: Record<RoomKind, THREE.Group>[] = [];
  const bedCols = ["#8a2432", "#1f5c4d", "#2c4a6e", "#6b4a7a"];
  CELL_Z.forEach((zc, ci) => {
    chandelier(group, 8.15, zc, 0.72);
    put(group, rbox(2.6, 0.03, 1.7, 0.03), paint(bedCols[ci] ?? "#8a2432"), { at: [7.9, 0.04, zc], shadow: false });
    const sets = {} as Record<RoomKind, THREE.Group>;
    const signs = {} as Record<RoomKind, THREE.Group>;

    /* bedroom: velvet bed, wardrobe, bedside lamps */
    const bedG = new THREE.Group(); group.add(bedG); sets.bedroom = bedG;
    const bed = new THREE.Group(); bed.position.set(9.25, 0, zc); bed.rotation.y = -PI / 2; bedG.add(bed);
    put(bed, rbox(1.75, 0.34, 2.25, 0.05), paint("#4a3220"), { at: [0, 0.2, 0] });
    put(bed, rbox(1.65, 0.26, 2.1, 0.08), mat("porcelain", "fabric"), { at: [0, 0.48, 0.02] });
    put(bed, rbox(1.68, 0.15, 1.35, 0.07), velvet(bedCols[ci] ?? "#8a2432"), { at: [0, 0.57, 0.4] });
    put(bed, rbox(1.75, 1.05, 0.14, 0.06), velvet(bedCols[ci] ?? "#8a2432"), { at: [0, 0.72, -1.1] });
    put(bed, rbox(1.5, 0.08, 0.1, 0.03), gold(), { at: [0, 1.28, -1.1] });
    for (const sd of [-1, 1]) put(bed, rbox(0.6, 0.17, 0.4, 0.08), mat("porcelain", "fabric"), { at: [sd * 0.42, 0.66, -0.8] });
    for (const sd of [-1, 1]) {
      put(bedG, rbox(0.45, 0.48, 0.42, 0.03), marble(), { at: [9.95, 0.24, zc + sd * 1.05] });
      put(bedG, cyl(0.03, 0.05, 0.3, 8), gold(), { at: [9.95, 0.63, zc + sd * 1.05] });
      put(bedG, sph(0.12, 10, 8), mat("glowWarm", "glow"), { at: [9.95, 0.85, zc + sd * 1.05], shadow: false });
    }
    const ward = new THREE.Group(); ward.position.set(7.15, 0, zc - 1.02); bedG.add(ward);
    put(ward, rbox(1.9, 2.05, 0.55, 0.03), paint("#5a4632"), { at: [0, 1.03, 0] });
    for (const dx of [-0.47, 0.47]) {
      put(ward, rbox(0.82, 1.8, 0.04, 0.02), paint("#6b543c"), { at: [dx, 1.03, 0.29] });
      put(ward, sph(0.035, 8, 6), gold(), { at: [dx * 0.25, 1.05, 0.33] });
    }

    /* study: desk, chair, bookshelf, lamp */
    const studyG = new THREE.Group(); group.add(studyG); sets.study = studyG;
    const deskG = new THREE.Group(); deskG.position.set(9.55, 0, zc); deskG.rotation.y = -PI / 2; studyG.add(deskG);
    put(deskG, rbox(1.9, 0.08, 0.85, 0.02), marble(), { at: [0, 0.74, 0] });
    for (const [lx, lz] of [[-0.85, -0.32], [0.85, -0.32], [-0.85, 0.32], [0.85, 0.32]] as const)
      put(deskG, cyl(0.03, 0.03, 0.74, 8), gold(), { at: [lx, 0.37, lz] });
    put(deskG, rbox(0.62, 0.42, 0.04, 0.01), mat("screenOff", "gloss"), { at: [-0.35, 1.05, -0.18] });
    put(deskG, rbox(0.55, 0.34, 0.02, 0.01), mat("glowCool", "glow"), { at: [-0.35, 1.05, -0.15], shadow: false });
    put(deskG, rbox(0.4, 0.06, 0.3, 0.01), paint("#8a2432"), { at: [0.45, 0.81, 0.05], rot: [0, 0.2, 0] });
    put(deskG, cyl(0.025, 0.04, 0.42, 8), gold(), { at: [0.8, 0.99, -0.2], rot: [0, 0, 0.3] });
    put(deskG, sph(0.09, 10, 8), mat("glowWarm", "glow"), { at: [0.68, 1.2, -0.2], shadow: false });
    const chairG = new THREE.Group(); chairG.position.set(8.75, 0, zc); chairG.rotation.y = PI / 2; studyG.add(chairG);
    put(chairG, rbox(0.52, 0.09, 0.5, 0.04), velvet("#2c4a6e"), { at: [0, 0.46, 0] });
    put(chairG, rbox(0.52, 0.62, 0.08, 0.04), velvet("#2c4a6e"), { at: [0, 0.82, -0.24] });
    put(chairG, cyl(0.035, 0.05, 0.44, 8), gold(), { at: [0, 0.22, 0] });
    const shelf = new THREE.Group(); shelf.position.set(7.15, 0, zc - 1.02); studyG.add(shelf);
    put(shelf, rbox(1.9, 2.0, 0.42, 0.03), paint("#4a3220"), { at: [0, 1.0, 0] });
    const bookCols = ["#8a2432", "#1f5c4d", "#2c4a6e", "#d6a757", "#6b4a7a", "#c8694a"];
    for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++)
      put(shelf, rbox(0.16, 0.34, 0.26, 0.01), paint(bookCols[(r * 7 + i) % bookCols.length] ?? "#8a2432"),
        { at: [-0.78 + i * 0.26, 0.42 + r * 0.46, 0.16] });

    /* dressing: rails both sides, mirror, drawers */
    const dressG = new THREE.Group(); group.add(dressG); sets.dressing = dressG;
    for (const [rx, rz, ry] of [[9.9, zc, -PI / 2], [7.15, zc - 1.02, 0]] as const) {
      const rail = new THREE.Group(); rail.position.set(rx, 0, rz); rail.rotation.y = ry; dressG.add(rail);
      put(rail, rbox(1.9, 2.05, 0.5, 0.03), paint("#5a4632"), { at: [0, 1.03, 0] });
      put(rail, cyl(0.02, 0.02, 1.7, 8), gold(), { at: [0, 1.75, 0.3], rot: [0, 0, PI / 2] });
      const cols = ["#d27f86", "#a9cbd9", "#f3d48a", "#9db59a", "#b9a8d0"];
      cols.forEach((c, i) => put(rail, rbox(0.27, 1.0, 0.09, 0.03), paint(c), { at: [-0.68 + i * 0.34, 1.18, 0.3] }));
    }
    put(dressG, rbox(1.0, 0.72, 0.55, 0.03), marble(), { at: [8.6, 0.36, zc + 0.85] });
    put(dressG, rbox(0.65, 1.45, 0.05, 0.02), gold(), { at: [6.35, 0.9, zc + 0.95], rot: [0, PI / 2, 0] });
    put(dressG, rbox(0.55, 1.35, 0.03, 0.01), paint("#cfe6ec"), { at: [6.39, 0.9, zc + 0.95], rot: [0, PI / 2, 0] });

    /* gym: treadmill, dumbbell rack, yoga mat */
    const gymG = new THREE.Group(); group.add(gymG); sets.gym = gymG;
    const tread = new THREE.Group(); tread.position.set(9.45, 0, zc - 0.45); tread.rotation.y = -PI / 2; gymG.add(tread);
    put(tread, rbox(0.75, 0.16, 1.7, 0.04), paint("#2e2c34"), { at: [0, 0.14, 0] });
    put(tread, rbox(0.6, 0.04, 1.45, 0.02), paint("#4a4650"), { at: [0, 0.24, 0.05] });
    for (const sd of [-1, 1]) put(tread, cyl(0.03, 0.03, 0.95, 8), mat("steel", "metal"), { at: [sd * 0.34, 0.7, -0.78], rot: [0.25, 0, 0] });
    put(tread, rbox(0.7, 0.42, 0.06, 0.02), mat("screenOff", "gloss"), { at: [0, 1.25, -0.88], rot: [-0.2, 0, 0] });
    const rack = new THREE.Group(); rack.position.set(7.15, 0, zc - 1.02); gymG.add(rack);
    put(rack, rbox(1.9, 0.75, 0.5, 0.03), paint("#2e2c34"), { at: [0, 0.38, 0] });
    for (let i = 0; i < 5; i++) {
      put(rack, cyl(0.025, 0.025, 0.3, 8), mat("steel", "metal"), { at: [-0.72 + i * 0.36, 0.85, 0], rot: [PI / 2, 0, 0] });
      for (const sd of [-1, 1]) put(rack, cyl(0.11 - i * 0.012, 0.11 - i * 0.012, 0.07, 12), paint("#4a4650"), { at: [-0.72 + i * 0.36, 0.85, sd * 0.17], rot: [PI / 2, 0, 0] });
    }
    put(gymG, rbox(1.7, 0.03, 0.65, 0.02), paint("#9db59a"), { at: [8.3, 0.06, zc + 0.8], shadow: false });
    put(gymG, sph(0.3, 14, 10), paint("#d27f86"), { at: [9.7, 0.32, zc + 0.85] });

    /* one sign per kind beside the door, only the current kind shows */
    (Object.keys(ROOM_LABEL) as RoomKind[]).forEach((kind) => {
      const label = kind === "bedroom" ? `睡房${ci + 1}` : ROOM_LABEL[kind];
      signs[kind] = sign(group, label, 0.85, [6.19, 1.7, zc + 0.85], PI / 2,
        kind === "bedroom" ? "#fdf3e6" : "#e5ede0", kind === "bedroom" ? "#8a2432" : "#41603b");
    });
    cellSets.push(sets);
    cellSigns.push(signs);
    /* static collision covering every variant's furniture zones */
    obstacles.push([9.35, zc, 2.35, 2.1], [7.15, zc - 1.02, 2.05, 0.75]);
  });


  /* ---- two-storey villa: stairs up the corridor, upper floor over the
     north rooms with 主臥 + 睡房, railing overlooking the ground floor.
     Only shown for 別墅 listings; floorAt lifts people up the stairs. ---- */
  const upper = new THREE.Group(); group.add(upper);
  const UP_Y = 2.35;
  // staircase: 12 marble steps with gold nosing, corridor x5.05..6.05
  for (let i = 0; i < 12; i++) {
    const top = ((i + 1) / 12) * UP_Y;
    put(upper, rbox(0.92, top, 0.42, 0.02), marble(), { at: [5.55, top / 2, 0.2 - i * 0.4] });
    put(upper, rbox(0.92, 0.03, 0.05, 0.01), gold(), { at: [5.55, top - 0.015, 0.39 - i * 0.4] });
  }
  // stair railing (west side) with posts following the slope
  for (let i = 0; i <= 6; i++) {
    const z = 0.4 - i * 0.8;
    const y = Math.max(0, (0.4 - z) / 4.8) * UP_Y;
    put(upper, cyl(0.025, 0.025, 0.62, 8), gold(), { at: [5.12, y + 0.31, z] });
  }
  put(upper, cyl(0.03, 0.03, 5.35, 10), mat("walnut", "satin"),
    { at: [5.12, UP_Y / 2 + 0.66, -2.0], rot: [Math.atan2(UP_Y, 4.8), 0, 0] });
  sign(upper, "樓梯上二樓", 1.15, [5.55, 1.75, 0.85], 0, "#2e4a3a", "#f3d48a");
  // landing + slab over the north rooms (stairwell opening at the west strip)
  put(upper, rbox(1.95, 0.14, 0.55, 0.02), marble(), { at: [6.02, UP_Y - 0.07, -4.65] });
  put(upper, rbox(4.35, 0.14, 4.9, 0.02), marble(), { at: [8.22, UP_Y - 0.07, -2.45] });
  put(upper, rbox(0.95, 0.14, 3.9, 0.02), marble(), { at: [6.52, UP_Y - 0.07, -1.95] });
  put(upper, rbox(4.35, 0.05, 0.12, 0.01), gold(), { at: [8.22, UP_Y - 0.16, -0.02] }); // slab edge trim
  // upper partitions (from the slab up), door gaps into both rooms
  const upperWall = (x: number, z: number, len: number, ry: number) => {
    const g = new THREE.Group(); g.position.set(x, UP_Y, z); g.rotation.y = ry; upper.add(g);
    put(g, rbox(len, 1.6, 0.14, 0.03), paint("#f7f0e2"), { at: [0, 0.8, 0] });
    put(g, rbox(len, 0.05, 0.2, 0.02), gold(), { at: [0, 1.62, 0] });
  };
  upperWall(7.0, -4.4, 1.0, PI / 2);
  upperWall(7.0, -2.4, 1.4, PI / 2);
  upperWall(7.0, -0.45, 0.9, PI / 2);
  upperWall(8.7, -2.45, 3.4, 0);
  // railing along the slab south edge and the stairwell
  for (let i = 0; i <= 10; i++)
    put(upper, cyl(0.022, 0.022, 0.58, 8), gold(), { at: [6.15 + i * 0.42, UP_Y + 0.29, -0.06] });
  put(upper, cyl(0.03, 0.03, 4.3, 10), mat("walnut", "satin"), { at: [8.22, UP_Y + 0.6, -0.06], rot: [0, 0, PI / 2] });
  for (let i = 0; i <= 8; i++)
    put(upper, cyl(0.022, 0.022, 0.58, 8), gold(), { at: [6.12, UP_Y + 0.29, -3.85 + i * 0.47] });
  put(upper, cyl(0.03, 0.03, 3.85, 10), mat("walnut", "satin"), { at: [6.12, UP_Y + 0.6, -1.95], rot: [PI / 2, 0, 0] });
  // upper bedrooms: velvet beds, wardrobes, chandeliers, signs
  const upRooms: [number, string, string][] = [
    [-3.675, "二樓主臥", "#8a2432"], [-1.225, "二樓睡房", "#1f5c4d"],
  ];
  for (const [zc, label, col] of upRooms) {
    const bed = new THREE.Group(); bed.position.set(9.25, UP_Y, zc); bed.rotation.y = -PI / 2; upper.add(bed);
    put(bed, rbox(1.75, 0.34, 2.25, 0.05), paint("#4a3220"), { at: [0, 0.2, 0] });
    put(bed, rbox(1.65, 0.26, 2.1, 0.08), mat("porcelain", "fabric"), { at: [0, 0.48, 0.02] });
    put(bed, rbox(1.68, 0.15, 1.35, 0.07), velvet(col), { at: [0, 0.57, 0.4] });
    put(bed, rbox(1.75, 1.05, 0.14, 0.06), velvet(col), { at: [0, 0.72, -1.1] });
    for (const sd of [-1, 1]) put(bed, rbox(0.6, 0.17, 0.4, 0.08), mat("porcelain", "fabric"), { at: [sd * 0.42, 0.66, -0.8] });
    const ward = new THREE.Group(); ward.position.set(7.85, UP_Y, zc - 1.02); upper.add(ward);
    put(ward, rbox(1.6, 1.55, 0.5, 0.03), paint("#5a4632"), { at: [0, 0.78, 0] });
    for (const dx of [-0.4, 0.4]) put(ward, sph(0.035, 8, 6), gold(), { at: [dx * 0.25, 0.8, 0.28] });
    put(upper, rbox(2.4, 0.03, 1.6, 0.03), paint(col), { at: [8.1, UP_Y + 0.02, zc], shadow: false });
    sign(upper, label, 1.05, [7.12, UP_Y + 1.35, zc + 0.85], PI / 2, "#fdf3e6", "#8a2432");
  }
  chandelier(upper, 8.6, -3.675, 0.66);
  upper.children.forEach((c) => { if (c.position.y === 0 && c.type === "Group") c.position.y = UP_Y; });

  const floorAt = (x: number, z: number): number => {
    if (floorsOf(getSelectedListing()) < 2) return 0;
    if (x > 5.0 && x < 6.1 && z < 0.45 && z > -4.95)
      return Math.min(UP_Y, Math.max(0, (0.4 - z) / 4.8) * UP_Y); // on the stairs / landing
    if (x >= 6.05 && x < 10.45 && z > -4.95 && z < 0.05) return UP_Y; // upper floor
    return 0;
  };

  const setListing = (l: Listing): void => {
    const beds = bedroomsOf(l);
    const twoFloor = floorsOf(l) >= 2;
    upper.visible = twoFloor;
    /* Two-storey villa: two bedrooms upstairs, the rest downstairs in the
       south rooms (the north ground rooms sit under the upper floor). */
    const groundBeds = twoFloor ? Math.max(0, beds - 2) : beds;
    cellSets.forEach((sets, i) => {
      const isBed = twoFloor ? i >= 2 && i - 2 < groundBeds : i < beds;
      const flexIdx = twoFloor ? (i < 2 ? i : i - 2 - groundBeds + 2) : i - beds;
      const kind: RoomKind = isBed ? "bedroom" : FLEX[Math.max(0, flexIdx) % FLEX.length] ?? "study";
      (Object.keys(sets) as RoomKind[]).forEach((k) => { sets[k].visible = k === kind; });
      const signs = cellSigns[i];
      if (signs) (Object.keys(signs) as RoomKind[]).forEach((k) => { signs[k].visible = k === kind; });
    });
    villaDecor.visible = l.type === "別墅";
    aptDecor.visible = l.type === "公寓單位";
    flatDecor.visible = l.type === "平層";
    sink2.visible = bathsOf(l) >= 2;
    listingSigns.forEach((s, id) => { s.visible = id === l.id; });
  };
  setListing(getSelectedListing());

  const agent: Anchor = {
    name: "agent", at: [-6.9, 0, -0.15], facing: 0, pose: "stand", approach: [-6.9, -0.85],
  };
  return {
    group, size: [21.2, 10.6], obstacles, spots: {},
    people: [{ kind: "cashier", at: agent, does: "talk" }],
    setListing, floorAt,
  };
}
