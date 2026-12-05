import { awning, bricks, door, planksV, px, RAMPS, rampAt, shadedBlob, shingles, siding, windowPane, type Ramp } from './paint';
import { disc, ellipse, hash2, rect, shade, type Ctx } from './pixel';

/** Buildings: our cottage, the barn, the village shops and houses, the lighthouse, the cave mouth. */

function roof(ctx: Ctx, cx: number, yTop: number, yBottom: number, topHalf: number, bottomHalf: number, ramp: Ramp, seed: number): void {
  const span = (y: number): [number, number] => {
    const t = (y - yTop) / Math.max(1, yBottom - yTop);
    const half = Math.round(topHalf + (bottomHalf - topHalf) * t);
    return [cx - half, cx + half - 1];
  };
  shingles(ctx, span, yTop, yBottom, ramp, seed);
  // ridge and edges
  const [a0, b0] = span(yTop);
  rect(ctx, a0, yTop, b0 - a0 + 1, 2, shade(ramp[ramp.length - 1], 0.1));
  rect(ctx, a0, yTop + 2, b0 - a0 + 1, 1, ramp[2]);
  for (let y = yTop; y <= yBottom; y++) {
    const [a, b] = span(y);
    px(ctx, a, y, ramp[1]);
    px(ctx, b, y, ramp[0]);
  }
  const [a1, b1] = span(yBottom);
  rect(ctx, a1, yBottom + 1, b1 - a1 + 1, 2, '#4a2c22');
  rect(ctx, a1, yBottom + 1, b1 - a1 + 1, 1, '#6b4030');
}

function eaveShadow(ctx: Ctx, x: number, y: number, w: number, h = 3): void {
  for (let j = 0; j < h; j++) {
    ctx.fillStyle = `rgba(40,22,36,${0.35 - j * 0.1})`;
    ctx.fillRect(x, y + j, w, 1);
  }
}

function foundation(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  bricks(ctx, x, y, w, h, '#b7ab98', '#8e8272', 7, 3, x + y);
  rect(ctx, x, y, w, 1, '#d8ceb9');
}

function sign(ctx: Ctx, cx: number, y: number, w: number, h: number, draw: (x: number, y: number) => void): void {
  const x = Math.round(cx - w / 2);
  rect(ctx, x + 2, y - 3, 1, 3, '#4a2c22');
  rect(ctx, x + w - 3, y - 3, 1, 3, '#4a2c22');
  rect(ctx, x - 1, y - 1, w + 2, h + 2, '#4a2c22');
  rect(ctx, x, y, w, h, '#f6e6c4');
  rect(ctx, x, y + h - 1, w, 1, '#d8c39a');
  draw(x, y);
}

// ------------------------------------------------------------------ our cottage

export function cottage(ctx: Ctx): void {
  const W = 112;
  // walls: warm plaster with timber frame
  const wx = 8;
  const ww = 96;
  const wy = 50;
  const wh = 43;
  for (let y = wy; y < wy + wh; y++) {
    for (let x = wx; x < wx + ww; x++) {
      const n = hash2(x, y, 61);
      px(ctx, x, y, n < 0.06 ? '#e6d2b0' : n > 0.97 ? '#fff6e2' : '#f3e4c6');
    }
  }
  const beam = '#7a4e33';
  const beamLight = '#9a6a45';
  for (const x of [wx, wx + 30, wx + 63, wx + ww - 4]) {
    rect(ctx, x, wy, 4, wh, beam);
    rect(ctx, x, wy, 1, wh, beamLight);
  }
  rect(ctx, wx, wy + 22, ww, 3, beam);
  rect(ctx, wx, wy + 22, ww, 1, beamLight);
  // diagonal braces
  for (let i = 0; i < 12; i++) {
    px(ctx, wx + 4 + i, wy + 21 - Math.floor(i * 1.6), beam);
    px(ctx, wx + ww - 5 - i, wy + 21 - Math.floor(i * 1.6), beam);
  }
  foundation(ctx, 6, 92, 100, 7);

  // windows with shutters and flower boxes
  windowPane(ctx, 19, 62, 14, 13, { shutters: '#7fae8a', box: true, curtains: '#f7c6d6' });
  windowPane(ctx, 79, 62, 14, 13, { shutters: '#7fae8a', box: true, curtains: '#f7c6d6' });

  // porch roof over the door
  rect(ctx, 44, 66, 2, 27, '#6b4030');
  rect(ctx, 66, 66, 2, 27, '#6b4030');
  door(ctx, 49, 72, 14, 21, '#9a5b3a');
  // heart window in the door
  for (const [x, y] of [
    [54, 76],
    [57, 76],
    [53, 77],
    [54, 77],
    [55, 77],
    [56, 77],
    [57, 77],
    [58, 77],
    [54, 78],
    [55, 78],
    [56, 78],
    [57, 78],
    [55, 79],
    [56, 79],
  ]) {
    px(ctx, x, y, '#ffe7a6');
  }
  roof(ctx, 56, 60, 65, 13, 15, RAMPS.roofRed, 62);
  eaveShadow(ctx, 44, 68, 24, 2);
  // wall lantern
  rect(ctx, 70, 74, 4, 6, '#3b2f38');
  rect(ctx, 71, 75, 2, 4, '#ffd98a');
  // welcome steps
  rect(ctx, 46, 93, 20, 3, '#cdbfa6');
  rect(ctx, 46, 93, 20, 1, '#e4d9c3');
  rect(ctx, 48, 96, 16, 3, '#b8ab96');

  // main roof
  roof(ctx, 56, 8, 48, 34, 55, RAMPS.roofRed, 63);
  eaveShadow(ctx, wx, wy, ww, 4);
  // dormer with a round window
  rect(ctx, 46, 22, 20, 16, '#f3e4c6');
  rect(ctx, 46, 22, 2, 16, beam);
  rect(ctx, 64, 22, 2, 16, beam);
  disc(ctx, 56, 30, 5, '#7a4e2c');
  disc(ctx, 56, 30, 4, '#ffe7a6');
  rect(ctx, 56, 26, 1, 9, '#7a4e2c');
  rect(ctx, 52, 30, 9, 1, '#7a4e2c');
  px(ctx, 54, 28, '#fffbea');
  roof(ctx, 56, 14, 22, 3, 13, RAMPS.roofRed, 64);
  // chimney
  bricks(ctx, 80, 0, 11, 22, '#a3553f', '#7d3f2f', 4, 2, 65);
  rect(ctx, 79, 0, 13, 3, '#6e3428');
  rect(ctx, 79, 0, 13, 1, '#8a4535');
  // climbing roses on the left corner
  for (let i = 0; i < 26; i++) {
    const y = 54 + Math.floor(hash2(i, 1, 66) * 38);
    const x = 8 + Math.floor(hash2(i, 2, 66) * 6);
    px(ctx, x, y, i % 4 === 0 ? '#e0344f' : i % 2 ? '#3f7a44' : '#5e9a4c');
  }
  // bushes by the door
  for (const cx of [40, 72]) {
    shadedBlob(ctx, cx, 92, 5, 3.5, RAMPS.bush, { seed: 67 + cx, noise: 0.4, noiseScale: 1.6 });
  }
  void W;
}

// ------------------------------------------------------------------ barn

export function barn(ctx: Ctx): void {
  const red = '#b5473b';
  planksV(ctx, 6, 38, 76, 44, red, 4, 71);
  // white trim
  rect(ctx, 6, 38, 2, 44, '#f1e6d6');
  rect(ctx, 80, 38, 2, 44, '#f1e6d6');
  // big door with X braces
  rect(ctx, 28, 50, 32, 32, '#f1e6d6');
  planksV(ctx, 30, 52, 28, 30, '#9c3a30', 4, 72);
  rect(ctx, 43, 52, 2, 30, '#f1e6d6');
  for (let i = 0; i < 28; i++) {
    const y1 = 52 + Math.floor((i * 30) / 28);
    px(ctx, 30 + Math.floor(i / 2), y1, '#f1e6d6');
    px(ctx, 57 - Math.floor(i / 2), y1, '#f1e6d6');
    px(ctx, 44 + Math.floor(i / 2), y1, '#f1e6d6');
    px(ctx, 43 - Math.floor(i / 2), y1, '#f1e6d6');
  }
  windowPane(ctx, 11, 52, 10, 9, { frame: '#f1e6d6', glass: '#ffe39a' });
  windowPane(ctx, 67, 52, 10, 9, { frame: '#f1e6d6', glass: '#ffe39a' });
  foundation(ctx, 4, 80, 80, 4);
  // gambrel roof
  const span = (y: number): [number, number] | null => {
    if (y < 12) {
      const half = 14 + (y - 2) * 1.8;
      return [Math.round(44 - half), Math.round(44 + half - 1)];
    }
    const half = 32 + (y - 12) * 0.5;
    return [Math.round(44 - half), Math.round(44 + half - 1)];
  };
  shingles(ctx, span, 2, 38, RAMPS.roofBrown, 73);
  rect(ctx, 30, 2, 28, 2, '#bb875f');
  rect(ctx, 4, 39, 80, 2, '#4a2c22');
  eaveShadow(ctx, 6, 41, 76, 3);
  // hay loft
  rect(ctx, 37, 18, 14, 13, '#f1e6d6');
  planksV(ctx, 39, 20, 10, 11, '#9c3a30', 3, 74);
  rect(ctx, 40, 27, 8, 4, '#e0c070');
  for (let i = 0; i < 8; i++) px(ctx, 40 + i, 26 + (i % 2), '#f2d68a');
  // weathervane
  rect(ctx, 44, 0, 1, 3, '#4a3b46');
}

// ------------------------------------------------------------------ village shops

interface ShopStyle {
  wall: (x: number, y: number, w: number, h: number) => void;
  roof: Ramp;
  awningA: string;
  awningB: string;
  door: string;
  icon: (ctx: Ctx, x: number, y: number) => void;
  extras?: (ctx: Ctx) => void;
  display?: string;
}

function shop(ctx: Ctx, s: ShopStyle, seed: number): void {
  const wx = 6;
  const ww = 76;
  const wy = 40;
  const wh = 40;
  s.wall(wx, wy, ww, wh);
  foundation(ctx, 4, 79, 80, 5);
  // display windows
  windowPane(ctx, 12, 58, 20, 14, { frame: '#5a3a2a', glass: s.display ?? '#ffe7a6' });
  windowPane(ctx, 56, 58, 20, 14, { frame: '#5a3a2a', glass: s.display ?? '#ffe7a6' });
  door(ctx, 38, 60, 12, 19, s.door);
  awning(ctx, 8, 50, 72, 5, s.awningA, s.awningB);
  // upper windows
  windowPane(ctx, 16, 43, 9, 5, { frame: '#5a3a2a' });
  windowPane(ctx, 63, 43, 9, 5, { frame: '#5a3a2a' });
  roof(ctx, 44, 4, 38, 22, 42, s.roof, seed);
  eaveShadow(ctx, wx, 41, ww, 2);
  // hanging sign over the door
  sign(ctx, 44, 25, 18, 11, (x, y) => s.icon(ctx, x, y));
  s.extras?.(ctx);
}

export function bakery(ctx: Ctx): void {
  shop(
    ctx,
    {
      wall: (x, y, w, h) => {
        bricks(ctx, x, y + 20, w, h - 20, '#d9b48c', '#b08c66', 6, 3, 81);
        siding(ctx, x, y, w, 20, '#f4dfc0', 82);
      },
      roof: RAMPS.roofTeal,
      awningA: '#f6a6bd',
      awningB: '#fff6ee',
      door: '#8a5634',
      display: '#ffe2b0',
      icon: (c, x, y) => {
        ellipse(c, x + 9, y + 5, 6, 3, '#c98a45');
        ellipse(c, x + 9, y + 4, 5, 2, '#e0a85e');
        for (const i of [5, 8, 11]) px(c, x + i, y + 4, '#f6d29a');
      },
      extras: (c) => {
        for (const bx of [14, 20, 26, 58, 64, 70]) {
          ellipse(c, bx, 70, 2, 1, '#c98a45');
          px(c, bx - 1, 69, '#f0c27a');
        }
      },
    },
    83,
  );
}

export function flowerShop(ctx: Ctx): void {
  shop(
    ctx,
    {
      wall: (x, y, w, h) => siding(ctx, x, y, w, h, '#f6cfd8', 84),
      roof: RAMPS.roofPlum,
      awningA: '#7fbf8a',
      awningB: '#fff6ee',
      door: '#6f8f5a',
      display: '#e8f6dc',
      icon: (c, x, y) => {
        rect(c, x + 9, y + 5, 1, 5, '#4f8a3c');
        for (const [dx, dy] of [
          [0, -2],
          [-2, 0],
          [2, 0],
          [0, 2],
        ]) {
          rect(c, x + 8 + dx, y + 3 + dy, 2, 2, '#e8506a');
        }
        px(c, x + 9, y + 4, '#ffd36b');
      },
      extras: (c) => {
        // flower buckets out front
        for (const [bx, col] of [
          [10, '#e8506a'],
          [17, '#ffd36b'],
          [62, '#c9a7ea'],
          [70, '#f7a1c4'],
        ] as const) {
          rect(c, bx, 76, 6, 5, '#7d8ea0');
          rect(c, bx, 76, 6, 1, '#a9b8c6');
          for (let i = 0; i < 6; i++) {
            px(c, bx + i, 74 - (i % 2), col);
            px(c, bx + i, 75, '#4f8a3c');
          }
        }
        for (let i = 0; i < 10; i++) {
          px(c, 14 + i * 2, 66 + (i % 3), ['#e8506a', '#f7a1c4', '#ffd36b'][i % 3]);
          px(c, 58 + i * 2, 66 + ((i + 1) % 3), ['#c9a7ea', '#e8506a', '#ffffff'][i % 3]);
        }
      },
    },
    85,
  );
}

export function generalStore(ctx: Ctx): void {
  shop(
    ctx,
    {
      wall: (x, y, w, h) => siding(ctx, x, y, w, h, '#c79a6a', 86),
      roof: RAMPS.roofBlue,
      awningA: '#5f87b8',
      awningB: '#f3efe6',
      door: '#5a3a2a',
      icon: (c, x, y) => {
        rect(c, x + 5, y + 3, 9, 6, '#c98a45');
        rect(c, x + 5, y + 3, 9, 1, '#e0a85e');
        rect(c, x + 7, y + 1, 1, 2, '#6b4030');
        rect(c, x + 11, y + 1, 1, 2, '#6b4030');
        rect(c, x + 7, y + 1, 5, 1, '#6b4030');
      },
      extras: (c) => {
        for (const bx of [8, 72]) {
          rect(c, bx, 72, 8, 9, '#8a5634');
          rect(c, bx, 74, 8, 1, '#5a3a22');
          rect(c, bx, 78, 8, 1, '#5a3a22');
          rect(c, bx, 72, 8, 1, '#a8703f');
        }
      },
    },
    87,
  );
}

export function cafe(ctx: Ctx): void {
  shop(
    ctx,
    {
      wall: (x, y, w, h) => {
        siding(ctx, x, y, w, h, '#cfe3c6', 88);
        rect(ctx, x, y + h - 10, w, 1, '#a8c09c');
      },
      roof: RAMPS.roofBrown,
      awningA: '#d9605a',
      awningB: '#fff6ee',
      door: '#7a4e33',
      icon: (c, x, y) => {
        rect(c, x + 6, y + 4, 6, 5, '#ffffff');
        rect(c, x + 6, y + 4, 6, 1, '#7a4e33');
        rect(c, x + 12, y + 5, 2, 2, '#ffffff');
        px(c, x + 8, y + 2, '#c9c2b6');
        px(c, x + 10, y + 1, '#c9c2b6');
      },
      extras: (c) => {
        // a little terrace table with two cups
        ellipse(c, 70, 76, 6, 2, '#f3efe6');
        rect(c, 70, 77, 1, 5, '#5a3a2a');
        rect(c, 67, 75, 2, 2, '#ffffff');
        rect(c, 72, 75, 2, 2, '#ffffff');
        ellipse(c, 18, 76, 6, 2, '#f3efe6');
        rect(c, 18, 77, 1, 5, '#5a3a2a');
        px(c, 17, 75, '#e8506a');
      },
    },
    89,
  );
}

function smallHouse(ctx: Ctx, wall: string, roofRamp: Ramp, doorColor: string, shutter: string, seed: number, mirror: boolean): void {
  siding(ctx, 6, 34, 60, 32, wall, seed);
  foundation(ctx, 4, 66, 64, 5);
  const dx = mirror ? 46 : 14;
  const wxs = mirror ? [12, 30] : [36, 52];
  door(ctx, dx, 47, 12, 19, doorColor);
  for (const wx of wxs) windowPane(ctx, wx, 44, 10, 10, { shutters: shutter, box: true });
  roof(ctx, 36, 4, 32, 20, 34, roofRamp, seed + 1);
  eaveShadow(ctx, 6, 35, 60, 3);
  // chimney
  const cx = mirror ? 16 : 50;
  bricks(ctx, cx, 2, 8, 14, '#9a8b7c', '#706457', 3, 2, seed + 2);
  rect(ctx, cx - 1, 2, 10, 2, '#5d5249');
}

export function villageHouseA(ctx: Ctx): void {
  smallHouse(ctx, '#f2ead8', RAMPS.roofBlue, '#5f87b8', '#c9a7ea', 91, false);
}

export function villageHouseB(ctx: Ctx): void {
  smallHouse(ctx, '#f6e2b8', RAMPS.roofThatch, '#8a5634', '#7fae8a', 93, true);
}

// ------------------------------------------------------------------ lighthouse

export function lighthouse(ctx: Ctx): void {
  // rocky base
  shadedBlob(ctx, 22, 104, 21, 7, RAMPS.rock, { seed: 95, noise: 0.25, jag: 0.1, noiseScale: 3 });
  // tower tapering upward with red stripes
  for (let y = 24; y < 102; y++) {
    const t = (y - 24) / 78;
    const half = 8 + t * 6;
    const stripe = Math.floor((y - 24) / 13) % 2 === 1;
    for (let x = Math.floor(22 - half); x < Math.ceil(22 + half); x++) {
      const nx = (x + 0.5 - 22) / half;
      const base = stripe ? ['#7a2a2a', '#a8392f', '#c9503f', '#de6d55'] : ['#a59c95', '#cfc8c0', '#ece7df', '#fffdf8'];
      const v = 0.68 - nx * 0.55;
      px(ctx, x, y, rampAt(base, v, x, y, 0.4));
    }
  }
  door(ctx, 18, 88, 8, 13, '#5a3a2a');
  windowPane(ctx, 20, 60, 4, 5, { frame: '#4a3b46' });
  windowPane(ctx, 20, 40, 4, 5, { frame: '#4a3b46' });
  // balcony
  rect(ctx, 9, 22, 26, 3, '#3b2f38');
  for (let x = 10; x < 35; x += 3) rect(ctx, x, 17, 1, 5, '#3b2f38');
  rect(ctx, 9, 17, 26, 1, '#3b2f38');
  // lantern room
  rect(ctx, 14, 8, 16, 14, '#3b2f38');
  rect(ctx, 15, 9, 14, 12, '#fff1b0');
  rect(ctx, 15, 9, 14, 3, '#fffbe6');
  rect(ctx, 21, 9, 2, 12, '#3b2f38');
  // cap
  for (let r = 0; r < 7; r++) rect(ctx, 22 - (r + 2), 1 + r, (r + 2) * 2, 1, r < 2 ? '#c9503f' : '#a8392f');
  rect(ctx, 21, 0, 2, 2, '#3b2f38');
}

// ------------------------------------------------------------------ cave mouth

export function caveEntrance(ctx: Ctx): void {
  const cx = 28;
  const base = 43;
  // rocky rim
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 56; x++) {
      const nx = (x + 0.5 - cx) / 26;
      const ny = (base - y) / 40;
      const d = Math.sqrt(nx * nx + ny * ny * 0.9);
      if (d > 1 - hash2(x, y, 97) * 0.12 || y > base) continue;
      const inner = Math.sqrt(((x + 0.5 - cx) / 15) ** 2 + ((base - y) / 30) ** 2);
      if (inner < 1) {
        // the dark, slightly purple inside of the cave
        const depth = 1 - inner;
        const c = depth > 0.55 ? '#0b0814' : depth > 0.3 ? '#151024' : depth > 0.12 ? '#221a36' : '#30264a';
        px(ctx, x, y, c);
      } else {
        const v = 0.62 - nx * 0.4 + (hash2(x >> 1, y >> 1, 98) - 0.5) * 0.3 - (inner < 1.15 ? 0.25 : 0);
        px(ctx, x, y, rampAt(RAMPS.rock, v, x, y, 0.4));
      }
    }
  }
  // hanging moss and two little crystals at the threshold
  for (let x = 16; x < 41; x += 3) {
    const len = 2 + Math.floor(hash2(x, 0, 99) * 5);
    for (let j = 0; j < len; j++) px(ctx, x, 13 + j + Math.abs(x - cx) / 3, j % 2 ? '#4f7a46' : '#6a9a5a');
  }
  rect(ctx, 13, 37, 2, 6, '#6cb8f0');
  px(ctx, 13, 37, '#ffffff');
  rect(ctx, 41, 38, 2, 5, '#e57fc8');
  px(ctx, 41, 38, '#ffffff');
  // a faint glow deep inside
  px(ctx, 27, 30, '#8f6fd0');
  px(ctx, 29, 32, '#6fa8e0');
}
