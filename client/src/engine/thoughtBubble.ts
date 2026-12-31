/* ------------------------------------------------------------------ */
/* Diegetic 3D Character Mood/Activity Badge: floats a soft cream pill */
/* with an expressive emoji above 小團 & 小鼠 when they are engaged in */
/* an activity so the living world reads clearly without HUD panels.   */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

const ACTIVITY_EMOJI: Record<string, string> = {
  sleep: "💤",
  nap: "💤",
  tv: "📺",
  cook: "🍳",
  eat: "🍜",
  drink: "☕",
  work: "💻",
  game: "🎮",
  phone: "📱",
  bath: "🛁",
  shower: "🚿",
  cat: "🐱",
  petCat: "🐱",
  wellness: "🌿",
  foot: "♨️",
  fitness: "💪",
  music: "🎵",
  outing: "🚗",
  read: "📖",
};

function makeBadgeTexture(icon: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgba(255, 250, 240, 0.94)";
  ctx.beginPath();
  ctx.arc(64, 58, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(224, 180, 128, 0.85)";
  ctx.lineWidth = 5;
  ctx.stroke();
  // tiny thought tail dot
  ctx.fillStyle = "rgba(255, 250, 240, 0.94)";
  ctx.beginPath();
  ctx.arc(64, 114, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "52px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(icon, 64, 60);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ThoughtBadge {
  readonly sprite: THREE.Sprite;
  private mat: THREE.SpriteMaterial;
  private currentIcon = "";
  private texCache = new Map<string, THREE.CanvasTexture>();

  constructor() {
    this.mat = new THREE.SpriteMaterial({ transparent: true, opacity: 0.92, depthWrite: false });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.name = "thought-badge";
    this.sprite.scale.set(0.32, 0.32, 1);
    this.sprite.visible = false;
    this.sprite.renderOrder = 25;
    this.sprite.raycast = () => undefined;
  }

  setActivity(key: string | null | undefined): void {
    const icon = key ? (ACTIVITY_EMOJI[key] ?? "") : "";
    if (icon === this.currentIcon) return;
    this.currentIcon = icon;
    if (!icon) {
      this.sprite.visible = false;
      return;
    }
    let tex = this.texCache.get(icon);
    if (!tex) {
      const created = makeBadgeTexture(icon);
      if (!created) return;
      tex = created;
      this.texCache.set(icon, tex);
    }
    this.mat.map = tex;
    this.mat.needsUpdate = true;
    this.sprite.visible = true;
  }

  update(headPos: THREE.Vector3, t: number, phase = 0): void {
    if (!this.sprite.visible) return;
    this.sprite.position.set(headPos.x + 0.24, headPos.y + 0.28 + Math.sin(t * 2.4 + phase) * 0.035, headPos.z);
  }

  dispose(): void {
    for (const tex of this.texCache.values()) tex.dispose();
    this.texCache.clear();
    this.mat.dispose();
  }
}
