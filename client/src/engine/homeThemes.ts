/* ------------------------------------------------------------------ */
/* Curated 3D interior atmosphere themes ("家裝色調風格") applied in   */
/* real time through the post-processing color grade at zero GPU cost. */
/* ------------------------------------------------------------------ */

export type HomeThemeId = "warm" | "cream" | "matcha" | "rose";

export interface HomeTheme {
  id: HomeThemeId;
  label: string;
  swatch: string;
  tint: readonly [number, number, number];
}

export const HOME_THEMES: readonly HomeTheme[] = [
  { id: "warm", label: "原木暖居", swatch: "#e8c89c", tint: [1.0, 1.0, 1.0] },
  { id: "cream", label: "奶油法式", swatch: "#f6ebd4", tint: [1.04, 1.02, 0.96] },
  { id: "matcha", label: "森系抹茶", swatch: "#b8d0b2", tint: [0.96, 1.03, 0.97] },
  { id: "rose", label: "莫蘭迪粉", swatch: "#ecc4cc", tint: [1.04, 0.97, 1.0] },
];

const KEY = "xiao-jia-home-theme-v1";

export function loadThemeId(): HomeThemeId {
  try {
    const raw = window.localStorage.getItem(KEY) as HomeThemeId | null;
    return HOME_THEMES.some((t) => t.id === raw) ? raw! : "warm";
  } catch {
    return "warm";
  }
}

export function saveThemeId(id: HomeThemeId): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Ignore storage quota errors.
  }
}

export function themeOf(id: HomeThemeId): HomeTheme {
  return HOME_THEMES.find((t) => t.id === id) ?? HOME_THEMES[0]!;
}
