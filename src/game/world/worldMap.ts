import type { Direction } from '../../shared/types';
import { TILE } from '../config';
import { Ground, isBlockingGround, type GroundKind } from './ground';
import { buildInteriors } from './mapgen/interiors';
import { MapBuilder } from './mapgen/builder';
import { buildOverworld, OVERWORLD_H, OVERWORLD_W } from './mapgen/overworld';
import { OBJECTS, type PlacedObject } from './objectCatalog';
import { Region, type RegionId } from './regions';

/**
 * The whole world lives in one coordinate space: the overworld on the left, the interiors
 * (cottage, cave) further right, separated by void. A player's zone therefore follows from
 * their position alone, which keeps the synced player record unchanged.
 *
 * Everything here is generated deterministically from a fixed seed, so both players build
 * exactly the same world locally. Only what changes at runtime goes through the network.
 */

export { Ground } from './ground';
export type { GroundKind } from './ground';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ZoneId = 'overworld' | 'house' | 'cave';

export interface ZoneDef {
  id: ZoneId;
  /** World pixels. */
  bounds: Rect;
  interior: boolean;
  ambient: 'sky' | 'house' | 'cave';
}

export interface Door {
  id: string;
  zone: ZoneId;
  /** Walking into this rect (world px) in direction `dir` uses the door. */
  trigger: Rect;
  dir: Direction;
  to: { x: number; y: number; dir: Direction; zone: ZoneId };
}

export interface IslandInfo {
  /** Where the two heart stones sit (world px, base centre). */
  stones: Array<{ x: number; y: number }>;
  /** Bridge planks shown once the island is unlocked (base centre, world px). */
  planks: Array<{ x: number; y: number }>;
}

/** Something the player can use with the interact key (E). */
export interface Interactable {
  id: string;
  kind: 'bin' | 'chest' | 'bed' | 'shop';
  /** World px point to stand near. */
  x: number;
  y: number;
  label: string;
  chest?: string;
  shop?: 'general' | 'flowers';
}

export interface WorldMap {
  variant: WorldVariant;
  width: number;
  height: number;
  tile: number;
  ground: Uint8Array;
  region: Uint8Array;
  /** 1 = impassable tile. */
  blocked: Uint8Array;
  /** 1 = sea tile that turns into a walkable bridge once Heart Island is unlocked. */
  lockedBridge: Uint8Array;
  /** 1 = animated tall grass grows here. */
  tallGrass: Uint8Array;
  objects: PlacedObject[];
  doors: Door[];
  zones: Record<ZoneId, ZoneDef>;
  island: IslandInfo;
  interactables: Interactable[];
  home: { x: number; y: number };
  overworld: { width: number; height: number };
}

export const WORLD_SEED = 20261205;

/**
 * 'classic' = worlds created before the start-from-scratch update (finished cottage, farm and
 * garden); 'wild' = new worlds: wild land, a tiny cabin, everything else is built by the couple.
 */
export type WorldVariant = 'classic' | 'wild';

const cached = new Map<WorldVariant, WorldMap>();
let currentVariant: WorldVariant = 'classic';

/** Chooses which map the next game uses (set before the game boots). */
export function setWorldVariant(v: WorldVariant): void {
  currentVariant = v;
}

export function getWorldVariant(): WorldVariant {
  return currentVariant;
}

export function getWorldMap(variant: WorldVariant = currentVariant): WorldMap {
  let map = cached.get(variant);
  if (!map) cached.set(variant, (map = generate(variant)));
  return map;
}

export function getSpawnPoint(slot: 0 | 1): { x: number; y: number } {
  const { home } = getWorldMap();
  return { x: home.x + (slot === 0 ? -14 : 14), y: home.y };
}

export function groundAt(map: WorldMap, tx: number, ty: number): GroundKind {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return Ground.Void;
  return map.ground[ty * map.width + tx] as GroundKind;
}

export function regionAt(map: WorldMap, tx: number, ty: number): RegionId {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return Region.Countryside;
  return map.region[ty * map.width + tx] as RegionId;
}

export function regionAtPx(map: WorldMap, x: number, y: number): RegionId {
  return regionAt(map, Math.floor(x / TILE), Math.floor(y / TILE));
}

export function zoneAt(map: WorldMap, x: number, y: number): ZoneId {
  for (const z of Object.values(map.zones)) {
    const b = z.bounds;
    if (z.id !== 'overworld' && x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h) return z.id;
  }
  return 'overworld';
}

export function isBlockedTile(map: WorldMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return true;
  return map.blocked[ty * map.width + tx] === 1;
}

export function objectColliders(o: PlacedObject): Rect[] {
  const cs = OBJECTS[o.type].colliders;
  if (!cs) return [];
  return cs.map((c) => {
    const dx = (c.dx ?? 0) * (o.flip ? -1 : 1);
    const lift = c.lift ?? 0;
    return { x: o.x + dx - c.w / 2, y: o.y - lift - c.h, w: c.w, h: c.h };
  });
}

function generate(variant: WorldVariant): WorldMap {
  const width = OVERWORLD_W + 54;
  const height = OVERWORLD_H;
  const b = new MapBuilder(width, height, WORLD_SEED);
  const wild = variant === 'wild';
  const over = buildOverworld(b, wild);
  const inside = buildInteriors(b, OVERWORLD_W + 8, wild);

  const blocked = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const edge = x < OVERWORLD_W && (x < 2 || y < 2 || x >= OVERWORLD_W - 2 || y >= OVERWORLD_H - 1);
      if (edge || b.extraBlocked[i] || isBlockingGround(b.ground[i])) blocked[i] = 1;
    }
  }

  // Doors link the overworld with the interiors.
  const doors: Door[] = [
    {
      id: 'house-in',
      zone: 'overworld',
      trigger: over.houseDoor,
      dir: 'up',
      to: { ...inside.houseArrival, dir: 'up', zone: 'house' },
    },
    {
      id: 'house-out',
      zone: 'house',
      trigger: inside.houseExit,
      dir: 'down',
      to: { ...over.houseOutside, dir: 'down', zone: 'overworld' },
    },
    {
      id: 'cave-in',
      zone: 'overworld',
      trigger: over.caveDoor,
      dir: 'up',
      to: { ...inside.caveArrival, dir: 'up', zone: 'cave' },
    },
    {
      id: 'cave-out',
      zone: 'cave',
      trigger: inside.caveExit,
      dir: 'down',
      to: { ...over.caveOutside, dir: 'down', zone: 'overworld' },
    },
  ];

  const interactables: Interactable[] = [];
  for (const o of b.objects) {
    const region = b.region[Math.floor((o.y - 4) / TILE) * width + Math.floor(o.x / TILE)];
    const id = `${o.type}-${o.x}-${o.y}`;
    if (o.type === 'shippingBin') interactables.push({ id, kind: 'bin', x: o.x, y: o.y + 4, label: 'Ship' });
    else if (o.type === 'bed') interactables.push({ id, kind: 'bed', x: o.x, y: o.y + 4, label: 'Sleep' });
    else if (o.type === 'chest' && region === Region.Farm) interactables.push({ id, kind: 'chest', chest: 'farm', x: o.x, y: o.y + 4, label: 'Chest' });
    else if (o.type === 'chest' && region === Region.HouseInside) interactables.push({ id, kind: 'chest', chest: 'home', x: o.x, y: o.y + 4, label: 'Chest' });
    else if (o.type === 'generalStore') interactables.push({ id, kind: 'shop', shop: 'general', x: o.x, y: o.y + 8, label: 'Shop' });
    else if (o.type === 'flowerShop') interactables.push({ id, kind: 'shop', shop: 'flowers', x: o.x, y: o.y + 8, label: 'Shop' });
  }

  return {
    variant,
    width,
    height,
    tile: TILE,
    interactables,
    ground: b.ground,
    region: b.region,
    blocked,
    lockedBridge: b.lockedBridge,
    tallGrass: b.tallGrass,
    objects: b.objects,
    doors,
    zones: {
      overworld: {
        id: 'overworld',
        bounds: { x: 0, y: 0, w: OVERWORLD_W * TILE, h: OVERWORLD_H * TILE },
        interior: false,
        ambient: 'sky',
      },
      house: { id: 'house', bounds: inside.houseBounds, interior: true, ambient: 'house' },
      cave: { id: 'cave', bounds: inside.caveBounds, interior: true, ambient: 'cave' },
    },
    island: over.island,
    home: over.home,
    overworld: { width: OVERWORLD_W, height: OVERWORLD_H },
  };
}
