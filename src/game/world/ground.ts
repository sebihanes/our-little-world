/** Ground kinds stored per tile in WorldMap.ground. */
export const Ground = {
  Grass: 0,
  Path: 1,
  Water: 2,
  Soil: 3,
  Cobble: 4,
  Dock: 5,
  FlowerBed: 6,
  Sea: 7,
  Sand: 8,
  Cliff: 9,
  Waterfall: 10,
  Bridge: 11,
  WoodFloor: 12,
  Wall: 13,
  CaveFloor: 14,
  CaveWall: 15,
  Void: 16,
  Stone: 17,
  CaveMouth: 18,
} as const;
export type GroundKind = (typeof Ground)[keyof typeof Ground];

const BLOCKING = new Set<number>([
  Ground.Water,
  Ground.Sea,
  Ground.Cliff,
  Ground.Waterfall,
  Ground.Wall,
  Ground.CaveWall,
  Ground.Void,
  Ground.FlowerBed,
  Ground.CaveMouth,
]);

export const isBlockingGround = (g: number): boolean => BLOCKING.has(g);
export const isWaterGround = (g: number): boolean => g === Ground.Water || g === Ground.Sea || g === Ground.Waterfall;
/** Ground you walk on outdoors with natural grass edges. */
export const isSoftGround = (g: number): boolean => g === Ground.Grass;

/** Visual flavour of grass and decorations; derived from the region. */
export const Biome = {
  Normal: 0,
  Forest: 1,
  Meadow: 2,
  Garden: 3,
  Beach: 4,
  Plateau: 5,
} as const;
export type BiomeKind = (typeof Biome)[keyof typeof Biome];
