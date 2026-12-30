/* ------------------------------------------------------------------ */
/* Automatically crossfades the cozy ambient soundscape based on the   */
/* active location (home, park, beach, town) and night state.          */
/* ------------------------------------------------------------------ */

import { useEffect } from "react";
import type { AmbientKind } from "../engine/ambient";
import type { PlaceId } from "../sceneTypes";
import { audioReady, setAmbient } from "../sound";

function pickAmbient(place: PlaceId | null, night: boolean, rain: boolean): AmbientKind {
  if (rain) return "rain";
  if (place === "travel" || place === "island") return "beach";
  if (place === "play" || place === "garden" || place === "mountain" || place === "farm") {
    return night ? "night" : "park";
  }
  if (place) return night ? "night" : "town";
  return night ? "night" : "home";
}

export function useAmbientSync(
  place: PlaceId | null,
  night: boolean,
  muted: boolean,
  rain = false,
): void {
  useEffect(() => {
    if (!audioReady()) return;
    setAmbient(muted ? "off" : pickAmbient(place, night, rain));
  }, [place, night, muted, rain]);
}
