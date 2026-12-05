import { FISH, type AnimalKind, type FishDef } from '../economy/content';
import { door, planksV, px, RAMPS, shadedBlob, shingles, windowPane } from './paint';
import { disc, ellipse, hash2, makeCanvas, mix, outline, rect, shade, type Ctx } from './pixel';

/**
 * Art for the "start from scratch" world: the starter cabin, things the couple builds (coop,
 * greenhouse, pond, paths), wild weeds, the cave rockfall and the house partition, farm animals,
 * fish and the new item icons. Everything is procedural, like the rest of the game.
 */

const OUT = '#2e1f2b';

function roofSpan(cx: number, yTop: number, yBottom: number, topHalf: number, bottomHalf: number) {
  return (y: number): [number, number] => {
    const t = (y - yTop) / Math.max(1, yBottom - yTop);
    const half = Math.round(topHalf + (bottomHalf - topHalf) * t);
    return [cx - half, cx + half - 1];
  };
}

// ------------------------------------------------------------------ objects

/** 64×64: the tiny starter cabin (door at the bottom centre, like the cottage). */
export function cabin(ctx: Ctx): void {
  planksV(ctx, 8, 30, 48, 28, '#9a6a44', 4, 301);
  rect(ctx, 8, 30, 48, 2, '#6b4530');
  rect(ctx, 6, 56, 52, 3, '#8e8272');
  rect(ctx, 6, 56, 52, 1, '#b7ab98');
  door(ctx, 26, 37, 12, 20, '#7a4a2a');
  windowPane(ctx, 12, 38, 9, 8, { frame: '#e8d8b8', glass: '#ffe39a' });
  windowPane(ctx, 43, 38, 9, 8, { frame: '#e8d8b8', glass: '#ffe39a' });
  shingles(ctx, roofSpan(32, 8, 30, 8, 30), 8, 30, RAMPS.roofThatch, 302);
  rect(ctx, 4, 31, 56, 2, '#4a2c22');
  // chimney
  rect(ctx, 42, 4, 6, 10, '#8e8272');
  rect(ctx, 42, 4, 6, 1, '#b7ab98');
}

/** 56×48 chicken coop. */
export function coop(ctx: Ctx): void {
  planksV(ctx, 6, 22, 44, 22, '#c9a46a', 4, 311);
  rect(ctx, 6, 22, 44, 2, '#8a6a3a');
  rect(ctx, 22, 30, 12, 14, '#4a2c22');
  rect(ctx, 23, 31, 10, 13, '#2e1f1a');
  // ramp
  for (let i = 0; i < 6; i++) rect(ctx, 24, 44 + Math.floor(i / 2), 8, 1, '#a8814a');
  windowPane(ctx, 10, 28, 8, 7, { frame: '#f1e6d6', glass: '#ffe39a' });
  windowPane(ctx, 38, 28, 8, 7, { frame: '#f1e6d6', glass: '#ffe39a' });
  shingles(ctx, roofSpan(28, 4, 22, 6, 26), 4, 22, RAMPS.roofRed, 312);
  rect(ctx, 2, 22, 52, 2, '#4a2c22');
  // straw poking out
  for (let x = 24; x < 33; x += 2) rect(ctx, x, 43, 1, 2, '#f2d68a');
}

/** 72×64 greenhouse. */
export function greenhouse(ctx: Ctx): void {
  const frame = '#e8f0f0';
  const glassA = 'rgba(160,220,230,0.75)';
  const glassB = 'rgba(200,240,245,0.85)';
  rect(ctx, 6, 26, 60, 34, glassA);
  for (let x = 6; x <= 66; x += 10) rect(ctx, x, 26, 1, 34, frame);
  rect(ctx, 6, 26, 60, 1, frame);
  rect(ctx, 6, 42, 60, 1, frame);
  rect(ctx, 6, 59, 60, 2, '#8e8272');
  // plants inside
  for (let i = 0; i < 9; i++) {
    const x = 9 + i * 6.5;
    shadedBlob(ctx, x, 54, 3, 3, RAMPS.bush, { seed: 320 + i });
    if (i % 2) disc(ctx, x, 52, 1, i % 4 === 1 ? '#ff7a96' : '#ffd23a');
  }
  // glass roof
  for (let y = 4; y < 26; y++) {
    const half = Math.round(8 + (y - 4) * 1.25);
    rect(ctx, 36 - half, y, half * 2, 1, y % 5 === 0 ? frame : y % 2 ? glassA : glassB);
  }
  for (let y = 4; y < 26; y++) {
    const half = Math.round(8 + (y - 4) * 1.25);
    px(ctx, 36 - half, y, frame);
    px(ctx, 36 + half - 1, y, frame);
  }
  rect(ctx, 28, 3, 16, 2, frame);
  rect(ctx, 31, 44, 10, 16, '#6a8a8a');
  rect(ctx, 32, 45, 8, 15, glassB);
  // a shine
  for (let i = 0; i < 8; i++) px(ctx, 12 + i, 30 + i, 'rgba(255,255,255,0.8)');
}

/** 52×36 garden pond (stone ring around water). */
export function pond(ctx: Ctx): void {
  ellipse(ctx, 26, 20, 25, 15, '#8a8494');
  ellipse(ctx, 26, 19, 24, 14, '#b0a9b6');
  ellipse(ctx, 26, 20, 21, 12, '#3f7fb0');
  ellipse(ctx, 25, 19, 19, 10, '#5aa9d6');
  ellipse(ctx, 22, 16, 8, 3, '#8fd0f0');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    disc(ctx, 26 + Math.cos(a) * 23, 20 + Math.sin(a) * 13.5, 2, i % 2 ? '#9a94a2' : '#c4bec8');
  }
  // lily pads
  disc(ctx, 34, 24, 3, '#4f9e45');
  px(ctx, 34, 23, '#ff8fb0');
  disc(ctx, 16, 22, 2, '#4f9e45');
}

export function woodPath(ctx: Ctx): void {
  for (let i = 0; i < 4; i++) {
    const y = i * 4;
    rect(ctx, 0, y, 16, 3, i % 2 ? '#a8784a' : '#b98a58');
    rect(ctx, 0, y + 3, 16, 1, '#6b4530');
    px(ctx, 2 + ((i * 5) % 11), y + 1, '#8a5a34');
  }
}

export function stonePath(ctx: Ctx): void {
  rect(ctx, 0, 0, 16, 16, '#7a7280');
  const stones: Array<[number, number, number, number]> = [
    [1, 1, 6, 6],
    [8, 1, 7, 5],
    [1, 8, 5, 7],
    [7, 7, 8, 8],
  ];
  for (const [x, y, w, h] of stones) {
    rect(ctx, x, y, w, h, '#b8b0ba');
    rect(ctx, x, y, w, 1, '#d8d2da');
    rect(ctx, x, y + h - 1, w, 1, '#968e9a');
  }
}

/** 14×12 wild weed tuft. */
export function weed(ctx: Ctx): void {
  const greens = ['#3e7a32', '#5a9a3a', '#7ab84a'];
  for (let i = 0; i < 7; i++) {
    const x = 2 + i * 1.6;
    const h = 5 + Math.round(hash2(i, 3, 331) * 5);
    const lean = i < 3 ? -1 : i > 4 ? 1 : 0;
    for (let k = 0; k < h; k++) px(ctx, Math.round(x + (lean * k) / 3), 11 - k, greens[k > h / 2 ? 2 : k > 1 ? 1 : 0]);
  }
  px(ctx, 6, 3, '#f2e27a');
  px(ctx, 9, 4, '#f2e27a');
}

/** 32×40 rockfall blocking the cave until the world is ready. */
export function rockfall(ctx: Ctx): void {
  const rocks: Array<[number, number, number, number]> = [
    [8, 30, 8, 7],
    [22, 31, 9, 7],
    [15, 22, 9, 8],
    [6, 16, 6, 6],
    [25, 18, 6, 6],
    [16, 10, 7, 6],
  ];
  rocks.forEach(([x, y, rx, ry], i) => shadedBlob(ctx, x, y, rx, ry, RAMPS.rock, { seed: 340 + i }));
  rect(ctx, 10, 18, 12, 3, '#8a5a34');
  rect(ctx, 10, 18, 12, 1, '#b07a48');
}

/** 16×36 wooden partition (the cabin's unfinished half). */
export function woodWall(ctx: Ctx): void {
  planksV(ctx, 0, 2, 16, 32, '#8a5a34', 4, 350);
  rect(ctx, 0, 2, 16, 2, '#5c3420');
  rect(ctx, 0, 33, 16, 3, '#4a2c22');
}

// ------------------------------------------------------------------ animals

export const ANIMAL_SIZE: Record<AnimalKind, [number, number]> = {
  chicken: [14, 14],
  cow: [26, 20],
  alpaca: [20, 24],
};

/** Two-frame (idle/step) side-facing sheet; mirrored at runtime for the other direction. */
export function drawAnimalSheet(kind: AnimalKind): HTMLCanvasElement {
  const [w, h] = ANIMAL_SIZE[kind];
  const [canvas, ctx] = makeCanvas(w * 2, h);
  for (let f = 0; f < 2; f++) {
    const [fc, c] = makeCanvas(w, h);
    if (kind === 'chicken') chicken(c, f);
    else if (kind === 'cow') cow(c, f);
    else alpaca(c, f);
    outline(c, 0, 0, w, h, OUT);
    ctx.drawImage(fc, f * w, 0);
  }
  return canvas;
}

function chicken(c: Ctx, f: number): void {
  ellipse(c, 6, 8, 5, 4, '#f6f0e6');
  ellipse(c, 6, 9, 4, 2, '#e0d6c6');
  disc(c, 10, 4, 2, '#f6f0e6');
  rect(c, 10, 1, 2, 2, '#e8402e');
  rect(c, 12, 4, 2, 1, '#f2a32e');
  px(c, 10, 4, '#2e1f2b');
  rect(c, 1, 5, 2, 3, '#e0d6c6');
  const leg = f ? 1 : 0;
  rect(c, 5 - leg, 12, 1, 2, '#f2a32e');
  rect(c, 7 + leg, 12, 1, 2, '#f2a32e');
}

function cow(c: Ctx, f: number): void {
  rect(c, 3, 6, 17, 9, '#f6f0e6');
  rect(c, 3, 6, 17, 1, '#ffffff');
  disc(c, 8, 9, 2, '#3b2b2b');
  disc(c, 15, 11, 2, '#3b2b2b');
  rect(c, 18, 3, 7, 7, '#f6f0e6');
  rect(c, 21, 7, 4, 3, '#f0b8b0');
  px(c, 20, 5, '#2e1f2b');
  rect(c, 18, 2, 2, 2, '#d8d0c0');
  rect(c, 24, 2, 1, 2, '#d8d0c0');
  rect(c, 1, 7, 2, 1, '#3b2b2b');
  const k = f ? 1 : 0;
  for (const [x, o] of [
    [4, k],
    [8, -k],
    [14, k],
    [18, -k],
  ]) {
    rect(c, x + o, 15, 2, 4, '#e0d6c6');
    rect(c, x + o, 18, 2, 1, '#3b2b2b');
  }
  rect(c, 10, 14, 3, 2, '#f0b8b0');
}

function alpaca(c: Ctx, f: number): void {
  const wool = '#f0e2c8';
  ellipse(c, 8, 13, 7, 5, wool);
  ellipse(c, 8, 12, 6, 3, '#fff4e0');
  rect(c, 12, 3, 4, 10, wool);
  disc(c, 15, 4, 3, wool);
  rect(c, 17, 4, 2, 2, '#c8a88a');
  px(c, 15, 3, '#2e1f2b');
  rect(c, 13, 0, 1, 2, wool);
  rect(c, 16, 0, 1, 2, wool);
  const k = f ? 1 : 0;
  for (const [x, o] of [
    [3, k],
    [6, -k],
    [10, k],
    [12, -k],
  ]) {
    rect(c, x + o, 17, 2, 6, '#e0ceb0');
  }
}

// ------------------------------------------------------------------ icons (16×16)

function fishIcon(ctx: Ctx, f: FishDef): void {
  ellipse(ctx, 7, 8, 6, 3, f.dark);
  ellipse(ctx, 7, 7, 5, 2, f.color);
  rect(ctx, 3, 6, 6, 1, f.light);
  for (let i = 0; i < 4; i++) rect(ctx, 12 + i, 8 - i, 1, 1 + i * 2, f.color);
  px(ctx, 4, 7, '#2e1f2b');
  if (f.id === 'heartfish') {
    disc(ctx, 7, 8, 1, '#ffffff');
  }
  if (f.id === 'pufferfish') for (const [x, y] of [[5, 4], [9, 4], [5, 11], [9, 11]]) px(ctx, x, y, f.dark);
}

const SIMPLE_ICONS: Record<string, (ctx: Ctx) => void> = {
  fiber: (ctx) => {
    for (let i = 0; i < 6; i++) rect(ctx, 3 + i * 2, 3 + (i % 2), 1, 11, i % 2 ? '#7ab84a' : '#5a9a3a');
    rect(ctx, 3, 9, 11, 2, '#c9a46a');
  },
  wildberry: (ctx) => {
    for (const [x, y] of [[5, 8], [9, 7], [7, 11], [11, 11], [4, 12]]) {
      disc(ctx, x, y, 2, '#8a3ab0');
      px(ctx, x - 1, y - 1, '#d8a8ff');
    }
    rect(ctx, 6, 3, 5, 2, '#4f9e45');
  },
  mushroom: (ctx) => {
    ellipse(ctx, 8, 7, 6, 4, '#d84a3a');
    for (const [x, y] of [[5, 6], [9, 5], [11, 8]]) px(ctx, x, y, '#ffffff');
    rect(ctx, 6, 10, 4, 5, '#f0e2c8');
  },
  apple: (ctx) => {
    disc(ctx, 8, 9, 5, '#d84a3a');
    px(ctx, 6, 7, '#ff9a8a');
    rect(ctx, 8, 2, 1, 3, '#6b4530');
    rect(ctx, 9, 3, 3, 2, '#4f9e45');
  },
  egg: (ctx) => {
    ellipse(ctx, 8, 9, 4, 5, '#f6f0e6');
    px(ctx, 6, 7, '#ffffff');
  },
  milk: (ctx) => {
    rect(ctx, 5, 4, 6, 11, '#f6f6f6');
    rect(ctx, 6, 2, 4, 2, '#d8d8d8');
    rect(ctx, 5, 8, 6, 3, '#7fb0e0');
  },
  wool: (ctx) => {
    for (const [x, y] of [[6, 8], [10, 8], [8, 6], [8, 10]]) disc(ctx, x, y, 3, '#f0e2c8');
    px(ctx, 7, 7, '#ffffff');
  },
  berrymix: (ctx) => {
    ellipse(ctx, 8, 11, 6, 3, '#f3e7cf');
    for (const [x, y] of [[6, 8], [9, 8], [8, 6], [11, 9]]) disc(ctx, x, y, 1, '#8a3ab0');
  },
  grilledfish: (ctx) => {
    ellipse(ctx, 8, 12, 7, 2, '#f3e7cf');
    ellipse(ctx, 8, 9, 5, 2, '#b8783a');
    for (const x of [5, 8, 11]) rect(ctx, x, 8, 1, 3, '#6b3a1a');
  },
  fishstew: (ctx) => {
    ellipse(ctx, 8, 10, 6, 4, '#8a5634');
    ellipse(ctx, 8, 9, 5, 2, '#e8a04a');
    px(ctx, 6, 9, '#f08a2c');
    px(ctx, 10, 9, '#f6f0e6');
  },
  omelette: (ctx) => {
    ellipse(ctx, 8, 11, 7, 3, '#f3e7cf');
    ellipse(ctx, 8, 9, 5, 3, '#f8d84a');
    px(ctx, 7, 8, '#7ab84a');
  },
  cheese: (ctx) => {
    for (let i = 0; i < 8; i++) rect(ctx, 3 + i, 12 - Math.floor(i * 0.9), 11 - i, 1, '#f8d84a');
    rect(ctx, 3, 12, 11, 2, '#e0b82a');
    px(ctx, 7, 10, '#d0a020');
  },
  cake: (ctx) => {
    rect(ctx, 3, 8, 10, 6, '#f6e6d6');
    rect(ctx, 3, 8, 10, 2, '#ff8fb0');
    disc(ctx, 8, 6, 1, '#e8344a');
    rect(ctx, 3, 13, 10, 1, '#d8c4a8');
  },
};

export function drawProgressIcon(ctx: Ctx, id: string): boolean {
  const fish = FISH.find((f) => f.id === id);
  if (fish) {
    fishIcon(ctx, fish);
    return true;
  }
  const simple = SIMPLE_ICONS[id];
  if (simple) {
    simple(ctx);
    return true;
  }
  return false;
}

/** The fishing rod icon (tool slot). */
export function drawRodIcon(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16, 16);
  for (let i = 0; i < 12; i++) px(ctx, 2 + i, 14 - i, i < 4 ? '#6b3f28' : '#a8703f');
  for (let i = 0; i < 10; i++) px(ctx, 13, 3 + i, 'rgba(240,240,255,0.9)');
  rect(ctx, 12, 12, 3, 2, '#e8402e');
  rect(ctx, 12, 12, 3, 1, '#ffffff');
  disc(ctx, 4, 12, 1, '#9aa3b4');
  outline(ctx, 0, 0, 16, 16, OUT);
  return canvas;
}

/** 8×8 bobber, 2 frames (floating / dipped). */
export function drawBobber(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16, 8);
  for (let f = 0; f < 2; f++) {
    const o = f * 8;
    const y = f ? 3 : 1;
    rect(ctx, o + 2, y, 4, 2, '#e8402e');
    rect(ctx, o + 2, y + 2, 4, 2, '#ffffff');
    rect(ctx, o + 1, 6, 6, 1, 'rgba(214,244,252,0.8)');
  }
  return canvas;
}

/** Scales any object canvas into a 16×16 icon (furniture, buildings, saplings). */
export function iconFromObject(src: HTMLCanvasElement, frameW = src.width): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16, 16);
  const s = Math.min(16 / frameW, 16 / src.height);
  const w = Math.max(1, Math.round(frameW * s));
  const h = Math.max(1, Math.round(src.height * s));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, frameW, src.height, Math.floor((16 - w) / 2), 16 - h, w, h);
  return canvas;
}

void mix;
void shade;
