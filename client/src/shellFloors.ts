import * as THREE from "three";
import { HOME_ROOMS } from "./plan";
import type { Rect, RoomId } from "./plan";
import { SKY } from "./stage";
import { getStudioTexture } from "./engine/studioTextures";

/* ------------------------------------------------------------------ */
/* All floors are one mesh with one material, nothing lies on another. */
/* Planks and tiles are worked out per pixel, and every line fades     */
/* out as it gets thinner than a pixel: sharp up close, calm from far. */
/* ------------------------------------------------------------------ */

const KIND = { wood: 0, tile: 1, deck: 2, plain: 3 } as const;
/** Colour of the boards or tiles and their size (width of a board, side of a tile). */
interface Floor { colour: string; size: number }
const BASE: Record<RoomId, Floor> = {
  master: { colour: "#e1c39f", size: 0.46 }, wardrobe: { colour: "#e7d2b6", size: 0.46 }, livingRoom: { colour: "#e1c39f", size: 0.46 },
  leisure: { colour: "#e1c39f", size: 0.46 }, guest: { colour: "#e3c9a9", size: 0.46 }, balcony: { colour: "#d2b087", size: 0.31 },
  masterBath: { colour: "#ebe0cd", size: 0.9 }, guestBath: { colour: "#ebe0cd", size: 0.9 }, kitchen: { colour: "#f1ebe0", size: 0.95 }, hall: { colour: "#ebe0cd", size: 0.9 },
};
/** Tinted fields of smaller tiles, framed by a light line: bathing, washing, cooking and training corners, and the entrance. */
const INSETS: readonly { room: RoomId; rect: Rect; colour: string; size: number }[] = [
  { room: "masterBath", rect: [-10.85, 6.5, -4.65, 11.4], colour: "#bfcdbb", size: 0.51 },
  { room: "masterBath", rect: [-16.42, 6.35, -13.9, 8.85], colour: "#f0cecc", size: 0.5 },
  { room: "guestBath", rect: [12, 7.35, 16.42, 11.42], colour: "#bfcdbb", size: 0.51 },
  { room: "guestBath", rect: [10.25, 5.28, 11.85, 6.75], colour: "#f0cecc", size: 0.5 },
  { room: "kitchen", rect: [-4.42, 1.88, 0.45, 6.75], colour: "#d6dfd3", size: 0.61 },
  { room: "hall", rect: [5.05, 10.2, 6.75, 11.42], colour: "#bbcab8", size: 0.42 },
  { room: "leisure", rect: [11.87, -3.85, 16.42, -1.28], colour: "#c7dbe4", size: 0.64 },
];
const LINE = "#faf7f2";
const LINE_W = 0.07;

const PATTERN = `
varying vec2 vFloor; varying float vKind; varying float vSize;
uniform sampler2D uOakMap;
uniform sampler2D uTileMap;
float h1(float n) { return fract(sin(n * 91.7 + 13.1) * 4375.85); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
/* A line of half width w at distance d, for a pixel that covers px: never thinner than a pixel, but fainter. */
float hair(float d, float w, float px) { float ww = max(w, px * 0.6); return clamp((ww - d) / px + 0.5, 0.0, 1.0) * w / ww; }
/* Boards along y. Returns tone (0..1), gap. */
vec2 boards(vec2 p, vec2 px, float w, float len, float gap) {
  float row = floor(p.x / w); float y = p.y + h1(row) * len; float end = floor(y / len);
  float dx = min(fract(p.x / w), 1.0 - fract(p.x / w)) * w; float dy = min(fract(y / len), 1.0 - fract(y / len)) * len;
  return vec2(h2(vec2(row, end)), max(hair(dx, gap, px.x), hair(dy, gap, px.y)));
}
vec3 floorColour(vec3 base, out float rough) {
  vec2 px = max(fwidth(vFloor), vec2(1e-5));
  if (vKind < 0.5) {
    vec2 b = boards(vFloor, px, vSize, 3.1, 0.005);
    float fine = 1.0 - smoothstep(0.012, 0.05, px.x);
    float grain = (n2(vFloor * vec2(26.0, 1.3) + b.x * 57.0) - 0.5) * 0.075 * fine + (n2(vFloor * vec2(7.0, 0.6) + b.x * 31.0) - 0.5) * 0.05;
    vec3 oakTex = texture2D(uOakMap, vFloor * 0.34).rgb;
    float hasTex = step(0.01, oakTex.r + oakTex.g + oakTex.b);
    vec3 proc = base * (0.965 + b.x * 0.06 + grain) * mix(vec3(1.0), vec3(1.0, 0.985, 0.955), b.x) * (1.0 - b.y * vec3(0.24, 0.32, 0.42));
    vec3 parquet = mix(proc, oakTex * mix(vec3(1.02), base * 1.16, 0.35), 0.78 * hasTex);
    rough = 0.50;
    return parquet;
  }
  if (vKind < 1.5) {
    float s = vSize; vec2 q = vFloor; vec2 f = min(fract(q), 1.0 - fract(q)) * s;
    float line = max(hair(f.x, 0.008, px.x * s), hair(f.y, 0.008, px.y * s));
    float tone = h2(floor(q));
    vec3 tileTex = texture2D(uTileMap, q * 0.25).rgb;
    float hasTile = step(0.01, tileTex.r + tileTex.g + tileTex.b);
    vec3 procTile = base * (0.975 + tone * 0.04) * (1.0 - line * vec3(0.23, 0.21, 0.19));
    rough = 0.30 + line * 0.42;
    return mix(procTile, tileTex * (base * 1.08), 0.45 * hasTile);
  }
  if (vKind > 2.5) { rough = 0.5; return base; }
  vec2 b = boards(vFloor.yx, px.yx, vSize, 4.2, 0.011);
  float grain = (n2(vFloor.yx * vec2(18.0, 1.1) + b.x * 57.0) - 0.5) * 0.07 * (1.0 - smoothstep(0.015, 0.06, px.y));
  rough = 0.8;
  return base * (0.95 + b.x * 0.085 + grain) * (1.0 - b.y * vec3(0.45, 0.5, 0.55));
}
`;

/** What is left of some rectangles when another one is cut out of them. */
function without(rects: readonly Rect[], [a, b, c, d]: Rect): Rect[] {
  return rects.flatMap(([x1, z1, x2, z2]): Rect[] => {
    if (a >= x2 || c <= x1 || b >= z2 || d <= z1) return [[x1, z1, x2, z2]];
    const l = Math.max(a, x1), r = Math.min(c, x2), t = Math.max(b, z1), u = Math.min(d, z2);
    const parts: Rect[] = [[x1, z1, l, z2], [r, z1, x2, z2], [l, z1, r, t], [l, u, r, z2]];
    return parts.filter((q) => q[2] - q[0] > 1e-4 && q[3] - q[1] > 1e-4);
  });
}

export function buildFloors(): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const kind: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  /** Lies flat; the pattern starts at u0, v0, so that a field begins and ends with whole tiles. */
  const lay = ([x1, z1, x2, z2]: Rect, colour: string, k: number, [sx, sz]: readonly [number, number], u0 = 0, v0 = 0) => {
    c.set(colour);
    const b = pos.length / 3;
    pos.push(x1, 0, z1, x1, 0, z2, x2, 0, z2, x2, 0, z1);
    for (const [x, z] of [[x1, z1], [x1, z2], [x2, z2], [x2, z1]] as const) {
      uv.push(k === KIND.tile ? (x - u0) / sx : x, k === KIND.tile ? (z - v0) / sz : z, sx);
      col.push(c.r, c.g, c.b);
      kind.push(k);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const whole = (len: number, size: number) => len / Math.max(1, Math.round(len / size));
  for (const room of HOME_ROOMS) {
    const { colour, size } = BASE[room.id];
    const insets = INSETS.filter((q) => q.room === room.id);
    const big = room.rects[room.rects.length - 1]!;
    for (const rect of room.rects) {
      let left: Rect[] = [rect];
      for (const { rect: [a, b, x, d] } of insets) left = without(left, [a - LINE_W, b - LINE_W, x + LINE_W, d + LINE_W]);
      for (const r of left) lay(r, colour, KIND[room.floor], [size, size], big[0], big[1]);
    }
    for (const { rect, colour: tint, size: small } of insets) {
      const [a, b, x, d] = rect;
      const [x1, z1, x2, z2] = big;
      const frame: Rect = [Math.max(x1, a - LINE_W), Math.max(z1, b - LINE_W), Math.min(x2, x + LINE_W), Math.min(z2, d + LINE_W)];
      for (const r of without([frame], rect)) lay(r, LINE, KIND.plain, [1, 1]);
      lay(rect, tint, KIND.tile, [whole(x - a, small), whole(d - b, small)], a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute("aFloor", new THREE.Float32BufferAttribute(uv, 3));
  g.setIndex(idx);
  const oakTex = getStudioTexture("oak", [2, 2], false, 4).map;
  const tileTex = getStudioTexture("zellige", [2, 2], false, 4).map;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.name = "floor";
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute float aKind; attribute vec3 aFloor; varying vec2 vFloor; varying float vKind; varying float vSize;\n${s.vertexShader}`
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFloor = aFloor.xy; vSize = aFloor.z; vKind = aKind;");
    s.fragmentShader = `uniform float uNight;\n${PATTERN}${s.fragmentShader}`
      .replace("#include <color_fragment>", "float floorRough; diffuseColor.rgb = floorColour(vColor, floorRough);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = floorRough;")
      /* In the evening the rooms keep a warm lamp glow; the deck outside does not. */
      .replace("#include <emissivemap_fragment>",
        "totalEmissiveRadiance += diffuseColor.rgb * vec3(0.04, 0.03, 0.015) * uNight * (1.0 - step(1.5, vKind) * step(vKind, 2.5));");
    s.uniforms.uNight = SKY.night;
    s.uniforms.uOakMap = { value: oakTex };
    s.uniforms.uTileMap = { value: tileTex };
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.name = "floor";
  mesh.receiveShadow = true;
  return mesh;
}
