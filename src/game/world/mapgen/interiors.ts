import { TILE } from "../../config";
import { Ground } from "../ground";
import { Region } from "../regions";
import type { Rect } from "../worldMap";
import type { MapBuilder } from "./builder";

const T = TILE;
const px = (t: number) => t * T;

export interface InteriorsResult {
  houseBounds: Rect;
  houseArrival: { x: number; y: number };
  houseExit: Rect;
  caveBounds: Rect;
  caveArrival: { x: number; y: number };
  caveExit: Rect;
}

/** The cottage and Moonstone Cave, painted to the right of the overworld at column `ox`. */
export function buildInteriors(
  b: MapBuilder,
  ox: number,
  wild = false,
): InteriorsResult {
  // ---------------------------------------------------------------- the cottage
  const HX = ox;
  const HY = 4;
  const HW = 20;
  const HH = 15;
  b.fillRect(HX, HY, HX + HW - 1, HY + HH - 1, Ground.Wall);
  b.fillRect(HX + 1, HY + 3, HX + HW - 2, HY + HH - 2, Ground.WoodFloor);
  b.fillRect(HX + 9, HY + HH - 1, HX + 10, HY + HH - 1, Ground.WoodFloor);
  b.regionRect(HX, HY, HX + HW - 1, HY + HH - 1, Region.HouseInside);

  const hx = (t: number) => px(HX + t);
  const hy = (t: number) => px(HY + t);
  const wallBase = hy(3) - 1;
  if (wild) {
    // a bare little room: a bed, a window, a doormat. The rest of the house is unfinished
    // (behind a plank partition) until the couple extends it.
    b.place("window", hx(6), wallBase);
    b.place("bed", hx(3) + 2, hy(6) + 10);
    b.place("doormat", hx(10), hy(13) + 14);
    for (let y = 3; y <= 13; y++) b.place("woodWall", hx(13) + 8, hy(y) + 16);
  } else {
    b.place("window", hx(6), wallBase);
    b.place("window", hx(12) + 8, wallBase);
    b.place("picture", hx(3) + 2, wallBase - 10);
    b.place("picture", hx(17) + 6, wallBase - 10);
    b.place("fireplace", hx(10), hy(3) + 8);
    b.place("bed", hx(3) + 2, hy(6) + 10);
    b.place("nightstand", hx(5) + 6, hy(3) + 14);
    b.place("dresser", hx(7) - 2, hy(3) + 12);
    b.place("kitchen", hx(16) + 4, hy(3) + 12);
    b.place("rugHeart", hx(10), hy(8));
    b.place("sofa", hx(10), hy(9) + 12);
    b.place("floorLamp", hx(13) + 4, hy(9) + 10);
    b.place("table", hx(16), hy(8) + 8);
    b.place("chair", hx(14) + 2, hy(8) + 6);
    b.place("chair", hx(18) - 2, hy(8) + 6, true);
    b.place("bookshelf", hx(3), hy(12) + 10);
    b.place("chest", hx(6) + 4, hy(12) + 10);
    b.place("plantPot", hx(1) + 10, hy(9) + 6);
    b.place("plantPot", hx(18) + 6, hy(12) + 10);
    b.place("plantPot", hx(7), hy(12) + 12);
    b.place("doormat", hx(10), hy(13) + 14);
  }

  // ---------------------------------------------------------------- Moonstone Cave
  const CX = ox;
  const CY = 22;
  const CW = 44;
  const CH = 34;
  b.fillRect(CX, CY, CX + CW - 1, CY + CH - 1, Ground.CaveWall);
  const floor = Ground.CaveFloor;
  const carve = (pts: Array<[number, number]>, w: number, seed: number) =>
    b.path(
      pts.map(([x, y]) => [CX + x, CY + y] as [number, number]),
      w,
      floor,
      { wobble: 0.5, seed, bridge: false, reserve: false },
    );
  b.fillEllipse(CX + 22, CY + 15, 14, 8.5, floor, 0.35, 81);
  b.fillEllipse(CX + 8, CY + 11, 6, 5, floor, 0.4, 82);
  b.fillEllipse(CX + 36, CY + 10, 6, 5, floor, 0.4, 83);
  b.fillEllipse(CX + 31, CY + 25, 8, 5, floor, 0.35, 84);
  carve(
    [
      [12, 13],
      [8, 11],
    ],
    3,
    85,
  );
  carve(
    [
      [31, 12],
      [36, 10],
    ],
    3,
    86,
  );
  carve(
    [
      [27, 20],
      [31, 25],
    ],
    3,
    87,
  );
  carve(
    [
      [22, 21],
      [21.5, 27],
      [22, 33.6],
    ],
    3.3,
    88,
  );
  b.fillEllipse(CX + 32.5, CY + 25.5, 4, 2.2, Ground.Water, 0.2, 89);
  b.regionRect(CX, CY, CX + CW - 1, CY + CH - 1, Region.Cave);

  const cx = (t: number) => px(CX + t);
  const cy = (t: number) => px(CY + t);
  b.place("altar", cx(22), cy(9) + 4);
  if (!wild) b.place("chest", cx(7), cy(11) + 8);
  b.place("crystalPink", cx(20) - 4, cy(9) + 6);
  b.place("crystalBlue", cx(24) + 4, cy(9) + 6);

  // Crystals and stalagmites grow along the walls.
  const isFloor = (x: number, y: number) => b.get(x, y) === floor;
  const wallAbove = (x: number, y: number) =>
    b.get(x, y - 1) === Ground.CaveWall;
  let crystals = 0;
  for (let attempt = 0; attempt < 600 && crystals < 26; attempt++) {
    const x = CX + 2 + Math.floor(b.rng() * (CW - 4));
    const y = CY + 2 + Math.floor(b.rng() * (CH - 6));
    if (
      !isFloor(x, y) ||
      !wallAbove(x, y) ||
      b.isReserved(x, y) ||
      b.isReserved(x - 1, y) ||
      b.isReserved(x + 1, y)
    )
      continue;
    b.place(
      crystals % 3 === 2 ? "crystalPink" : "crystalBlue",
      px(x) + 8,
      px(y) + 12,
      b.rng() < 0.5,
    );
    crystals++;
  }
  // ore veins: copper near the entrance, iron and gold deeper inside
  b.scatter(
    22,
    [CX + 2, CY + 2, CX + CW - 3, CY + CH - 5],
    () => true,
    () => b.choose(["oreCopper", "oreIron", "oreGold"] as const, [9, 6, 3]),
    1,
    (g) => g === floor,
  );
  b.scatter(
    14,
    [CX + 2, CY + 2, CX + CW - 3, CY + CH - 5],
    () => true,
    () =>
      b.choose([
        "stalagmite",
        "caveRock",
        "mushroomGlow",
        "mushroomGlow",
      ] as const),
    1,
    (g) => g === floor,
  );

  return {
    houseBounds: { x: px(HX), y: px(HY), w: px(HW), h: px(HH) },
    houseArrival: { x: hx(10), y: hy(12) + 10 },
    houseExit: { x: hx(9), y: hy(14) + 2, w: 32, h: 16 },
    caveBounds: { x: px(CX), y: px(CY), w: px(CW), h: px(CH) },
    caveArrival: { x: cx(22), y: cy(31) + 4 },
    caveExit: { x: cx(20), y: cy(33) + 2, w: 64, h: 16 },
  };
}
