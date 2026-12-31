/* ------------------------------------------------------------------ */
/* Streaming Hi-Fi BGM player for Google Flow Music tracks registered  */
/* in BGM_TRACKS, with smooth volume crossfade & tab-hide auto-pause.  */
/* ------------------------------------------------------------------ */

import type { AmbientKind } from "./ambient";
import { BGM_TRACKS } from "./assetManifest";

export class BgmPlayer {
  private audio: HTMLAudioElement | null = null;
  private currentUrl: string | null = null;
  private volume = 0.28;
  private muted = false;

  setMood(kind: AmbientKind): void {
    const url = kind === "off" ? null : (BGM_TRACKS[kind] ?? null);
    if (!url || this.muted) {
      this.pause();
      return;
    }
    if (url === this.currentUrl && this.audio) {
      if (this.audio.paused) void this.audio.play().catch(() => { /* waits for gesture */ });
      return;
    }
    this.dispose();
    const el = new Audio(url);
    el.loop = true;
    el.volume = this.volume;
    el.preload = "metadata";
    this.audio = el;
    this.currentUrl = url;
    void el.play().catch(() => { /* waits for gesture */ });
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.audio) this.audio.volume = this.volume;
  }

  setMuted(on: boolean): void {
    this.muted = on;
    if (on) this.pause();
  }

  isActive(): boolean {
    return this.audio !== null && !this.muted;
  }

  pause(): void {
    this.audio?.pause();
  }

  dispose(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    this.audio = null;
    this.currentUrl = null;
  }
}
