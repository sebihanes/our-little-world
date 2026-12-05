import { CROPS, RECIPES, ROD } from './catalog';
import { ANIMALS, BUILDABLES, SAPLING_PRICES } from './content';

/**
 * Progress: one shared world level (both players' actions feed it) and six personal skills.
 * Everything locked behind a level derives from data stored on the server; the database rules
 * check the same thresholds for crops, buildings, animals and the fishing rod.
 */

export const MAX_LEVEL = 100;

/** Total XP needed to reach `level` (1 → 0, 2 → 100, 10 → 3,060, 50 → 75,460, 100 → 300,960). */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, level)) - 1;
  return 30 * l * l + 70 * l;
}

export function levelForXp(xp: number): number {
  let lo = 1;
  let hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (xpForLevel(mid) <= xp) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Progress inside the current level, 0..1. */
export function levelProgress(xp: number): number {
  const l = levelForXp(xp);
  if (l >= MAX_LEVEL) return 1;
  const a = xpForLevel(l);
  return (xp - a) / (xpForLevel(l + 1) - a);
}

/** Skills level faster than the world (only one player feeds them). */
export function skillXpForLevel(level: number): number {
  return Math.round(xpForLevel(level) / 2);
}
export function skillLevelForXp(xp: number): number {
  return levelForXp(xp * 2);
}
export function skillProgress(xp: number): number {
  return levelProgress(xp * 2);
}

/** The database rules cap one XP write at this much (bigger gains are split). */
export const MAX_XP_STEP = 300;

// ------------------------------------------------------------------ zone & feature gates (new worlds)

export const GATES = {
  /** The rockfall in front of Moonstone Cave. */
  cave: 4,
  /** Extending the little cabin into the cottage. */
  house: 10,
  /** Heart Island's bridge answers only to a world this grown. */
  island: 25,
};

export const HOUSE_EXTENSION = { level: GATES.house, coins: 2500, items: { wood: 150, stone: 80, copper: 10 } };

// ------------------------------------------------------------------ objectives (tutorial first)

export interface QuestDef {
  id: string;
  title: string;
  /** How to do it, in plain steps. */
  hint: string;
  target: number;
  coins: number;
  xp: number;
  /** Part of the first-steps tutorial. */
  tutorial?: boolean;
  /** Suggested world level (shown, not enforced). */
  level?: number;
}

export const QUESTS: QuestDef[] = [
  { id: 'plant', title: 'Plant your first seed', hint: 'Pick the hoe (1) and press Space on the grass in front of you to dig. Then pick the seeds (6) and press Space on the dug soil.', target: 1, coins: 20, xp: 20, tutorial: true },
  { id: 'harvest', title: 'Harvest your first crop', hint: 'Water your seeds with the watering can (2). When the plant sparkles, press E or Space on it.', target: 1, coins: 30, xp: 30, tutorial: true },
  { id: 'wood', title: 'Collect 10 wood', hint: 'Pick the axe (3) and chop a tree a few times with Space.', target: 10, coins: 30, xp: 30, tutorial: true },
  { id: 'chest', title: 'Build your first chest', hint: 'Open the bag (I) → Crafting → Chest. Then press B, choose the chest and place it where you like.', target: 1, coins: 50, xp: 40, tutorial: true },
  { id: 'sell', title: 'Sell your first harvest', hint: 'Bring produce to the General Store in Maple Village (east), or build a Shipping Bin.', target: 1, coins: 40, xp: 40, tutorial: true },
  { id: 'animal', title: 'Adopt your first animal', hint: 'At world level 5, build a Chicken Coop, then buy a chicken at the General Store.', target: 1, coins: 150, xp: 80, tutorial: true, level: 5 },
  { id: 'decorate', title: 'Decorate your house', hint: 'Craft a piece of furniture (world level 3), press B inside your house and place it.', target: 1, coins: 80, xp: 60, tutorial: true, level: 3 },
  { id: 'together', title: 'Do something together', hint: 'Work side by side: plant, water, harvest, chop or fish right next to your partner.', target: 1, coins: 200, xp: 100, tutorial: true },
  { id: 'fish', title: 'Catch 5 fish', hint: 'Buy a fishing rod at the General Store (world level 2), face water, press Space, then Space again when the "!" appears.', target: 5, coins: 80, xp: 60, level: 2 },
  { id: 'cook', title: 'Cook a meal', hint: 'Open the bag (I) → Crafting → Cooking.', target: 1, coins: 60, xp: 40, level: 2 },
  { id: 'explore', title: 'Visit 6 places', hint: 'Explore the woods, the lake, the falls, the village, the beach and the meadow.', target: 6, coins: 100, xp: 80 },
  { id: 'mine', title: 'Mine 10 copper ore', hint: 'Moonstone Cave opens at world level 4 (north-west, past the lake).', target: 10, coins: 100, xp: 60, level: 4 },
  { id: 'clear', title: 'Clear 30 weeds and rocks', hint: 'Make room on your land: weeds pull out with anything in hand, rocks need the pickaxe.', target: 30, coins: 80, xp: 60 },
];
export const QUEST_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

export interface QuestState {
  n?: number;
  done?: boolean;
  claimed?: boolean;
}

// ------------------------------------------------------------------ what unlocks when

export interface Unlock {
  level: number;
  text: string;
}

/** Everything a world level unlocks, generated from the catalog (shown in the progress panel). */
export function unlocksAt(level: number): string[] {
  const out: string[] = [];
  const crops = CROPS.filter((c) => (c.level ?? 1) === level).map((c) => c.name);
  if (crops.length) out.push(`Seeds: ${crops.join(', ')}`);
  const rec = RECIPES.filter((r) => r.level === level).map((r) => BUILDABLES.find((b) => b.id === r.makes)?.name ?? r.makes);
  if (rec.length) out.push(`Recipes: ${rec.join(', ')}`);
  const saps = Object.keys(SAPLING_PRICES).filter((s) => BUILDABLES.find((b) => b.id === s)?.level === level);
  if (saps.length) out.push(`Saplings: ${saps.map((s) => BUILDABLES.find((b) => b.id === s)!.name).join(', ')}`);
  for (const a of Object.values(ANIMALS)) if (a.level === level) out.push(`Animal: ${a.name}`);
  if (level === ROD.level) out.push('Fishing rod at the General Store');
  if (level === GATES.cave) out.push('Moonstone Cave opens');
  if (level === 6) out.push('Iron veins in the cave');
  if (level === 12) out.push('Moon crystals can be mined');
  if (level === 20) out.push('Deep gold veins in the cave');
  if (level === GATES.house) out.push('House extension');
  if (level === GATES.island) out.push('Heart Island can be reached');
  return out;
}

/** Levels that unlock something, in order. */
export const MILESTONES: number[] = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).filter((l) => l > 1 && unlocksAt(l).length > 0);
