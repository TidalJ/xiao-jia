/** Slow at both ends. */
export const smooth = (k: number): number => { const v = Math.min(1, Math.max(0, k)); return v * v * (3 - 2 * v); };
