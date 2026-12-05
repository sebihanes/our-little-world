import { mulberry32, valueNoise } from '../../art/pixel';
import { TILE } from '../../config';
import { Ground, type GroundKind } from '../ground';
import { OBJECTS, type ObjectType, type PlacedObject } from '../objectCatalog';
import { Region, type RegionId } from '../regions';

export type Pt = [number, number];

/**
 * Small toolkit for painting the world deterministically: tiles, regions, paths, objects.
 * Every random choice goes through the seeded rng, so both players build the same world.
 */
export class MapBuilder {
  readonly ground: Uint8Array;
  readonly region: Uint8Array;
  readonly tallGrass: Uint8Array;
  readonly lockedBridge: Uint8Array;
  /** Impassable regardless of the ground (invisible walls hidden behind dense trees). */
  readonly extraBlocked: Uint8Array;
  /** Tiles already taken by an object footprint or reserved (paths, buildings, plazas). */
  readonly occ: Uint8Array;
  readonly objects: PlacedObject[] = [];
  readonly rng: () => number;

  constructor(
    readonly w: number,
    readonly h: number,
    seed: number,
  ) {
    const n = w * h;
    this.ground = new Uint8Array(n).fill(Ground.Void);
    this.region = new Uint8Array(n).fill(Region.Countryside);
    this.tallGrass = new Uint8Array(n);
    this.lockedBridge = new Uint8Array(n);
    this.extraBlocked = new Uint8Array(n);
    this.occ = new Uint8Array(n);
    this.rng = mulberry32(seed);
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): GroundKind {
    return this.inside(x, y) ? (this.ground[y * this.w + x] as GroundKind) : Ground.Void;
  }

  set(x: number, y: number, g: GroundKind): void {
    if (this.inside(x, y)) this.ground[y * this.w + x] = g;
  }

  regionAt(x: number, y: number): RegionId {
    return this.inside(x, y) ? (this.region[y * this.w + x] as RegionId) : Region.Countryside;
  }

  setRegion(x: number, y: number, r: RegionId): void {
    if (this.inside(x, y)) this.region[y * this.w + x] = r;
  }

  /** Inclusive tile rectangle. */
  forRect(x0: number, y0: number, x1: number, y1: number, fn: (x: number, y: number) => void): void {
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(this.w - 1, x1); x++) fn(x, y);
    }
  }

  fillRect(x0: number, y0: number, x1: number, y1: number, g: GroundKind): void {
    this.forRect(x0, y0, x1, y1, (x, y) => this.set(x, y, g));
  }

  regionRect(x0: number, y0: number, x1: number, y1: number, r: RegionId): void {
    this.forRect(x0, y0, x1, y1, (x, y) => this.setRegion(x, y, r));
  }

  /** Tiles inside an ellipse; `jag` roughens the edge with noise. */
  forEllipse(cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number) => void, jag = 0, seed = 0): void {
    const x0 = Math.floor(cx - rx - 2);
    const x1 = Math.ceil(cx + rx + 2);
    const y0 = Math.floor(cy - ry - 2);
    const y1 = Math.ceil(cy + ry + 2);
    this.forRect(x0, y0, x1, y1, (x, y) => {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const limit = 1 + (jag ? (valueNoise(x / 2.7, y / 2.7, seed) - 0.5) * jag : 0);
      if (dx * dx + dy * dy <= limit) fn(x, y);
    });
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, g: GroundKind, jag = 0, seed = 0): void {
    this.forEllipse(cx, cy, rx, ry, (x, y) => this.set(x, y, g), jag, seed);
  }

  regionEllipse(cx: number, cy: number, rx: number, ry: number, r: RegionId): void {
    this.forEllipse(cx, cy, rx, ry, (x, y) => this.setRegion(x, y, r));
  }

  /**
   * Stamps a brush along a polyline (tile coordinates). Water under a walkable path becomes
   * a bridge; `onlyOver` restricts which ground may be overwritten.
   */
  path(
    points: Pt[],
    width: number,
    g: GroundKind,
    opts: { wobble?: number; seed?: number; onlyOver?: (g: GroundKind) => boolean; bridge?: boolean; reserve?: boolean } = {},
  ): void {
    const { wobble = 0.3, seed = 7, onlyOver, bridge = true, reserve = true } = opts;
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.ceil(len * 4));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        const r = width / 2 + (valueNoise(px / 3, py / 3, seed) - 0.5) * wobble * 2;
        const rr = r * r;
        for (let y = Math.floor(py - r - 1); y <= Math.ceil(py + r + 1); y++) {
          for (let x = Math.floor(px - r - 1); x <= Math.ceil(px + r + 1); x++) {
            const dx = x + 0.5 - px;
            const dy = y + 0.5 - py;
            if (dx * dx + dy * dy > rr || !this.inside(x, y)) continue;
            const cur = this.get(x, y);
            if (onlyOver && !onlyOver(cur)) continue;
            if (cur === Ground.Water && g !== Ground.Water) {
              if (bridge) this.set(x, y, Ground.Bridge);
            } else if (cur !== Ground.Bridge || g === Ground.Water) {
              this.set(x, y, g);
            }
            if (reserve && g !== Ground.Water) this.occ[y * this.w + x] = 1;
          }
        }
      }
    }
  }

  reserveRect(x0: number, y0: number, x1: number, y1: number): void {
    this.forRect(x0, y0, x1, y1, (x, y) => {
      this.occ[y * this.w + x] = 1;
    });
  }

  isReserved(x: number, y: number): boolean {
    return !this.inside(x, y) || this.occ[y * this.w + x] === 1;
  }

  /** Places an object with its base centre at world pixel (x, y) and reserves its footprint. */
  place(type: ObjectType, x: number, y: number, flip = false): PlacedObject {
    const o: PlacedObject = { type, x: Math.round(x), y: Math.round(y) };
    if (flip) o.flip = true;
    this.objects.push(o);
    const def = OBJECTS[type];
    const fw = def.colliders?.length ? Math.max(...def.colliders.map((c) => c.w + Math.abs(c.dx ?? 0) * 2)) : def.width * 0.6;
    const fh = def.colliders?.length ? Math.max(...def.colliders.map((c) => c.h + (c.lift ?? 0))) : 6;
    const tx0 = Math.floor((o.x - fw / 2) / TILE);
    const tx1 = Math.floor((o.x + fw / 2 - 1) / TILE);
    const ty0 = Math.floor((o.y - fh) / TILE);
    const ty1 = Math.floor((o.y - 1) / TILE);
    this.reserveRect(tx0, ty0, tx1, ty1);
    return o;
  }

  /** Places at a tile: base centred horizontally, near the bottom of the tile. */
  placeTile(type: ObjectType, tx: number, ty: number, flip = false): PlacedObject {
    return this.place(type, tx * TILE + TILE / 2, ty * TILE + TILE - 2, flip);
  }

  /** True when every tile within `radius` holds a ground accepted by `ok` and nothing is reserved. */
  isClear(tx: number, ty: number, radius: number, ok: (g: GroundKind) => boolean): boolean {
    for (let y = ty - radius; y <= ty + radius; y++) {
      for (let x = tx - radius; x <= tx + radius; x++) {
        if (!this.inside(x, y) || this.occ[y * this.w + x] || !ok(this.get(x, y))) return false;
      }
    }
    return true;
  }

  /**
   * Scatters objects over the tiles accepted by `area`. `pick` chooses the type per placement.
   * `spacing` is the free radius (tiles) required around each new object.
   */
  scatter(
    count: number,
    bbox: [number, number, number, number],
    area: (x: number, y: number) => boolean,
    pick: () => ObjectType,
    spacing = 1,
    ground: (g: GroundKind) => boolean = (g) => g === Ground.Grass,
  ): number {
    const [x0, y0, x1, y1] = bbox;
    let placed = 0;
    for (let attempt = 0; attempt < count * 30 && placed < count; attempt++) {
      const tx = x0 + Math.floor(this.rng() * (x1 - x0 + 1));
      const ty = y0 + Math.floor(this.rng() * (y1 - y0 + 1));
      if (!area(tx, ty) || !this.isClear(tx, ty, spacing, ground)) continue;
      const jx = (this.rng() - 0.5) * 8;
      const jy = (this.rng() - 0.5) * 4;
      this.place(pick(), tx * TILE + TILE / 2 + jx, ty * TILE + TILE - 2 + jy, this.rng() < 0.5);
      placed++;
    }
    return placed;
  }

  choose<T>(items: readonly T[], weights?: readonly number[]): T {
    if (!weights) return items[Math.floor(this.rng() * items.length)];
    const total = weights.reduce((a, b) => a + b, 0);
    let r = this.rng() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }
}
