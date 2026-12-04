import type { Appearance } from './types';

export interface Swatch {
  name: string;
  color: string;
}

export const SKIN_TONES: readonly Swatch[] = [
  { name: 'Porcelain', color: '#ffe3cc' },
  { name: 'Peach', color: '#f6c9a3' },
  { name: 'Honey', color: '#e2a877' },
  { name: 'Caramel', color: '#b97b4f' },
  { name: 'Cocoa', color: '#83522f' },
];

export const HAIR_COLORS: readonly Swatch[] = [
  { name: 'Espresso', color: '#3d2a22' },
  { name: 'Chestnut', color: '#714528' },
  { name: 'Honey', color: '#c98b3f' },
  { name: 'Butter', color: '#eed17a' },
  { name: 'Auburn', color: '#b1452f' },
  { name: 'Midnight', color: '#2a2a3a' },
  { name: 'Rose', color: '#e98fb1' },
  { name: 'Lilac', color: '#a990d8' },
];

export const HAIR_STYLES: readonly string[] = ['Short', 'Long', 'Bun', 'Pigtails'];

export const OUTFIT_COLORS: readonly Swatch[] = [
  { name: 'Coral', color: '#e8716a' },
  { name: 'Apricot', color: '#f2a65a' },
  { name: 'Sage', color: '#8cbf7f' },
  { name: 'Sky', color: '#6fa8dc' },
  { name: 'Lavender', color: '#b48ad6' },
  { name: 'Butter', color: '#f1cf6a' },
  { name: 'Cream', color: '#f4ece0' },
];

export const ACCESSORIES: readonly string[] = ['None', 'Flower', 'Bow'];

export const DEFAULT_APPEARANCE: Appearance = { skin: 1, hair: 1, hairStyle: 0, outfit: 3, accessory: 0 };

const pick = (n: number) => Math.floor(Math.random() * n);

export function randomAppearance(): Appearance {
  return {
    skin: pick(SKIN_TONES.length),
    hair: pick(HAIR_COLORS.length),
    hairStyle: pick(HAIR_STYLES.length),
    outfit: pick(OUTFIT_COLORS.length),
    accessory: pick(ACCESSORIES.length),
  };
}

const wrap = (v: unknown, n: number) => {
  const i = Math.floor(Number(v) || 0);
  return ((i % n) + n) % n;
};

/** Clamps any (possibly remote or older-schema) appearance into valid palette indices. */
export function normalizeAppearance(a: Partial<Appearance> | undefined): Appearance {
  return {
    skin: wrap(a?.skin, SKIN_TONES.length),
    hair: wrap(a?.hair, HAIR_COLORS.length),
    hairStyle: wrap(a?.hairStyle, HAIR_STYLES.length),
    outfit: wrap(a?.outfit, OUTFIT_COLORS.length),
    accessory: wrap(a?.accessory, ACCESSORIES.length),
  };
}

export function appearanceKey(a: Appearance): string {
  return `${a.skin}-${a.hair}-${a.hairStyle}-${a.outfit}-${a.accessory}`;
}
