import { CHUNK_TILES, TILE } from '../config';

/** A point light. Static lights are indexed by chunk; dynamic ones are checked every frame. */
export interface LightSource {
  x: number;
  y: number;
  radius: number;
  /** 0xRRGGBB */
  color: number;
  intensity: number;
  flicker?: boolean;
  /** Per-light phase so flickers don't pulse in sync. */
  seed: number;
  /** Dynamic lights can switch themselves off. */
  enabled?: boolean;
}

const SIZE = CHUNK_TILES * TILE;

export class LightRegistry {
  private readonly grid = new Map<number, LightSource[]>();
  private readonly dynamic = new Set<LightSource>();

  private key(cx: number, cy: number): number {
    return cy * 1024 + cx;
  }

  addStatic(light: LightSource): void {
    const k = this.key(Math.floor(light.x / SIZE), Math.floor(light.y / SIZE));
    const list = this.grid.get(k);
    if (list) list.push(light);
    else this.grid.set(k, [light]);
  }

  addDynamic(light: LightSource): () => void {
    this.dynamic.add(light);
    return () => this.dynamic.delete(light);
  }

  /** Calls `fn` for every enabled light whose glow may touch the rectangle. */
  forEachIn(x: number, y: number, w: number, h: number, fn: (l: LightSource) => void): void {
    const margin = 96;
    const cx0 = Math.floor((x - margin) / SIZE);
    const cx1 = Math.floor((x + w + margin) / SIZE);
    const cy0 = Math.floor((y - margin) / SIZE);
    const cy1 = Math.floor((y + h + margin) / SIZE);
    const visible = (l: LightSource) =>
      l.enabled !== false && l.x + l.radius > x && l.x - l.radius < x + w && l.y + l.radius > y && l.y - l.radius < y + h;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        for (const l of this.grid.get(this.key(cx, cy)) ?? []) if (visible(l)) fn(l);
      }
    }
    for (const l of this.dynamic) if (visible(l)) fn(l);
  }
}
