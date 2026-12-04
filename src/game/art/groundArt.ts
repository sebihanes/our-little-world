import { TILE } from '../config';
import { Ground, groundAt, type GroundKind, type WorldMap } from '../world/worldMap';
import { disc, ellipse, hash2, makeCanvas, rect, rgb, valueNoise } from './pixel';

/**
 * Bakes the whole ground layer into one canvas: smooth grass variation, soft shorelines,
 * jagged grass edges on paths, cobbled plaza, dock planks and hand-placed-looking details.
 * Dynamic ground (tilled soil, crops) will live in its own layer on top of this.
 */

const C = {
  grass: ['#78b257', '#82bd5d', '#8dc764'].map(rgb),
  grassDark: rgb('#6aa24c'),
  bank: rgb('#5b8d40'),
  path: rgb('#dcb880'),
  pathDark: rgb('#cfa86f'),
  pathEdge: rgb('#c49a62'),
  pathLight: rgb('#e8cb98'),
  stone: ['#dcd0b8', '#d2c4a9', '#e4d9c3'].map(rgb),
  mortar: rgb('#b0a085'),
  sand: rgb('#ecdcab'),
  foam: rgb('#c6eaf4'),
  water: rgb('#61b4d9'),
  waterLight: rgb('#6dc0e2'),
  waterDeep: rgb('#53a5cf'),
  waterShadow: rgb('#4a95bf'),
  soil: rgb('#8d5f3e'),
  soilDark: rgb('#744a2e'),
  soilLight: rgb('#9e6d49'),
  bedSoil: rgb('#7b5034'),
  bedStone: rgb('#d9cbb0'),
  plank: ['#be8854', '#b07b4b', '#c8935f'].map(rgb),
  plankGap: rgb('#6e4429'),
};

type RGB = [number, number, number];

const isLand = (g: GroundKind) => g !== Ground.Water && g !== Ground.Dock;
const isGrassy = (g: GroundKind) => g === Ground.Grass;

/** Distance (px) from pixel centre to the nearest tile in the 3×3 neighbourhood matching `pred`. */
function distTo(map: WorldMap, px: number, py: number, pred: (g: GroundKind) => boolean): number {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  const cx = px + 0.5;
  const cy = py + 0.5;
  let best = Infinity;
  for (let y = ty - 1; y <= ty + 1; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) {
      if (!pred(groundAt(map, x, y))) continue;
      const x0 = x * TILE;
      const y0 = y * TILE;
      const dx = Math.max(x0 - cx, 0, cx - (x0 + TILE));
      const dy = Math.max(y0 - cy, 0, cy - (y0 + TILE));
      const d = Math.hypot(dx, dy);
      if (d < best) best = d;
    }
  }
  return best;
}

function grassColor(px: number, py: number): RGB {
  const n = valueNoise(px / 30, py / 30, 1) * 0.7 + valueNoise(px / 9, py / 9, 2) * 0.3;
  if (hash2(px, py, 3) < 0.03) return C.grassDark;
  return C.grass[n < 0.42 ? 0 : n < 0.62 ? 1 : 2];
}

function pixelColor(map: WorldMap, px: number, py: number): RGB {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  const kind = groundAt(map, tx, ty);
  const ly = py % TILE;

  switch (kind) {
    case Ground.Grass: {
      if (distTo(map, px, py, (g) => g === Ground.Water) < 1.2) return C.bank;
      return grassColor(px, py);
    }
    case Ground.Path:
    case Ground.Plaza: {
      const dg = distTo(map, px, py, isGrassy);
      if (dg < 0.8 + hash2(px, py, 7) * 1.8) return grassColor(px, py);
      if (dg < 2.6) return C.pathEdge;
      if (kind === Ground.Plaza) {
        const row = Math.floor(py / 5);
        const off = (row % 2) * 3;
        const col = Math.floor((px + off) / 7);
        const sx = (px + off) % 7;
        const sy = py % 5;
        if (sx === 0 || sy === 0) return C.mortar;
        const base = C.stone[Math.floor(hash2(col, row, 11) * 3)];
        return sy === 1 ? C.stone[2] : base;
      }
      const h = hash2(px, py, 5);
      if (h < 0.025) return C.pathEdge;
      if (h < 0.05) return C.pathLight;
      return valueNoise(px / 7, py / 7, 6) > 0.68 ? C.pathDark : C.path;
    }
    case Ground.Water: {
      const dl = distTo(map, px, py, isLand);
      if (dl < 2.2) return C.sand;
      if (dl < 3.4) return C.foam;
      if (groundAt(map, tx, ty - 1) === Ground.Dock && ly < 4) return C.waterShadow;
      const n = valueNoise(px / 14, py / 6, 9);
      if (n > 0.72) return C.waterLight;
      return n < 0.25 ? C.waterDeep : C.water;
    }
    case Ground.Dock: {
      const board = Math.floor(px / 4);
      if (px % 4 === 3) return C.plankGap;
      if (ly === 0 && groundAt(map, tx, ty - 1) !== Ground.Dock) return C.plankGap;
      if (ly === 15 && groundAt(map, tx, ty + 1) !== Ground.Dock) return C.plankGap;
      const c = C.plank[Math.floor(hash2(board, Math.floor(py / 11), 13) * 3)];
      return hash2(px, py, 14) < 0.04 ? C.plank[1] : c;
    }
    case Ground.Soil: {
      if (hash2(px, py, 15) < 0.04) return C.soilLight;
      const r = py % 4;
      return r === 0 ? C.soilDark : r === 1 ? C.soilLight : C.soil;
    }
    case Ground.FlowerBed: {
      const d = distTo(map, px, py, (g) => g !== Ground.FlowerBed);
      if (d < 2) return (px + py) % 5 === 0 ? C.mortar : C.bedStone;
      return hash2(px, py, 16) < 0.05 ? C.soilDark : C.bedSoil;
    }
    default:
      return grassColor(px, py);
  }
}

const FLOWER_COLORS = ['#f7a1c4', '#fbf3e6', '#f6d55c', '#c9a7ea', '#ef7f8c'];
const BED_COLORS = ['#e8506a', '#f7a1c4', '#ff8fa6', '#fbe3ea', '#e8506a'];

function flower(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, center = '#ffe27a'): void {
  rect(ctx, x + 1, y + 2, 1, 2, '#5b9442');
  rect(ctx, x + 1, y, 1, 1, color);
  rect(ctx, x, y + 1, 3, 1, color);
  rect(ctx, x + 1, y + 2, 1, 1, color);
  rect(ctx, x + 1, y + 1, 1, 1, center);
}

function details(ctx: CanvasRenderingContext2D, map: WorldMap): void {
  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const kind = groundAt(map, tx, ty);
      const x0 = tx * TILE;
      const y0 = ty * TILE;
      const h = hash2(tx, ty, 21);
      const hx = (n: number, span = 12) => Math.floor(hash2(tx, ty, n) * span) + 2;

      if (kind === Ground.Grass) {
        // Tufts
        const tufts = h < 0.5 ? 1 : h < 0.7 ? 2 : 0;
        for (let i = 0; i < tufts; i++) {
          const x = x0 + hx(30 + i);
          const y = y0 + hx(40 + i);
          rect(ctx, x, y + 1, 1, 2, '#5f9a44');
          rect(ctx, x + 1, y, 1, 3, '#5f9a44');
          rect(ctx, x + 2, y + 1, 1, 2, '#5f9a44');
          rect(ctx, x + 1, y - 1, 1, 1, '#a6d872');
        }
        // Wildflowers
        if (hash2(tx, ty, 22) < 0.16) {
          const count = 1 + Math.floor(hash2(tx, ty, 23) * 3);
          for (let i = 0; i < count; i++) {
            const color = FLOWER_COLORS[Math.floor(hash2(tx, ty, 50 + i) * FLOWER_COLORS.length)];
            flower(ctx, x0 + hx(60 + i, 11), y0 + hx(70 + i, 10), color);
          }
        }
      } else if (kind === Ground.Path && h < 0.25) {
        rect(ctx, x0 + hx(80), y0 + hx(81), 2, 1, '#bf9561');
        rect(ctx, x0 + hx(80), y0 + hx(81) - 1, 2, 1, '#ead1a4');
      } else if (kind === Ground.Water) {
        const deep = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => groundAt(map, tx + dx, ty + dy) === Ground.Water));
        if (deep && h < 0.35) rect(ctx, x0 + hx(90, 9), y0 + hx(91), 4, 1, '#9fd8ee');
        if (deep && hash2(tx, ty, 92) < 0.09) {
          const x = x0 + hx(93, 8) + 2;
          const y = y0 + hx(94, 8) + 2;
          ellipse(ctx, x, y, 3, 2, '#5e9e4c');
          ellipse(ctx, x, y - 1, 3, 1, '#77b85d');
          rect(ctx, x + 1, y - 2, 2, 2, '#61b4d9');
          if (hash2(tx, ty, 95) < 0.5) {
            disc(ctx, x - 1, y - 1, 1, '#f7b8d0');
            rect(ctx, x - 1, y - 1, 1, 1, '#fff2c4');
          }
        }
      } else if (kind === Ground.FlowerBed) {
        const inner = [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => groundAt(map, tx + dx, ty + dy) === Ground.FlowerBed));
        const n = inner ? 4 : 2;
        for (let i = 0; i < n; i++) {
          const color = BED_COLORS[Math.floor(hash2(tx, ty, 100 + i) * BED_COLORS.length)];
          const fx = x0 + (inner ? (i % 2) * 7 + 1 + Math.floor(hash2(tx, ty, 110 + i) * 4) : hx(120 + i, 9) + 1);
          const fy = y0 + (inner ? Math.floor(i / 2) * 7 + 1 + Math.floor(hash2(tx, ty, 130 + i) * 3) : hx(140 + i, 8) + 2);
          rect(ctx, fx, fy + 3, 1, 1, '#4f8a3c');
          rect(ctx, fx + 2, fy + 3, 1, 1, '#4f8a3c');
          flower(ctx, fx, fy, color, '#fff2c4');
        }
      }
    }
  }
}

export function bakeGround(map: WorldMap): HTMLCanvasElement {
  const w = map.width * TILE;
  const h = map.height * TILE;
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const [r, g, b] = pixelColor(map, px, py);
      const i = (py * w + px) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  details(ctx, map);
  return canvas;
}
