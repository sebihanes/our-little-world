/**
 * Everything the farm economy knows about: crops, items, tools, recipes and prices.
 *
 * Balance goals: relaxing, no grind. Grow times are in real minutes while watered (dry soil
 * grows at half speed, rain counts as watering). Profit per minute rises gently with longer
 * crops, regrowing crops reward patience, and the starter kit pays for itself on the first
 * harvest.
 */

export type CropKind = 'veg' | 'fruit' | 'flower' | 'grain';

/** How the plant and its produce are drawn. */
export type CropShape = 'root' | 'leafy' | 'bulb' | 'vine' | 'tall' | 'big' | 'bush' | 'flower' | 'grain' | 'spiky';

export interface CropDef {
  id: string;
  name: string;
  kind: CropKind;
  shape: CropShape;
  seedPrice: number;
  sellPrice: number;
  /** Minutes from seed to harvest while watered. */
  growMin: number;
  /** Regrowing crops come back after this many (watered) minutes. */
  regrowMin?: number;
  /** Produce per harvest [min, max]. */
  yield: [number, number];
  leaf: string;
  leafDark: string;
  produce: string;
  produceDark: string;
  produceLight: string;
  /** Raw produce that can be eaten restores this much energy. */
  energy?: number;
}

const crop = (c: CropDef): CropDef => c;

export const CROPS: CropDef[] = [
  // ---------------- vegetables
  crop({ id: 'turnip', name: 'Turnip', kind: 'veg', shape: 'root', seedPrice: 15, sellPrice: 35, growMin: 3, yield: [1, 1], leaf: '#6fbf5a', leafDark: '#3f8a3c', produce: '#f2e6f0', produceDark: '#b974b0', produceLight: '#ffffff' }),
  crop({ id: 'radish', name: 'Radish', kind: 'veg', shape: 'root', seedPrice: 20, sellPrice: 45, growMin: 4, yield: [1, 1], leaf: '#7cc45f', leafDark: '#468f3e', produce: '#e0475a', produceDark: '#9c2338', produceLight: '#ff8a96' }),
  crop({ id: 'carrot', name: 'Carrot', kind: 'veg', shape: 'root', seedPrice: 25, sellPrice: 55, growMin: 5, yield: [1, 1], leaf: '#5fb34c', leafDark: '#357d35', produce: '#f08a2c', produceDark: '#b85a17', produceLight: '#ffc06a', energy: 8 }),
  crop({ id: 'lettuce', name: 'Lettuce', kind: 'veg', shape: 'leafy', seedPrice: 30, sellPrice: 65, growMin: 6, yield: [1, 1], leaf: '#8fd46a', leafDark: '#4e9a43', produce: '#a6e07a', produceDark: '#5ea64a', produceLight: '#d9f7b0' }),
  crop({ id: 'potato', name: 'Potato', kind: 'veg', shape: 'bulb', seedPrice: 35, sellPrice: 40, growMin: 8, yield: [2, 3], leaf: '#6aa84f', leafDark: '#3e7a38', produce: '#c99a5b', produceDark: '#8a6234', produceLight: '#e8c48a' }),
  crop({ id: 'beet', name: 'Beet', kind: 'veg', shape: 'root', seedPrice: 40, sellPrice: 95, growMin: 9, yield: [1, 1], leaf: '#5a9e4a', leafDark: '#7a2a48', produce: '#9c2a5a', produceDark: '#5e1638', produceLight: '#d0548a' }),
  crop({ id: 'tomato', name: 'Tomato', kind: 'veg', shape: 'vine', seedPrice: 60, sellPrice: 30, growMin: 10, regrowMin: 4, yield: [2, 3], leaf: '#4f9e45', leafDark: '#2f6e32', produce: '#e8402e', produceDark: '#a32418', produceLight: '#ff8a6a', energy: 6 }),
  crop({ id: 'pepper', name: 'Bell Pepper', kind: 'veg', shape: 'bush', seedPrice: 70, sellPrice: 40, growMin: 12, regrowMin: 5, yield: [2, 2], leaf: '#4c9a42', leafDark: '#2d6a30', produce: '#f2c12e', produceDark: '#b5820f', produceLight: '#ffe27a' }),
  crop({ id: 'eggplant', name: 'Eggplant', kind: 'veg', shape: 'bush', seedPrice: 60, sellPrice: 50, growMin: 12, regrowMin: 5, yield: [1, 2], leaf: '#5a9a4a', leafDark: '#356a35', produce: '#7a4fb0', produceDark: '#4a2a78', produceLight: '#b48ae0' }),
  crop({ id: 'corn', name: 'Corn', kind: 'veg', shape: 'tall', seedPrice: 80, sellPrice: 60, growMin: 14, regrowMin: 6, yield: [1, 2], leaf: '#7cbf4a', leafDark: '#4a8a32', produce: '#f5d34a', produceDark: '#c29a1a', produceLight: '#fff09a' }),
  crop({ id: 'cauliflower', name: 'Cauliflower', kind: 'veg', shape: 'leafy', seedPrice: 90, sellPrice: 230, growMin: 16, yield: [1, 1], leaf: '#6fae5a', leafDark: '#3e7a3c', produce: '#f6f0dc', produceDark: '#cfc09a', produceLight: '#ffffff' }),
  crop({ id: 'pumpkin', name: 'Pumpkin', kind: 'veg', shape: 'big', seedPrice: 120, sellPrice: 330, growMin: 20, yield: [1, 1], leaf: '#5a9e45', leafDark: '#34702f', produce: '#f08a24', produceDark: '#b0560e', produceLight: '#ffb85a' }),
  // ---------------- fruits
  crop({ id: 'strawberry', name: 'Strawberry', kind: 'fruit', shape: 'bush', seedPrice: 50, sellPrice: 30, growMin: 8, regrowMin: 3, yield: [1, 2], leaf: '#4fae4a', leafDark: '#2e7a36', produce: '#e8344a', produceDark: '#a01a30', produceLight: '#ff8090', energy: 10 }),
  crop({ id: 'blueberry', name: 'Blueberry', kind: 'fruit', shape: 'bush', seedPrice: 80, sellPrice: 22, growMin: 12, regrowMin: 3, yield: [3, 4], leaf: '#4e9a52', leafDark: '#2d6a3a', produce: '#4a6fd0', produceDark: '#2a3f8a', produceLight: '#8aaaf5', energy: 8 }),
  crop({ id: 'cranberry', name: 'Cranberry', kind: 'fruit', shape: 'bush', seedPrice: 90, sellPrice: 25, growMin: 14, regrowMin: 4, yield: [3, 4], leaf: '#5a8e4a', leafDark: '#355e30', produce: '#c42a3a', produceDark: '#7e1424', produceLight: '#ef6a78', energy: 6 }),
  crop({ id: 'grape', name: 'Grapes', kind: 'fruit', shape: 'vine', seedPrice: 100, sellPrice: 45, growMin: 16, regrowMin: 5, yield: [2, 3], leaf: '#5a9e3f', leafDark: '#336a2c', produce: '#8a4fc0', produceDark: '#552a80', produceLight: '#c08af0', energy: 8 }),
  crop({ id: 'melon', name: 'Melon', kind: 'fruit', shape: 'big', seedPrice: 110, sellPrice: 300, growMin: 18, yield: [1, 1], leaf: '#5fa84a', leafDark: '#35753a', produce: '#c6e07a', produceDark: '#7fa040', produceLight: '#eaf7b0', energy: 25 }),
  crop({ id: 'pineapple', name: 'Pineapple', kind: 'fruit', shape: 'spiky', seedPrice: 130, sellPrice: 380, growMin: 22, yield: [1, 1], leaf: '#4f9e5a', leafDark: '#2d6a40', produce: '#f2b82e', produceDark: '#a8700f', produceLight: '#ffe07a', energy: 25 }),
  crop({ id: 'watermelon', name: 'Watermelon', kind: 'fruit', shape: 'big', seedPrice: 140, sellPrice: 420, growMin: 24, yield: [1, 1], leaf: '#4a9a45', leafDark: '#2a6a30', produce: '#3f9a4a', produceDark: '#1f5e2a', produceLight: '#7ad07a', energy: 30 }),
  // ---------------- flowers
  crop({ id: 'tulip', name: 'Tulip', kind: 'flower', shape: 'flower', seedPrice: 20, sellPrice: 45, growMin: 4, yield: [1, 1], leaf: '#6fbf5a', leafDark: '#3f8a3c', produce: '#ff5a8a', produceDark: '#c22a5a', produceLight: '#ffa6c4' }),
  crop({ id: 'daisy', name: 'Daisy', kind: 'flower', shape: 'flower', seedPrice: 25, sellPrice: 58, growMin: 5, yield: [1, 1], leaf: '#74c060', leafDark: '#3e8a3e', produce: '#fbf6ea', produceDark: '#d0c6b0', produceLight: '#ffe27a' }),
  crop({ id: 'poppy', name: 'Poppy', kind: 'flower', shape: 'flower', seedPrice: 35, sellPrice: 85, growMin: 7, yield: [1, 1], leaf: '#6aae55', leafDark: '#3a7a3a', produce: '#e8442e', produceDark: '#a8200f', produceLight: '#3b2733' }),
  crop({ id: 'lavender', name: 'Lavender', kind: 'flower', shape: 'grain', seedPrice: 45, sellPrice: 110, growMin: 9, yield: [1, 1], leaf: '#7aa870', leafDark: '#4a7a48', produce: '#9a7ae0', produceDark: '#6248a8', produceLight: '#c8b4ff' }),
  crop({ id: 'sunflower', name: 'Sunflower', kind: 'flower', shape: 'tall', seedPrice: 60, sellPrice: 150, growMin: 12, yield: [1, 1], leaf: '#6aae4a', leafDark: '#3e7a32', produce: '#ffd23a', produceDark: '#c48a10', produceLight: '#6a3a1a' }),
  crop({ id: 'rose', name: 'Rose', kind: 'flower', shape: 'flower', seedPrice: 80, sellPrice: 200, growMin: 15, yield: [1, 1], leaf: '#4f8e45', leafDark: '#2e5e30', produce: '#d42a4a', produceDark: '#8a1028', produceLight: '#ff7a96' }),
  // ---------------- grain
  crop({ id: 'wheat', name: 'Wheat', kind: 'grain', shape: 'grain', seedPrice: 10, sellPrice: 25, growMin: 5, yield: [1, 2], leaf: '#9cc45a', leafDark: '#6a9a3a', produce: '#e8c65a', produceDark: '#b08a2a', produceLight: '#fff0a6' }),
];

export const CROP_BY_ID: Record<string, CropDef> = Object.fromEntries(CROPS.map((c) => [c.id, c]));

// ------------------------------------------------------------------ items

export type ItemKind = 'produce' | 'seed' | 'material' | 'food' | 'crafted' | 'placeable';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  /** Price when sold; 0 = cannot be sold. */
  sell: number;
  /** Energy restored when eaten. */
  energy?: number;
  description: string;
  /** For seeds: which crop they grow. */
  crop?: string;
}

export const SEED_PREFIX = 'seed_';
export const seedId = (cropId: string) => `${SEED_PREFIX}${cropId}`;

const items: ItemDef[] = [];
for (const c of CROPS) {
  items.push({
    id: c.id,
    name: c.name,
    kind: c.energy ? 'food' : 'produce',
    sell: c.sellPrice,
    energy: c.energy,
    description: c.energy ? `Fresh from the farm. Restores ${c.energy} energy.` : 'Fresh from the farm.',
  });
  items.push({
    id: seedId(c.id),
    name: `${c.name} Seeds`,
    kind: 'seed',
    sell: Math.floor(c.seedPrice / 2),
    crop: c.id,
    description: `Grows in ${c.growMin} min when watered${c.regrowMin ? `, then every ${c.regrowMin} min` : ''}.`,
  });
}
items.push(
  { id: 'wood', name: 'Wood', kind: 'material', sell: 4, description: 'Chopped from trees in the woods.' },
  { id: 'stone', name: 'Stone', kind: 'material', sell: 3, description: 'Broken from rocks.' },
  { id: 'copper', name: 'Copper Ore', kind: 'material', sell: 15, description: 'Found in Moonstone Cave.' },
  { id: 'iron', name: 'Iron Ore', kind: 'material', sell: 30, description: 'Deep in the cave. Needs a copper pickaxe.' },
  { id: 'gold', name: 'Gold Ore', kind: 'material', sell: 60, description: 'Rare and shiny. Needs an iron pickaxe.' },
  { id: 'crystal', name: 'Moon Crystal', kind: 'material', sell: 45, description: 'Glows softly, even in your pocket.' },
  { id: 'fertilizer', name: 'Fertilizer', kind: 'placeable', sell: 10, description: 'Use on a tilled plot: its crop grows 30% faster.' },
  { id: 'sprinkler', name: 'Sprinkler', kind: 'placeable', sell: 60, description: 'Place on a tilled plot: waters the 8 plots around it forever.' },
  { id: 'salad', name: 'Garden Salad', kind: 'food', sell: 220, energy: 50, description: 'Crunchy and fresh. Restores 50 energy.' },
  { id: 'jam', name: 'Berry Jam', kind: 'food', sell: 150, energy: 40, description: 'Sweet! Restores 40 energy.' },
  { id: 'pie', name: 'Pumpkin Pie', kind: 'food', sell: 520, energy: 80, description: 'Tastes like autumn. Restores 80 energy.' },
  { id: 'bouquet', name: 'Bouquet', kind: 'crafted', sell: 520, description: 'Three flowers, one heart. Sells beautifully.' },
  { id: 'necklace', name: 'Crystal Necklace', kind: 'crafted', sell: 300, description: 'A little gift that sparkles.' },
);

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(items.map((i) => [i.id, i]));
export const ITEM_IDS = items.map((i) => i.id);

export function itemName(id: string): string {
  return ITEMS[id]?.name ?? id;
}

// ------------------------------------------------------------------ tools

export type ToolId = 'hoe' | 'can' | 'axe' | 'pick';
export const TOOLS: ToolId[] = ['hoe', 'can', 'axe', 'pick'];
export const TOOL_NAMES: Record<ToolId, string> = { hoe: 'Hoe', can: 'Watering Can', axe: 'Axe', pick: 'Pickaxe' };
export const TOOL_LEVEL_NAMES = ['', 'Basic', 'Copper', 'Iron', 'Gold'];
export const MAX_TOOL_LEVEL = 4;

/** Cost to reach level 2, 3 and 4. */
export const TOOL_UPGRADES: Record<number, { coins: number; items: Record<string, number> }> = {
  2: { coins: 250, items: { copper: 5 } },
  3: { coins: 800, items: { iron: 5 } },
  4: { coins: 2000, items: { gold: 5, crystal: 1 } },
};

export const CAN_CAPACITY = [0, 20, 40, 70, 100];

/** Energy each use costs, by tool level (higher levels are lighter to swing). */
export const TOOL_ENERGY: Record<ToolId, number[]> = {
  hoe: [0, 2, 2, 2, 2],
  can: [0, 1, 1, 1, 1],
  axe: [0, 3, 3, 2, 2],
  pick: [0, 3, 3, 2, 2],
};

/** Offsets (in tiles, for a player facing down) affected by the hoe / can at each level. */
export function toolArea(level: number): Array<[number, number]> {
  if (level <= 1) return [[0, 0]];
  if (level === 2) return [[0, 0], [0, 1], [0, 2]];
  const rows = level === 3 ? 3 : 5;
  const out: Array<[number, number]> = [];
  for (let f = 0; f < rows; f++) for (let s = -1; s <= 1; s++) out.push([s, f]);
  return out;
}

// ------------------------------------------------------------------ resource nodes

export type NodeKind = 'tree' | 'rock' | 'copper' | 'iron' | 'gold' | 'crystal';

export interface NodeDef {
  tool: 'axe' | 'pick';
  /** Minimum tool level. */
  minLevel: number;
  /** Hits needed with a basic tool; each upgrade removes one (min 1). */
  hits: number;
  respawnMin: number;
  drops: Array<{ item: string; min: number; max: number; chance?: number }>;
}

export const NODES: Record<NodeKind, NodeDef> = {
  tree: { tool: 'axe', minLevel: 1, hits: 4, respawnMin: 60, drops: [{ item: 'wood', min: 3, max: 5 }] },
  rock: { tool: 'pick', minLevel: 1, hits: 3, respawnMin: 30, drops: [{ item: 'stone', min: 2, max: 3 }, { item: 'copper', min: 1, max: 1, chance: 0.12 }] },
  copper: { tool: 'pick', minLevel: 1, hits: 4, respawnMin: 40, drops: [{ item: 'copper', min: 1, max: 3 }, { item: 'stone', min: 1, max: 1 }] },
  iron: { tool: 'pick', minLevel: 2, hits: 5, respawnMin: 45, drops: [{ item: 'iron', min: 1, max: 2 }, { item: 'stone', min: 1, max: 1 }] },
  gold: { tool: 'pick', minLevel: 3, hits: 6, respawnMin: 60, drops: [{ item: 'gold', min: 1, max: 2 }] },
  crystal: { tool: 'pick', minLevel: 1, hits: 3, respawnMin: 50, drops: [{ item: 'crystal', min: 1, max: 1 }] },
};

// ------------------------------------------------------------------ crafting

export interface Recipe {
  id: string;
  makes: string;
  count: number;
  needs: Record<string, number>;
}

export const RECIPES: Recipe[] = [
  { id: 'fertilizer', makes: 'fertilizer', count: 2, needs: { wood: 1, stone: 2 } },
  { id: 'sprinkler', makes: 'sprinkler', count: 1, needs: { copper: 2, iron: 1, stone: 4 } },
  { id: 'salad', makes: 'salad', count: 1, needs: { lettuce: 1, tomato: 1, carrot: 1 } },
  { id: 'jam', makes: 'jam', count: 1, needs: { strawberry: 2, blueberry: 2 } },
  { id: 'pie', makes: 'pie', count: 1, needs: { pumpkin: 1, wheat: 3 } },
  { id: 'bouquet', makes: 'bouquet', count: 1, needs: { tulip: 1, rose: 1, sunflower: 1 } },
  { id: 'necklace', makes: 'necklace', count: 1, needs: { crystal: 2, gold: 1 } },
];

// ------------------------------------------------------------------ shops

export type ShopId = 'general' | 'flowers';

export const SHOPS: Record<ShopId, { name: string; seeds: string[]; buys: boolean; upgrades: boolean }> = {
  general: {
    name: 'Maple General Store',
    seeds: CROPS.filter((c) => c.kind !== 'flower').map((c) => c.id),
    buys: true,
    upgrades: true,
  },
  flowers: {
    name: 'Petal & Stem',
    seeds: CROPS.filter((c) => c.kind === 'flower').map((c) => c.id),
    buys: true,
    upgrades: false,
  },
};

// ------------------------------------------------------------------ balance constants

export const START_COINS = 500;
export const STARTER_ITEMS: Record<string, number> = {
  [seedId('turnip')]: 10,
  [seedId('carrot')]: 5,
  [seedId('tulip')]: 5,
  [seedId('strawberry')]: 3,
};
export const MAX_ENERGY = 100;
/** Energy regenerates by 1 every this many ms (also while offline). */
export const ENERGY_REGEN_MS = 9000;
export const STACK_MAX = 999;
/** Watering keeps a plot wet for this long. */
export const WATER_MS = 24 * 60 * 1000;
/** Rules cap on one wallet change; bigger sales are split. */
export const MAX_WALLET_STEP = 40000;
export const FERTILIZER_BONUS = 1.3;

export const CHESTS = { home: 'Home Chest', farm: 'Farm Chest' } as const;
export type ChestId = keyof typeof CHESTS;
