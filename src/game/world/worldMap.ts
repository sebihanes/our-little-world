import { TILE } from '../config';
import { mulberry32 } from '../art/pixel';
import { OBJECTS, type ObjectType, type PlacedObject } from './objectCatalog';

/**
 * The starting map, generated deterministically from a fixed seed so both players always
 * build exactly the same world locally. Only what changes at runtime (players now; crops,
 * buildings, animals later) goes through the network.
 */

export const Ground = {
  Grass: 0,
  Path: 1,
  Water: 2,
  Soil: 3,
  Plaza: 4,
  Dock: 5,
  FlowerBed: 6,
} as const;
export type GroundKind = (typeof Ground)[keyof typeof Ground];

export const MAP_W = 56;
export const MAP_H = 42;
const SEED = 1402;
const BORDER = 2;

export interface WorldMap {
  width: number;
  height: number;
  tile: number;
  ground: Uint8Array;
  /** 1 = impassable tile (water, flower beds, forest edge). */
  blocked: Uint8Array;
  objects: PlacedObject[];
}

const HOUSE = { x: 28 * TILE, y: 12 * TILE };
const POND = { cx: 13, cy: 27, rx: 7.5, ry: 5.5 };
const HEART = { cx: 40.5, cy: 21.5, scale: 4.3 };
const PLAZA = { cx: 28, cy: 22, r: 3.6 };
const GARDEN = { x0: 35, y0: 5, x1: 44, y1: 11, gate: [39, 40] };

export function getSpawnPoint(slot: 0 | 1): { x: number; y: number } {
  return { x: HOUSE.x + (slot === 0 ? -14 : 14), y: HOUSE.y + 30 };
}

let cached: WorldMap | null = null;

export function getWorldMap(): WorldMap {
  if (!cached) cached = generate();
  return cached;
}

export function groundAt(map: WorldMap, tx: number, ty: number): GroundKind {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return Ground.Grass;
  return map.ground[ty * map.width + tx] as GroundKind;
}

function generate(): WorldMap {
  const W = MAP_W;
  const H = MAP_H;
  const ground = new Uint8Array(W * H);
  const objects: PlacedObject[] = [];
  const rng = mulberry32(SEED);
  const set = (tx: number, ty: number, kind: GroundKind) => {
    if (tx >= 0 && ty >= 0 && tx < W && ty < H) ground[ty * W + tx] = kind;
  };
  const fill = (x0: number, y0: number, x1: number, y1: number, kind: GroundKind) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, kind);
  };

  // Pond
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - POND.cx) / POND.rx;
      const dy = (y + 0.5 - POND.cy) / POND.ry;
      if (dx * dx + dy * dy <= 1) set(x, y, Ground.Water);
    }
  }

  // Plaza
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (Math.hypot(x + 0.5 - PLAZA.cx, y + 0.5 - PLAZA.cy) <= PLAZA.r) set(x, y, Ground.Plaza);
    }
  }

  // Paths: door → plaza, plaza → heart, plaza → dock, path → garden gate
  fill(27, 12, 28, 19, Ground.Path);
  fill(31, 21, 35, 22, Ground.Path);
  fill(20, 24, 25, 25, Ground.Path);
  fill(29, 13, 40, 14, Ground.Path);
  fill(39, 11, 40, 12, Ground.Path);

  // Dock over the pond
  fill(12, 24, 19, 25, Ground.Dock);

  // Garden plot (future farming)
  fill(GARDEN.x0 + 1, GARDEN.y0 + 1, GARDEN.x1 - 1, GARDEN.y1 - 1, Ground.Soil);

  // Heart-shaped flower bed
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5 - HEART.cx) / HEART.scale;
      const v = -(y + 0.5 - HEART.cy) / HEART.scale + 0.15;
      const k = u * u + v * v - 1;
      if (k * k * k - u * u * v * v * v <= 0) set(x, y, Ground.FlowerBed);
    }
  }

  // ---------- Objects ----------
  const place = (type: ObjectType, x: number, y: number) => objects.push({ type, x: Math.round(x), y: Math.round(y) });

  place('cottage', HOUSE.x, HOUSE.y);
  place('mailbox', HOUSE.x + 30, HOUSE.y + 14);
  place('bush', HOUSE.x - 46, HOUSE.y + 2);
  place('berryBush', HOUSE.x + 48, HOUSE.y + 2);
  place('well', PLAZA.cx * TILE, PLAZA.cy * TILE + 8);
  place('bench', 16 * TILE, 21 * TILE);
  place('lamp', 26 * TILE - 2, 16 * TILE);
  place('lamp', 30 * TILE + 2, 16 * TILE);
  place('lamp', 21 * TILE, 23 * TILE + 6);
  place('lamp', 34 * TILE + 8, 20 * TILE + 4);
  place('lamp', 12 * TILE, 24 * TILE + 2);

  // Garden fence with a gate
  for (let x = GARDEN.x0; x <= GARDEN.x1; x++) {
    place('fenceH', x * TILE + 8, GARDEN.y0 * TILE + 12);
    if (!GARDEN.gate.includes(x)) place('fenceH', x * TILE + 8, GARDEN.y1 * TILE + 12);
  }
  for (let y = GARDEN.y0 + 1; y < GARDEN.y1; y++) {
    place('fenceV', GARDEN.x0 * TILE + 8, (y + 1) * TILE);
    place('fenceV', GARDEN.x1 * TILE + 8, (y + 1) * TILE);
  }

  // Cherry blossoms around the heart
  for (const [x, y] of [
    [35, 17],
    [46.5, 17],
    [46.5, 27.5],
    [35, 27.5],
  ]) {
    place('cherry', x * TILE, y * TILE);
  }

  // Forest edge
  const edgeTree = () => (rng() < 0.55 ? 'pine' : 'oak');
  for (let x = -0.5; x < W + 1; x += 1.35) {
    place(edgeTree(), x * TILE + rng() * 6, 1.1 * TILE + rng() * 4);
    place(edgeTree(), (x + 0.65) * TILE + rng() * 6, 2.1 * TILE + rng() * 4);
    place(edgeTree(), x * TILE + rng() * 6, (H + 0.6) * TILE);
    place(edgeTree(), (x + 0.65) * TILE + rng() * 6, (H - 0.4) * TILE + rng() * 3);
  }
  for (let y = 3; y < H - 1; y += 1.3) {
    place(edgeTree(), 0.6 * TILE + rng() * 5, y * TILE + rng() * 5);
    place(edgeTree(), 1.6 * TILE + rng() * 4, (y + 0.65) * TILE);
    place(edgeTree(), (W - 0.6) * TILE - rng() * 5, y * TILE + rng() * 5);
    place(edgeTree(), (W - 1.6) * TILE - rng() * 4, (y + 0.65) * TILE);
  }

  // Scattered nature, kept away from paths, water and points of interest
  const exclusions = [
    [22, 3, 34, 17],
    [33, 3, 46, 13],
    [33, 15, 48, 30],
    [24, 17, 32, 27],
  ];
  const isClear = (px: number, py: number, minDist: number) => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tx < BORDER + 1 || ty < BORDER + 1 || tx >= W - BORDER - 1 || ty >= H - BORDER - 1) return false;
    for (const [x0, y0, x1, y1] of exclusions) if (tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) return false;
    for (let y = ty - 1; y <= ty + 1; y++) {
      for (let x = tx - 1; x <= tx + 1; x++) if (ground[y * W + x] !== Ground.Grass) return false;
    }
    return objects.every((o) => Math.hypot(o.x - px, (o.y - py) * 1.4) >= minDist);
  };
  const scatter = (type: ObjectType, count: number, minDist: number) => {
    let placed = 0;
    for (let attempt = 0; attempt < count * 40 && placed < count; attempt++) {
      const px = rng() * W * TILE;
      const py = rng() * H * TILE;
      if (isClear(px, py, minDist)) {
        place(type, px, py);
        placed++;
      }
    }
  };
  scatter('oak', 22, 30);
  scatter('pine', 8, 28);
  scatter('cherry', 3, 34);
  scatter('bush', 22, 20);
  scatter('berryBush', 8, 20);
  scatter('rock', 12, 18);

  // ---------- Collision grid ----------
  const blocked = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const g = ground[y * W + x];
      const edge = x < BORDER || y < BORDER || x >= W - BORDER || y >= H - BORDER;
      if (edge || g === Ground.Water || g === Ground.FlowerBed) blocked[y * W + x] = 1;
    }
  }

  return { width: W, height: H, tile: TILE, ground, blocked, objects };
}

export function objectBounds(o: PlacedObject): { x: number; y: number; w: number; h: number } | null {
  const c = OBJECTS[o.type].collider;
  if (!c) return null;
  const lift = c.lift ?? 0;
  return { x: o.x - c.w / 2, y: o.y - lift - c.h, w: c.w, h: c.h };
}
