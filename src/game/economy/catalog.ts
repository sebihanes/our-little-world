/**
 * Everything the farm economy knows about: crops, items, tools, recipes and prices.
 *
 * Balance goals: relaxing, no grind. Grow times are in real minutes while watered (dry soil
 * grows at half speed, rain counts as watering). Profit per minute rises gently with longer
 * crops, regrowing crops reward patience, and the starter kit pays for itself on the first
 * harvest.
 */

import { BUILDABLES, FISH, type Skill } from './content';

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
  /** World level needed to buy and plant it (also enforced by the database rules). */
  level?: number;
  /** Only grows near a greenhouse. */
  greenhouse?: boolean;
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

CROPS.push(
  crop({ id: 'starfruit', name: 'Starfruit', kind: 'fruit', shape: 'vine', seedPrice: 220, sellPrice: 140, growMin: 26, regrowMin: 8, yield: [2, 3], leaf: '#5aa84a', leafDark: '#2f6a32', produce: '#ffe14a', produceDark: '#c49a10', produceLight: '#fff7b0', energy: 20, greenhouse: true }),
  crop({ id: 'moonmelon', name: 'Moon Melon', kind: 'fruit', shape: 'big', seedPrice: 400, sellPrice: 1400, growMin: 40, yield: [1, 1], leaf: '#5a8ec0', leafDark: '#2f5a8a', produce: '#c8b4ff', produceDark: '#7a5ac0', produceLight: '#f0e8ff', energy: 50, greenhouse: true }),
);

/** World level at which each crop's seeds can be bought and planted. Mirrored in database.rules.json. */
export const CROP_LEVELS: Record<string, number> = {
  turnip: 1, carrot: 1, potato: 1,
  radish: 2, tulip: 2,
  lettuce: 3, strawberry: 3, daisy: 3,
  wheat: 4, beet: 4,
  poppy: 5, tomato: 5,
  pepper: 6, eggplant: 6,
  blueberry: 7, corn: 7, lavender: 7,
  cauliflower: 8, sunflower: 8,
  pumpkin: 10, grape: 10,
  melon: 12, cranberry: 12, rose: 12,
  pineapple: 15, watermelon: 15,
  starfruit: 18, moonmelon: 22,
};
for (const c of CROPS) {
  c.level = CROP_LEVELS[c.id] ?? 1;
  if (c.id === 'pineapple' || c.id === 'watermelon') c.greenhouse = true;
}

export const CROP_BY_ID: Record<string, CropDef> = Object.fromEntries(CROPS.map((c) => [c.id, c]));

// ------------------------------------------------------------------ items

export type ItemKind = 'produce' | 'seed' | 'material' | 'food' | 'crafted' | 'placeable' | 'fish' | 'animal';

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
  // gathered in the wild
  { id: 'fiber', name: 'Fiber', kind: 'material', sell: 1, description: 'Pulled from weeds. Good for rope and crafts.' },
  { id: 'wildberry', name: 'Wild Berries', kind: 'food', sell: 12, energy: 6, description: 'Picked from wild berry bushes. Restores 6 energy.' },
  { id: 'mushroom', name: 'Forest Mushroom', kind: 'food', sell: 20, energy: 8, description: 'Found in the woods. Restores 8 energy.' },
  { id: 'apple', name: 'Apple', kind: 'food', sell: 20, energy: 10, description: 'Crisp and sweet. Restores 10 energy.' },
  // animal products
  { id: 'egg', name: 'Egg', kind: 'animal', sell: 40, description: 'Laid by your chickens.' },
  { id: 'milk', name: 'Milk', kind: 'animal', sell: 90, description: 'Fresh from your cows.' },
  { id: 'wool', name: 'Alpaca Wool', kind: 'animal', sell: 300, description: 'Unbelievably soft.' },
  // cooking
  { id: 'berrymix', name: 'Berry Mix', kind: 'food', sell: 60, energy: 30, description: 'A handful of the forest. Restores 30 energy.' },
  { id: 'grilledfish', name: 'Grilled Fish', kind: 'food', sell: 90, energy: 45, description: 'Smoky and simple. Restores 45 energy.' },
  { id: 'fishstew', name: 'Fish Stew', kind: 'food', sell: 200, energy: 60, description: 'Warms you right up. Restores 60 energy.' },
  { id: 'omelette', name: 'Omelette', kind: 'food', sell: 120, energy: 40, description: 'Fluffy. Restores 40 energy.' },
  { id: 'cheese', name: 'Cheese', kind: 'food', sell: 260, energy: 30, description: 'Aged with love. Restores 30 energy.' },
  { id: 'cake', name: 'Strawberry Cake', kind: 'food', sell: 600, energy: 100, description: 'For special days. Restores 100 energy.' },
  // from wishes on shooting stars
  { id: 'stardust', name: 'Stardust', kind: 'material', sell: 25, description: 'Glittering dust left by a wish on a shooting star.' },
  { id: 'wishStar', name: 'Wish Star', kind: 'crafted', sell: 400, description: 'A little star that granted your wish. Still warm.' },
);

for (const f of FISH) {
  items.push({ id: f.id, name: f.name, kind: 'fish', sell: f.sell, description: `Caught in the ${f.water.join(' / ')}.` });
}
for (const d of BUILDABLES) {
  if (items.some((i) => i.id === d.id)) continue;
  items.push({ id: d.id, name: d.name, kind: 'placeable', sell: d.sell ?? 0, description: d.description });
}

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(items.map((i) => [i.id, i]));
export const ITEM_IDS = items.map((i) => i.id);

export function itemName(id: string): string {
  return ITEMS[id]?.name ?? id;
}

// ------------------------------------------------------------------ tools

export type ToolId = 'hoe' | 'can' | 'axe' | 'pick' | 'rod';
/** The four upgradeable tools; the fishing rod is bought separately. */
export const TOOLS: ToolId[] = ['hoe', 'can', 'axe', 'pick'];
export const TOOL_NAMES: Record<ToolId, string> = { hoe: 'Hoe', can: 'Watering Can', axe: 'Axe', pick: 'Pickaxe', rod: 'Fishing Rod' };
/** The fishing rod: world level and price at the General Store. */
export const ROD = { level: 2, coins: 150 };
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
  rod: [0, 2, 2, 2, 2],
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

export type NodeKind = 'tree' | 'rock' | 'copper' | 'iron' | 'gold' | 'crystal' | 'weed' | 'berry' | 'mushroom' | 'apple';

export interface NodeDef {
  /** 'any' = whatever is in hand (weeds, foraging). */
  tool: 'axe' | 'pick' | 'any';
  /** Foraged with the interact key instead of being destroyed. */
  forage?: boolean;
  /** Skill that earns the XP. */
  skill: Skill;
  xp: number;
  /** World level needed (deep cave veins). */
  worldLevel?: number;
  /** Minimum tool level. */
  minLevel: number;
  /** Hits needed with a basic tool; each upgrade removes one (min 1). */
  hits: number;
  respawnMin: number;
  drops: Array<{ item: string; min: number; max: number; chance?: number }>;
}

export const NODES: Record<NodeKind, NodeDef> = {
  tree: { tool: 'axe', skill: 'exploring', xp: 4, minLevel: 1, hits: 4, respawnMin: 60, drops: [{ item: 'wood', min: 3, max: 5 }] },
  rock: { tool: 'pick', skill: 'mining', xp: 3, minLevel: 1, hits: 3, respawnMin: 30, drops: [{ item: 'stone', min: 2, max: 3 }, { item: 'copper', min: 1, max: 1, chance: 0.12 }] },
  copper: { tool: 'pick', skill: 'mining', xp: 6, minLevel: 1, hits: 4, respawnMin: 40, drops: [{ item: 'copper', min: 1, max: 3 }, { item: 'stone', min: 1, max: 1 }] },
  iron: { tool: 'pick', skill: 'mining', xp: 10, minLevel: 2, worldLevel: 6, hits: 5, respawnMin: 45, drops: [{ item: 'iron', min: 1, max: 2 }, { item: 'stone', min: 1, max: 1 }] },
  gold: { tool: 'pick', skill: 'mining', xp: 16, minLevel: 3, worldLevel: 20, hits: 6, respawnMin: 60, drops: [{ item: 'gold', min: 1, max: 2 }] },
  crystal: { tool: 'pick', skill: 'mining', xp: 12, minLevel: 1, worldLevel: 12, hits: 3, respawnMin: 50, drops: [{ item: 'crystal', min: 1, max: 1 }] },
  weed: { tool: 'any', skill: 'farming', xp: 1, minLevel: 1, hits: 1, respawnMin: 0, drops: [{ item: 'fiber', min: 1, max: 2 }, { item: 'seed_turnip', min: 1, max: 1, chance: 0.08 }] },
  berry: { tool: 'any', forage: true, skill: 'exploring', xp: 3, minLevel: 1, hits: 1, respawnMin: 30, drops: [{ item: 'wildberry', min: 2, max: 4 }] },
  mushroom: { tool: 'any', forage: true, skill: 'exploring', xp: 4, minLevel: 1, hits: 1, respawnMin: 45, drops: [{ item: 'mushroom', min: 1, max: 1 }] },
  apple: { tool: 'any', forage: true, skill: 'exploring', xp: 3, minLevel: 1, hits: 1, respawnMin: 60, drops: [{ item: 'apple', min: 1, max: 3 }] },
};

// ------------------------------------------------------------------ crafting

export type RecipeCategory = 'basics' | 'cooking' | 'farm' | 'furniture' | 'decor' | 'buildings' | 'gifts';

export interface Recipe {
  id: string;
  makes: string;
  count: number;
  needs: Record<string, number>;
  /** Coins also needed (buildings). */
  coins?: number;
  /** World level that unlocks this blueprint. */
  level: number;
  /** A tutorial objective that must be finished first. */
  quest?: string;
  skill: 'crafting' | 'cooking';
  cat: RecipeCategory;
  xp: number;
}

const r = (id: string, level: number, cat: RecipeCategory, needs: Record<string, number>, extra: Partial<Recipe> = {}): Recipe => ({
  id,
  makes: id,
  count: 1,
  needs,
  level,
  cat,
  skill: cat === 'cooking' ? 'cooking' : 'crafting',
  xp: Math.max(3, Math.min(250, Math.round(level * 3 + Object.values(needs).reduce((a, b) => a + b, 0) / 2 + (extra.coins ?? 0) / 200))),
  ...extra,
});

export const RECIPES: Recipe[] = [
  // basics & farm
  r('chest', 1, 'basics', { wood: 10 }),
  r('shippingBin', 1, 'basics', { wood: 20, fiber: 4 }),
  r('fence', 1, 'farm', { wood: 3, fiber: 1 }, { count: 4 }),
  r('woodPath', 1, 'farm', { wood: 2 }, { count: 4 }),
  r('stonePath', 2, 'farm', { stone: 3 }, { count: 4 }),
  r('fertilizer', 2, 'farm', { wood: 1, stone: 2, fiber: 2 }, { count: 2 }),
  r('campfire', 2, 'decor', { wood: 10, stone: 6 }),
  r('scarecrow', 4, 'farm', { wood: 6, fiber: 6, wheat: 2 }),
  r('hayBale', 4, 'farm', { wheat: 8, fiber: 4 }),
  r('sprinkler', 6, 'farm', { copper: 2, iron: 1, stone: 4 }),
  r('trough', 8, 'farm', { wood: 15, stone: 5 }),
  // furniture
  r('table', 3, 'furniture', { wood: 12 }),
  r('chair', 3, 'furniture', { wood: 5 }),
  r('plantPot', 3, 'furniture', { stone: 4, fiber: 2 }),
  r('crate', 3, 'furniture', { wood: 6 }),
  r('barrel', 3, 'furniture', { wood: 8 }),
  r('bench', 3, 'furniture', { wood: 15 }),
  r('nightstand', 6, 'furniture', { wood: 10, copper: 1 }),
  r('dresser', 6, 'furniture', { wood: 25 }),
  r('bookshelf', 10, 'furniture', { wood: 30 }),
  r('sofa', 10, 'furniture', { wood: 30, fiber: 20 }),
  r('kitchen', 10, 'furniture', { wood: 20, stone: 30, copper: 10 }),
  r('fireplace', 30, 'furniture', { stone: 60, iron: 10 }, { coins: 2000 }),
  r('rugHeart', 30, 'furniture', { wool: 6, fiber: 20 }),
  r('floorLamp', 30, 'furniture', { iron: 4, crystal: 2 }, { coins: 800 }),
  // decorations
  r('lantern', 4, 'decor', { wood: 2, copper: 1 }),
  r('lamp', 4, 'decor', { wood: 4, copper: 2 }),
  r('mailbox', 4, 'decor', { wood: 6, copper: 1 }),
  r('lavenderPatch', 7, 'decor', { lavender: 3 }),
  r('sunflowerPatch', 8, 'decor', { sunflower: 2 }),
  r('hedge', 12, 'decor', { wood: 2, fiber: 6 }, { count: 2 }),
  r('roseBushDeco', 12, 'decor', { rose: 3 }),
  r('marketStall', 20, 'decor', { wood: 40, copper: 10, fiber: 20 }),
  r('roseArch', 50, 'decor', { rose: 20, wood: 40 }, { coins: 8000 }),
  r('fountain', 50, 'decor', { stone: 200, gold: 20, crystal: 10 }, { coins: 20000 }),
  r('magicSapling', 50, 'decor', { crystal: 20, wildberry: 30 }, { coins: 15000 }),
  r('moonShrine', 100, 'decor', { crystal: 80, gold: 40 }, { coins: 80000 }),
  r('ancientSapling', 100, 'decor', { crystal: 50, gold: 50, wood: 500 }, { coins: 100000 }),
  // buildings
  r('coop', 5, 'buildings', { wood: 80, stone: 40, fiber: 10 }, { coins: 600, quest: 'chest' }),
  r('well', 6, 'buildings', { stone: 40, wood: 20 }, { coins: 300 }),
  r('barn', 8, 'buildings', { wood: 200, stone: 120, copper: 20 }, { coins: 2000, quest: 'animal' }),
  r('pond', 12, 'buildings', { stone: 50, fiber: 20 }, { coins: 800 }),
  r('greenhouse', 15, 'buildings', { wood: 150, stone: 100, iron: 15, crystal: 5 }, { coins: 5000, quest: 'together' }),
  // cooking
  r('berrymix', 2, 'cooking', { wildberry: 4 }),
  r('grilledfish', 2, 'cooking', { perch: 1, wood: 1 }),
  r('fishstew', 4, 'cooking', { carp: 1, potato: 1, carrot: 1 }),
  r('omelette', 5, 'cooking', { egg: 2 }),
  r('salad', 6, 'cooking', { lettuce: 1, tomato: 1, carrot: 1 }),
  r('jam', 7, 'cooking', { strawberry: 2, blueberry: 2 }),
  r('cheese', 8, 'cooking', { milk: 2 }),
  r('pie', 10, 'cooking', { pumpkin: 1, wheat: 3 }),
  r('cake', 10, 'cooking', { egg: 1, milk: 1, wheat: 2, strawberry: 1 }),
  // gifts
  r('bouquet', 12, 'gifts', { tulip: 1, rose: 1, sunflower: 1 }),
  r('necklace', 20, 'gifts', { crystal: 2, gold: 1 }),
];

// ------------------------------------------------------------------ shops

export type ShopId = 'general' | 'flowers';

export interface ShopDef {
  name: string;
  seeds: string[];
  /** Saplings sold here (placeable trees). */
  saplings: string[];
  upgrades: boolean;
  animals: boolean;
}

export const SHOPS: Record<ShopId, ShopDef> = {
  general: {
    name: 'Maple General Store',
    seeds: CROPS.filter((c) => c.kind !== 'flower').map((c) => c.id),
    saplings: [],
    upgrades: true,
    animals: true,
  },
  flowers: {
    name: 'Petal & Stem',
    seeds: CROPS.filter((c) => c.kind === 'flower').map((c) => c.id),
    saplings: ['sapling_oak', 'sapling_birch', 'sapling_apple', 'sapling_cherry', 'sapling_maple', 'sapling_willow'],
    upgrades: false,
    animals: false,
  },
};

// ------------------------------------------------------------------ balance constants

/** Worlds created before the "start from scratch" update keep their original start. */
export const CLASSIC_START = {
  coins: 500,
  items: { [seedId('turnip')]: 10, [seedId('carrot')]: 5, [seedId('tulip')]: 5, [seedId('strawberry')]: 3 } as Record<string, number>,
};
/** New worlds: almost nothing, everything else is earned. */
export const WILD_START = {
  coins: 100,
  items: { [seedId('carrot')]: 5, [seedId('potato')]: 5 } as Record<string, number>,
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

export const CHESTS: Record<string, string> = { home: 'Home Chest', farm: 'Farm Chest' };
/** 'home' / 'farm' (the classic map's chests) or the id of a chest the couple built. */
export type ChestId = string;
export function chestName(id: ChestId): string {
  return CHESTS[id] ?? 'Chest';
}
