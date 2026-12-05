/**
 * Every static world object. Each entry describes the texture size, the collision footprint at
 * the base of the sprite, the light it emits, its baked ground shadow and how it is layered.
 * Adding an object kind = one entry here + one draw function in art/objectArt.ts.
 */

export const OBJECT_TYPES = [
  // trees
  'oak',
  'oakDark',
  'pine',
  'birch',
  'cherry',
  'maple',
  'willow',
  'palm',
  'appleTree',
  'magicTree',
  'ancientTree',
  // plants and rocks
  'bush',
  'berryBush',
  'roseBush',
  'hedge',
  'rock',
  'rockLarge',
  'mossRock',
  'stump',
  'log',
  'mushroomGlow',
  'mushroomRed',
  'reeds',
  'fern',
  'lavender',
  'sunflower',
  // buildings
  'cottage',
  'barn',
  'bakery',
  'flowerShop',
  'generalStore',
  'cafe',
  'villageHouseA',
  'villageHouseB',
  'lighthouse',
  'caveEntrance',
  // props
  'fountain',
  'well',
  'marketStall',
  'noticeBoard',
  'signpost',
  'lamp',
  'lantern',
  'bench',
  'picnicBlanket',
  'basket',
  'roseArch',
  'fenceH',
  'fenceV',
  'mailbox',
  'scarecrow',
  'hayBale',
  'trough',
  'crate',
  'barrel',
  'cabbage',
  'pumpkin',
  'wheat',
  'carrot',
  'beachUmbrella',
  'beachTowel',
  'campfire',
  'logSeat',
  'rowboat',
  'driftwood',
  'heartStone',
  'bridgePlank',
  // interior
  'bed',
  'nightstand',
  'fireplace',
  'bookshelf',
  'sofa',
  'rugHeart',
  'table',
  'chair',
  'kitchen',
  'plantPot',
  'window',
  'picture',
  'doormat',
  'floorLamp',
  'dresser',
  // cave
  'crystalBlue',
  'crystalPink',
  'stalagmite',
  'caveRock',
  'altar',
  'chest',
  'shippingBin',
  'oreCopper',
  'oreIron',
  'oreGold',
  // start-from-scratch world
  'cabin',
  'coop',
  'greenhouse',
  'pond',
  'woodPath',
  'stonePath',
  'weed',
  'rockfall',
  'woodWall',
] as const;

export type ObjectType = (typeof OBJECT_TYPES)[number];

export interface LightDef {
  dx: number;
  dy: number;
  radius: number;
  /** 0xRRGGBB */
  color: number;
  intensity?: number;
  flicker?: boolean;
}

export type ShadowDef =
  | { kind: 'ellipse'; rx: number; ry: number; dx?: number; dy?: number }
  | { kind: 'rect'; w: number; h: number; dx?: number; dy?: number };

export interface ColliderDef {
  w: number;
  h: number;
  dx?: number;
  /** Raise the box above the sprite's base by this many px. */
  lift?: number;
}

export interface ObjectDef {
  width: number;
  height: number;
  colliders?: ColliderDef[];
  lights?: LightDef[];
  /** Baked into the ground texture, cast toward the lower right (sun from the upper left). */
  shadow?: ShadowDef;
  /** Drawn flat under characters instead of being y-sorted. */
  decal?: boolean;
  /** Animated: the texture is a horizontal strip of this many frames. */
  frames?: number;
  fps?: number;
  /** Becomes see-through while the local player walks behind it. */
  occludes?: boolean;
  /** Outline colour, or false for seamless pieces. */
  outline?: string | false;
}

const WARM = 0xffcf8a;
const FIRE = 0xff9a4a;
const tree = (w: number, h: number, rx: number, extra: Partial<ObjectDef> = {}): ObjectDef => ({
  width: w,
  height: h,
  colliders: [{ w: 10, h: 6 }],
  shadow: { kind: 'ellipse', rx, ry: Math.max(5, Math.round(rx * 0.38)), dx: Math.round(rx * 0.35), dy: -1 },
  occludes: true,
  ...extra,
});
const small = (w: number, h: number, cw: number, ch: number, extra: Partial<ObjectDef> = {}): ObjectDef => ({
  width: w,
  height: h,
  colliders: [{ w: cw, h: ch }],
  shadow: { kind: 'ellipse', rx: Math.ceil(w / 2), ry: Math.max(2, Math.round(h / 5)), dx: 2, dy: 0 },
  ...extra,
});
const deco = (w: number, h: number, extra: Partial<ObjectDef> = {}): ObjectDef => ({ width: w, height: h, ...extra });
const building = (w: number, h: number, cw: number, ch: number, lights: LightDef[], extra: Partial<ObjectDef> = {}): ObjectDef => ({
  width: w,
  height: h,
  colliders: [{ w: cw, h: ch, lift: 2 }],
  lights,
  shadow: { kind: 'rect', w: cw, h: 12, dx: 9, dy: 2 },
  occludes: true,
  ...extra,
});

export const OBJECTS: Record<ObjectType, ObjectDef> = {
  oak: tree(40, 48, 15),
  oakDark: tree(40, 48, 15),
  pine: tree(28, 52, 11, { colliders: [{ w: 8, h: 6 }] }),
  birch: tree(30, 50, 12, { colliders: [{ w: 8, h: 6 }] }),
  cherry: tree(40, 48, 15),
  maple: tree(40, 48, 15),
  willow: tree(52, 54, 20),
  palm: tree(40, 56, 14, { colliders: [{ w: 8, h: 6 }] }),
  appleTree: tree(36, 44, 13),
  magicTree: tree(40, 52, 15, { lights: [{ dx: 0, dy: -30, radius: 40, color: 0x8ff0d8, intensity: 0.55 }] }),
  ancientTree: tree(88, 104, 38, {
    colliders: [{ w: 30, h: 12 }],
    lights: [
      { dx: -22, dy: -56, radius: 36, color: 0x9cf2d8, intensity: 0.6 },
      { dx: 20, dy: -70, radius: 32, color: 0xd6a8ff, intensity: 0.5 },
    ],
  }),

  bush: small(20, 16, 16, 7),
  berryBush: small(20, 16, 16, 7),
  roseBush: small(20, 16, 16, 7),
  hedge: { width: 16, height: 24, colliders: [{ w: 16, h: 12 }], outline: false, shadow: { kind: 'rect', w: 16, h: 5, dx: 3, dy: 3 } },
  rock: small(16, 12, 12, 6),
  rockLarge: small(28, 20, 24, 9),
  mossRock: small(20, 16, 16, 7),
  stump: small(16, 12, 12, 6),
  log: small(30, 12, 26, 6),
  mushroomGlow: deco(12, 10, { lights: [{ dx: 0, dy: -5, radius: 18, color: 0x7fe8ff, intensity: 0.5 }] }),
  mushroomRed: deco(10, 10),
  reeds: deco(14, 18),
  fern: deco(16, 12),
  lavender: deco(14, 14),
  sunflower: deco(12, 26),

  cottage: building(112, 100, 98, 46, [
    { dx: -30, dy: -30, radius: 34, color: WARM, intensity: 0.8 },
    { dx: 30, dy: -30, radius: 34, color: WARM, intensity: 0.8 },
    { dx: 15, dy: -22, radius: 26, color: WARM, intensity: 0.7, flicker: true },
  ]),
  barn: building(88, 84, 80, 40, [{ dx: 0, dy: -50, radius: 26, color: WARM, intensity: 0.6 }]),
  bakery: building(88, 84, 80, 38, [
    { dx: -20, dy: -26, radius: 30, color: WARM },
    { dx: 22, dy: -26, radius: 30, color: WARM },
  ]),
  flowerShop: building(88, 84, 80, 38, [
    { dx: -20, dy: -26, radius: 30, color: WARM },
    { dx: 22, dy: -26, radius: 30, color: WARM },
  ]),
  generalStore: building(88, 84, 80, 38, [
    { dx: -20, dy: -26, radius: 30, color: WARM },
    { dx: 22, dy: -26, radius: 30, color: WARM },
  ]),
  cafe: building(88, 84, 80, 38, [
    { dx: -20, dy: -26, radius: 30, color: WARM },
    { dx: 22, dy: -26, radius: 30, color: WARM },
    { dx: 0, dy: -6, radius: 40, color: WARM, intensity: 0.5 },
  ]),
  villageHouseA: building(72, 72, 64, 34, [{ dx: -14, dy: -22, radius: 26, color: WARM }]),
  villageHouseB: building(72, 72, 64, 34, [{ dx: 14, dy: -22, radius: 26, color: WARM }]),
  lighthouse: building(44, 112, 30, 18, [{ dx: 0, dy: -94, radius: 90, color: 0xfff0b0, intensity: 1 }], {
    shadow: { kind: 'rect', w: 30, h: 10, dx: 8, dy: 2 },
  }),
  caveEntrance: deco(56, 44),

  fountain: {
    width: 56,
    height: 44,
    colliders: [{ w: 50, h: 20, lift: 2 }],
    frames: 4,
    fps: 6,
    shadow: { kind: 'ellipse', rx: 27, ry: 8, dx: 4, dy: -4 },
  },
  well: small(26, 32, 22, 12),
  marketStall: small(44, 40, 40, 8, { lights: [{ dx: 0, dy: -24, radius: 30, color: WARM, intensity: 0.5 }] }),
  noticeBoard: small(26, 30, 22, 5),
  signpost: small(16, 24, 4, 4),
  lamp: small(12, 32, 4, 3, { lights: [{ dx: 0, dy: -26, radius: 46, color: WARM, intensity: 0.95 }] }),
  lantern: small(10, 22, 4, 3, { lights: [{ dx: 0, dy: -16, radius: 32, color: 0xffb3c8, intensity: 0.85 }] }),
  bench: small(28, 18, 26, 6),
  picnicBlanket: deco(44, 30, { decal: true }),
  basket: small(14, 12, 10, 5),
  roseArch: {
    width: 44,
    height: 48,
    colliders: [
      { w: 6, h: 6, dx: -18 },
      { w: 6, h: 6, dx: 18 },
    ],
    shadow: { kind: 'rect', w: 40, h: 4, dx: 5, dy: 2 },
  },
  fenceH: { width: 16, height: 14, colliders: [{ w: 16, h: 5 }], outline: false },
  fenceV: { width: 8, height: 20, colliders: [{ w: 6, h: 16 }], outline: false },
  mailbox: small(12, 20, 6, 4),
  scarecrow: small(22, 34, 6, 4),
  hayBale: small(20, 16, 18, 8),
  trough: small(26, 14, 24, 7),
  crate: small(14, 15, 12, 7),
  barrel: small(12, 16, 10, 6),
  cabbage: deco(12, 10),
  pumpkin: deco(14, 12),
  wheat: deco(12, 18),
  carrot: deco(10, 10),
  beachUmbrella: { width: 36, height: 44, colliders: [{ w: 4, h: 4 }], shadow: { kind: 'ellipse', rx: 16, ry: 6, dx: 6, dy: 2 } },
  beachTowel: deco(20, 30, { decal: true }),
  campfire: {
    width: 22,
    height: 22,
    colliders: [{ w: 14, h: 6 }],
    frames: 4,
    fps: 8,
    lights: [{ dx: 0, dy: -8, radius: 70, color: FIRE, intensity: 1, flicker: true }],
  },
  logSeat: small(26, 12, 22, 5),
  rowboat: deco(44, 20, { decal: true }),
  driftwood: deco(24, 8, { decal: true }),
  heartStone: deco(20, 16, { decal: true }),
  bridgePlank: deco(32, 16, { decal: true, outline: false }),

  bed: { width: 36, height: 44, colliders: [{ w: 34, h: 30 }] },
  nightstand: { width: 14, height: 18, colliders: [{ w: 12, h: 8 }], lights: [{ dx: 0, dy: -14, radius: 22, color: WARM, intensity: 0.6 }] },
  fireplace: {
    width: 44,
    height: 48,
    colliders: [{ w: 40, h: 10 }],
    frames: 4,
    fps: 8,
    lights: [{ dx: 0, dy: -12, radius: 80, color: FIRE, intensity: 1, flicker: true }],
  },
  bookshelf: { width: 32, height: 42, colliders: [{ w: 30, h: 10 }] },
  sofa: { width: 44, height: 26, colliders: [{ w: 40, h: 10 }] },
  rugHeart: deco(56, 36, { decal: true }),
  table: { width: 34, height: 26, colliders: [{ w: 30, h: 10 }] },
  chair: { width: 12, height: 18, colliders: [{ w: 10, h: 5 }] },
  kitchen: { width: 52, height: 36, colliders: [{ w: 50, h: 12 }] },
  plantPot: { width: 14, height: 22, colliders: [{ w: 10, h: 5 }] },
  window: deco(26, 22, { lights: [{ dx: 0, dy: -10, radius: 34, color: 0xfff4d6, intensity: 0.45 }] }),
  picture: deco(18, 16),
  doormat: deco(24, 10, { decal: true }),
  floorLamp: { width: 12, height: 30, colliders: [{ w: 6, h: 4 }], lights: [{ dx: 0, dy: -24, radius: 42, color: WARM, intensity: 0.9 }] },
  dresser: { width: 30, height: 26, colliders: [{ w: 28, h: 9 }] },

  crystalBlue: small(16, 26, 10, 6, { lights: [{ dx: 0, dy: -12, radius: 44, color: 0x7fd6ff, intensity: 0.9 }] }),
  crystalPink: small(16, 26, 10, 6, { lights: [{ dx: 0, dy: -12, radius: 44, color: 0xff8fd0, intensity: 0.9 }] }),
  stalagmite: small(14, 22, 8, 5),
  caveRock: small(22, 16, 18, 7),
  altar: small(44, 34, 40, 12, { lights: [{ dx: 0, dy: -20, radius: 60, color: 0xff9fd6, intensity: 1 }] }),
  chest: small(20, 16, 16, 7),
  shippingBin: small(24, 20, 22, 8),
  oreCopper: small(18, 16, 14, 6),
  oreIron: small(18, 16, 14, 6),
  oreGold: small(18, 16, 14, 6, { lights: [{ dx: 0, dy: -6, radius: 18, color: 0xffd86a, intensity: 0.35 }] }),
  cabin: building(64, 64, 52, 26, [
    { dx: -16, dy: -16, radius: 26, color: WARM, intensity: 0.7 },
    { dx: 16, dy: -16, radius: 26, color: WARM, intensity: 0.7 },
  ]),
  coop: building(56, 48, 48, 22, [{ dx: 0, dy: -12, radius: 18, color: WARM, intensity: 0.4 }]),
  greenhouse: building(72, 64, 62, 30, [{ dx: 0, dy: -20, radius: 34, color: 0xd8fff0, intensity: 0.4 }]),
  pond: { width: 52, height: 36, colliders: [{ w: 46, h: 26, lift: 3 }] },
  woodPath: deco(16, 16, { decal: true, outline: false }),
  stonePath: deco(16, 16, { decal: true, outline: false }),
  weed: deco(14, 12),
  rockfall: { width: 32, height: 40, colliders: [{ w: 32, h: 14 }] },
  woodWall: { width: 16, height: 36, colliders: [{ w: 16, h: 16 }], outline: false },
};

export interface PlacedObject {
  type: ObjectType;
  /** Base centre, in world pixels. */
  x: number;
  y: number;
  /** Mirror horizontally (variety for trees and props). */
  flip?: boolean;
}
