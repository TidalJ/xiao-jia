/* ------------------------------------------------------------------ */
/* Looping VideoTexture helper for Google Flow (Veo) short films on    */
/* the living-room TV and outdoor park cinema screen, with automatic   */
/* tab-visibility pause and clean GPU disposal.                        */
/* ------------------------------------------------------------------ */

import * as THREE from "three";

export interface VideoScreen {
  texture: THREE.VideoTexture;
  play(): void;
  pause(): void;
  dispose(): void;
}

/** Creates a muted, looping Three.js VideoTexture from a short MP4/WebM clip. */
export function createVideoScreen(url: string): VideoScreen {
  const video = document.createElement("video");
  video.src = url;
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.preload = "metadata";

  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;

  const onVis = () => {
    if (document.hidden) video.pause();
    else void video.play().catch(() => { /* waits for user gesture */ });
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVis);
  }

  return {
    texture,
    play() {
      void video.play().catch(() => { /* waits for user gesture */ });
    },
    pause() {
      video.pause();
    },
    dispose() {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVis);
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
      texture.dispose();
    },
  };
}
