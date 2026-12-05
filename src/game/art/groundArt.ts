import { CHUNK_TILES, TILE } from '../config';
import { Biome, Ground, isWaterGround, type BiomeKind } from '../world/ground';
import { OBJECTS, type PlacedObject } from '../world/objectCatalog';
import { HEART_BEDS, heartValue, OUR_LAND } from '../world/mapgen/overworld';
import { Region, REGIONS, type RegionId } from '../world/regions';
import type { WorldMap } from '../world/worldMap';
import { bayer } from './paint';
import { disc, ellipse, hash2, makeCanvas, rect, rgb, valueNoise } from './pixel';

/**
 * Bakes the ground into square chunks (CHUNK_TILES × CHUNK_TILES tiles): grass that varies by
 * biome, soft shorelines with depth, cliffs, wet sand, docks, floors and walls, hand-placed
 * looking details and baked object shadows (sun from the upper left). Chunks are baked on
 * demand so the first frame appears quickly, even on phones.
 */

type RGB = [number, number, number];

const hex = (h: string): RGB => rgb(h);
const pal = (list: string[]): RGB[] => list.map(hex);

const GRASS: Record<BiomeKind, RGB[]> = {
  [Biome.Normal]: pal(['#679f49', '#70aa50', '#7ab557', '#85bf5f', '#90c868']),
  [Biome.Forest]: pal(['#456f43', '#4d7a48', '#56854d', '#609053', '#6a9a59']),
  [Biome.Meadow]: pal(['#78b153', '#84bc5b', '#90c663', '#9ccf6b', '#a9d775']),
  [Biome.Garden]: pal(['#5fa64f', '#69b157', '#74bb5f', '#80c467', '#8bcc6f']),
  [Biome.Beach]: pal(['#86b660', '#91bf67', '#9cc86f', '#a7d077', '#b2d880']),
  [Biome.Plateau]: pal(['#456f43', '#4d7a48', '#56854d', '#609053', '#6a9a59']),
};

const C = {
  bank: hex('#5a8a3f'),
  dirt: pal(['#b9925f', '#c9a46d', '#d6b47c', '#e2c58f']),
  dirtEdge: hex('#a88456'),
  stone: pal(['#c9bca3', '#d6cab2', '#e2d8c3']),
  mortar: hex('#a59680'),
  flag: pal(['#b8b2a6', '#c9c3b6', '#d8d3c7']),
  flagGap: hex('#8f897e'),
  sand: pal(['#e2cc98', '#e9d4a2', '#efdcac', '#f4e4b8']),
  wetSand: pal(['#c9b282', '#d2bb8b']),
  foam: hex('#eef8f6'),
  lake: pal(['#2f6f9c', '#3a82ad', '#4895bf', '#58a8cd', '#6dbcd8', '#86cfe0']),
  sea: pal(['#1f5a8a', '#276b9b', '#3080ac', '#3b96bb', '#4aaec7', '#64c6d2', '#86dcd8']),
  soil: pal(['#6e4a30', '#7d5538', '#8c6040', '#9b6c48']),
  plank: pal(['#a5764a', '#b38152', '#c08d5c', '#cc9966']),
  plankGap: hex('#5e3b26'),
  bedSoil: pal(['#6b4430', '#774c35']),
  bedStone: hex('#d9cbb0'),
  rock: pal(['#5a5560', '#6b6571', '#7d7782', '#908a94', '#a6a0a8']),
  rockDark: hex('#3e3944'),
  fall: pal(['#5aa7cf', '#78bfe0', '#9bd5ec', '#c8ecf7', '#f2fbff']),
  floor: pal(['#9a6a45', '#a8764e', '#b58258', '#c08d61']),
  floorGap: hex('#6b4530'),
  wallpaper: pal(['#f3e1cf', '#f7e8d9']),
  wallTrim: hex('#b8865a'),
  wainscot: pal(['#8a5a3c', '#9a6a45', '#a8764e']),
  wallTop: hex('#4a3236'),
  caveFloor: pal(['#5b5170', '#665b7d', '#72668a', '#7f7398']),
  caveWall: pal(['#2a2438', '#363048', '#463e5c', '#574e70', '#6d6388']),
  caveTop: hex('#1d1828'),
  void: hex('#0b0812'),
};

const FLOWERS: Record<BiomeKind, string[]> = {
  [Biome.Normal]: ['#f7a1c4', '#fbf3e6', '#f6d55c', '#c9a7ea', '#ef7f8c'],
  [Biome.Forest]: ['#c9a7ea', '#9fd8ee', '#fbf3e6'],
  [Biome.Meadow]: ['#f7a1c4', '#fbf3e6', '#f6d55c', '#c9a7ea', '#ef7f8c', '#ffb36b', '#9fd8ee'],
  [Biome.Garden]: ['#e8506a', '#f7a1c4', '#fbe3ea', '#ffffff', '#ffb3c8'],
  [Biome.Beach]: ['#fbf3e6', '#f6d55c'],
  [Biome.Plateau]: ['#c9a7ea', '#fbf3e6'],
};

const FLOWER_DENSITY: Record<BiomeKind, number> = {
  [Biome.Normal]: 0.13,
  [Biome.Forest]: 0.04,
  [Biome.Meadow]: 0.42,
  [Biome.Garden]: 0.26,
  [Biome.Beach]: 0.05,
  [Biome.Plateau]: 0.03,
};

function pick<T>(list: T[], v: number): T {
  return list[Math.max(0, Math.min(list.length - 1, Math.floor(v * list.length)))];
}

interface ShadowShape {
  kind: 'ellipse' | 'rect';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface GroundBaker {
  readonly chunksX: number;
  readonly chunksY: number;
  isEmpty(cx: number, cy: number): boolean;
  bake(cx: number, cy: number): HTMLCanvasElement;
  /** Same as bake, in small steps: each `next()` paints a strip of rows. */
  bakeSteps(cx: number, cy: number): Generator<void, HTMLCanvasElement, void>;
}

export function createGroundBaker(map: WorldMap): GroundBaker {
  const { width: W, height: H } = map;
  const g = (tx: number, ty: number): number => (tx < 0 || ty < 0 || tx >= W || ty >= H ? Ground.Void : map.ground[ty * W + tx]);
  const biomeOf = (tx: number, ty: number): BiomeKind => {
    const cx = Math.max(0, Math.min(W - 1, tx));
    const cy = Math.max(0, Math.min(H - 1, ty));
    return REGIONS[map.region[cy * W + cx] as RegionId].biome;
  };

  // ---- water depth (tiles to the nearest non-water tile), for smooth shore gradients
  const depth = new Float32Array(W * H);
  {
    const queue: number[] = [];
    for (let i = 0; i < W * H; i++) {
      if (isWaterGround(map.ground[i]) && map.ground[i] !== Ground.Waterfall) depth[i] = 99;
      else {
        depth[i] = 0;
        queue.push(i);
      }
    }
    let head = 0;
    while (head < queue.length) {
      const i = queue[head++];
      const x = i % W;
      const y = (i - x) / W;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (depth[j] > depth[i] + 1) {
          depth[j] = depth[i] + 1;
          queue.push(j);
        }
      }
    }
  }
  const depthAt = (px: number, py: number): number => {
    const fx = px / TILE - 0.5;
    const fy = py / TILE - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const d = (x: number, y: number) => {
      const cx = Math.max(0, Math.min(W - 1, x));
      const cy = Math.max(0, Math.min(H - 1, y));
      return Math.min(6, depth[cy * W + cx]);
    };
    const a = d(x0, y0) + (d(x0 + 1, y0) - d(x0, y0)) * tx;
    const b = d(x0, y0 + 1) + (d(x0 + 1, y0 + 1) - d(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };

  // ---- vertical index inside cliff / wall bands
  const bandIndex = (tx: number, ty: number, kind: number): number => {
    let k = 0;
    while (g(tx, ty - k - 1) === kind && k < 8) k++;
    return k;
  };
  const floorBelow = (tx: number, ty: number, floor: number, max: number): number => {
    for (let k = 1; k <= max; k++) if (g(tx, ty + k) === floor) return k;
    return 0;
  };

  // ---- shadows by chunk
  const CH = CHUNK_TILES * TILE;
  const chunksX = Math.ceil(W / CHUNK_TILES);
  const chunksY = Math.ceil(H / CHUNK_TILES);
  const shadowsByChunk = new Map<number, ShadowShape[]>();
  for (const o of map.objects) {
    const s = OBJECTS[o.type].shadow;
    if (!s || isDynamicObject(map, o)) continue;
    const flip = o.flip ? -1 : 1;
    let shape: ShadowShape;
    if (s.kind === 'ellipse') {
      shape = { kind: 'ellipse', cx: o.x + (s.dx ?? 0) * (flip > 0 ? 1 : 0.5), cy: o.y + (s.dy ?? 0), rx: s.rx, ry: s.ry };
    } else {
      shape = { kind: 'rect', cx: o.x + (s.dx ?? 0), cy: o.y - s.h / 2 + (s.dy ?? 0), rx: s.w / 2, ry: s.h / 2 };
    }
    const x0 = Math.floor((shape.cx - shape.rx - 2) / CH);
    const x1 = Math.floor((shape.cx + shape.rx + 2) / CH);
    const y0 = Math.floor((shape.cy - shape.ry - 2) / CH);
    const y1 = Math.floor((shape.cy + shape.ry + 2) / CH);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const k = cy * chunksX + cx;
        const list = shadowsByChunk.get(k);
        if (list) list.push(shape);
        else shadowsByChunk.set(k, [shape]);
      }
    }
  }

  // ---- distance helpers for edge pixels
  const distTo = (px: number, py: number, pred: (k: number) => boolean): number => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    const cx = px + 0.5;
    const cy = py + 0.5;
    let best = 99;
    for (let y = ty - 1; y <= ty + 1; y++) {
      for (let x = tx - 1; x <= tx + 1; x++) {
        if (!pred(g(x, y))) continue;
        const x0 = x * TILE;
        const y0 = y * TILE;
        const dx = Math.max(x0 - cx, 0, cx - (x0 + TILE));
        const dy = Math.max(y0 - cy, 0, cy - (y0 + TILE));
        const d = Math.hypot(dx, dy);
        if (d < best) best = d;
      }
    }
    return best;
  };
  const uniform = new Uint8Array(W * H);
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const k = g(tx, ty);
      let same = true;
      for (let dy = -1; dy <= 1 && same; dy++) for (let dx = -1; dx <= 1 && same; dx++) same = g(tx + dx, ty + dy) === k;
      uniform[ty * W + tx] = same ? 1 : 0;
    }
  }

  const grassAt = (px: number, py: number): RGB => {
    const jx = (valueNoise(px / 11, py / 11, 3) - 0.5) * 26;
    const jy = (valueNoise(px / 11, py / 11, 4) - 0.5) * 26;
    const biome = biomeOf(Math.floor((px + jx) / TILE), Math.floor((py + jy) / TILE));
    const ramp = GRASS[biome];
    let v = valueNoise(px / 34, py / 34, 1) * 0.6 + valueNoise(px / 9, py / 9, 2) * 0.4;
    const blade = hash2(px, py >> 1, 5);
    if (blade < 0.05) v -= 0.22;
    else if (blade > 0.965) v += 0.2;
    return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * ramp.length + (bayer(px, py) - 0.5) * 0.6)))];
  };

  const isGrassy = (k: number) => k === Ground.Grass;
  const isLand = (k: number) => !isWaterGround(k) && k !== Ground.Dock && k !== Ground.Bridge && k !== Ground.Void;

  const color = (px: number, py: number): RGB => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    const kind = g(tx, ty);
    const lx = px % TILE;
    const ly = py % TILE;
    const uni = uniform[ty * W + tx] === 1;

    switch (kind) {
      case Ground.Grass: {
        if (!uni) {
          const dw = distTo(px, py, (k) => k === Ground.Water);
          if (dw < 1.5) return C.bank;
          const ds = distTo(px, py, (k) => k === Ground.Sand);
          if (ds < 3 + hash2(px, py, 8) * 4 && bayer(px, py) > ds / 7) return pick(C.sand, valueNoise(px / 6, py / 6, 9));
        }
        return grassAt(px, py);
      }
      case Ground.Path:
      case Ground.Cobble:
      case Ground.Stone: {
        if (!uni) {
          const dg = distTo(px, py, isGrassy);
          if (dg < 0.8 + hash2(px, py, 7) * 2) return grassAt(px, py);
          if (dg < 2.4) return kind === Ground.Path ? C.dirtEdge : C.mortar;
        }
        if (kind === Ground.Cobble) {
          const row = Math.floor(py / 5);
          const off = (row % 2) * 3;
          const sx = (px + off) % 7;
          const sy = py % 5;
          if (sx === 0 || sy === 0) return hash2(px, py, 12) < 0.12 ? GRASS[Biome.Normal][1] : C.mortar;
          const base = C.stone[Math.floor(hash2(Math.floor((px + off) / 7), row, 11) * 3)];
          return sy === 1 ? C.stone[2] : sx === 6 ? C.stone[0] : base;
        }
        if (kind === Ground.Stone) {
          const sx = (px + (Math.floor(py / 8) % 2) * 5) % 10;
          const sy = py % 8;
          if (sx === 0 || sy === 0) return C.flagGap;
          return C.flag[sy === 1 ? 2 : Math.floor(hash2(Math.floor((px + 5) / 10), Math.floor(py / 8), 13) * 2)];
        }
        const h = hash2(px, py, 5);
        if (h < 0.03) return C.dirtEdge;
        if (h > 0.975) return C.dirt[3];
        const v = valueNoise(px / 7, py / 7, 6) * 0.7 + valueNoise(px / 2.5, py / 2.5, 7) * 0.3;
        return pick(C.dirt, v * 0.9 + 0.1);
      }
      case Ground.Sand: {
        const dsea = distTo(px, py, (k) => k === Ground.Sea);
        if (dsea < 2) return C.foam;
        if (dsea < 9 + valueNoise(px / 8, py / 8, 14) * 6) return C.wetSand[bayer(px, py) > 0.5 ? 1 : 0];
        if (!uni) {
          const dw = distTo(px, py, (k) => k === Ground.Water);
          if (dw < 1.4) return C.wetSand[0];
        }
        const v = valueNoise(px / 16, py / 9, 15) * 0.65 + valueNoise(px / 3, py / 3, 16) * 0.35;
        if (hash2(px, py, 17) < 0.02) return C.sand[0];
        return pick(C.sand, v);
      }
      case Ground.Water:
      case Ground.Sea: {
        const sea = kind === Ground.Sea;
        const d = depthAt(px, py);
        if (!sea && d < 1.0) {
          const dl = distTo(px, py, isLand);
          if (dl < 1.6) return C.sand[1];
          if (dl < 2.6) return C.foam;
        }
        const ramp = sea ? C.sea : C.lake;
        const n = (valueNoise(px / 18, py / 7, sea ? 19 : 18) - 0.5) * 0.55;
        const v = 1 - Math.min(1, d / (sea ? 5.5 : 4)) + n * 0.5;
        if (g(tx, ty - 1) === Ground.Dock && ly < 4) return ramp[0];
        return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(v * (ramp.length - 0.01) + (bayer(px, py) - 0.5) * 0.7)))];
      }
      case Ground.Dock:
      case Ground.Bridge: {
        const horizontalRun = isWaterGround(g(tx - 1, ty)) || isWaterGround(g(tx + 1, ty)) ? false : true;
        const along = kind === Ground.Bridge ? (isWaterGround(g(tx, ty - 1)) || isWaterGround(g(tx, ty + 1)) ? 'h' : 'v') : 'v';
        const u = along === 'v' ? px : py;
        const vv = along === 'v' ? py : px;
        if (u % 5 === 4) return C.plankGap;
        if (kind === Ground.Bridge) {
          const edgeA = along === 'v' ? isWaterGround(g(tx - 1, ty)) && lx < 2 : isWaterGround(g(tx, ty - 1)) && ly < 2;
          const edgeB = along === 'v' ? isWaterGround(g(tx + 1, ty)) && lx > 13 : isWaterGround(g(tx, ty + 1)) && ly > 13;
          if (edgeA || edgeB) return C.plankGap;
        }
        if (kind === Ground.Dock && ly === 15 && !isWaterGround(g(tx, ty + 1)) && g(tx, ty + 1) !== Ground.Dock) return C.plankGap;
        void horizontalRun;
        const board = Math.floor(u / 5);
        const c = C.plank[Math.floor(hash2(board, Math.floor(vv / 13), 21) * 4)];
        return hash2(px, py, 22) < 0.05 ? C.plank[0] : c;
      }
      case Ground.Soil: {
        if (!uni) {
          const dg = distTo(px, py, (k) => k !== Ground.Soil);
          if (dg < 1.2) return C.soil[0];
        }
        if (hash2(px, py, 23) < 0.04) return C.soil[3];
        const r = py % 6;
        return r === 0 ? C.soil[0] : r === 1 ? C.soil[3] : r < 4 ? C.soil[2] : C.soil[1];
      }
      case Ground.FlowerBed: {
        const d = distTo(px, py, (k) => k !== Ground.FlowerBed);
        if (d < 2) return (px + py) % 5 === 0 ? C.mortar : C.bedStone;
        return C.bedSoil[hash2(px, py, 24) < 0.5 ? 0 : 1];
      }
      case Ground.Cliff: {
        const k = bandIndex(tx, ty, Ground.Cliff);
        const fy = k * TILE + ly;
        const lip = 3 + Math.floor(hash2(px, 0, 25) * 3);
        if (fy < lip) return grassAt(px, py);
        if (fy === lip) return hex('#3a5a35');
        const strata = Math.floor((fy + valueNoise(px / 9, 0, 26) * 5) / 9);
        let v = 0.7 - (fy / 64) * 0.55 + (valueNoise(px / 5, strata, 27) - 0.5) * 0.4;
        if ((fy + Math.round(valueNoise(px / 9, 0, 26) * 5)) % 9 === 0) v -= 0.3;
        if (hash2(Math.floor(px / 3), strata, 28) < 0.12 && (px % 3 === 0)) v -= 0.25;
        if (g(tx, ty + 1) !== Ground.Cliff && ly > 12) v -= 0.25;
        return C.rock[Math.max(0, Math.min(4, Math.floor(v * 5 + (bayer(px, py) - 0.5) * 0.6)))];
      }
      case Ground.Waterfall: {
        const k = bandIndex(tx, ty, Ground.Waterfall);
        const streak = valueNoise(px / 1.6, (py - k * 4) / 22, 29);
        const v = 0.35 + streak * 0.55 + (k === 0 && ly < 3 ? 0.4 : 0);
        return pick(C.fall, v);
      }
      case Ground.CaveMouth:
        return hex('#120d1c');
      case Ground.WoodFloor: {
        const row = Math.floor(py / 5);
        if (py % 5 === 4) return C.floorGap;
        const seamOff = Math.floor(hash2(row, 0, 30) * 24);
        if ((px + seamOff) % 24 === 0) return C.floorGap;
        const plank = Math.floor((px + seamOff) / 24);
        const v = hash2(plank, row, 31) * 0.7 + valueNoise(px / 6, py / 2, 32) * 0.3;
        return pick(C.floor, v);
      }
      case Ground.Wall: {
        const fb = floorBelow(tx, ty, Ground.WoodFloor, 3);
        if (!fb) return C.wallTop;
        // fy = pixel row inside the 3-tile wall face, 0 at the top
        const fy = (3 - fb) * TILE + ly;
        if (fy < 3) return C.wallTop;
        if (fy < 5) return C.wallTrim;
        if (fy >= 48 - 12) {
          if (fy === 48 - 12) return C.wallTrim;
          if (fy >= 46) return C.wainscot[0];
          return C.wainscot[px % 6 === 0 ? 0 : px % 6 === 1 ? 2 : 1];
        }
        const motif = (px % 10 === 4 && fy % 10 === 4) || (px % 10 === 9 && fy % 10 === 9);
        if (motif) return hex(px % 20 < 10 ? '#f19bb0' : '#9fc89a');
        return C.wallpaper[(Math.floor(px / 5) % 2) ^ 0];
      }
      case Ground.CaveFloor: {
        const v = valueNoise(px / 10, py / 10, 33) * 0.6 + valueNoise(px / 3, py / 3, 34) * 0.4;
        if (!uni) {
          const dw = distTo(px, py, (k) => k === Ground.CaveWall);
          if (dw < 2) return C.caveFloor[0];
        }
        return pick(C.caveFloor, v);
      }
      case Ground.CaveWall: {
        const fb = floorBelow(tx, ty, Ground.CaveFloor, 2);
        if (!fb) {
          return hash2(px, py, 35) < 0.05 ? C.caveWall[0] : C.caveTop;
        }
        const fy = (2 - fb) * TILE + ly;
        const v = 0.25 + (fy / 32) * 0.45 + (valueNoise(px / 4, fy / 6, 36) - 0.5) * 0.5;
        if (fy < 2) return C.caveWall[4];
        return C.caveWall[Math.max(0, Math.min(4, Math.floor(v * 5)))];
      }
      default:
        return C.void;
    }
  };

  const details = (ctx: CanvasRenderingContext2D, ox: number, oy: number, tx0: number, ty0: number, tw: number, th: number): void => {
    const flower = (x: number, y: number, c: string, center = '#ffe27a') => {
      rect(ctx, x + 1, y + 2, 1, 2, '#4f8a3c');
      rect(ctx, x + 1, y, 1, 1, c);
      rect(ctx, x, y + 1, 3, 1, c);
      rect(ctx, x + 1, y + 2, 1, 1, c);
      rect(ctx, x + 1, y + 1, 1, 1, center);
    };
    for (let ty = ty0; ty < ty0 + th; ty++) {
      for (let tx = tx0; tx < tx0 + tw; tx++) {
        const kind = g(tx, ty);
        const x0 = tx * TILE - ox;
        const y0 = ty * TILE - oy;
        const h = hash2(tx, ty, 41);
        const hx = (n: number, span = 12) => Math.floor(hash2(tx, ty, n) * span) + 2;
        if (kind === Ground.Grass) {
          const biome = biomeOf(tx, ty);
          if (map.tallGrass[ty * W + tx]) continue;
          const ramp = GRASS[biome];
          const dark = `rgb(${ramp[0].join(',')})`;
          const light = `rgb(${ramp[4].join(',')})`;
          const tufts = h < 0.45 ? 1 : h < 0.62 ? 2 : 0;
          for (let i = 0; i < tufts; i++) {
            const x = x0 + hx(50 + i);
            const y = y0 + hx(60 + i);
            rect(ctx, x, y + 1, 1, 2, dark);
            rect(ctx, x + 1, y, 1, 3, dark);
            rect(ctx, x + 2, y + 1, 1, 2, dark);
            rect(ctx, x + 1, y - 1, 1, 1, light);
          }
          if (hash2(tx, ty, 42) < FLOWER_DENSITY[biome]) {
            const colors = FLOWERS[biome];
            const count = 1 + Math.floor(hash2(tx, ty, 43) * (biome === Biome.Meadow ? 4 : 3));
            for (let i = 0; i < count; i++) flower(x0 + hx(70 + i, 11), y0 + hx(80 + i, 10), colors[Math.floor(hash2(tx, ty, 90 + i) * colors.length)]);
          }
          if (biome === Biome.Forest || biome === Biome.Plateau) {
            if (hash2(tx, ty, 44) < 0.22) {
              const leaf = ['#b4692e', '#c98a3c', '#8a6a3a', '#6f8a3a'][Math.floor(hash2(tx, ty, 45) * 4)];
              rect(ctx, x0 + hx(46), y0 + hx(47), 2, 1, leaf);
            }
            if (hash2(tx, ty, 48) < 0.05) {
              const x = x0 + hx(49, 10);
              const y = y0 + hx(51, 10);
              rect(ctx, x, y + 1, 1, 2, '#e8e0d0');
              rect(ctx, x - 1, y, 3, 1, '#d9605a');
            }
            if (hash2(tx, ty, 52) < 0.12) {
              for (let i = 0; i < 4; i++) rect(ctx, x0 + hx(53 + i, 12), y0 + hx(57 + i, 12), 1, 1, '#4c7a3e');
            }
          }
          if (h > 0.97) {
            const x = x0 + hx(61);
            const y = y0 + hx(62);
            rect(ctx, x, y, 2, 1, '#a8a29a');
            rect(ctx, x, y - 1, 2, 1, '#cfc9c0');
          }
        } else if (kind === Ground.Path && h < 0.3) {
          rect(ctx, x0 + hx(63), y0 + hx(64), 2, 1, '#a88456');
          rect(ctx, x0 + hx(63), y0 + hx(64) - 1, 2, 1, '#ecd5a8');
        } else if (kind === Ground.Sand) {
          if (h < 0.08) {
            const x = x0 + hx(65, 11);
            const y = y0 + hx(66, 11);
            const c = ['#f7c6d6', '#fff6ee', '#f6d9b0'][Math.floor(hash2(tx, ty, 67) * 3)];
            rect(ctx, x, y, 3, 2, c);
            rect(ctx, x + 1, y - 1, 1, 1, c);
            rect(ctx, x, y + 1, 3, 1, '#d9b48c');
          } else if (h < 0.1) {
            const x = x0 + hx(68, 10);
            const y = y0 + hx(69, 10);
            const c = '#f08a5c';
            rect(ctx, x + 1, y, 1, 3, c);
            rect(ctx, x, y + 1, 3, 1, c);
            rect(ctx, x - 1, y + 2, 1, 1, c);
            rect(ctx, x + 3, y + 2, 1, 1, c);
          } else if (h < 0.18) {
            rect(ctx, x0 + hx(70), y0 + hx(71), 1, 1, '#c9b282');
          }
        } else if (kind === Ground.Water) {
          const deep = depth[ty * W + tx] >= 2;
          if (deep && hash2(tx, ty, 72) < 0.1 && biomeOf(tx, ty) !== Biome.Normal + 99) {
            const x = x0 + hx(73, 8) + 2;
            const y = y0 + hx(74, 8) + 2;
            ellipse(ctx, x, y, 3, 2, '#4f8f4a');
            ellipse(ctx, x, y - 1, 3, 1, '#6fae5c');
            rect(ctx, x + 1, y - 2, 2, 2, '#4895bf');
            if (hash2(tx, ty, 75) < 0.5) {
              disc(ctx, x - 1, y - 1, 1, '#f7b8d0');
              rect(ctx, x - 1, y - 1, 1, 1, '#fff2c4');
            }
          }
        } else if (kind === Ground.FlowerBed) {
          const inner = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => g(tx + dx, ty + dy) === Ground.FlowerBed));
          const n = inner ? 4 : 2;
          const colors = ['#e8506a', '#f7a1c4', '#ff8fa6', '#fbe3ea', '#e8506a', '#ffffff'];
          for (let i = 0; i < n; i++) {
            const c = colors[Math.floor(hash2(tx, ty, 100 + i) * colors.length)];
            const fx = x0 + (inner ? (i % 2) * 7 + 1 + Math.floor(hash2(tx, ty, 110 + i) * 4) : hx(120 + i, 9) + 1);
            const fy = y0 + (inner ? Math.floor(i / 2) * 7 + 1 + Math.floor(hash2(tx, ty, 130 + i) * 3) : hx(140 + i, 8) + 2);
            rect(ctx, fx, fy + 3, 1, 1, '#3f7a34');
            rect(ctx, fx + 2, fy + 3, 1, 1, '#3f7a34');
            flower(fx, fy, c, '#fff2c4');
          }
        } else if (kind === Ground.CaveFloor) {
          if (h < 0.12) rect(ctx, x0 + hx(150), y0 + hx(151), 2, 1, '#4a4562');
          if (h > 0.95) {
            const x = x0 + hx(152, 10);
            const y = y0 + hx(153, 10);
            rect(ctx, x, y, 2, 1, '#3f7a6a');
            rect(ctx, x + 1, y - 1, 1, 1, '#8fe0cb');
          }
        } else if (kind === Ground.WoodFloor && h < 0.06) {
          rect(ctx, x0 + hx(154), y0 + hx(155), 1, 1, '#7a4e33');
        }
      }
    }
  };

  const applyShadows = (img: ImageData, ox: number, oy: number, w: number, h: number, shapes: ShadowShape[]): void => {
    if (!shapes.length) return;
    const mask = new Uint8Array(w * h);
    for (const s of shapes) {
      const x0 = Math.max(0, Math.floor(s.cx - s.rx - 1 - ox));
      const x1 = Math.min(w - 1, Math.ceil(s.cx + s.rx + 1 - ox));
      const y0 = Math.max(0, Math.floor(s.cy - s.ry - 1 - oy));
      const y1 = Math.min(h - 1, Math.ceil(s.cy + s.ry + 1 - oy));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const wx = x + ox + 0.5;
          const wy = y + oy + 0.5;
          let level = 0;
          if (s.kind === 'ellipse') {
            const nx = (wx - s.cx) / s.rx;
            const ny = (wy - s.cy) / s.ry;
            const d = nx * nx + ny * ny;
            if (d < 0.62) level = 2;
            else if (d < 1 && bayer(x + ox, y + oy) < 0.55) level = 1;
          } else {
            const inX = Math.abs(wx - s.cx) <= s.rx;
            const inY = Math.abs(wy - s.cy) <= s.ry;
            if (inX && inY) level = Math.abs(wx - s.cx) > s.rx - 2 || wy - s.cy > s.ry - 2 ? 1 : 2;
          }
          const i = y * w + x;
          if (level > mask[i]) mask[i] = level;
        }
      }
    }
    const d = img.data;
    for (let i = 0; i < w * h; i++) {
      const level = mask[i];
      if (!level) continue;
      const k = level === 2 ? 0.7 : 0.82;
      const j = i * 4;
      d[j] = Math.round(d[j] * k + 22 * (1 - k));
      d[j + 1] = Math.round(d[j + 1] * k + 14 * (1 - k));
      d[j + 2] = Math.round(d[j + 2] * k + 40 * (1 - k));
    }
  };

  const emptyChunk = new Uint8Array(chunksX * chunksY);
  for (let cy = 0; cy < chunksY; cy++) {
    for (let cx = 0; cx < chunksX; cx++) {
      let empty = true;
      for (let ty = cy * CHUNK_TILES; ty < Math.min(H, (cy + 1) * CHUNK_TILES) && empty; ty++) {
        for (let tx = cx * CHUNK_TILES; tx < Math.min(W, (cx + 1) * CHUNK_TILES) && empty; tx++) {
          if (map.ground[ty * W + tx] !== Ground.Void) empty = false;
        }
      }
      emptyChunk[cy * chunksX + cx] = empty ? 1 : 0;
    }
  }

  /**
   * Natural terrain (grass, dirt paths, sand, water) is sampled through a small noise warp,
   * so shores and paths meander instead of following the 16 px tile staircase. Built pieces
   * (docks, walls, plots, cobbles) keep their straight edges.
   */
  // kind -> warp group; only kinds of the same group blend into each other
  const SOFT = new Map<number, number>([
    [Ground.Grass, 1],
    [Ground.Path, 1],
    [Ground.Sand, 1],
    [Ground.Water, 1],
    [Ground.Sea, 1],
    [Ground.CaveFloor, 2],
    [Ground.CaveWall, 2],
  ]);
  const WARP = 7;
  const heartAt = (px: number, py: number): number => {
    let best = 1;
    for (const h of HEART_BEDS) {
      const v = heartValue((px + 0.5) / TILE, (py + 0.5) / TILE, h.cx, h.cy, h.scale);
      if (v < best) best = v;
    }
    return best;
  };
  const organic = (px: number, py: number): RGB => {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    const k = g(tx, ty);
    if (k === Ground.FlowerBed && HEART_BEDS.length) {
      const inside = heartAt(px, py) <= 0;
      const region = map.region[ty * W + tx];
      if (region === Region.Garden || region === Region.Island) {
        if (!inside) return grassAt(px, py);
        const rim = heartAt(px - 2, py) > 0 || heartAt(px + 2, py) > 0 || heartAt(px, py - 2) > 0 || heartAt(px, py + 2) > 0;
        if (rim) return (px + py) % 5 === 0 ? C.mortar : C.bedStone;
        return C.bedSoil[hash2(px, py, 24) < 0.5 ? 0 : 1];
      }
    }
    const group = SOFT.get(k);
    if (!group) return color(px, py);
    const wx = Math.round((valueNoise(px / 13, py / 13, 41) - 0.5) * 2 * WARP + (valueNoise(px / 4, py / 4, 43) - 0.5) * 2);
    const wy = Math.round((valueNoise(px / 13, py / 13, 42) - 0.5) * 2 * WARP + (valueNoise(px / 4, py / 4, 44) - 0.5) * 2);
    const qx = px + wx;
    const qy = py + wy;
    const k2 = g(Math.floor(qx / TILE), Math.floor(qy / TILE));
    if (SOFT.get(k2) !== group || qx < 0 || qy < 0) return color(px, py);
    return color(qx, qy);
  };

  return {
    chunksX,
    chunksY,
    isEmpty: (cx, cy) => emptyChunk[cy * chunksX + cx] === 1,
    *bakeSteps(cx: number, cy: number): Generator<void, HTMLCanvasElement, void> {
      const tx0 = cx * CHUNK_TILES;
      const ty0 = cy * CHUNK_TILES;
      const tw = Math.min(CHUNK_TILES, W - tx0);
      const th = Math.min(CHUNK_TILES, H - ty0);
      const w = tw * TILE;
      const h = th * TILE;
      const ox = tx0 * TILE;
      const oy = ty0 * TILE;
      const [canvas, ctx] = makeCanvas(w, h);
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const [r, gg, b] = organic(ox + x, oy + y);
          const i = (y * w + x) * 4;
          data[i] = r;
          data[i + 1] = gg;
          data[i + 2] = b;
          data[i + 3] = 255;
        }
        if (y % 24 === 23) yield;
      }
      ctx.putImageData(img, 0, 0);
      yield;
      details(ctx, ox, oy, tx0, ty0, tw, th);
      const shapes = shadowsByChunk.get(cy * chunksX + cx) ?? [];
      if (shapes.length) {
        const shaded = ctx.getImageData(0, 0, w, h);
        applyShadows(shaded, ox, oy, w, h, shapes);
        ctx.putImageData(shaded, 0, 0);
      }
      return canvas;
    },
    bake(cx: number, cy: number): HTMLCanvasElement {
      const steps = this.bakeSteps(cx, cy);
      for (;;) {
        const r = steps.next();
        if (r.done) return r.value;
      }
    },
  };
}

/**
 * In new ("wild") worlds the couple clears their land and extends their house, so those
 * objects can disappear: their shadows are drawn at runtime instead of baked into the ground.
 */
export function isDynamicObject(map: WorldMap, o: PlacedObject): boolean {
  if (map.variant !== 'wild') return false;
  if (o.type === 'cottage' || o.type === 'cabin' || o.type === 'rockfall') return true;
  const region = map.region[Math.floor((o.y - 4) / TILE) * map.width + Math.floor(o.x / TILE)];
  return OUR_LAND.has(region);
}
