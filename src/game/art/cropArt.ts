import { CROP_BY_ID, CROPS, type CropDef } from '../economy/catalog';
import { BUILDABLE_BY_ID } from '../economy/content';
import { OBJECTS } from '../world/objectCatalog';
import { drawObject } from './objectArt';
import { drawProgressIcon, drawRodIcon, iconFromObject } from './progressArt';
import { px } from './paint';
import { disc, ellipse, hash2, makeCanvas, mix, outline, rect, type Ctx } from './pixel';

/**
 * Procedural pixel art for the farm: five growth stages per crop, item icons (produce,
 * seed packets, materials, food, crafted goods), tools at four upgrade levels, and tilled soil.
 */

export const CROP_W = 16;
export const CROP_H = 28;
const BASE = 25;
const OUT = '#2e1f2b';

// ------------------------------------------------------------------ helpers

function leaf(ctx: Ctx, x: number, y: number, len: number, dir: -1 | 0 | 1, c: CropDef): void {
  for (let i = 0; i < len; i++) {
    const lx = x + Math.round(dir * i * 0.6);
    px(ctx, lx, y - i, i < len / 2 ? c.leafDark : c.leaf);
  }
  px(ctx, x + Math.round(dir * (len - 1) * 0.6) + (dir || 1), y - len + 1, c.leaf);
}

function tuft(ctx: Ctx, cx: number, base: number, h: number, c: CropDef, count = 5): void {
  const dirs: Array<-1 | 0 | 1> = [-1, 1, 0, -1, 1, 0];
  for (let i = 0; i < count; i++) {
    const off = Math.round((i - (count - 1) / 2) * 1.2);
    leaf(ctx, cx + off, base, Math.max(2, h - Math.abs(off)), dirs[i % dirs.length], c);
  }
}

function blob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, dark: string, mid: string, light: string): void {
  ellipse(ctx, cx, cy, rx, ry, dark);
  ellipse(ctx, cx - 0.5, cy - 0.5, Math.max(0, rx - 1), Math.max(0, ry - 1), mid);
  if (rx >= 2) px(ctx, Math.round(cx - rx / 2), Math.round(cy - ry / 2), light);
}

function bush(ctx: Ctx, cx: number, base: number, r: number, c: CropDef): void {
  blob(ctx, cx, base - r, r + 1, r, c.leafDark, c.leaf, mix(c.leaf, '#ffffff', 0.35));
  for (let i = 0; i < r * 3; i++) {
    const a = hash2(i, r, 7) * Math.PI * 2;
    px(ctx, Math.round(cx + Math.cos(a) * r * 0.8), Math.round(base - r + Math.sin(a) * r * 0.7), c.leafDark);
  }
}

function stake(ctx: Ctx, x: number, top: number): void {
  rect(ctx, x, top, 1, BASE - top + 1, '#8a5a34');
  px(ctx, x, top, '#b07a48');
}

function mound(ctx: Ctx, cx: number, c: CropDef): void {
  ellipse(ctx, cx, BASE, 4, 1, '#5a3a24');
  px(ctx, cx - 2, BASE - 1, c.produceDark);
  px(ctx, cx + 1, BASE, c.produceDark);
  px(ctx, cx + 2, BASE - 1, '#d9c08a');
}

function sprout(ctx: Ctx, cx: number, c: CropDef): void {
  rect(ctx, cx, BASE - 3, 1, 4, c.leafDark);
  px(ctx, cx - 1, BASE - 4, c.leaf);
  px(ctx, cx - 2, BASE - 4, c.leaf);
  px(ctx, cx + 1, BASE - 4, c.leaf);
  px(ctx, cx + 2, BASE - 5, c.leaf);
  px(ctx, cx - 1, BASE - 3, c.leafDark);
}

function flowerHead(ctx: Ctx, cx: number, cy: number, c: CropDef, r = 2): void {
  const petals: Array<[number, number]> = [
    [0, -r],
    [r, 0],
    [0, r],
    [-r, 0],
    [r - 1, -r + 1],
    [-r + 1, -r + 1],
    [r - 1, r - 1],
    [-r + 1, r - 1],
  ];
  for (const [dx, dy] of petals) disc(ctx, cx + dx, cy + dy, r > 2 ? 1 : 0, c.produce);
  for (const [dx, dy] of petals.slice(0, 4)) px(ctx, cx + dx, cy + dy, mix(c.produce, '#ffffff', 0.3));
  disc(ctx, cx, cy, r > 2 ? 1 : 0, c.produceLight);
  px(ctx, cx + 1, cy + 1, c.produceDark);
}

// ------------------------------------------------------------------ crop stages

function drawMature(ctx: Ctx, c: CropDef, ready: boolean): void {
  const cx = 8;
  switch (c.shape) {
    case 'root': {
      tuft(ctx, cx, BASE - 1, ready ? 8 : 7, c, c.id === 'carrot' ? 6 : 5);
      if (ready) {
        if (c.id === 'carrot') {
          rect(ctx, cx - 2, BASE - 2, 5, 2, c.produce);
          rect(ctx, cx - 1, BASE, 3, 1, c.produceDark);
          px(ctx, cx - 1, BASE - 2, c.produceLight);
        } else {
          blob(ctx, cx, BASE - 1, 3, 2, c.produceDark, c.produce, c.produceLight);
          if (c.id === 'turnip') rect(ctx, cx - 2, BASE - 3, 5, 1, c.produceDark);
        }
      }
      break;
    }
    case 'leafy': {
      const r = ready ? 5 : 4;
      blob(ctx, cx, BASE - r + 1, r + 1, r, c.leafDark, c.leaf, mix(c.leaf, '#ffffff', 0.3));
      for (let i = -r; i <= r; i += 2) px(ctx, cx + i, BASE - r + 1 + (i % 4 === 0 ? 1 : -1), c.leafDark);
      if (ready) {
        if (c.id === 'cauliflower') blob(ctx, cx, BASE - r, 3, 2, c.produceDark, c.produce, c.produceLight);
        else blob(ctx, cx, BASE - r + 1, 3, 3, c.produceDark, c.produce, c.produceLight);
      }
      break;
    }
    case 'bulb': {
      bush(ctx, cx, BASE - 1, 4, c);
      if (ready) {
        blob(ctx, cx - 3, BASE, 2, 1, c.produceDark, c.produce, c.produceLight);
        blob(ctx, cx + 3, BASE, 2, 1, c.produceDark, c.produce, c.produceLight);
        px(ctx, cx - 1, BASE - 8, '#ffffff');
        px(ctx, cx + 2, BASE - 7, '#ffffff');
      }
      break;
    }
    case 'vine': {
      stake(ctx, cx, BASE - 18);
      for (let y = BASE - 2; y > BASE - 17; y -= 3) {
        const side = ((y / 3) | 0) % 2 === 0 ? -1 : 1;
        blob(ctx, cx + side * 3, y, 2, 1, c.leafDark, c.leaf, mix(c.leaf, '#ffffff', 0.3));
        px(ctx, cx + side, y, c.leafDark);
      }
      if (ready) {
        const spots: Array<[number, number]> = [
          [-3, -6],
          [3, -9],
          [-3, -12],
          [3, -15],
        ];
        for (const [dx, dy] of spots) {
          if (c.id === 'grape') {
            for (const [gx, gy] of [
              [0, 0],
              [2, 0],
              [1, 1],
              [1, 2],
              [-1, 1],
            ]) {
              disc(ctx, cx + dx + gx - 1, BASE + dy + gy, 0, c.produce);
            }
            px(ctx, cx + dx, BASE + dy, c.produceLight);
          } else blob(ctx, cx + dx, BASE + dy, 2, 2, c.produceDark, c.produce, c.produceLight);
        }
      }
      break;
    }
    case 'bush': {
      bush(ctx, cx, BASE, ready ? 6 : 5, c);
      if (ready) {
        const spots: Array<[number, number]> = [
          [-4, -4],
          [3, -6],
          [0, -9],
          [-2, -7],
          [4, -2],
          [-5, -8],
        ];
        for (const [dx, dy] of spots.slice(0, c.id === 'pepper' || c.id === 'eggplant' ? 3 : 6)) {
          if (c.id === 'pepper') blob(ctx, cx + dx, BASE + dy, 1, 2, c.produceDark, c.produce, c.produceLight);
          else if (c.id === 'eggplant') blob(ctx, cx + dx, BASE + dy + 1, 1, 3, c.produceDark, c.produce, c.produceLight);
          else {
            px(ctx, cx + dx, BASE + dy, c.produce);
            px(ctx, cx + dx + 1, BASE + dy, c.produceDark);
            px(ctx, cx + dx, BASE + dy - 1, c.produceLight);
          }
        }
      }
      break;
    }
    case 'tall': {
      const top = c.id === 'sunflower' ? BASE - 22 : BASE - 21;
      rect(ctx, cx, top, 1, BASE - top + 1, c.leafDark);
      rect(ctx, cx + 1, top + 2, 1, BASE - top - 2, c.leaf);
      for (let y = BASE - 3; y > top + 3; y -= 4) {
        const side = ((y / 4) | 0) % 2 === 0 ? -1 : 1;
        for (let i = 1; i <= 4; i++) px(ctx, cx + side * i, y - Math.floor(i / 2), i > 2 ? c.leaf : c.leafDark);
      }
      if (ready) {
        if (c.id === 'sunflower') {
          disc(ctx, cx, top, 4, c.produceDark);
          disc(ctx, cx, top, 3, c.produce);
          disc(ctx, cx, top, 1, c.produceLight);
          px(ctx, cx - 2, top - 2, mix(c.produce, '#ffffff', 0.4));
        } else {
          rect(ctx, cx + 2, top + 6, 3, 7, c.produce);
          rect(ctx, cx + 2, top + 6, 1, 7, c.produceLight);
          px(ctx, cx + 4, top + 9, c.produceDark);
          px(ctx, cx + 4, top + 11, c.produceDark);
          rect(ctx, cx + 1, top + 9, 1, 5, c.leaf);
          px(ctx, cx + 3, top + 5, '#c9a86a');
        }
      } else if (c.id === 'sunflower') disc(ctx, cx, top, 2, c.leaf);
      break;
    }
    case 'big': {
      for (const [dx, dy] of [
        [-5, -3],
        [5, -4],
        [0, -6],
      ]) {
        blob(ctx, cx + dx, BASE + dy, 3, 2, c.leafDark, c.leaf, mix(c.leaf, '#ffffff', 0.3));
      }
      for (let x = -7; x <= 7; x++) if (x % 3 === 0) px(ctx, cx + x, BASE - 1, c.leafDark);
      if (ready) {
        blob(ctx, cx, BASE - 3, 6, 4, c.produceDark, c.produce, c.produceLight);
        if (c.id === 'pumpkin') {
          for (const dx of [-3, 0, 3]) rect(ctx, cx + dx, BASE - 6, 1, 6, c.produceDark);
          rect(ctx, cx, BASE - 8, 1, 2, '#5a7a2a');
        } else if (c.id === 'watermelon') {
          for (const dx of [-4, -1, 2, 5]) rect(ctx, cx + dx, BASE - 6, 1, 6, c.produceDark);
        } else {
          for (let i = 0; i < 8; i++) px(ctx, cx - 4 + ((i * 5) % 9), BASE - 5 + ((i * 3) % 5), c.produceLight);
        }
      }
      break;
    }
    case 'spiky': {
      for (let i = -3; i <= 3; i++) {
        const h = 9 - Math.abs(i);
        for (let k = 0; k < h; k++) px(ctx, cx + i + Math.round((i / 3) * k * 0.5), BASE - 1 - k, k > h / 2 ? c.leaf : c.leafDark);
      }
      if (ready) {
        blob(ctx, cx, BASE - 5, 3, 4, c.produceDark, c.produce, c.produceLight);
        for (let y = -8; y <= -2; y += 2) for (let x = -2; x <= 2; x += 2) px(ctx, cx + x + ((y / 2) % 2 === 0 ? 1 : 0), BASE + y, c.produceDark);
        tuft(ctx, cx, BASE - 9, 5, c, 4);
      }
      break;
    }
    case 'flower': {
      rect(ctx, cx, BASE - 12, 1, 13, c.leafDark);
      leaf(ctx, cx - 1, BASE - 2, 4, -1, c);
      leaf(ctx, cx + 1, BASE - 4, 4, 1, c);
      leaf(ctx, cx - 1, BASE - 7, 3, -1, c);
      if (ready) {
        if (c.id === 'tulip') {
          rect(ctx, cx - 2, BASE - 16, 5, 4, c.produce);
          px(ctx, cx - 2, BASE - 17, c.produce);
          px(ctx, cx, BASE - 17, c.produce);
          px(ctx, cx + 2, BASE - 17, c.produce);
          rect(ctx, cx - 1, BASE - 15, 1, 3, c.produceLight);
          rect(ctx, cx + 2, BASE - 15, 1, 3, c.produceDark);
        } else if (c.id === 'rose') {
          blob(ctx, cx, BASE - 14, 3, 3, c.produceDark, c.produce, c.produceLight);
          px(ctx, cx, BASE - 15, c.produceDark);
          px(ctx, cx + 1, BASE - 14, c.produceDark);
        } else flowerHead(ctx, cx, BASE - 14, c, 3);
      } else {
        blob(ctx, cx, BASE - 13, 1, 2, c.leafDark, c.leaf, c.produce);
      }
      break;
    }
    case 'grain': {
      for (let i = -3; i <= 3; i++) {
        const h = 13 - Math.abs(i) - (i % 2 ? 2 : 0);
        const x = cx + i;
        rect(ctx, x, BASE - h, 1, h + 1, i % 2 ? c.leafDark : c.leaf);
        if (ready) {
          rect(ctx, x, BASE - h - 4, 1, 4, c.produce);
          px(ctx, x, BASE - h - 4, c.produceLight);
          px(ctx, x, BASE - h - 1, c.produceDark);
        }
      }
      break;
    }
  }
}

function drawStage(ctx: Ctx, ox: number, c: CropDef, stage: number): void {
  const [tmp, t] = makeCanvas(CROP_W, CROP_H);
  if (stage === 0) mound(t, 8, c);
  else if (stage === 1) sprout(t, 8, c);
  else if (stage === 2) {
    // a smaller version of the mature plant
    const [m, mt] = makeCanvas(CROP_W, CROP_H);
    drawMature(mt, c, false);
    t.drawImage(m, 0, 0, CROP_W, CROP_H, 3, Math.round(CROP_H * 0.35), CROP_W - 6, Math.round(CROP_H * 0.65));
  } else drawMature(t, c, stage === 4);
  outline(t, 0, 0, CROP_W, CROP_H, OUT);
  ctx.drawImage(tmp, ox, 0);
}

/** A 5-frame strip (seed, sprout, young, mature, ready) for one crop. */
export function drawCropSheet(cropId: string): HTMLCanvasElement {
  const c = CROP_BY_ID[cropId];
  const [canvas, ctx] = makeCanvas(CROP_W * 5, CROP_H);
  for (let s = 0; s < 5; s++) drawStage(ctx, s * CROP_W, c, s);
  return canvas;
}

// ------------------------------------------------------------------ soil

export function drawTilledSoil(wet: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16, 16);
  const base = wet ? '#4a3022' : '#7a5236';
  const dark = wet ? '#352016' : '#5c3b26';
  const light = wet ? '#5e3e2c' : '#946645';
  rect(ctx, 1, 1, 14, 14, base);
  for (let y = 2; y < 15; y += 4) {
    rect(ctx, 1, y, 14, 1, dark);
    rect(ctx, 1, y + 1, 14, 1, light);
  }
  for (let i = 0; i < 10; i++) px(ctx, 1 + Math.floor(hash2(i, 1, 3) * 14), 1 + Math.floor(hash2(i, 2, 3) * 14), dark);
  // soft corners
  ctx.clearRect(1, 1, 1, 1);
  ctx.clearRect(14, 1, 1, 1);
  ctx.clearRect(1, 14, 1, 1);
  ctx.clearRect(14, 14, 1, 1);
  if (wet) {
    px(ctx, 4, 5, '#6a8ab0');
    px(ctx, 11, 9, '#6a8ab0');
    px(ctx, 7, 12, '#6a8ab0');
  }
  return canvas;
}

export function drawFertilizerSpecks(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16, 16);
  for (let i = 0; i < 9; i++) {
    px(ctx, 2 + Math.floor(hash2(i, 5, 9) * 12), 2 + Math.floor(hash2(i, 6, 9) * 12), i % 2 ? '#e8f0ff' : '#9fd6ff');
  }
  return canvas;
}

export function drawSprinkler(ctx: Ctx): void {
  ellipse(ctx, 8, 13, 5, 2, '#6a7080');
  rect(ctx, 4, 8, 9, 5, '#9aa3b4');
  rect(ctx, 4, 8, 9, 1, '#c8d0dc');
  rect(ctx, 7, 3, 3, 6, '#b5703a');
  rect(ctx, 7, 3, 1, 6, '#d99a5a');
  rect(ctx, 5, 2, 7, 2, '#c8d0dc');
  px(ctx, 5, 1, '#7fd0ff');
  px(ctx, 11, 1, '#7fd0ff');
}

export function drawTargetCursor(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(18, 18);
  const c = '#fff8ee';
  const d = '#3b2733';
  for (const [x, y, w, h] of [
    [0, 0, 5, 1],
    [0, 0, 1, 5],
    [13, 0, 5, 1],
    [17, 0, 1, 5],
    [0, 17, 5, 1],
    [0, 13, 1, 5],
    [13, 17, 5, 1],
    [17, 13, 1, 5],
  ]) {
    rect(ctx, x, y, w, h, c);
  }
  for (const [x, y, w, h] of [
    [1, 1, 4, 1],
    [1, 1, 1, 4],
    [13, 1, 4, 1],
    [16, 1, 1, 4],
    [1, 16, 4, 1],
    [1, 13, 1, 4],
    [13, 16, 4, 1],
    [16, 13, 1, 4],
  ]) {
    rect(ctx, x, y, w, h, d);
  }
  return canvas;
}

// ------------------------------------------------------------------ world objects

export function drawShippingBin(ctx: Ctx): void {
  const wood = '#8a5634';
  rect(ctx, 1, 8, 22, 12, wood);
  for (let x = 1; x < 23; x += 4) rect(ctx, x, 8, 1, 12, '#6b3f28');
  rect(ctx, 1, 19, 22, 1, '#4a2a1c');
  rect(ctx, 0, 4, 24, 5, '#a8703f');
  rect(ctx, 0, 4, 24, 1, '#c18b5a');
  rect(ctx, 0, 8, 24, 1, '#6b3f28');
  rect(ctx, 10, 6, 4, 2, '#e8c56a');
  // a little sign with a coin
  disc(ctx, 6, 13, 2, '#f2c75c');
  px(ctx, 6, 13, '#b5820f');
  px(ctx, 5, 12, '#fff2a0');
}

export function drawOre(ctx: Ctx, speck: string, speckLight: string, seed: number): void {
  const ramp = ['#4a4552', '#5f5968', '#787181', '#938c9b', '#b0a9b6'];
  ellipse(ctx, 9, 10, 8, 5, ramp[0]);
  ellipse(ctx, 9, 9, 7, 4, ramp[2]);
  ellipse(ctx, 8, 8, 5, 3, ramp[3]);
  px(ctx, 6, 6, ramp[4]);
  for (let i = 0; i < 7; i++) {
    const x = 3 + Math.floor(hash2(i, seed, 11) * 12);
    const y = 6 + Math.floor(hash2(i, seed, 12) * 7);
    px(ctx, x, y, speck);
    if (i % 2 === 0) px(ctx, x + 1, y, speckLight);
  }
  rect(ctx, 2, 14, 14, 1, ramp[1]);
}

// ------------------------------------------------------------------ icons (16×16)

function produceIcon(ctx: Ctx, c: CropDef): void {
  const cx = 8;
  switch (c.id) {
    case 'carrot':
      for (let i = 0; i < 9; i++) rect(ctx, cx - 3 + Math.floor(i / 3), 5 + i, Math.max(1, 6 - Math.floor(i * 0.7)), 1, i % 3 === 0 ? c.produceDark : c.produce);
      tuft(ctx, cx, 5, 4, c, 3);
      return;
    case 'corn':
      rect(ctx, cx - 2, 3, 5, 10, c.produce);
      rect(ctx, cx - 2, 3, 1, 10, c.produceLight);
      for (let y = 4; y < 13; y += 2) px(ctx, cx + 1, y, c.produceDark);
      rect(ctx, cx - 4, 8, 2, 6, c.leaf);
      rect(ctx, cx + 3, 8, 2, 6, c.leafDark);
      return;
    case 'eggplant':
      blob(ctx, cx, 9, 3, 5, c.produceDark, c.produce, c.produceLight);
      rect(ctx, cx - 2, 3, 5, 2, c.leaf);
      return;
    case 'pepper':
      blob(ctx, cx, 9, 4, 4, c.produceDark, c.produce, c.produceLight);
      rect(ctx, cx, 3, 1, 3, c.leafDark);
      return;
    case 'grape':
      for (const [x, y] of [
        [6, 5],
        [9, 5],
        [5, 8],
        [8, 8],
        [11, 8],
        [7, 11],
        [10, 11],
        [8, 13],
      ]) {
        disc(ctx, x, y, 1, c.produce);
        px(ctx, x - 1, y - 1, c.produceLight);
      }
      rect(ctx, 8, 2, 1, 3, '#7a5a34');
      return;
    case 'sunflower':
      disc(ctx, cx, 8, 6, c.produce);
      disc(ctx, cx, 8, 3, c.produceLight);
      px(ctx, cx - 1, 7, '#8a5a2a');
      return;
    case 'pineapple':
      blob(ctx, cx, 10, 4, 5, c.produceDark, c.produce, c.produceLight);
      for (let y = 7; y < 15; y += 2) for (let x = -2; x <= 2; x += 2) px(ctx, cx + x, y, c.produceDark);
      tuft(ctx, cx, 5, 4, c, 4);
      return;
  }
  switch (c.shape) {
    case 'root':
      blob(ctx, cx, 10, 5, 4, c.produceDark, c.produce, c.produceLight);
      if (c.id === 'turnip') rect(ctx, cx - 4, 7, 9, 1, c.produceDark);
      tuft(ctx, cx, 6, 5, c, 4);
      return;
    case 'leafy':
      blob(ctx, cx, 9, 6, 5, c.leafDark, c.leaf, mix(c.leaf, '#ffffff', 0.4));
      blob(ctx, cx, 8, 4, 3, c.produceDark, c.produce, c.produceLight);
      return;
    case 'bulb':
      blob(ctx, cx, 9, 6, 4, c.produceDark, c.produce, c.produceLight);
      px(ctx, 6, 9, c.produceDark);
      px(ctx, 10, 8, c.produceDark);
      return;
    case 'vine':
    case 'big':
      blob(ctx, cx, 9, c.shape === 'big' ? 7 : 5, c.shape === 'big' ? 6 : 5, c.produceDark, c.produce, c.produceLight);
      if (c.id === 'watermelon') for (const x of [4, 7, 10]) rect(ctx, x, 4, 1, 10, c.produceDark);
      if (c.id === 'pumpkin') for (const x of [5, 8, 11]) rect(ctx, x, 4, 1, 10, c.produceDark);
      rect(ctx, cx, 2, 1, 2, '#5a7a2a');
      px(ctx, cx + 1, 3, c.leaf);
      return;
    case 'bush':
      for (const [x, y] of [
        [6, 7],
        [10, 7],
        [8, 10],
        [5, 11],
        [11, 11],
      ]) {
        blob(ctx, x, y, 2, 2, c.produceDark, c.produce, c.produceLight);
      }
      if (c.id === 'strawberry') {
        rect(ctx, 5, 4, 7, 1, c.leaf);
      }
      return;
    case 'flower':
      rect(ctx, cx, 8, 1, 7, c.leafDark);
      leaf(ctx, cx - 1, 13, 3, -1, c);
      if (c.id === 'tulip') {
        rect(ctx, cx - 3, 2, 7, 6, c.produce);
        px(ctx, cx - 3, 1, c.produce);
        px(ctx, cx, 1, c.produce);
        px(ctx, cx + 3, 1, c.produce);
        rect(ctx, cx - 2, 3, 1, 4, c.produceLight);
      } else if (c.id === 'rose') blob(ctx, cx, 5, 4, 4, c.produceDark, c.produce, c.produceLight);
      else flowerHead(ctx, cx, 5, c, 3);
      return;
    case 'grain':
      for (let i = -3; i <= 3; i++) {
        rect(ctx, cx + i, 6, 1, 9, c.leafDark);
        rect(ctx, cx + i + (i < 0 ? -1 : i > 0 ? 1 : 0), 1, 1, 5, c.produce);
      }
      rect(ctx, cx - 3, 10, 7, 2, '#c9a24a');
      return;
    default:
      blob(ctx, cx, 9, 5, 5, c.produceDark, c.produce, c.produceLight);
  }
}

function seedPacket(ctx: Ctx, c: CropDef): void {
  rect(ctx, 3, 1, 10, 14, '#f3e7cf');
  rect(ctx, 3, 1, 10, 2, '#d8c49e');
  rect(ctx, 12, 3, 1, 12, '#d8c49e');
  rect(ctx, 3, 5, 10, 7, c.produce);
  rect(ctx, 3, 5, 10, 1, c.produceLight);
  rect(ctx, 3, 11, 10, 1, c.produceDark);
  disc(ctx, 8, 8, 2, mix(c.produce, '#ffffff', 0.55));
  px(ctx, 8, 6, c.leaf);
  px(ctx, 9, 5, c.leaf);
  for (const x of [5, 7, 10]) px(ctx, x, 13, '#8a6a4a');
}

const MATERIAL_ICONS: Record<string, (ctx: Ctx) => void> = {
  stardust: (ctx) => {
    disc(ctx, 8, 10, 4, '#7a64c8');
    disc(ctx, 7, 9, 3, '#a990e8');
    for (const [x, y, c] of [
      [5, 4, '#fff4b0'],
      [11, 3, '#ffffff'],
      [12, 8, '#fff4b0'],
      [3, 8, '#ffffff'],
      [8, 9, '#ffffff'],
      [6, 11, '#fff4b0'],
    ] as Array<[number, number, string]>) {
      px(ctx, x, y, c);
    }
  },
  wishStar: (ctx) => {
    const c = 8;
    rect(ctx, c - 1, 1, 2, 14, '#f2b630');
    rect(ctx, 1, c - 1, 14, 2, '#f2b630');
    disc(ctx, c, c, 4, '#f2b630');
    disc(ctx, c, c, 3, '#ffe27a');
    rect(ctx, c - 1, c - 2, 2, 1, '#fff9d8');
    px(ctx, c - 2, c + 1, '#3b2733');
    px(ctx, c + 1, c + 1, '#3b2733');
    px(ctx, c - 3, c + 2, '#ff9ab0');
    px(ctx, c + 2, c + 2, '#ff9ab0');
  },
  wood: (ctx) => {
    for (const [y, x] of [
      [9, 2],
      [5, 4],
    ]) {
      rect(ctx, x, y, 11, 5, '#8a5634');
      rect(ctx, x, y, 11, 1, '#a8703f');
      rect(ctx, x, y + 4, 11, 1, '#5c3420');
      disc(ctx, x + 10, y + 2, 2, '#d9b07a');
      px(ctx, x + 10, y + 2, '#a8703f');
    }
  },
  stone: (ctx) => {
    blob(ctx, 8, 9, 6, 4, '#5f5968', '#8a8494', '#b0a9b6');
    px(ctx, 9, 10, '#5f5968');
  },
  copper: (ctx) => drawOreIcon(ctx, '#d9773a', '#ffb070'),
  iron: (ctx) => drawOreIcon(ctx, '#aebbd0', '#e8f0ff'),
  gold: (ctx) => drawOreIcon(ctx, '#f2c12e', '#fff09a'),
  crystal: (ctx) => {
    for (const [x, h, c] of [
      [5, 9, '#9a7ae0'],
      [8, 12, '#c8b4ff'],
      [11, 8, '#7fd6ff'],
    ] as const) {
      rect(ctx, x - 1, 14 - h, 3, h, c);
      px(ctx, x, 13 - h, c);
      rect(ctx, x - 1, 14 - h, 1, h, '#ffffff');
    }
  },
  fertilizer: (ctx) => {
    rect(ctx, 3, 4, 10, 11, '#c9b48a');
    rect(ctx, 3, 4, 10, 2, '#a8916a');
    rect(ctx, 5, 8, 6, 4, '#7fb069');
    px(ctx, 7, 9, '#ffffff');
    px(ctx, 9, 10, '#9fd6ff');
  },
  sprinkler: (ctx) => drawSprinkler(ctx),
  salad: (ctx) => {
    ellipse(ctx, 8, 11, 6, 3, '#f3e7cf');
    rect(ctx, 2, 10, 13, 1, '#d8c49e');
    blob(ctx, 6, 8, 3, 2, '#4e9a43', '#8fd46a', '#d9f7b0');
    blob(ctx, 10, 8, 2, 2, '#a32418', '#e8402e', '#ff8a6a');
    px(ctx, 8, 7, '#f08a2c');
  },
  jam: (ctx) => {
    rect(ctx, 4, 5, 8, 10, '#c42a4a');
    rect(ctx, 4, 5, 2, 10, '#ef6a78');
    rect(ctx, 3, 3, 10, 3, '#f3e7cf');
    rect(ctx, 3, 5, 10, 1, '#c9a24a');
    rect(ctx, 6, 9, 4, 3, '#fff8ee');
  },
  pie: (ctx) => {
    ellipse(ctx, 8, 10, 7, 4, '#c98a4a');
    ellipse(ctx, 8, 9, 6, 3, '#f08a24');
    for (const x of [4, 8, 12]) px(ctx, x, 9, '#ffd08a');
    rect(ctx, 1, 11, 14, 1, '#8a5634');
  },
  bouquet: (ctx) => {
    for (const [x, y, c] of [
      [5, 4, '#ff5a8a'],
      [9, 3, '#d42a4a'],
      [11, 6, '#ffd23a'],
      [7, 7, '#fbf6ea'],
    ] as const) {
      disc(ctx, x, y, 2, c);
    }
    rect(ctx, 6, 9, 4, 6, '#f3e7cf');
    rect(ctx, 6, 9, 4, 1, '#ff8fb0');
    rect(ctx, 5, 11, 6, 1, '#ff8fb0');
  },
  necklace: (ctx) => {
    for (let a = 0; a < 14; a++) {
      const t = (a / 13) * Math.PI;
      px(ctx, Math.round(8 - Math.cos(t) * 6), Math.round(3 + Math.sin(t) * 7), '#f2c12e');
    }
    rect(ctx, 7, 10, 3, 4, '#c8b4ff');
    px(ctx, 7, 10, '#ffffff');
  },
};

function drawOreIcon(ctx: Ctx, speck: string, light: string): void {
  blob(ctx, 8, 9, 6, 4, '#4a4552', '#787181', '#938c9b');
  for (const [x, y] of [
    [5, 8],
    [9, 7],
    [11, 10],
    [7, 11],
  ]) {
    rect(ctx, x, y, 2, 2, speck);
    px(ctx, x, y, light);
  }
}

const iconCache = new Map<string, HTMLCanvasElement>();

/** 16×16 icon for any item id. */
export function drawItemIcon(id: string): HTMLCanvasElement {
  const cached = iconCache.get(id);
  if (cached) return cached;
  if (!MATERIAL_ICONS[id] && BUILDABLE_BY_ID[id]) {
    const obj = BUILDABLE_BY_ID[id].obj;
    const icon = iconFromObject(drawObject(obj), OBJECTS[obj].width);
    iconCache.set(id, icon);
    return icon;
  }
  const [canvas, ctx] = makeCanvas(16, 16);
  if (id.startsWith('seed_')) seedPacket(ctx, CROP_BY_ID[id.slice(5)]);
  else if (CROP_BY_ID[id]) produceIcon(ctx, CROP_BY_ID[id]);
  else if (!drawProgressIcon(ctx, id)) MATERIAL_ICONS[id]?.(ctx);
  outline(ctx, 0, 0, 16, 16, OUT);
  iconCache.set(id, canvas);
  return canvas;
}

// ------------------------------------------------------------------ tools

const METAL: Array<[string, string, string]> = [
  ['#000', '#000', '#000'],
  ['#6a7080', '#9aa3b4', '#c8d0dc'],
  ['#a8582a', '#d9773a', '#ffb070'],
  ['#7a8aa6', '#b8c8e0', '#eef4ff'],
  ['#b5820f', '#f2c12e', '#fff09a'],
];

export function drawToolIcon(tool: string, level: number): HTMLCanvasElement {
  const key = `tool-${tool}-${level}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  if (tool === 'rod') {
    const rod = drawRodIcon();
    iconCache.set(key, rod);
    return rod;
  }
  const [canvas, ctx] = makeCanvas(16, 16);
  const [md, mm, ml] = METAL[Math.max(1, Math.min(4, level))];
  const handle = (x0: number, y0: number, len: number) => {
    for (let i = 0; i < len; i++) {
      px(ctx, x0 + i, y0 - i, i % 3 === 0 ? '#6b3f28' : '#a8703f');
      px(ctx, x0 + i + 1, y0 - i, '#8a5634');
    }
  };
  if (tool === 'hoe') {
    handle(2, 14, 10);
    rect(ctx, 9, 2, 5, 2, mm);
    rect(ctx, 12, 2, 2, 5, md);
    px(ctx, 9, 2, ml);
  } else if (tool === 'axe') {
    handle(2, 14, 10);
    rect(ctx, 9, 1, 4, 6, mm);
    rect(ctx, 12, 1, 2, 6, ml);
    rect(ctx, 9, 6, 4, 1, md);
  } else if (tool === 'pick') {
    handle(3, 14, 9);
    for (let i = 0; i < 6; i++) {
      px(ctx, 6 + i, 2 + Math.floor(Math.abs(i - 2.5) * 0.6), i < 3 ? md : mm);
      px(ctx, 6 + i, 3 + Math.floor(Math.abs(i - 2.5) * 0.6), mm);
    }
    px(ctx, 5, 5, md);
    px(ctx, 12, 5, ml);
  } else {
    // watering can
    rect(ctx, 3, 6, 8, 7, mm);
    rect(ctx, 3, 6, 8, 1, ml);
    rect(ctx, 3, 12, 8, 1, md);
    for (let i = 0; i < 4; i++) px(ctx, 11 + i, 8 - i, mm);
    rect(ctx, 13, 3, 2, 2, ml);
    rect(ctx, 4, 3, 1, 3, md);
    rect(ctx, 4, 3, 5, 1, md);
    rect(ctx, 8, 3, 1, 3, md);
    px(ctx, 6, 9, '#7fd0ff');
  }
  outline(ctx, 0, 0, 16, 16, OUT);
  iconCache.set(key, canvas);
  return canvas;
}

export const ALL_CROP_IDS = CROPS.map((c) => c.id);
