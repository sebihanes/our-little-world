import { valueNoise } from "../../art/pixel";
import { TILE } from "../../config";
import { Ground, type GroundKind } from "../ground";
import type { ObjectType } from "../objectCatalog";
import { Region } from "../regions";
import type { IslandInfo, Rect } from "../worldMap";
import type { MapBuilder, Pt } from "./builder";

export const OVERWORLD_W = 160;
export const OVERWORLD_H = 136;

const T = TILE;
const px = (t: number) => t * T;

/** Shoreline (tile y where the sea starts) for a column. */
function coastY(x: number): number {
  return 110 + Math.sin(x / 11) * 1.6 + (valueNoise(x / 6, 3.3, 11) - 0.5) * 3;
}

function sandTop(x: number): number {
  return coastY(x) - 6 - valueNoise(x / 5, 7.1, 12) * 2.5;
}

function cliffTop(x: number): number {
  return x >= 4 && x <= 14
    ? 25
    : 24 + Math.round(valueNoise(x / 6, 2.2, 21) * 2);
}

/** Heart curve in continuous tile coordinates; <= 0 inside. */
export function heartValue(
  fx: number,
  fy: number,
  cx: number,
  cy: number,
  scale: number,
): number {
  const u = (fx - cx) / scale;
  const v = -(fy - cy) / scale + 0.15;
  const k = u * u + v * v - 1;
  return k * k * k - u * u * v * v * v;
}

function inHeart(
  x: number,
  y: number,
  cx: number,
  cy: number,
  scale: number,
): boolean {
  // tiles are kept generously so the pixel-level heart (ground baker) fits inside them
  return heartValue(x + 0.5, y + 0.5, cx, cy, scale + 0.8) <= 0;
}

/** Heart-shaped flower beds; the ground baker trims their tiles to the exact curve. */
export const HEART_BEDS: ReadonlyArray<{
  cx: number;
  cy: number;
  scale: number;
}> = [
  { cx: 34, cy: 125, scale: 2.1 },
  { cx: 100.5, cy: 43.6, scale: 3.4 },
];

export interface OverworldResult {
  houseDoor: Rect;
  houseOutside: { x: number; y: number };
  caveDoor: Rect;
  caveOutside: { x: number; y: number };
  island: IslandInfo;
  home: { x: number; y: number };
}

const isGrass = (g: GroundKind) => g === Ground.Grass;
const isSand = (g: GroundKind) => g === Ground.Sand;

/** The couple's own land, wild in new worlds: weeds, rocks and young trees to clear by hand. */
export const OUR_LAND = new Set<number>([
  Region.Home,
  Region.Farm,
  Region.Garden,
]);

/** Where the cottage will stand after the house extension: never built on, never scattered. */
export const HOME_LOT = { x0: 72, y0: 42, x1: 88, y1: 53 };

function wildLand(b: MapBuilder): void {
  const taken = new Set<number>();
  const free = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++)
        if (taken.has((y + dy) * b.w + x + dx)) return false;
    return true;
  };
  for (let y = 36; y <= 88; y++) {
    for (let x = 48; x <= 114; x++) {
      if (!OUR_LAND.has(b.regionAt(x, y)) || b.get(x, y) !== Ground.Grass)
        continue;
      if (
        x >= HOME_LOT.x0 &&
        x <= HOME_LOT.x1 &&
        y >= HOME_LOT.y0 &&
        y <= HOME_LOT.y1 + 2
      )
        continue;
      // keep the roads clear
      if (
        [-1, 0, 1].some(
          (d) =>
            b.get(x + d, y) === Ground.Path || b.get(x, y + d) === Ground.Path,
        )
      )
        continue;
      const roll = b.rng();
      if (roll < 0.035 && free(x, y, 2)) {
        b.place(
          b.rng() < 0.6 ? "oak" : "birch",
          px(x) + 8,
          px(y) + 14,
          b.rng() < 0.5,
        );
        taken.add(y * b.w + x);
      } else if (roll < 0.07 && free(x, y, 1)) {
        b.place(
          b.rng() < 0.7 ? "rock" : "mossRock",
          px(x) + 8,
          px(y) + 12,
          b.rng() < 0.5,
        );
        taken.add(y * b.w + x);
      } else if (roll < 0.15 && free(x, y, 0)) {
        b.place("weed", px(x) + 8, px(y) + 13, b.rng() < 0.5);
        taken.add(y * b.w + x);
      }
    }
  }
}

export function buildOverworld(b: MapBuilder, wild = false): OverworldResult {
  const W = OVERWORLD_W;
  const H = OVERWORLD_H;
  b.fillRect(0, 0, W - 1, H - 1, Ground.Grass);

  // ---------------------------------------------------------------- regions
  b.forRect(0, 0, W - 1, H - 1, (x, y) => {
    const edge =
      34 + Math.sin(x / 6) * 1.5 + (valueNoise(x / 4, 1.7, 5) - 0.5) * 3;
    if (y < edge) b.setRegion(x, y, Region.Forest);
  });
  b.regionEllipse(19, 35, 13, 9, Region.Falls);
  b.regionEllipse(111, 25, 15, 10, Region.Meadow);
  b.regionRect(91, 37, 113, 59, Region.Garden);
  b.regionEllipse(80, 50, 11, 8, Region.Home);
  b.regionRect(50, 64, 80, 86, Region.Farm);
  b.regionEllipse(31, 52, 18, 13, Region.Lake);
  b.regionRect(117, 44, 159, 99, Region.Village);
  for (let x = 0; x < W; x++) {
    const top = sandTop(x) - 2;
    for (let y = Math.floor(top); y < H; y++) b.setRegion(x, y, Region.Beach);
  }
  b.regionEllipse(34, 125.5, 14, 9, Region.Island);

  // ---------------------------------------------------------------- cliffs, waterfall, rivers
  for (let x = 0; x <= 45; x++) {
    const top = cliffTop(x);
    for (let y = 0; y < top; y++) b.setRegion(x, y, Region.Forest);
    b.fillRect(x, top, x, top + 3, Ground.Cliff);
  }
  const fallsTop = cliffTop(18);
  // plateau pond and stream feeding the falls
  b.fillEllipse(18.5, fallsTop - 8, 4.5, 2.6, Ground.Water, 0.25, 33);
  b.fillRect(17, fallsTop - 6, 20, fallsTop - 1, Ground.Water);
  b.fillRect(17, fallsTop, 20, fallsTop + 3, Ground.Waterfall);
  b.fillEllipse(19, fallsTop + 6, 4.8, 2.9, Ground.Water, 0.2, 34);
  // the cave mouth
  const caveTop = cliffTop(9);
  b.fillRect(8, caveTop + 2, 10, caveTop + 3, Ground.CaveMouth);

  // Mirror Lake
  b.fillEllipse(31, 52, 12.5, 8, Ground.Water, 0.22, 31);
  // river from the falls into the lake
  b.path(
    [
      [19, fallsTop + 8],
      [21, fallsTop + 12],
      [24, fallsTop + 15],
      [27, fallsTop + 18],
      [29, 46],
    ],
    2.5,
    Ground.Water,
    { reserve: false, wobble: 0.3, seed: 41 },
  );
  // stream from the lake down to the sea
  b.path(
    [
      [41.5, 56],
      [44, 62],
      [46, 70],
      [45, 82],
      [43, 94],
      [42, 104],
      [41, 113],
    ],
    2.2,
    Ground.Water,
    { reserve: false, wobble: 0.25, seed: 42 },
  );

  // ---------------------------------------------------------------- sea, beach, island
  for (let x = 0; x < W; x++) {
    const c = coastY(x);
    const s = sandTop(x);
    for (let y = 0; y < H; y++) {
      if (y + 0.5 >= c) b.set(x, y, Ground.Sea);
      else if (y + 0.5 >= s && b.get(x, y) !== Ground.Water)
        b.set(x, y, Ground.Sand);
    }
  }
  b.fillEllipse(34, 125.5, 10, 6, Ground.Sand, 0.3, 43);
  b.fillEllipse(34, 125.2, 7.6, 4.3, Ground.Grass, 0.25, 44);
  b.forRect(29, 121, 39, 129, (x, y) => {
    if (inHeart(x, y, 34, 125, 2.1)) b.set(x, y, Ground.FlowerBed);
  });

  // Beach pier with the two heart stones at the end
  const pierStart = Math.floor(sandTop(33)) + 2;
  b.fillRect(33, pierStart, 34, 114, Ground.Dock);
  b.fillRect(31, 113, 36, 114, Ground.Dock);
  b.reserveRect(31, pierStart, 36, 114);
  const planks: Array<{ x: number; y: number }> = [];
  for (let y = 115; y < H && b.get(33, y) === Ground.Sea; y++) {
    for (const x of [33, 34]) b.lockedBridge[y * b.w + x] = 1;
    planks.push({ x: px(34), y: px(y + 1) });
  }
  const stones = [
    { x: px(31) + 8, y: px(114) + 12 },
    { x: px(36) + 8, y: px(114) + 12 },
  ];

  // Lake pier
  b.fillRect(31, 53, 32, 61, Ground.Dock);
  b.fillRect(30, 52, 33, 53, Ground.Dock);
  b.reserveRect(30, 52, 33, 61);

  // ---------------------------------------------------------------- roads
  const dirt = (pts: Pt[], w = 2, seed = 9) =>
    b.path(pts, w, Ground.Path, {
      seed,
      onlyOver: (g) =>
        g !== Ground.Cliff && g !== Ground.Dock && g !== Ground.Sea,
    });
  const HOME = { x: 80, y: 50 };
  dirt([
    [80, 50],
    [80, 62],
  ]);
  dirt(
    [
      [80, 62],
      [92, 63],
      [104, 63],
      [118, 64.5],
    ],
    3,
    10,
  );
  dirt([
    [100.5, 63],
    [100.5, 59.5],
  ]);
  dirt(
    [
      [80, 62],
      [66, 62],
      [54, 63],
      [46, 65],
      [36, 66],
      [24, 66],
      [16, 62],
      [12.5, 52],
      [11, 42],
      [9.5, caveTop + 4.5],
    ],
    2,
    11,
  );
  dirt([
    [31.5, 66],
    [31.5, 61.5],
  ]);
  dirt([
    [12, 44],
    [16, fallsTop + 9],
  ]);
  dirt([
    [70, 62],
    [70, 66.5],
  ]);
  dirt(
    [
      [80, 62],
      [81, 76],
      [79, 90],
      [80, sandTop(80) + 1],
    ],
    2,
    12,
  );
  dirt(
    [
      [88, 63],
      [88, 52],
      [86, 42],
      [82, 36],
      [76, 30],
      [70, 24],
      [66, 19.5],
    ],
    2,
    13,
  );
  dirt(
    [
      [86, 40],
      [90, 35],
      [98, 33],
      [106, 31],
    ],
    2,
    14,
  );
  dirt([
    [137.5, 96],
    [137.5, sandTop(137) + 1],
  ]);
  dirt(
    [
      [33.5, sandTop(33) - 3],
      [33.5, pierStart + 0.5],
      [40, sandTop(40) - 4],
      [56, 100],
      [66, 96],
      [79, 92],
    ],
    2,
    15,
  );

  // ---------------------------------------------------------------- Maple Village
  b.fillEllipse(137.5, 68.5, 6.8, 6, Ground.Cobble, 0.15, 51);
  b.reserveRect(131, 63, 144, 74);
  const cobble = (pts: Pt[]) =>
    b.path(pts, 3, Ground.Cobble, { wobble: 0.1, seed: 52 });
  cobble([
    [118.5, 64.5],
    [131, 67.5],
  ]);
  cobble([
    [137.5, 63],
    [137.5, 47],
  ]);
  cobble([
    [137.5, 74],
    [137.5, 97],
  ]);
  cobble([
    [144, 68.5],
    [156, 68.5],
  ]);

  // ---------------------------------------------------------------- farm ground
  // the fields the couple can dig, plant and harvest (see FarmSystem); new worlds start wild
  if (!wild) {
    b.fillRect(68, 68, 77, 72, Ground.Soil);
    b.fillRect(68, 76, 77, 82, Ground.Soil);
    b.fillRect(60, 78, 66, 82, Ground.Soil);
  }
  b.reserveRect(58, 66, 78, 84);

  // ---------------------------------------------------------------- garden ground
  if (!wild) {
    b.forRect(95, 39, 106, 48, (x, y) => {
      if (inHeart(x, y, 100.5, 43.6, 3.4)) b.set(x, y, Ground.FlowerBed);
    });
    b.fillEllipse(100.5, 50.5, 3.8, 2.9, Ground.Cobble, 0.1, 61);
    b.path(
      [
        [100.5, 58.5],
        [100.5, 52],
      ],
      2.2,
      Ground.Stone,
      { wobble: 0.05 },
    );
  }
  b.reserveRect(92, 38, 112, 58);

  // home flower beds
  if (!wild) {
    b.fillRect(74, 51, 77, 52, Ground.FlowerBed);
    b.fillRect(83, 51, 86, 52, Ground.FlowerBed);
  }
  b.reserveRect(72, 42, 88, 53);

  // ================================================================ objects
  const place = (t: ObjectType, x: number, y: number, flip = false) =>
    b.place(t, x, y, flip);

  // ---------------------------------------------------------------- home
  place("cottage", px(HOME.x), px(HOME.y));
  if (wild) {
    // the starter cabin stands where the cottage will rise once the house is extended
    place("cabin", px(HOME.x), px(HOME.y));
  } else {
    place("mailbox", px(HOME.x) + 30, px(HOME.y) + 30);
    place("lamp", px(78) + 2, px(55));
    place("lamp", px(82) + 14, px(55));
    place("roseBush", px(73) + 4, px(HOME.y) + 2);
    place("roseBush", px(87) + 12, px(HOME.y) + 2);
    place("bench", px(85), px(57));
  }
  place("oak", px(70), px(48));
  place("cherry", px(91), px(49));
  place("signpost", px(84) + 4, px(60) + 8);

  // ---------------------------------------------------------------- farm
  if (!wild) {
    for (let x = 58; x <= 78; x++) {
      if (x < 69 || x > 71) place("fenceH", px(x) + 8, px(66) + 12);
      place("fenceH", px(x) + 8, px(84) + 12);
    }
    for (let y = 67; y <= 84; y++) {
      place("fenceV", px(58) + 8, px(y) + 16);
      place("fenceV", px(78) + 8, px(y) + 16);
    }
    place("barn", px(63), px(74));
    place("scarecrow", px(72) + 8, px(74) + 12);
    place("shippingBin", px(75) + 4, px(74) + 12);
    place("chest", px(60) + 8, px(68) + 12);
    place("hayBale", px(59) + 12, px(76) + 8);
    place("hayBale", px(60) + 14, px(75) + 2);
    place("trough", px(67) + 6, px(74) + 12);
    place("barrel", px(59) + 10, px(70) + 12);
    place("crate", px(59) + 10, px(72) + 10);
    for (const x of [74, 75, 76, 77])
      place("sunflower", px(x) + 8, px(67) + 12);
    for (const [x, y] of [
      [52, 69],
      [54.5, 73],
      [52, 77],
      [54.5, 81],
      [52.2, 85],
    ]) {
      place("appleTree", px(x), px(y));
    }
  }

  // ---------------------------------------------------------------- rose garden
  if (!wild) {
    for (let x = 92; x <= 112; x++) {
      place("hedge", px(x) + 8, px(38) + 16);
      if (x < 99 || x > 101) place("hedge", px(x) + 8, px(58) + 16);
    }
    for (let y = 39; y <= 57; y++) {
      place("hedge", px(92) + 8, px(y) + 16);
      place("hedge", px(112) + 8, px(y) + 16);
    }
    place("roseArch", px(100.5), px(58) + 15);
    place("fountain", px(100.5), px(51) + 6);
    place("cherry", px(95), px(41) + 4);
    place("cherry", px(107), px(41) + 4, true);
    place("cherry", px(95.5), px(56));
    place("cherry", px(106.5), px(56), true);
    place("bench", px(96), px(51) + 4);
    place("bench", px(105), px(51) + 4);
    for (const [x, y] of [
      [98.5, 55.5],
      [102.5, 55.5],
      [96.5, 47],
      [104.5, 47],
    ]) {
      place("lantern", px(x), px(y));
    }
    for (const x of [94, 107, 110]) place("roseBush", px(x) + 8, px(40) + 12);
    for (const y of [44, 47, 50, 53]) {
      place("roseBush", px(93) + 10, px(y) + 12);
      place("roseBush", px(111) + 6, px(y) + 12);
    }
    for (const [x, y] of [
      [98, 49],
      [103, 49],
      [109, 44],
      [94, 46],
      [109, 53],
    ]) {
      place("lavender", px(x) + 8, px(y) + 14);
    }
  }

  if (wild) wildLand(b);

  // ---------------------------------------------------------------- picnic meadow
  place("picnicBlanket", px(109), px(28) + 10);
  place("basket", px(111.5), px(27) + 6);
  place("oakDark", px(113), px(22));
  place("cherry", px(103), px(23), true);
  place("maple", px(119), px(29));
  place("lantern", px(106.5), px(27));
  b.scatter(
    18,
    [97, 16, 125, 34],
    (x, y) => b.regionAt(x, y) === Region.Meadow,
    () => b.choose(["lavender", "sunflower", "fern"] as const, [4, 2, 1]),
    1,
  );

  // ---------------------------------------------------------------- whispering woods
  const clearing = (x: number, y: number) =>
    ((x + 0.5 - 65) / 8.5) ** 2 + ((y + 0.5 - 15.5) / 6.5) ** 2 <= 1;
  place("ancientTree", px(65), px(12) + 8);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    place("mushroomGlow", px(65) + Math.cos(a) * 48, px(17) + Math.sin(a) * 26);
  }
  for (const [x, y] of [
    [58.5, 15],
    [71.5, 17],
    [60, 19.5],
  ]) {
    place("mossRock", px(x), px(y));
  }
  // a wall of pines on the plateau edge keeps the cliff top out of reach
  for (let y = 0; y < cliffTop(44); y++) {
    place("pine", px(44) + 4, px(y) + 6);
    place("pine", px(45) + 10, px(y) + 14);
    b.extraBlocked[y * b.w + 44] = 1;
    b.extraBlocked[y * b.w + 45] = 1;
  }
  const forestArea = (x: number, y: number) =>
    b.regionAt(x, y) === Region.Forest &&
    !clearing(x, y) &&
    x !== 44 &&
    x !== 45;
  b.scatter(
    900,
    [2, 1, 157, 37],
    forestArea,
    () =>
      b.choose(
        ["pine", "oak", "oakDark", "birch", "magicTree"] as const,
        [30, 16, 18, 10, 10],
      ),
    1,
  );
  b.scatter(
    90,
    [2, 1, 157, 37],
    forestArea,
    () =>
      b.choose(
        [
          "mushroomRed",
          "mushroomGlow",
          "fern",
          "mossRock",
          "stump",
          "log",
          "bush",
        ] as const,
        [3, 3, 5, 2, 1, 1, 2],
      ),
    0,
  );

  // ---------------------------------------------------------------- silver falls and the cave
  place("caveEntrance", px(9.5), px(caveTop + 4));
  // new worlds: a rockfall seals the cave until the world grows (BuildSystem)
  if (wild) {
    // two heaps cover the whole mouth of the cave, right below the door
    place("rockfall", px(9.5) - 12, px(caveTop + 5) + 10);
    place("rockfall", px(9.5) + 12, px(caveTop + 5) + 10, true);
  }
  b.reserveRect(7, caveTop + 4, 12, caveTop + 6);
  for (const [x, y] of [
    [13.5, fallsTop + 5],
    [25, fallsTop + 6],
    [15, fallsTop + 9],
  ]) {
    place("mossRock", px(x), px(y));
  }
  place("bench", px(17), px(fallsTop + 11));
  place("lamp", px(12.5), px(caveTop + 6));
  b.scatter(
    14,
    [3, 28, 30, 44],
    (x, y) => b.regionAt(x, y) === Region.Falls,
    () =>
      b.choose(
        ["fern", "reeds", "mossRock", "willow", "birch"] as const,
        [4, 3, 1, 1, 1],
      ),
    1,
  );

  // ---------------------------------------------------------------- mirror lake
  place("rowboat", px(36), px(56) + 4);
  place("lamp", px(30) + 4, px(62));
  place("bench", px(35), px(63));
  for (let y = 40; y <= 64; y++) {
    for (let x = 14; x <= 48; x++) {
      if (b.get(x, y) !== Ground.Grass || b.isReserved(x, y)) continue;
      const nearWater = [-1, 0, 1].some((dy) =>
        [-1, 0, 1].some((dx) => b.get(x + dx, y + dy) === Ground.Water),
      );
      if (nearWater && b.rng() < 0.32) b.place("reeds", px(x) + 8, px(y) + 14);
    }
  }
  b.scatter(
    10,
    [12, 40, 50, 66],
    (x, y) => b.regionAt(x, y) === Region.Lake,
    () => b.choose(["willow", "birch", "bush"] as const, [3, 2, 2]),
    2,
  );

  // ---------------------------------------------------------------- maple village
  place("bakery", px(127), px(63));
  place("flowerShop", px(148), px(63));
  place("generalStore", px(127), px(81));
  place("cafe", px(148), px(81));
  place("villageHouseA", px(129), px(53));
  place("villageHouseB", px(146), px(53));
  place("fountain", px(137.5), px(69) + 6);
  place("marketStall", px(132.5), px(72) + 4);
  place("marketStall", px(142.5), px(72) + 4, true);
  for (const [x, y] of [
    [130.5, 63],
    [144.5, 63],
    [130.5, 75.5],
    [144.5, 75.5],
    [135, 86],
    [140, 92],
    [121, 62.5],
    [135, 56],
    [140, 50],
  ]) {
    place("lamp", px(x), px(y));
  }
  place("noticeBoard", px(119.5), px(62) + 6);
  place("signpost", px(116.5), px(61) + 13);
  place("bench", px(140.5), px(76) + 8);
  place("bench", px(134.5), px(61) + 6);
  for (const [t, x, y] of [
    ["barrel", 121.5, 59],
    ["crate", 122.8, 59.6],
    ["barrel", 152.5, 60],
    ["crate", 153.5, 78],
    ["barrel", 122, 79],
    ["lavender", 131, 60],
    ["lavender", 144, 60],
    ["lavender", 131, 78],
    ["lavender", 144, 78],
  ] as const) {
    place(t, px(x), px(y));
  }
  b.scatter(
    16,
    [118, 44, 158, 98],
    (x, y) => b.regionAt(x, y) === Region.Village,
    () => b.choose(["maple", "maple", "birch", "bush", "roseBush"] as const),
    2,
  );

  // ---------------------------------------------------------------- sunset beach
  const beachY = (x: number) => px(coastY(x) - 3);
  place("lighthouse", px(151), px(coastY(151) - 2.5));
  place("beachUmbrella", px(60), beachY(60));
  place("beachTowel", px(62), beachY(62) + 4);
  place("beachUmbrella", px(122), beachY(122), true);
  place("beachTowel", px(120), beachY(120) + 4);
  place("campfire", px(92), beachY(92) - 8);
  place("logSeat", px(92), beachY(92) - 30);
  place("logSeat", px(88.5), beachY(88) - 8);
  place("logSeat", px(95.5), beachY(95) - 8);
  place("bench", px(108), beachY(108) + 6);
  place("bench", px(112), beachY(112) + 6);
  place("lamp", px(36.5), px(pierStart) + 4);
  for (const [x, dy] of [
    [48, 2],
    [74, 4],
    [101, 3],
    [131, 2],
  ]) {
    place("driftwood", px(x), beachY(x) + dy * 4);
  }
  for (const x of [144, 147, 155, 157])
    place("rockLarge", px(x), beachY(x) + 10);
  place("heartStone", stones[0].x, stones[0].y);
  place("heartStone", stones[1].x, stones[1].y);
  b.scatter(
    30,
    [4, 96, 156, 112],
    (x, y) => b.regionAt(x, y) === Region.Beach,
    () => b.choose(["palm", "palm", "palm", "rock"] as const),
    2,
    isSand,
  );

  // ---------------------------------------------------------------- heart island
  place("cherry", px(29.5), px(124));
  place("cherry", px(38.5), px(124), true);
  place("palm", px(27.5), px(127.5));
  place("palm", px(40.5), px(127.5), true);
  place("lantern", px(31), px(127) + 6);
  place("lantern", px(37), px(127) + 6);
  place("bench", px(34), px(129) + 4);

  // ---------------------------------------------------------------- map edges
  for (let y = 0; y < 100; y += 1.25) {
    const t1: ObjectType = b.rng() < 0.6 ? "pine" : "oakDark";
    const t2: ObjectType = b.rng() < 0.6 ? "pine" : "maple";
    place(t1, px(158.6) - b.rng() * 4, px(y) + 8);
    place(t2, px(157.4) - b.rng() * 6, px(y + 0.6) + 8);
  }
  for (let y = 28; y < 104; y += 1.25) {
    const t1: ObjectType = b.rng() < 0.6 ? "pine" : "oak";
    place(t1, px(1.2) + b.rng() * 4, px(y) + 8);
    if (y > 46)
      place(
        b.rng() < 0.5 ? "pine" : "birch",
        px(2.4) + b.rng() * 6,
        px(y + 0.6) + 8,
      );
  }

  // ---------------------------------------------------------------- countryside
  const country = (x: number, y: number) =>
    b.regionAt(x, y) === Region.Countryside || b.regionAt(x, y) === Region.Home;
  b.scatter(
    150,
    [3, 30, 156, 104],
    country,
    () =>
      b.choose(
        ["oak", "oakDark", "birch", "cherry", "maple", "pine"] as const,
        [6, 4, 3, 2, 2, 2],
      ),
    2,
  );
  b.scatter(
    110,
    [3, 30, 156, 104],
    country,
    () =>
      b.choose(
        [
          "bush",
          "berryBush",
          "rock",
          "stump",
          "fern",
          "lavender",
          "mossRock",
        ] as const,
        [6, 3, 4, 1, 3, 2, 1],
      ),
    1,
  );
  b.scatter(
    18,
    [97, 16, 125, 34],
    (x, y) => b.regionAt(x, y) === Region.Meadow,
    () => b.choose(["bush", "berryBush", "birch"] as const),
    2,
  );

  // ---------------------------------------------------------------- tall grass
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (b.get(x, y) !== Ground.Grass || b.isReserved(x, y)) continue;
      const r = b.regionAt(x, y);
      let threshold = 0.64;
      if (r === Region.Meadow) threshold = 0.4;
      else if (r === Region.Forest || r === Region.Falls || r === Region.Lake)
        threshold = 0.6;
      else if (r !== Region.Countryside) continue;
      if (valueNoise(x / 5, y / 5, 77) < threshold) continue;
      const allGrass = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].every(([dx, dy]) => isGrass(b.get(x + dx, y + dy)));
      if (allGrass) b.tallGrass[y * b.w + x] = 1;
    }
  }

  return {
    houseDoor: { x: px(HOME.x) - 10, y: px(HOME.y) - 4, w: 20, h: 16 },
    houseOutside: { x: px(HOME.x), y: px(HOME.y) + 22 },
    caveDoor: { x: px(8), y: px(caveTop + 4) - 2, w: 48, h: 16 },
    caveOutside: { x: px(9.5), y: px(caveTop + 5) + 8 },
    island: { stones, planks },
    home: { x: px(HOME.x), y: px(HOME.y) + 34 },
  };
}
