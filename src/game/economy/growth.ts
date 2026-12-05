import { TIME } from '../config';
import { isRainBlock } from '../time/worldClock';
import { CROP_BY_ID, FERTILIZER_BONUS, type CropDef } from './catalog';

/**
 * Crop growth is a pure function of persistent timestamps, so crops keep growing while both
 * players are offline. A plot stores how much growth it had at `u` (in "watered milliseconds")
 * and until when it stays wet (`w`). Dry soil grows at half speed; rain and sprinklers water it.
 */

/** What is stored at worlds/{id}/state/farm/plots/{tx_ty}. */
export interface PlotState {
  /** Tilled at (server ms). */
  t: number;
  /** Crop id, when planted. */
  c?: string;
  /** Planted at. */
  p?: number;
  /** Growth (watered ms) accumulated up to `u`. */
  g?: number;
  /** Time `g` refers to. */
  u?: number;
  /** Wet until. */
  w?: number;
  /** Fertilized. */
  f?: boolean;
  /** Holds a sprinkler. */
  s?: boolean;
  /** Times harvested (regrowing crops). */
  h?: number;
}

export const DRY_RATE = 0.5;
export const STAGES = 5;

export function plotKey(tx: number, ty: number): string {
  return `${tx}_${ty}`;
}

export function parsePlotKey(key: string): [number, number] {
  const [a, b] = key.split('_');
  return [Number(a), Number(b)];
}

export function growMs(crop: CropDef): number {
  return crop.growMin * 60_000;
}

/** Wet time inside [from, to): watered until `w`, or rain. */
function wetTime(from: number, to: number, w: number): number {
  if (to <= from) return 0;
  const B = TIME.weatherBlockMs;
  let wet = 0;
  let b = Math.floor(from / B);
  const last = Math.floor((to - 1) / B);
  // cap the scan; anything older than ~80 days is fully grown anyway
  if (last - b > 20000) b = last - 20000;
  for (; b <= last; b++) {
    const a = Math.max(from, b * B);
    const z = Math.min(to, (b + 1) * B);
    if (z <= a) continue;
    if (isRainBlock(b)) wet += z - a;
    else wet += Math.max(0, Math.min(z, w) - a);
  }
  return wet;
}

/** Growth (in watered ms) the plot's crop has reached at `now`. */
export function growthAt(plot: PlotState, now: number, sprinkled = false): number {
  if (!plot.c) return 0;
  const g = plot.g ?? 0;
  const u = plot.u ?? plot.p ?? now;
  if (now <= u) return g;
  const span = now - u;
  const wet = sprinkled ? span : wetTime(u, now, plot.w ?? 0);
  const rate = plot.f ? FERTILIZER_BONUS : 1;
  return g + (wet + (span - wet) * DRY_RATE) * rate;
}

/** 0 = seed, 1 = sprout, 2 = young, 3 = mature, 4 = ready to harvest. */
export function stageOf(plot: PlotState, now: number, sprinkled = false): number {
  const crop = plot.c ? CROP_BY_ID[plot.c] : undefined;
  if (!crop) return 0;
  const p = growthAt(plot, now, sprinkled) / growMs(crop);
  if (p >= 1) return 4;
  if (p >= 0.7) return 3;
  if (p >= 0.4) return 2;
  if (p >= 0.12) return 1;
  return 0;
}

/** Minutes left until ready, at the current watering state (for tooltips). */
export function minutesLeft(plot: PlotState, now: number, sprinkled = false): number {
  const crop = plot.c ? CROP_BY_ID[plot.c] : undefined;
  if (!crop) return 0;
  const left = growMs(crop) - growthAt(plot, now, sprinkled);
  if (left <= 0) return 0;
  const wet = sprinkled || (plot.w ?? 0) > now;
  const rate = (wet ? 1 : DRY_RATE) * (plot.f ? FERTILIZER_BONUS : 1);
  return Math.ceil(left / rate / 60_000);
}

export function isWet(plot: PlotState, now: number, sprinkled = false): boolean {
  return sprinkled || (plot.w ?? 0) > now || isRainBlock(Math.floor(now / TIME.weatherBlockMs));
}
