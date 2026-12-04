import { OBJECTS, type ObjectType } from '../world/objectCatalog';
import { disc, ellipse, makeCanvas, outline, rect, type Ctx } from './pixel';

/** Procedural pixel art for every static object in the catalog. */

const SHADOW = 'rgba(52,34,48,0.22)';

interface Canopy {
  dark: string;
  mid: string;
  light: string;
  dot: string;
  trunk: string;
  trunkDark: string;
}

function roundTree(ctx: Ctx, c: Canopy): void {
  rect(ctx, 13, 26, 6, 13, c.trunk);
  rect(ctx, 17, 26, 2, 13, c.trunkDark);
  rect(ctx, 11, 37, 3, 2, c.trunkDark);
  rect(ctx, 18, 37, 3, 2, c.trunkDark);
  disc(ctx, 16, 15, 12, c.dark);
  disc(ctx, 9, 20, 7, c.dark);
  disc(ctx, 23, 20, 7, c.dark);
  disc(ctx, 15, 13, 10, c.mid);
  disc(ctx, 9, 18, 5, c.mid);
  disc(ctx, 22, 17, 6, c.mid);
  disc(ctx, 12, 9, 5, c.light);
  disc(ctx, 20, 10, 3, c.light);
  for (const [x, y] of [
    [10, 7],
    [14, 6],
    [21, 9],
    [7, 16],
    [18, 15],
    [25, 19],
    [12, 21],
  ]) {
    rect(ctx, x, y, 1, 1, c.dot);
  }
}

function pine(ctx: Ctx): void {
  rect(ctx, 10, 31, 4, 8, '#7a4e30');
  rect(ctx, 12, 31, 2, 8, '#63402a');
  const tiers = [
    { y: 2, h: 12, w: 6 },
    { y: 9, h: 13, w: 8 },
    { y: 17, h: 15, w: 11 },
  ];
  for (const t of tiers) {
    for (let r = 0; r < t.h; r++) {
      const half = Math.round(1 + ((t.w - 1) * r) / (t.h - 1));
      rect(ctx, 12 - half, t.y + r, half * 2, 1, '#3f7a4a');
      rect(ctx, 12 - half, t.y + r, half, 1, '#4f9258');
      if (r % 3 === 1) rect(ctx, 12 - half, t.y + r, 1, 1, '#6db070');
    }
    rect(ctx, 12 - t.w, t.y + t.h - 1, t.w * 2, 1, '#356a40');
  }
}

function bush(ctx: Ctx, berries: boolean): void {
  disc(ctx, 9, 8, 6, '#4f8f3d');
  disc(ctx, 5, 10, 4, '#4f8f3d');
  disc(ctx, 13, 10, 4, '#4f8f3d');
  disc(ctx, 8, 7, 4, '#66a74b');
  disc(ctx, 7, 5, 2, '#86c461');
  if (berries) {
    for (const [x, y] of [
      [4, 9],
      [9, 11],
      [13, 7],
      [11, 4],
      [6, 12],
    ]) {
      rect(ctx, x, y, 2, 2, '#e04f5f');
      rect(ctx, x, y, 1, 1, '#ffb3bd');
    }
  }
}

function rock(ctx: Ctx): void {
  ellipse(ctx, 8, 7, 6, 4, '#8f8a86');
  ellipse(ctx, 7, 6, 5, 3, '#aaa59f');
  rect(ctx, 4, 4, 4, 1, '#cbc6be');
  rect(ctx, 9, 8, 2, 1, '#75706c');
  rect(ctx, 10, 9, 1, 1, '#75706c');
}

function cottage(ctx: Ctx): void {
  // Foundation and walls
  rect(ctx, 6, 70, 68, 7, '#b9ad9a');
  for (let x = 6; x < 74; x += 6) rect(ctx, x, 70 + ((x / 6) % 2) * 3, 1, 3, '#9d907c');
  rect(ctx, 6, 73, 68, 1, '#9d907c');
  rect(ctx, 8, 36, 64, 34, '#f2e2c4');
  rect(ctx, 8, 66, 64, 4, '#dfcaa6');
  rect(ctx, 8, 36, 3, 34, '#8a5a3a');
  rect(ctx, 69, 36, 3, 34, '#8a5a3a');
  rect(ctx, 8, 36, 64, 3, '#7a4e30');

  // Windows with shutters and flower boxes
  for (const wx of [16, 51]) {
    const wy = 45;
    rect(ctx, wx - 4, wy - 1, 3, 14, '#7fae8a');
    rect(ctx, wx + 14, wy - 1, 3, 14, '#7fae8a');
    rect(ctx, wx - 1, wy - 1, 16, 14, '#7a4e2c');
    rect(ctx, wx, wy, 14, 12, '#ffe39a');
    rect(ctx, wx, wy, 6, 5, '#fff3cc');
    rect(ctx, wx + 6, wy, 2, 12, '#7a4e2c');
    rect(ctx, wx, wy + 5, 14, 2, '#7a4e2c');
    rect(ctx, wx - 2, wy + 13, 18, 4, '#8a5634');
    rect(ctx, wx - 2, wy + 13, 18, 1, '#a8703f');
    for (let i = 0; i < 6; i++) {
      rect(ctx, wx - 1 + i * 3, wy + 11, 2, 2, i % 2 ? '#f7a1c4' : '#e8506a');
      rect(ctx, wx + i * 3, wy + 12, 1, 1, '#5b9442');
    }
  }

  // Door
  rect(ctx, 33, 50, 14, 24, '#6b3f24');
  rect(ctx, 34, 52, 12, 22, '#8a5634');
  rect(ctx, 37, 52, 1, 22, '#77482b');
  rect(ctx, 42, 52, 1, 22, '#77482b');
  rect(ctx, 38, 55, 2, 1, '#f7a1c4');
  rect(ctx, 41, 55, 2, 1, '#f7a1c4');
  rect(ctx, 38, 56, 5, 1, '#f7a1c4');
  rect(ctx, 39, 57, 3, 1, '#f7a1c4');
  rect(ctx, 40, 58, 1, 1, '#f7a1c4');
  rect(ctx, 43, 63, 2, 2, '#f2c75c');
  rect(ctx, 31, 74, 18, 3, '#cdbfa6');

  // Roof
  for (let r = 0; r < 35; r++) {
    const y = 4 + r;
    const left = Math.round(17 - (r * 15) / 34);
    const band = Math.floor(r / 4);
    let color = band % 2 ? '#c2604a' : '#cc6a50';
    if (r % 4 === 3) color = '#a14a37';
    if (r < 2) color = '#e38c6c';
    if (r >= 33) color = '#8e3f2f';
    rect(ctx, left, y, 80 - left * 2, 1, color);
    if (r % 4 !== 3 && r >= 2 && r < 33) {
      for (let x = left + ((band * 3) % 7); x < 80 - left; x += 7) rect(ctx, x, y, 1, 1, '#a9523d');
    }
  }
  // Attic window
  disc(ctx, 40, 21, 4, '#7a4e2c');
  disc(ctx, 40, 21, 3, '#ffe39a');
  rect(ctx, 40, 18, 1, 7, '#7a4e2c');
  rect(ctx, 37, 21, 7, 1, '#7a4e2c');

  // Chimney
  rect(ctx, 56, 0, 9, 16, '#a3553f');
  rect(ctx, 55, 0, 11, 3, '#7d3f2f');
  rect(ctx, 56, 7, 9, 1, '#8a4535');
  rect(ctx, 60, 4, 1, 3, '#8a4535');
  rect(ctx, 58, 8, 1, 4, '#8a4535');
}

function fenceH(ctx: Ctx): void {
  for (const y of [5, 9]) {
    rect(ctx, 0, y - 1, 16, 1, '#7a4e2c');
    rect(ctx, 0, y, 16, 2, '#c4925e');
    rect(ctx, 0, y + 2, 16, 1, '#8e6038');
  }
  rect(ctx, 5, 1, 6, 13, '#6e4429');
  rect(ctx, 6, 2, 4, 11, '#a87a4c');
  rect(ctx, 6, 2, 4, 2, '#d0a06c');
}

function fenceV(ctx: Ctx): void {
  rect(ctx, 1, 0, 6, 18, '#7a4e2c');
  rect(ctx, 2, 0, 1, 18, '#c4925e');
  rect(ctx, 5, 0, 1, 18, '#c4925e');
  rect(ctx, 1, 6, 6, 13, '#6e4429');
  rect(ctx, 2, 7, 4, 11, '#a87a4c');
  rect(ctx, 2, 7, 4, 2, '#d0a06c');
}

function lamp(ctx: Ctx): void {
  rect(ctx, 4, 10, 2, 18, '#4a3b46');
  rect(ctx, 2, 27, 6, 3, '#4a3b46');
  rect(ctx, 1, 3, 8, 9, '#4a3b46');
  rect(ctx, 2, 4, 6, 7, '#ffd98a');
  rect(ctx, 3, 5, 4, 4, '#fff4cf');
  rect(ctx, 0, 1, 10, 2, '#3b2f38');
  rect(ctx, 4, 0, 2, 1, '#3b2f38');
}

function bench(ctx: Ctx): void {
  rect(ctx, 2, 0, 2, 12, '#8a5634');
  rect(ctx, 22, 0, 2, 12, '#8a5634');
  rect(ctx, 1, 1, 24, 6, '#c18b5a');
  rect(ctx, 1, 3, 24, 1, '#9c6a40');
  rect(ctx, 1, 1, 24, 1, '#d8a473');
  rect(ctx, 2, 11, 2, 5, '#6e4429');
  rect(ctx, 22, 11, 2, 5, '#6e4429');
  rect(ctx, 0, 8, 26, 4, '#b98352');
  rect(ctx, 0, 8, 26, 1, '#d8a473');
  rect(ctx, 0, 10, 26, 1, '#9c6a40');
}

function mailbox(ctx: Ctx): void {
  rect(ctx, 5, 9, 2, 11, '#8a5634');
  rect(ctx, 2, 1, 8, 1, '#d9605a');
  rect(ctx, 1, 2, 10, 8, '#d9605a');
  rect(ctx, 1, 8, 10, 2, '#b84a46');
  rect(ctx, 3, 4, 2, 1, '#ffd1dc');
  rect(ctx, 6, 4, 2, 1, '#ffd1dc');
  rect(ctx, 3, 5, 5, 1, '#ffd1dc');
  rect(ctx, 4, 6, 3, 1, '#ffd1dc');
  rect(ctx, 5, 7, 1, 1, '#ffd1dc');
  rect(ctx, 10, 2, 2, 4, '#f6d55c');
}

function well(ctx: Ctx): void {
  rect(ctx, 2, 17, 22, 13, '#b8ab96');
  for (let y = 18; y < 30; y += 4) {
    rect(ctx, 2, y, 22, 1, '#9d907c');
    for (let x = 2 + ((y / 4) % 2) * 3; x < 24; x += 6) rect(ctx, x, y, 1, 4, '#9d907c');
  }
  rect(ctx, 2, 17, 22, 2, '#cfc3ae');
  ellipse(ctx, 13, 18, 8, 2, '#3d6f8f');
  rect(ctx, 3, 6, 2, 13, '#8a5634');
  rect(ctx, 21, 6, 2, 13, '#8a5634');
  rect(ctx, 5, 8, 16, 1, '#6e4429');
  rect(ctx, 12, 9, 1, 5, '#d9c7a0');
  rect(ctx, 10, 13, 5, 4, '#8a5634');
  rect(ctx, 10, 13, 5, 1, '#a8703f');
  for (let r = 0; r < 7; r++) {
    const left = Math.max(0, 5 - r);
    rect(ctx, left, r, 26 - left * 2, 1, r % 3 === 2 ? '#a14a37' : '#cc6a50');
  }
}

const DRAW: Record<ObjectType, (ctx: Ctx) => void> = {
  oak: (ctx) =>
    roundTree(ctx, {
      dark: '#4a8a3a',
      mid: '#5fa346',
      light: '#7dbf57',
      dot: '#a3d877',
      trunk: '#8a5a3a',
      trunkDark: '#6e452b',
    }),
  cherry: (ctx) =>
    roundTree(ctx, {
      dark: '#d77aa0',
      mid: '#ea98ba',
      light: '#f7bfd5',
      dot: '#fff0f6',
      trunk: '#7a4b3a',
      trunkDark: '#5e382c',
    }),
  pine,
  bush: (ctx) => bush(ctx, false),
  berryBush: (ctx) => bush(ctx, true),
  rock,
  cottage,
  fenceH,
  fenceV,
  lamp,
  bench,
  mailbox,
  well,
};

/** Objects that tile seamlessly skip the outline pass. */
const NO_OUTLINE = new Set<ObjectType>(['fenceH', 'fenceV']);

export function drawObject(type: ObjectType): HTMLCanvasElement {
  const def = OBJECTS[type];
  const [canvas, ctx] = makeCanvas(def.width, def.height);
  DRAW[type](ctx);
  if (!NO_OUTLINE.has(type)) outline(ctx, 0, 0, def.width, def.height);
  return canvas;
}

/** Soft contact shadow placed under objects and characters. */
export function drawShadow(w: number, h: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  ellipse(ctx, Math.floor(w / 2), Math.floor(h / 2), Math.floor(w / 2) - 1, Math.floor(h / 2), SHADOW);
  return canvas;
}
