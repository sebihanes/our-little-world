import { Biome, type BiomeKind } from './ground';

/** Named areas of the world: zone banners, minimap labels, partner location and ambience. */
export const Region = {
  Countryside: 0,
  Home: 1,
  Farm: 2,
  Garden: 3,
  Meadow: 4,
  Forest: 5,
  Lake: 6,
  Falls: 7,
  Beach: 8,
  Village: 9,
  Island: 10,
  HouseInside: 11,
  Cave: 12,
} as const;
export type RegionId = (typeof Region)[keyof typeof Region];

export interface RegionInfo {
  name: string;
  /** Short subtitle shown under the banner. */
  tagline: string;
  biome: BiomeKind;
  /** Minimap label position in tiles (overworld only). */
  label?: [number, number];
}

export const REGIONS: Record<RegionId, RegionInfo> = {
  [Region.Countryside]: { name: 'The Countryside', tagline: 'Rolling hills and wildflowers', biome: Biome.Normal },
  [Region.Home]: { name: 'Our Cottage', tagline: 'Where every day begins', biome: Biome.Normal, label: [80, 46] },
  [Region.Farm]: { name: 'Our Farm', tagline: 'Little seeds, big dreams', biome: Biome.Normal, label: [68, 74] },
  [Region.Garden]: { name: 'The Rose Garden', tagline: 'A secret place for two', biome: Biome.Garden, label: [102, 48] },
  [Region.Meadow]: { name: 'Picnic Meadow', tagline: 'Sunshine, blankets and butterflies', biome: Biome.Meadow, label: [111, 26] },
  [Region.Forest]: { name: 'Whispering Woods', tagline: 'The trees remember every secret', biome: Biome.Forest, label: [62, 22] },
  [Region.Lake]: { name: 'Mirror Lake', tagline: 'Quiet water, patient fish', biome: Biome.Normal, label: [30, 53] },
  [Region.Falls]: { name: 'Silver Falls', tagline: 'Listen to the water sing', biome: Biome.Normal, label: [20, 36] },
  [Region.Beach]: { name: 'Sunset Beach', tagline: 'Where the sky blushes every evening', biome: Biome.Beach, label: [80, 107] },
  [Region.Village]: { name: 'Maple Village', tagline: 'Fresh bread and friendly faces', biome: Biome.Normal, label: [137, 60] },
  [Region.Island]: { name: 'Heart Island', tagline: 'Only found together', biome: Biome.Garden, label: [34, 126] },
  [Region.HouseInside]: { name: 'Home Sweet Home', tagline: 'Warm, cosy and ours', biome: Biome.Normal },
  [Region.Cave]: { name: 'Moonstone Cave', tagline: 'Something glows in the dark', biome: Biome.Normal },
};
