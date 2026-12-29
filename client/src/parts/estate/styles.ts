/* Decoration styles for the estate show home: every listing is dressed
   differently — wall colour, floor, sofa, cabinets, bedding, curtains,
   lamps, art, plants and the view out of the window all change with the
   listing being viewed. The show home is built once in the 輕奢 colours
   (the source hexes below); setListing remaps each themed mesh to the
   style's colour for that role. */
import * as THREE from "three";

export type LampKind = "crystal" | "rattan" | "globe" | "linear" | "candle";
export type ArtKind = "sea" | "landscape" | "floral" | "geometric" | "abstract";
export type ViewKind = "sea" | "city" | "garden" | "mountain" | "lake";
export type PlantKind = "leaf" | "pampas" | "fiddle";

export interface StyleDef {
  lamp: LampKind;
  art: ArtKind;
  view: ViewKind;
  plant: PlantKind;
  floor: "marble" | "wood";
  /** Trim metal (lamp frames, handles, rails): brass, black, bronze… */
  metal: string;
  /** Source hex (as built) -> this style's colour for that role. */
  remap: Record<string, string>;
}

/* The roles, by the hex the show home is built with:
   wall #f7f0e2, skirting/panelling #e8dcc4, floor slab #f6f1e7,
   marble tops #f4efe6, sofa/dining chairs #1f5c4d, sofa shadow #17473b,
   rug border #7a2e3a, rug centre/accent #8a2432, cushion A #d6a757,
   cushion B #96384a, kitchen/vanity cabinets #2e4a3a, wood #5a4632,
   dark wood #4a3220, mid wood #6b543c, bedding 1-4 #93344a/#256b57/
   #33527a/#74548a, flowers #d27f86/#eab6b4, curtains #cbb7d9,
   throw/towels/runner #c9a0b4, backsplash #dfe9e2, study chair #2c4a6e,
   lamp shade #f3e6cf. */
const KEYS = [
  "#f7f0e2", "#e8dcc4", "#f6f1e7", "#f4efe6", "#1f5c4d", "#17473b",
  "#7a2e3a", "#8a2432", "#d6a757", "#96384a", "#2e4a3a", "#5a4632",
  "#4a3220", "#6b543c", "#93344a", "#256b57", "#33527a", "#74548a",
  "#d27f86", "#eab6b4", "#cbb7d9", "#c9a0b4", "#dfe9e2", "#2c4a6e",
  "#f3e6cf",
] as const;

type Palette = Partial<Record<(typeof KEYS)[number], string>>;

function style(
  base: Omit<StyleDef, "remap">,
  palette: Palette,
): StyleDef {
  const remap: Record<string, string> = {};
  for (const k of KEYS) remap[k] = palette[k] ?? k;
  return { ...base, remap };
}

export const STYLES: Record<string, StyleDef> = {
  /* 海邊小屋 — 海濱度假風： aqua sofa, pale wood floor, rattan lamps, sea view */
  "glenelg-cottage": style(
    { lamp: "rattan", art: "sea", view: "sea", plant: "pampas", floor: "wood", metal: "#c9a227" },
    {
      "#f7f0e2": "#fbf6ea", "#e8dcc4": "#e8dcc0", "#f6f1e7": "#e8d5b5", "#f4efe6": "#f6efe0",
      "#1f5c4d": "#7fb3b0", "#17473b": "#5f9895", "#7a2e3a": "#dcc9a3", "#8a2432": "#f2e8d0",
      "#d6a757": "#f2c14e", "#96384a": "#e88ca0", "#2e4a3a": "#a8c3b8", "#5a4632": "#c9a06a",
      "#4a3220": "#a97f4e", "#6b543c": "#b98f5a", "#93344a": "#7fb3b0", "#256b57": "#e8c39a",
      "#33527a": "#e88ca0", "#74548a": "#a9cbd9", "#d27f86": "#e88ca0", "#eab6b4": "#f6cdd6",
      "#cbb7d9": "#f6ead6", "#c9a0b4": "#a9cbd9", "#dfe9e2": "#d8ecec", "#2c4a6e": "#7fb3b0",
      "#f3e6cf": "#f8efdb",
    },
  ),
  /* 諾伍德排屋 — 法式浪漫風： blue-grey velvet, candle ring, floral art */
  "norwood-terrace": style(
    { lamp: "candle", art: "floral", view: "garden", plant: "fiddle", floor: "wood", metal: "#c9a227" },
    {
      "#f7f0e2": "#f6efe4", "#e8dcc4": "#e2d4bc", "#f6f1e7": "#d9b98c", "#f4efe6": "#f4ead8",
      "#1f5c4d": "#8fa3b8", "#17473b": "#7488a0", "#7a2e3a": "#c9b294", "#8a2432": "#efe4d2",
      "#d6a757": "#d6a757", "#96384a": "#b76e79", "#2e4a3a": "#7d8fa3", "#5a4632": "#8a6a4a",
      "#4a3220": "#6e5238", "#6b543c": "#7d6042", "#93344a": "#8fa3b8", "#256b57": "#c9a0a8",
      "#33527a": "#9db59a", "#74548a": "#b9a8d0", "#d27f86": "#c98a9a", "#eab6b4": "#ecd0d6",
      "#cbb7d9": "#e8dcc8", "#c9a0b4": "#b76e79", "#dfe9e2": "#e6e2d4", "#2c4a6e": "#8fa3b8",
      "#f3e6cf": "#f6ecd8",
    },
  ),
  /* 湖畔家庭屋 — 輕奢風： the emerald velvet, marble and gold it was built in */
  "mawson-lakes-house": style(
    { lamp: "crystal", art: "abstract", view: "lake", plant: "leaf", floor: "marble", metal: "#d6a757" },
    {},
  ),
  /* 山區木屋 — 溫暖原木風： tan leather, warm wood, fireplace country */
  "stirling-hills": style(
    { lamp: "rattan", art: "landscape", view: "mountain", plant: "leaf", floor: "wood", metal: "#6b4a2f" },
    {
      "#f7f0e2": "#f3e9d7", "#e8dcc4": "#dcc7a6", "#f6f1e7": "#b98a5a", "#f4efe6": "#e8dcc4",
      "#1f5c4d": "#b07a4e", "#17473b": "#96653f", "#7a2e3a": "#a9744f", "#8a2432": "#e6d3b3",
      "#d6a757": "#7a8b5a", "#96384a": "#c8694a", "#2e4a3a": "#8a6a4a", "#5a4632": "#7a5a3a",
      "#4a3220": "#5f452c", "#6b543c": "#6e5238", "#93344a": "#b06a4a", "#256b57": "#7a8b5a",
      "#33527a": "#d9c3a3", "#74548a": "#8a6a4a", "#d27f86": "#c8694a", "#eab6b4": "#e8b48f",
      "#cbb7d9": "#e0cda8", "#c9a0b4": "#7a8b5a", "#dfe9e2": "#e2d8c2", "#2c4a6e": "#a9744f",
      "#f3e6cf": "#f0e2c4",
    },
  ),
  /* 市中心公寓 — 現代簡約風： grey, black metal, linear light, city view */
  "cbd-apartment": style(
    { lamp: "linear", art: "geometric", view: "city", plant: "fiddle", floor: "marble", metal: "#2e2c34" },
    {
      "#f7f0e2": "#f4f4f2", "#e8dcc4": "#dcdcd8", "#f6f1e7": "#e8e8e6", "#f4efe6": "#ececea",
      "#1f5c4d": "#9aa0a6", "#17473b": "#7d838a", "#7a2e3a": "#b9bdc2", "#8a2432": "#e6e6e2",
      "#d6a757": "#2e2c34", "#96384a": "#c8694a", "#2e4a3a": "#3a3f44", "#5a4632": "#7a7268",
      "#4a3220": "#5c564e", "#6b543c": "#6b655c", "#93344a": "#9aa0a6", "#256b57": "#4a4f55",
      "#33527a": "#a9cbd9", "#74548a": "#c8694a", "#d27f86": "#c8694a", "#eab6b4": "#e8c9b8",
      "#cbb7d9": "#d8d8d4", "#c9a0b4": "#4a4f55", "#dfe9e2": "#dfe3e6", "#2c4a6e": "#4a4f55",
      "#f3e6cf": "#f2f2ee",
    },
  ),
  /* 亨利海濱別墅 — 海景輕奢風： navy velvet, champagne gold, crystal, sea view */
  "henley-villa": style(
    { lamp: "crystal", art: "sea", view: "sea", plant: "pampas", floor: "marble", metal: "#d6a757" },
    {
      "#f7f0e2": "#f7f3ea", "#e8dcc4": "#e6dbc4", "#f6f1e7": "#f2ede2", "#f4efe6": "#f6f1e6",
      "#1f5c4d": "#2c4a6e", "#17473b": "#223c5a", "#7a2e3a": "#b9c9d6", "#8a2432": "#e8eef4",
      "#d6a757": "#d6a757", "#96384a": "#7fb3b0", "#2e4a3a": "#2c4a6e", "#5a4632": "#5a4632",
      "#4a3220": "#463626", "#6b543c": "#52402e", "#93344a": "#2c4a6e", "#256b57": "#7fb3b0",
      "#33527a": "#d9c39a", "#74548a": "#c98a9a", "#d27f86": "#7fb3b0", "#eab6b4": "#cfe4e2",
      "#cbb7d9": "#eef2f4", "#c9a0b4": "#d6a757", "#dfe9e2": "#dbe7ee", "#2c4a6e": "#2c4a6e",
      "#f3e6cf": "#f6ecd8",
    },
  ),
  /* 河岸公寓 — 北歐風： pale wood, sage, mustard, paper globe lamps */
  "torrens-apartment": style(
    { lamp: "globe", art: "abstract", view: "lake", plant: "fiddle", floor: "wood", metal: "#3a3a3a" },
    {
      "#f7f0e2": "#faf8f2", "#e8dcc4": "#e8e2d2", "#f6f1e7": "#e6d3ae", "#f4efe6": "#f2ecdd",
      "#1f5c4d": "#b9c4b5", "#17473b": "#9db09a", "#7a2e3a": "#d9cfb8", "#8a2432": "#f7f2e6",
      "#d6a757": "#e0a458", "#96384a": "#c97b63", "#2e4a3a": "#dfe5da", "#5a4632": "#cbb28a",
      "#4a3220": "#a98f66", "#6b543c": "#bba078", "#93344a": "#9db59a", "#256b57": "#e0a458",
      "#33527a": "#c97b63", "#74548a": "#a9cbd9", "#d27f86": "#e0a458", "#eab6b4": "#f2d8ae",
      "#cbb7d9": "#f2ecdd", "#c9a0b4": "#c97b63", "#dfe9e2": "#e4ead9", "#2c4a6e": "#9db09a",
      "#f3e6cf": "#faf3e2",
    },
  ),
  /* 花園平層 — 美式田園風： sage, rose, garden view, floral art */
  "unley-flat": style(
    { lamp: "rattan", art: "floral", view: "garden", plant: "leaf", floor: "wood", metal: "#b98a3a" },
    {
      "#f7f0e2": "#f8f1e2", "#e8dcc4": "#e6d6ba", "#f6f1e7": "#cfa878", "#f4efe6": "#f2e6ce",
      "#1f5c4d": "#8ba888", "#17473b": "#72906e", "#7a2e3a": "#c9a87e", "#8a2432": "#f2e6ce",
      "#d6a757": "#d27f86", "#96384a": "#e8b84b", "#2e4a3a": "#7d9b76", "#5a4632": "#9a7a52",
      "#4a3220": "#7a5f3e", "#6b543c": "#8a6c48", "#93344a": "#c98a9a", "#256b57": "#8ba888",
      "#33527a": "#e8d8b8", "#74548a": "#b9a8d0", "#d27f86": "#d27f86", "#eab6b4": "#f0cdd2",
      "#cbb7d9": "#f6e3d8", "#c9a0b4": "#d27f86", "#dfe9e2": "#e8ecd9", "#2c4a6e": "#8ba888",
      "#f3e6cf": "#f8ecd4",
    },
  ),
  /* 青年公寓 — 日式原木風： beige, light wood, paper globes, calm */
  "mawson-studio": style(
    { lamp: "globe", art: "landscape", view: "garden", plant: "pampas", floor: "wood", metal: "#8a6a4a" },
    {
      "#f7f0e2": "#f6f1e6", "#e8dcc4": "#e2d6bc", "#f6f1e7": "#dec49c", "#f4efe6": "#efe6d2",
      "#1f5c4d": "#cbb99e", "#17473b": "#b3a184", "#7a2e3a": "#d3bf9c", "#8a2432": "#f2ead8",
      "#d6a757": "#a8b89a", "#96384a": "#c98a6a", "#2e4a3a": "#c9b18c", "#5a4632": "#b08d5f",
      "#4a3220": "#8f7149", "#6b543c": "#a07e54", "#93344a": "#cbb99e", "#256b57": "#a8b89a",
      "#33527a": "#c98a6a", "#74548a": "#e2d6bc", "#d27f86": "#c98a6a", "#eab6b4": "#ecd2bc",
      "#cbb7d9": "#efe6d2", "#c9a0b4": "#a8b89a", "#dfe9e2": "#e9e2cf", "#2c4a6e": "#b3a184",
      "#f3e6cf": "#f8efdb",
    },
  ),
};

export const styleOf = (listingId: string): StyleDef =>
  STYLES[listingId] ?? STYLES["mawson-lakes-house"]!;

/* ---- painted canvas textures: art, window views, wood floor ---- */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}
function tex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function sky(g: CanvasRenderingContext2D, w: number, h: number, top: string, bottom: string): void {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, top); grad.addColorStop(1, bottom);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
}
function sun(g: CanvasRenderingContext2D, x: number, y: number, r: number, color = "#f6d488"): void {
  g.fillStyle = color;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}
function hill(g: CanvasRenderingContext2D, w: number, base: number, peak: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, base);
  g.quadraticCurveTo(w * 0.3, base - peak, w * 0.55, base - peak * 0.4);
  g.quadraticCurveTo(w * 0.8, base - peak * 0.9, w, base - peak * 0.3);
  g.lineTo(w, base + 400); g.lineTo(0, base + 400);
  g.closePath(); g.fill();
}
function tree(g: CanvasRenderingContext2D, x: number, y: number, s: number, leaf = "#5f8a5a"): void {
  g.fillStyle = "#7a5a3a";
  g.fillRect(x - 4 * s, y - 46 * s, 8 * s, 46 * s);
  g.fillStyle = leaf;
  for (const [dx, dy, r] of [[0, -78, 40], [-30, -56, 28], [30, -56, 28]] as const) {
    g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill();
  }
}
function waves(g: CanvasRenderingContext2D, w: number, y0: number, rows: number, color: string): void {
  g.strokeStyle = color; g.lineWidth = 5; g.lineCap = "round";
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * 34;
    for (let x = (r % 2) * 40 - 20; x < w; x += 110) {
      g.beginPath(); g.arc(x + 30, y, 30, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    }
  }
}

const artCache = new Map<ArtKind, THREE.CanvasTexture>();
export function artTexture(kind: ArtKind): THREE.CanvasTexture {
  const hit = artCache.get(kind);
  if (hit) return hit;
  const [c, g] = canvas(512, 384);
  if (kind === "sea") {
    sky(g, 512, 384, "#bfe0ea", "#fdf3d8");
    sun(g, 400, 84, 40);
    g.fillStyle = "#5f9db8"; g.fillRect(0, 216, 512, 168);
    waves(g, 512, 258, 4, "#dff2f6");
    g.fillStyle = "#8a5a3c";
    g.beginPath(); g.moveTo(150, 250); g.lineTo(246, 250); g.lineTo(226, 276); g.lineTo(168, 276); g.closePath(); g.fill();
    g.fillStyle = "#fff8ec";
    g.beginPath(); g.moveTo(198, 246); g.lineTo(198, 150); g.lineTo(252, 246); g.closePath(); g.fill();
    g.fillStyle = "#e8a0a8";
    g.beginPath(); g.moveTo(190, 246); g.lineTo(190, 168); g.lineTo(146, 246); g.closePath(); g.fill();
  } else if (kind === "landscape") {
    sky(g, 512, 384, "#cfe4ee", "#fbf0d4");
    sun(g, 96, 78, 34);
    hill(g, 512, 300, 150, "#9db59a");
    hill(g, 512, 356, 110, "#72906e");
    tree(g, 392, 330, 1.15);
    tree(g, 120, 356, 0.8, "#8ba888");
    g.fillStyle = "#f2e6ce"; g.fillRect(0, 352, 512, 32);
  } else if (kind === "floral") {
    g.fillStyle = "#f8f1e2"; g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#e8dcc4"; g.fillRect(0, 300, 512, 84);
    g.fillStyle = "#8fa3b8";
    g.beginPath();
    g.moveTo(216, 300); g.quadraticCurveTo(200, 220, 232, 196);
    g.lineTo(280, 196); g.quadraticCurveTo(312, 220, 296, 300);
    g.closePath(); g.fill();
    g.strokeStyle = "#72906e"; g.lineWidth = 6; g.lineCap = "round";
    for (const [x, y] of [[196, 118], [256, 84], [318, 118], [226, 148], [290, 148]] as const) {
      g.beginPath(); g.moveTo(256, 200); g.quadraticCurveTo((256 + x) / 2, 160, x, y + 18); g.stroke();
    }
    const blooms: [number, number, number, string][] = [
      [196, 108, 34, "#d27f86"], [256, 72, 40, "#e8a0a8"], [318, 108, 34, "#c98a9a"],
      [226, 140, 26, "#f3d48a"], [290, 140, 26, "#eab6b4"],
    ];
    for (const [x, y, r, col] of blooms) {
      g.fillStyle = col;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.beginPath(); g.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.52, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = "#f6d488";
      g.beginPath(); g.arc(x, y, r * 0.34, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === "geometric") {
    g.fillStyle = "#f4f4f2"; g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#2e2c34"; g.beginPath(); g.arc(150, 140, 92, Math.PI, 0); g.fill();
    g.fillStyle = "#c8694a"; g.beginPath(); g.arc(360, 150, 74, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#a9cbd9"; g.fillRect(84, 236, 150, 96);
    g.fillStyle = "#e0a458";
    g.beginPath(); g.moveTo(300, 332); g.lineTo(392, 216); g.lineTo(452, 332); g.closePath(); g.fill();
    g.strokeStyle = "#2e2c34"; g.lineWidth = 7;
    g.beginPath(); g.moveTo(60, 356); g.lineTo(452, 356); g.stroke();
  } else {
    g.fillStyle = "#f6efe2"; g.fillRect(0, 0, 512, 384);
    const blobs: [number, number, number, string][] = [
      [150, 140, 96, "#9db59a"], [320, 110, 76, "#d6a757"], [392, 238, 104, "#8a2432"],
      [180, 272, 82, "#2c4a6e"], [290, 200, 52, "#eab6b4"],
    ];
    g.globalAlpha = 0.82;
    for (const [x, y, r, col] of blobs) {
      g.fillStyle = col;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "#433b31"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.arc(256, 196, 150, Math.PI * 0.15, Math.PI * 1.25); g.stroke();
  }
  const t = tex(c);
  artCache.set(kind, t);
  return t;
}

const viewCache = new Map<ViewKind, THREE.CanvasTexture>();
export function viewTexture(kind: ViewKind): THREE.CanvasTexture {
  const hit = viewCache.get(kind);
  if (hit) return hit;
  const [c, g] = canvas(512, 384);
  if (kind === "sea") {
    sky(g, 512, 384, "#a9d4e8", "#fdf0d0");
    sun(g, 396, 78, 38);
    g.fillStyle = "#4f96b4"; g.fillRect(0, 200, 512, 184);
    waves(g, 512, 240, 4, "#e6f4f8");
    g.fillStyle = "#f2e3c8"; g.fillRect(0, 348, 512, 36);
  } else if (kind === "city") {
    sky(g, 512, 384, "#b8cfe0", "#f6e8ce");
    sun(g, 84, 70, 30);
    const blocks: [number, number, number, string][] = [
      [18, 150, 74, "#7d8fa3"], [104, 96, 64, "#5b7fa6"], [180, 176, 84, "#93a7ba"],
      [276, 120, 58, "#6b87a3"], [346, 160, 78, "#8499ad"], [436, 108, 62, "#5b7fa6"],
    ];
    for (const [x, top, w, col] of blocks) {
      g.fillStyle = col; g.fillRect(x, top, w, 384 - top);
      g.fillStyle = "#fdf3d0";
      for (let wy = top + 18; wy < 360; wy += 30)
        for (let wx = x + 10; wx < x + w - 12; wx += 22) g.fillRect(wx, wy, 11, 15);
    }
  } else if (kind === "garden") {
    sky(g, 512, 384, "#cfe8f2", "#fdf6da");
    sun(g, 420, 72, 34);
    hill(g, 512, 320, 120, "#a8c39a");
    hill(g, 512, 384, 90, "#7fa873");
    tree(g, 110, 330, 1.25);
    tree(g, 410, 344, 1.0, "#8ba888");
    const cols = ["#d27f86", "#f3d48a", "#e8a0a8", "#fff8ec"];
    for (let i = 0; i < 46; i++) {
      g.fillStyle = cols[i % cols.length]!;
      g.beginPath();
      g.arc(24 + ((i * 97) % 464), 316 + ((i * 53) % 56), 6, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === "mountain") {
    sky(g, 512, 384, "#bcd9ea", "#fbf0d4");
    sun(g, 96, 74, 32);
    const peak = (x: number, top: number, w: number, col: string) => {
      g.fillStyle = col;
      g.beginPath(); g.moveTo(x, 384); g.lineTo(x + w / 2, top); g.lineTo(x + w, 384); g.closePath(); g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.moveTo(x + w / 2 - 34, top + 62); g.lineTo(x + w / 2, top); g.lineTo(x + w / 2 + 34, top + 62);
      g.lineTo(x + w / 2 + 12, top + 48); g.lineTo(x + w / 2 - 8, top + 66);
      g.closePath(); g.fill();
    };
    peak(-40, 120, 320, "#7d94a8");
    peak(190, 76, 360, "#5f7d94");
    hill(g, 512, 392, 70, "#72906e");
    tree(g, 76, 368, 0.9, "#4b6b44");
    tree(g, 448, 372, 0.8, "#4b6b44");
  } else {
    sky(g, 512, 384, "#c4e2ee", "#fdf3d8");
    sun(g, 400, 80, 36);
    hill(g, 512, 238, 96, "#9db59a");
    g.fillStyle = "#7fb8cc"; g.fillRect(0, 238, 512, 146);
    waves(g, 512, 276, 3, "#e2f2f6");
    tree(g, 70, 252, 1.0);
    tree(g, 452, 258, 0.85, "#8ba888");
  }
  const t = tex(c);
  viewCache.set(kind, t);
  return t;
}

const plankCache = new Map<string, THREE.CanvasTexture>();
export function plankTexture(base: string): THREE.CanvasTexture {
  const hit = plankCache.get(base);
  if (hit) return hit;
  const [c, g] = canvas(512, 512);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  const rows = 6;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    g.fillStyle = r % 2 ? "rgba(255,255,255,0.07)" : "rgba(90,60,30,0.06)";
    g.fillRect(0, r * rh, 512, rh);
    g.fillStyle = "rgba(90,60,30,0.35)";
    g.fillRect(0, r * rh, 512, 3);
    const joint = ((r * 197) % 380) + 60;
    g.fillRect(joint, r * rh, 3, rh);
    g.strokeStyle = "rgba(120,84,44,0.16)";
    g.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const y = r * rh + rh * (0.3 + i * 0.22);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(150, y + 5, 340, y - 5, 512, y + 3);
      g.stroke();
    }
  }
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 4);
  plankCache.set(base, t);
  return t;
}

/* Fabric weave for soft furnishings (sofa, bedding, cushions, curtains,
   throws, rugs): a fine woven bump so cloth reads as cloth, not plastic. */
export const FABRIC_ROLES = new Set([
  "#1f5c4d", "#17473b", "#7a2e3a", "#8a2432", "#d6a757", "#96384a",
  "#93344a", "#256b57", "#33527a", "#74548a", "#cbb7d9", "#c9a0b4", "#2c4a6e",
]);
let weaveTex: THREE.CanvasTexture | null = null;
function weaveTexture(): THREE.CanvasTexture {
  if (weaveTex) return weaveTex;
  const c = document.createElement("canvas"); c.width = 128; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080"; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) {
    g.fillStyle = (x / 4 + y / 4) % 2 ? "#9a9a9a" : "#666666";
    g.fillRect(x, y, 4, 2);
    g.fillStyle = (x / 4 + y / 4) % 2 ? "#666666" : "#9a9a9a";
    g.fillRect(x, y + 2, 4, 2);
  }
  weaveTex = new THREE.CanvasTexture(c);
  weaveTex.wrapS = THREE.RepeatWrapping; weaveTex.wrapT = THREE.RepeatWrapping;
  weaveTex.repeat.set(6, 6);
  return weaveTex;
}
const fabricMats = new Map<string, THREE.MeshStandardMaterial>();
export function fabricMat(hex: string): THREE.MeshStandardMaterial {
  let m = fabricMats.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex, roughness: 0.96, bumpMap: weaveTexture(), bumpScale: 0.6,
    });
    fabricMats.set(hex, m);
  }
  return m;
}
