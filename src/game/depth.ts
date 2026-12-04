/**
 * Render ordering. Everything standing in the world uses its base y as depth (y-sorting),
 * which always falls between `groundDecal` and `light`.
 */
export const DEPTH = {
  ground: -20000,
  groundDecal: -10000,
  light: 50000,
  weather: 60000,
  overlay: 100000,
} as const;
