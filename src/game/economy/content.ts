import type { ObjectType } from '../world/objectCatalog';

/**
 * Pure data for the things the couple earns and builds: fish, buildables (furniture, decor,
 * buildings, saplings) and farm animals. No imports from the rest of the economy, so the item
 * catalog can register all of them.
 */

export type Skill = 'farming' | 'fishing' | 'mining' | 'crafting' | 'cooking' | 'exploring';
export const SKILLS: Skill[] = ['farming', 'fishing', 'mining', 'crafting', 'cooking', 'exploring'];
export const SKILL_NAMES: Record<Skill, string> = {
  farming: 'Farming',
  fishing: 'Fishing',
  mining: 'Mining',
  crafting: 'Crafting',
  cooking: 'Cooking',
  exploring: 'Exploring',
};

// ------------------------------------------------------------------ fish

export type WaterKind = 'lake' | 'river' | 'sea' | 'pond' | 'cave';

export interface FishDef {
  id: string;
  name: string;
  water: WaterKind[];
  sell: number;
  xp: number;
  /** Fishing skill level needed before it starts biting. */
  skill: number;
  /** Relative chance among the fish available. */
  weight: number;
  /** Only at night. */
  night?: boolean;
  color: string;
  dark: string;
  light: string;
}

export const FISH: FishDef[] = [
  { id: 'perch', name: 'Perch', water: ['lake', 'river'], sell: 30, xp: 6, skill: 1, weight: 10, color: '#8fb04a', dark: '#4e6a2a', light: '#d8e89a' },
  { id: 'carp', name: 'Carp', water: ['lake', 'pond'], sell: 25, xp: 5, skill: 1, weight: 10, color: '#b08a4a', dark: '#6a4e2a', light: '#e8cc8a' },
  { id: 'sardine', name: 'Sardine', water: ['sea'], sell: 25, xp: 5, skill: 1, weight: 12, color: '#8aa8c8', dark: '#4a6a8a', light: '#e0f0ff' },
  { id: 'trout', name: 'Rainbow Trout', water: ['river'], sell: 45, xp: 8, skill: 2, weight: 8, color: '#d88a9a', dark: '#7a4a6a', light: '#ffd0da' },
  { id: 'mackerel', name: 'Mackerel', water: ['sea'], sell: 50, xp: 9, skill: 3, weight: 7, color: '#4a8ab0', dark: '#2a4e6a', light: '#a8e0ff' },
  { id: 'salmon', name: 'Salmon', water: ['river'], sell: 80, xp: 12, skill: 5, weight: 5, color: '#e08a5a', dark: '#8a4a2a', light: '#ffc8a0' },
  { id: 'catfish', name: 'Catfish', water: ['lake'], sell: 110, xp: 16, skill: 6, weight: 4, night: true, color: '#7a6a5a', dark: '#3e3428', light: '#b8a890' },
  { id: 'tuna', name: 'Tuna', water: ['sea'], sell: 140, xp: 20, skill: 8, weight: 3, color: '#3a5a8a', dark: '#1e2e4a', light: '#8ab0e0' },
  { id: 'ghostfish', name: 'Ghostfish', water: ['cave'], sell: 180, xp: 25, skill: 10, weight: 5, color: '#d8e0f0', dark: '#8a90b0', light: '#ffffff' },
  { id: 'koi', name: 'Koi', water: ['pond'], sell: 250, xp: 30, skill: 4, weight: 3, color: '#ff8a3a', dark: '#c04a1a', light: '#ffffff' },
  { id: 'pufferfish', name: 'Pufferfish', water: ['sea'], sell: 200, xp: 25, skill: 12, weight: 2, color: '#f0d05a', dark: '#a08a2a', light: '#fff4b0' },
  { id: 'heartfish', name: 'Heartfish', water: ['lake'], sell: 1200, xp: 120, skill: 20, weight: 0.6, color: '#ff6a9a', dark: '#b02a5a', light: '#ffd0e0' },
];

// ------------------------------------------------------------------ buildables

export type BuildCategory = 'basics' | 'farm' | 'furniture' | 'decor' | 'buildings' | 'nature';

export interface BuildableDef {
  /** Item id (what sits in the inventory). */
  id: string;
  name: string;
  /** Object drawn in the world. Rotation picks `rotated` (fences) or mirrors the sprite. */
  obj: ObjectType;
  rotated?: ObjectType;
  cat: BuildCategory;
  /** World level needed to place it (mirrored in database.rules.json). */
  level: number;
  /** Footprint in tiles; the object stands on the bottom-centre of it. */
  w: number;
  h: number;
  where: 'out' | 'in' | 'any';
  /** Walkable (paths, rugs). */
  flat?: boolean;
  description: string;
  /** Can be sold back (saplings and flowers only; buildings are not money). */
  sell?: number;
}

const b = (
  id: string,
  name: string,
  obj: ObjectType,
  cat: BuildCategory,
  level: number,
  w: number,
  h: number,
  where: BuildableDef['where'],
  description: string,
  extra: Partial<BuildableDef> = {},
): BuildableDef => ({ id, name, obj, cat, level, w, h, where, description, ...extra });

export const BUILDABLES: BuildableDef[] = [
  b('chest', 'Chest', 'chest', 'basics', 1, 1, 1, 'any', 'Shared storage for both of you.'),
  b('shippingBin', 'Shipping Bin', 'shippingBin', 'basics', 1, 2, 1, 'out', 'Sell your goods right at home.'),
  b('fence', 'Wood Fence', 'fenceH', 'farm', 1, 1, 1, 'out', 'Rotate for a vertical piece.', { rotated: 'fenceV' }),
  b('woodPath', 'Wooden Path', 'woodPath', 'farm', 1, 1, 1, 'out', 'A walkable plank path.', { flat: true }),
  b('stonePath', 'Stone Path', 'stonePath', 'farm', 2, 1, 1, 'out', 'A walkable cobble path.', { flat: true }),
  b('campfire', 'Campfire', 'campfire', 'decor', 2, 1, 1, 'out', 'Warm light for evenings together.'),
  b('scarecrow', 'Scarecrow', 'scarecrow', 'farm', 4, 1, 1, 'out', 'Keeps an eye on the crops.'),
  b('hayBale', 'Hay Bale', 'hayBale', 'farm', 4, 1, 1, 'out', 'Rustic and cosy.'),
  b('trough', 'Water Trough', 'trough', 'farm', 8, 2, 1, 'out', 'For thirsty animals.'),
  b('table', 'Table', 'table', 'furniture', 3, 2, 1, 'any', 'Somewhere to share a meal.'),
  b('chair', 'Chair', 'chair', 'furniture', 3, 1, 1, 'any', 'Pull up a seat.'),
  b('plantPot', 'Plant Pot', 'plantPot', 'furniture', 3, 1, 1, 'any', 'A little green indoors.'),
  b('crate', 'Crate', 'crate', 'furniture', 3, 1, 1, 'any', 'Rustic storage look.'),
  b('barrel', 'Barrel', 'barrel', 'furniture', 3, 1, 1, 'any', 'Rustic storage look.'),
  b('bench', 'Bench', 'bench', 'furniture', 3, 2, 1, 'any', 'Sit together and watch the sunset.'),
  b('nightstand', 'Nightstand', 'nightstand', 'furniture', 6, 1, 1, 'in', 'With a little lamp.'),
  b('dresser', 'Dresser', 'dresser', 'furniture', 6, 2, 1, 'in', 'For both your clothes.'),
  b('bookshelf', 'Bookshelf', 'bookshelf', 'furniture', 10, 2, 1, 'in', 'Full of stories.'),
  b('sofa', 'Sofa', 'sofa', 'furniture', 10, 3, 1, 'in', 'Cuddle-sized.'),
  b('kitchen', 'Kitchen', 'kitchen', 'furniture', 10, 3, 1, 'in', 'A real kitchen counter.'),
  b('fireplace', 'Fireplace', 'fireplace', 'furniture', 30, 3, 1, 'in', 'Premium: crackling warmth.'),
  b('rugHeart', 'Heart Rug', 'rugHeart', 'furniture', 30, 3, 2, 'in', 'Premium: soft alpaca wool.', { flat: true }),
  b('floorLamp', 'Floor Lamp', 'floorLamp', 'furniture', 30, 1, 1, 'in', 'Premium: a warm reading light.'),
  b('lantern', 'Lantern', 'lantern', 'decor', 4, 1, 1, 'any', 'A soft pink glow.'),
  b('lamp', 'Street Lamp', 'lamp', 'decor', 4, 1, 1, 'out', 'Lights up the night.'),
  b('mailbox', 'Mailbox', 'mailbox', 'decor', 4, 1, 1, 'out', 'Love letters only.'),
  b('lavenderPatch', 'Lavender Patch', 'lavender', 'nature', 7, 1, 1, 'out', 'Smells wonderful.', { flat: true }),
  b('sunflowerPatch', 'Sunflowers', 'sunflower', 'nature', 8, 1, 1, 'out', 'Always facing the sun.', { flat: true }),
  b('hedge', 'Hedge', 'hedge', 'nature', 12, 1, 1, 'out', 'A neat green wall.'),
  b('roseBushDeco', 'Rose Bush', 'roseBush', 'nature', 12, 1, 1, 'out', 'Grown from your own roses.'),
  b('marketStall', 'Market Stall', 'marketStall', 'decor', 20, 3, 1, 'out', 'Your own little stand.'),
  b('roseArch', 'Rose Arch', 'roseArch', 'decor', 50, 3, 1, 'out', 'Legendary: walk under it together.', { flat: true }),
  b('fountain', 'Fountain', 'fountain', 'decor', 50, 4, 2, 'out', 'Legendary: the sound of water.'),
  b('magicSapling', 'Magic Tree', 'magicTree', 'nature', 50, 1, 1, 'out', 'Legendary: a tree that glows.'),
  b('moonShrine', 'Moon Shrine', 'altar', 'decor', 100, 3, 1, 'out', 'Endgame: the moon itself blesses you.'),
  b('ancientSapling', 'Ancient Tree', 'ancientTree', 'nature', 100, 2, 1, 'out', 'Endgame: a tree older than the world.'),
  b('coop', 'Chicken Coop', 'coop', 'buildings', 5, 3, 2, 'out', 'Home for up to 4 chickens.'),
  b('well', 'Well', 'well', 'buildings', 6, 2, 1, 'out', 'Refill your watering can at home.'),
  b('barn', 'Barn', 'barn', 'buildings', 8, 5, 3, 'out', 'Home for up to 4 cows or alpacas.'),
  b('pond', 'Pond', 'pond', 'buildings', 12, 3, 2, 'out', 'Fish for koi in your own garden.'),
  b('greenhouse', 'Greenhouse', 'greenhouse', 'buildings', 15, 4, 3, 'out', 'Rare crops grow on the soil around it, always watered.'),
  // saplings (bought at Petal & Stem)
  b('sapling_oak', 'Oak Sapling', 'oak', 'nature', 3, 1, 1, 'out', 'Plant a tree that stays forever.', { sell: 30 }),
  b('sapling_birch', 'Birch Sapling', 'birch', 'nature', 3, 1, 1, 'out', 'Plant a tree that stays forever.', { sell: 30 }),
  b('sapling_apple', 'Apple Sapling', 'appleTree', 'nature', 5, 1, 1, 'out', 'Gives apples once in a while.', { sell: 60 }),
  b('sapling_cherry', 'Cherry Sapling', 'cherry', 'nature', 7, 1, 1, 'out', 'Pink blossoms, all year.', { sell: 80 }),
  b('sapling_maple', 'Maple Sapling', 'maple', 'nature', 9, 1, 1, 'out', 'Autumn colours.', { sell: 80 }),
  b('sapling_willow', 'Willow Sapling', 'willow', 'nature', 14, 2, 1, 'out', 'Graceful and calm.', { sell: 120 }),
];

export const BUILDABLE_BY_ID: Record<string, BuildableDef> = Object.fromEntries(BUILDABLES.map((d) => [d.id, d]));

/** Sapling prices at Petal & Stem. */
export const SAPLING_PRICES: Record<string, number> = {
  sapling_oak: 60,
  sapling_birch: 60,
  sapling_apple: 120,
  sapling_cherry: 160,
  sapling_maple: 160,
  sapling_willow: 240,
};

// ------------------------------------------------------------------ animals

export type AnimalKind = 'chicken' | 'cow' | 'alpaca';

export interface AnimalDef {
  kind: AnimalKind;
  name: string;
  level: number;
  price: number;
  /** Building it lives in. */
  home: 'coop' | 'barn';
  produce: string;
  /** Minutes between products (no penalty for not collecting). */
  everyMin: number;
}

export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  chicken: { kind: 'chicken', name: 'Chicken', level: 5, price: 300, home: 'coop', produce: 'egg', everyMin: 10 },
  cow: { kind: 'cow', name: 'Cow', level: 8, price: 1200, home: 'barn', produce: 'milk', everyMin: 15 },
  alpaca: { kind: 'alpaca', name: 'Alpaca', level: 30, price: 6000, home: 'barn', produce: 'wool', everyMin: 25 },
};
export const ANIMALS_PER_BUILDING = 4;
