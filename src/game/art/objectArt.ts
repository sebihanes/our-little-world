import { OBJECTS, type ObjectType } from '../world/objectCatalog';
import * as B from './buildingArt';
import * as I from './interiorArt';
import * as N from './natureArt';
import * as P from './propArt';
import { drawOre, drawShippingBin } from './cropArt';
import * as G from './progressArt';
import { ellipse, makeCanvas, outline, type Ctx } from './pixel';

/** Procedural pixel art for every object in the catalog. */

type Draw = (ctx: Ctx, frame: number) => void;

const DRAW: Record<ObjectType, Draw> = {
  oak: N.oak,
  oakDark: N.oakDark,
  pine: N.pine,
  birch: N.birch,
  cherry: N.cherry,
  maple: N.maple,
  willow: N.willow,
  palm: N.palm,
  appleTree: N.appleTree,
  magicTree: N.magicTree,
  ancientTree: N.ancientTree,
  bush: N.bush,
  berryBush: N.berryBush,
  roseBush: N.roseBush,
  hedge: N.hedge,
  rock: N.rock,
  rockLarge: N.rockLarge,
  mossRock: N.mossRock,
  stump: N.stump,
  log: N.log,
  mushroomGlow: N.mushroomGlow,
  mushroomRed: N.mushroomRed,
  reeds: N.reeds,
  fern: N.fern,
  lavender: N.lavender,
  sunflower: N.sunflower,
  cottage: B.cottage,
  barn: B.barn,
  bakery: B.bakery,
  flowerShop: B.flowerShop,
  generalStore: B.generalStore,
  cafe: B.cafe,
  villageHouseA: B.villageHouseA,
  villageHouseB: B.villageHouseB,
  lighthouse: B.lighthouse,
  caveEntrance: B.caveEntrance,
  fountain: P.fountain,
  well: P.well,
  marketStall: (ctx) => P.marketStall(ctx),
  noticeBoard: P.noticeBoard,
  signpost: P.signpost,
  lamp: P.lamp,
  lantern: P.lantern,
  bench: P.bench,
  picnicBlanket: P.picnicBlanket,
  basket: P.basket,
  roseArch: P.roseArch,
  fenceH: P.fenceH,
  fenceV: P.fenceV,
  mailbox: P.mailbox,
  scarecrow: P.scarecrow,
  hayBale: P.hayBale,
  trough: P.trough,
  crate: P.crate,
  barrel: P.barrel,
  cabbage: P.cabbage,
  pumpkin: (ctx) => P.pumpkin(ctx),
  wheat: P.wheat,
  carrot: P.carrot,
  beachUmbrella: P.beachUmbrella,
  beachTowel: P.beachTowel,
  campfire: P.campfire,
  logSeat: P.logSeat,
  rowboat: P.rowboat,
  driftwood: P.driftwood,
  heartStone: P.heartStone,
  bridgePlank: P.bridgePlank,
  bed: I.bed,
  nightstand: I.nightstand,
  fireplace: I.fireplace,
  bookshelf: I.bookshelf,
  sofa: I.sofa,
  rugHeart: I.rugHeart,
  table: I.table,
  chair: I.chair,
  kitchen: I.kitchen,
  plantPot: I.plantPot,
  window: I.window,
  picture: I.picture,
  doormat: I.doormat,
  floorLamp: I.floorLamp,
  dresser: I.dresser,
  crystalBlue: N.crystalBlue,
  crystalPink: N.crystalPink,
  stalagmite: N.stalagmite,
  caveRock: N.caveRock,
  altar: I.altar,
  chest: I.chest,
  shippingBin: drawShippingBin,
  oreCopper: (ctx) => drawOre(ctx, '#d9773a', '#ffb070', 1),
  oreIron: (ctx) => drawOre(ctx, '#aebbd0', '#eef4ff', 2),
  oreGold: (ctx) => drawOre(ctx, '#f2c12e', '#fff09a', 3),
  cabin: G.cabin,
  coop: G.coop,
  greenhouse: G.greenhouse,
  pond: G.pond,
  woodPath: G.woodPath,
  stonePath: G.stonePath,
  weed: G.weed,
  rockfall: G.rockfall,
  woodWall: G.woodWall,
};

const DEFAULT_OUTLINE = '#2e1f2b';

/** Draws an object; animated objects become a horizontal strip of frames. */
export function drawObject(type: ObjectType): HTMLCanvasElement {
  const def = OBJECTS[type];
  const frames = def.frames ?? 1;
  const [canvas, ctx] = makeCanvas(def.width * frames, def.height);
  for (let f = 0; f < frames; f++) {
    // Each frame is drawn on its own canvas so draw code can read back its own pixels.
    const [fc, fctx] = makeCanvas(def.width, def.height);
    DRAW[type](fctx, f);
    if (def.outline !== false) outline(fctx, 0, 0, def.width, def.height, def.outline ?? DEFAULT_OUTLINE);
    ctx.drawImage(fc, f * def.width, 0);
  }
  return canvas;
}

/** Soft contact shadow placed under characters. */
export function drawShadow(w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  ellipse(ctx, Math.floor(w / 2), Math.floor(h / 2), Math.floor(w / 2) - 1, Math.floor(h / 2), 'rgba(52,34,48,0.26)');
  ellipse(ctx, Math.floor(w / 2), Math.floor(h / 2), Math.floor(w / 2) - 3, Math.max(1, Math.floor(h / 2) - 1), 'rgba(52,34,48,0.12)');
  return canvas;
}
