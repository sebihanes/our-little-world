import { crown, cylinder, px, RAMPS, rampAt, shadedBlob, trunk, type Clump, type Ramp } from './paint';
import { ellipse, hash2, rect, shade, valueNoise, type Ctx } from './pixel';

/** Trees, plants, rocks and crystals. Every function draws into a canvas sized by the catalog. */

const ROUND_CROWN: Clump[] = [
  { x: 20, y: 22, rx: 16, ry: 11, bias: -0.04 },
  { x: 9, y: 22, rx: 8, ry: 7, bias: -0.04 },
  { x: 31, y: 22, rx: 8, ry: 7, bias: -0.06 },
  { x: 14, y: 14, rx: 10, ry: 9 },
  { x: 27, y: 14, rx: 9, ry: 9 },
  { x: 20, y: 9, rx: 11, ry: 8, bias: 0.04 },
  { x: 20, y: 27, rx: 13, ry: 6, bias: -0.08 },
];

function roundTree(ctx: Ctx, ramp: Ramp, seed: number, trunkRamp: Ramp = RAMPS.trunk): void {
  trunk(ctx, 20, 47, 7, 19, trunkRamp, seed);
  crown(ctx, ROUND_CROWN, ramp, seed);
}

export function oak(ctx: Ctx): void {
  roundTree(ctx, RAMPS.oak, 11);
}

export function oakDark(ctx: Ctx): void {
  trunk(ctx, 20, 47, 8, 18, RAMPS.trunkDark, 12);
  crown(
    ctx,
    [
      { x: 20, y: 24, rx: 17, ry: 10, bias: -0.05 },
      { x: 10, y: 19, rx: 9, ry: 8 },
      { x: 30, y: 19, rx: 9, ry: 8, bias: -0.03 },
      { x: 20, y: 12, rx: 13, ry: 10, bias: 0.03 },
      { x: 13, y: 7, rx: 7, ry: 6, bias: 0.05 },
      { x: 26, y: 8, rx: 8, ry: 6 },
    ],
    RAMPS.oakDark,
    12,
  );
}

export function cherry(ctx: Ctx): void {
  roundTree(ctx, RAMPS.cherry, 13, RAMPS.trunkDark);
  for (let i = 0; i < 26; i++) {
    const x = 6 + Math.floor(hash2(i, 1, 13) * 28);
    const y = 3 + Math.floor(hash2(i, 2, 13) * 26);
    if (ctx.getImageData(x, y, 1, 1).data[3] > 0) px(ctx, x, y, hash2(i, 3, 13) < 0.5 ? '#fff4f8' : '#ffd0e1');
  }
}

export function maple(ctx: Ctx): void {
  trunk(ctx, 20, 47, 7, 19, RAMPS.trunkDark, 14);
  crown(ctx, ROUND_CROWN, RAMPS.maple, 14, { noise: 0.4 });
}

export function appleTree(ctx: Ctx): void {
  trunk(ctx, 18, 43, 6, 15, RAMPS.trunk, 15);
  crown(
    ctx,
    [
      { x: 18, y: 20, rx: 14, ry: 9, bias: -0.05 },
      { x: 10, y: 15, rx: 8, ry: 8 },
      { x: 26, y: 15, rx: 8, ry: 8, bias: -0.03 },
      { x: 18, y: 10, rx: 11, ry: 8, bias: 0.04 },
    ],
    RAMPS.apple,
    15,
  );
  for (const [x, y] of [
    [9, 14],
    [15, 20],
    [23, 11],
    [27, 18],
    [19, 15],
    [12, 22],
    [22, 24],
  ]) {
    rect(ctx, x, y, 2, 2, '#d8413e');
    px(ctx, x, y, '#ff9a86');
    px(ctx, x + 1, y + 1, '#9a2a2c');
  }
}

export function birch(ctx: Ctx): void {
  const base = 49;
  cylinder(ctx, 13, base - 28, 5, 28, RAMPS.birchTrunk, 16, 0.1);
  for (let j = base - 26; j < base; j += 3) {
    const w = 1 + Math.floor(hash2(j, 0, 16) * 3);
    rect(ctx, 13 + Math.floor(hash2(j, 1, 16) * 3), j, w, 1, '#3b3234');
  }
  px(ctx, 12, base - 1, '#a8a198');
  px(ctx, 18, base - 1, '#6d6660');
  crown(
    ctx,
    [
      { x: 15, y: 20, rx: 11, ry: 11, bias: -0.04 },
      { x: 8, y: 22, rx: 6, ry: 7, bias: -0.03 },
      { x: 22, y: 21, rx: 7, ry: 8, bias: -0.05 },
      { x: 15, y: 11, rx: 9, ry: 9, bias: 0.03 },
      { x: 15, y: 5, rx: 6, ry: 5, bias: 0.06 },
    ],
    RAMPS.birch,
    16,
    { noise: 0.45, noiseScale: 1.8 },
  );
}

export function pine(ctx: Ctx): void {
  const cx = 14;
  trunk(ctx, cx, 51, 5, 10, RAMPS.trunkDark, 17);
  const tiers = [
    { top: 22, bottom: 45, half: 13 },
    { top: 11, bottom: 34, half: 10.5 },
    { top: 1, bottom: 22, half: 7.5 },
  ];
  const ramp = RAMPS.pine;
  for (const t of tiers) {
    for (let y = t.top; y <= t.bottom; y++) {
      const f = (y - t.top) / (t.bottom - t.top);
      const half = 1 + (t.half - 1) * Math.pow(f, 0.85);
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
        const nx = (x + 0.5 - cx) / half;
        if (Math.abs(nx) > 1) continue;
        // ragged bottom edge of each tier
        if (y > t.bottom - 3 && hash2(x, y, 17) < (y - (t.bottom - 3)) / 3.2) continue;
        let v = 0.62 - nx * 0.38 - f * 0.28;
        if ((y + Math.floor(x / 2)) % 4 === 0) v -= 0.12;
        v += (valueNoise(x / 1.7, y / 1.7, 17) - 0.5) * 0.3;
        px(ctx, x, y, rampAt(ramp, v, x, y, 0.4));
      }
    }
  }
  px(ctx, cx, 0, ramp[4]);
}

export function willow(ctx: Ctx): void {
  trunk(ctx, 26, 53, 8, 22, RAMPS.trunk, 18);
  const clumps: Clump[] = [
    { x: 26, y: 20, rx: 20, ry: 12, bias: -0.04 },
    { x: 14, y: 16, rx: 10, ry: 8 },
    { x: 38, y: 16, rx: 10, ry: 8, bias: -0.04 },
    { x: 26, y: 10, rx: 14, ry: 9, bias: 0.05 },
  ];
  crown(ctx, clumps, RAMPS.willow, 18);
  // drooping strands
  for (let x = 7; x <= 45; x += 2) {
    const nx = (x - 26) / 20;
    const top = 20 + Math.round(Math.abs(nx) * 6);
    const len = 10 + Math.floor(hash2(x, 0, 18) * 12) - Math.round(Math.abs(nx) * 5);
    for (let j = 0; j < len; j++) {
      const v = 0.55 - nx * 0.25 - (j / len) * 0.35 + (hash2(x, j, 18) - 0.5) * 0.3;
      const sway = j > len * 0.6 && x % 4 === 1 ? 1 : 0;
      px(ctx, x + sway, top + j, rampAt(RAMPS.willow, v, x, top + j, 0.3));
    }
  }
}

export function palm(ctx: Ctx): void {
  const ramp = ['#5a3a22', '#7a5230', '#9b6e40', '#b98d58', '#d2ab72'];
  // curved, ringed trunk
  for (let s = 0; s <= 40; s++) {
    const t = s / 40;
    const cx = 20 + Math.sin(t * 1.4) * 6 - t * 2;
    const y = 55 - s;
    const w = t < 0.8 ? 5 : 4;
    for (let i = 0; i < w; i++) {
      const nx = (i + 0.5) / w - 0.5;
      let v = 0.6 - nx * 1.1;
      if (s % 4 === 0) v -= 0.25;
      px(ctx, Math.round(cx - w / 2 + i), y, rampAt(ramp, v, i, y, 0.3));
    }
  }
  const top: [number, number] = [Math.round(20 + Math.sin(1.4) * 6 - 2), 15];
  const fronds = [
    { a: -2.9, len: 17, droop: 9 },
    { a: -0.25, len: 17, droop: 9 },
    { a: -2.3, len: 15, droop: 5 },
    { a: -0.85, len: 15, droop: 5 },
    { a: -1.6, len: 11, droop: 1 },
    { a: 2.7, len: 13, droop: 7 },
    { a: 0.45, len: 13, droop: 7 },
  ];
  fronds.forEach((f, k) => {
    for (let s = 0; s <= f.len; s++) {
      const t = s / f.len;
      const x = top[0] + Math.cos(f.a) * s;
      const y = top[1] + Math.sin(f.a) * s * 0.75 + t * t * f.droop;
      const leaf = Math.round((1 - t) * 3.2 + 0.5);
      for (let j = -leaf; j <= leaf; j++) {
        const lx = Math.round(x + Math.sin(f.a) * j * 0.35);
        const ly = Math.round(y + j * 0.6 + Math.abs(j) * 0.4);
        const v = 0.55 - j * 0.12 - t * 0.15 + (hash2(s, j + k * 9, 19) - 0.5) * 0.2;
        if (lx >= 0 && lx < 40 && ly >= 0) px(ctx, lx, ly, rampAt(RAMPS.palm, v, lx, ly, 0.3));
      }
      px(ctx, Math.round(x), Math.round(y), RAMPS.palm[1]);
    }
  });
  for (const [dx, dy] of [
    [-2, 2],
    [1, 3],
    [3, 1],
  ]) {
    ellipse(ctx, top[0] + dx, top[1] + dy, 1, 1, '#6b4a2a');
    px(ctx, top[0] + dx - 1, top[1] + dy - 1, '#a07a4c');
  }
}

export function magicTree(ctx: Ctx): void {
  const tr = ['#1e1630', '#2e2147', '#43305f', '#5b4478', '#7a5e95'];
  trunk(ctx, 20, 51, 7, 22, tr, 20);
  // twisting roots glow
  px(ctx, 15, 50, '#8fe0cb');
  px(ctx, 25, 49, '#8fe0cb');
  crown(
    ctx,
    [
      { x: 20, y: 25, rx: 17, ry: 11, bias: -0.05 },
      { x: 10, y: 21, rx: 9, ry: 8 },
      { x: 30, y: 21, rx: 9, ry: 8, bias: -0.04 },
      { x: 15, y: 13, rx: 10, ry: 9, bias: 0.03 },
      { x: 26, y: 13, rx: 9, ry: 9 },
      { x: 20, y: 7, rx: 9, ry: 7, bias: 0.06 },
    ],
    RAMPS.magic,
    20,
    { noise: 0.4 },
  );
  for (let i = 0; i < 18; i++) {
    const x = 5 + Math.floor(hash2(i, 5, 20) * 30);
    const y = 3 + Math.floor(hash2(i, 6, 20) * 30);
    if (ctx.getImageData(x, y, 1, 1).data[3] > 0) {
      px(ctx, x, y, i % 3 ? '#e8fff8' : '#fff4b0');
    }
  }
  // hanging glow fruit
  for (const [x, y] of [
    [9, 30],
    [31, 29],
    [22, 34],
  ]) {
    px(ctx, x, y - 2, '#3b8a9e');
    rect(ctx, x, y - 1, 2, 2, '#bfffe9');
    px(ctx, x, y - 1, '#ffffff');
  }
}

export function ancientTree(ctx: Ctx): void {
  const tr = ['#2a1c16', '#3d2a20', '#56402e', '#70563c', '#8b6f4d', '#a5885e'];
  // roots
  for (const [x, w, dir] of [
    [22, 18, -1],
    [52, 20, 1],
    [36, 10, -1],
    [48, 8, 1],
  ]) {
    for (let i = 0; i < w; i++) {
      const xx = x + dir * i;
      const y = 101 - Math.floor(i / 5);
      const v = 0.5 - i / w / 3 + (hash2(xx, 0, 21) - 0.5) * 0.2;
      rect(ctx, xx, y - 2 + Math.floor(i / (w / 2)), 1, 4 - Math.floor(i / (w / 2.5)), rampAt(tr, v, xx, y, 0.3));
    }
  }
  cylinder(ctx, 33, 46, 22, 56, tr, 21, 0.35);
  // bark grooves and a heart carved long ago
  for (let j = 50; j < 100; j += 2) {
    px(ctx, 36 + Math.floor(hash2(j, 1, 21) * 4), j, tr[0]);
    px(ctx, 46 + Math.floor(hash2(j, 2, 21) * 4), j, tr[0]);
  }
  for (const [x, y] of [
    [41, 70],
    [44, 70],
    [40, 71],
    [42, 71],
    [43, 71],
    [45, 71],
    [41, 72],
    [44, 72],
    [42, 73],
    [43, 73],
  ]) {
    px(ctx, x, y, '#f7b8d0');
  }
  // moss
  for (let i = 0; i < 40; i++) {
    const x = 33 + Math.floor(hash2(i, 3, 21) * 22);
    const y = 46 + Math.floor(Math.pow(hash2(i, 4, 21), 2) * 50);
    px(ctx, x, y, i % 2 ? '#5d8a4a' : '#7aa85a');
  }
  crown(
    ctx,
    [
      { x: 44, y: 44, rx: 40, ry: 18, bias: -0.06 },
      { x: 16, y: 38, rx: 16, ry: 13 },
      { x: 72, y: 38, rx: 15, ry: 13, bias: -0.05 },
      { x: 30, y: 24, rx: 20, ry: 16, bias: 0.02 },
      { x: 60, y: 24, rx: 19, ry: 16 },
      { x: 44, y: 14, rx: 22, ry: 13, bias: 0.06 },
      { x: 44, y: 52, rx: 26, ry: 8, bias: -0.1 },
    ],
    ['#14262a', '#1c3a35', '#26513d', '#336a45', '#468553', '#66a464', '#97cc7f'],
    21,
    { noise: 0.38 },
  );
  // hanging vines with glowing blossoms
  for (let x = 12; x < 78; x += 5) {
    const top = 44 + Math.floor(Math.abs(x - 44) / 6);
    const len = 6 + Math.floor(hash2(x, 9, 21) * 12);
    for (let j = 0; j < len; j++) px(ctx, x + (j > len / 2 ? 1 : 0), top + j, j % 3 ? '#3f7a4a' : '#5d9c5c');
    if (x % 2) {
      px(ctx, x + 1, top + len, '#d6a8ff');
      px(ctx, x + 1, top + len - 1, '#ffffff');
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = 6 + Math.floor(hash2(i, 7, 21) * 76);
    const y = 4 + Math.floor(hash2(i, 8, 21) * 50);
    if (ctx.getImageData(x, y, 1, 1).data[3] > 0) px(ctx, x, y, i % 2 ? '#c8ffe8' : '#fff3b8');
  }
}

// ------------------------------------------------------------------ bushes & plants

function bushShape(ctx: Ctx, ramp: Ramp, seed: number): void {
  crown(
    ctx,
    [
      { x: 10, y: 10, rx: 9, ry: 5.5, bias: -0.05 },
      { x: 5, y: 10, rx: 5, ry: 4.5 },
      { x: 15, y: 10, rx: 5, ry: 4.5, bias: -0.05 },
      { x: 10, y: 6, rx: 6.5, ry: 4.5, bias: 0.05 },
    ],
    ramp,
    seed,
    { noise: 0.4, noiseScale: 1.8 },
  );
}

export function bush(ctx: Ctx): void {
  bushShape(ctx, RAMPS.bush, 31);
}

export function berryBush(ctx: Ctx): void {
  bushShape(ctx, RAMPS.bush, 32);
  for (const [x, y] of [
    [4, 9],
    [9, 12],
    [14, 8],
    [11, 5],
    [6, 13],
    [16, 12],
  ]) {
    rect(ctx, x, y, 2, 2, '#7b3fa0');
    px(ctx, x, y, '#c79be0');
    px(ctx, x + 1, y + 1, '#4f2569');
  }
}

export function roseBush(ctx: Ctx): void {
  bushShape(ctx, RAMPS.hedge, 33);
  for (const [x, y, c] of [
    [4, 8, '#e0344f'],
    [9, 11, '#f27a9a'],
    [14, 8, '#e0344f'],
    [11, 4, '#f7a1c4'],
    [6, 12, '#e0344f'],
    [16, 11, '#f27a9a'],
    [8, 6, '#e0344f'],
  ] as const) {
    rect(ctx, x, y, 2, 2, c);
    px(ctx, x, y, shade(c, 0.45));
    px(ctx, x + 1, y + 1, shade(c, -0.3));
  }
}

export function hedge(ctx: Ctx): void {
  const ramp = RAMPS.hedge;
  for (let y = 0; y < 22; y++) {
    for (let x = 0; x < 16; x++) {
      const top = y < 9;
      let v = top ? 0.72 - (y / 9) * 0.15 : 0.42 - ((y - 9) / 13) * 0.3;
      if (y === 9) v -= 0.12;
      if (y === 0 && hash2(x, 0, 34) < 0.5) continue;
      v += (valueNoise(x / 1.7, y / 1.7, 34) - 0.5) * 0.45;
      px(ctx, x, y, rampAt(ramp, v, x, y, 0.5));
    }
  }
  rect(ctx, 0, 21, 16, 1, ramp[0]);
  for (let x = 0; x < 16; x++) if (hash2(x, 1, 35) < 0.3) px(ctx, x, 22, 'rgba(30,20,30,0.25)');
}

export function rock(ctx: Ctx): void {
  shadedBlob(ctx, 8, 7, 7, 4.5, RAMPS.rock, { seed: 41, noise: 0.2, jag: 0.05, noiseScale: 3 });
  px(ctx, 9, 8, RAMPS.rock[1]);
  px(ctx, 10, 9, RAMPS.rock[1]);
}

export function rockLarge(ctx: Ctx): void {
  shadedBlob(ctx, 12, 12, 11, 7, RAMPS.rock, { seed: 42, noise: 0.22, jag: 0.06, noiseScale: 3.5 });
  shadedBlob(ctx, 20, 14, 7, 5, RAMPS.rock, { seed: 43, noise: 0.22, jag: 0.06, noiseScale: 3 });
  for (const [x, y] of [
    [10, 10],
    [11, 11],
    [12, 12],
    [12, 13],
  ]) {
    px(ctx, x, y, RAMPS.rock[1]);
  }
}

export function mossRock(ctx: Ctx): void {
  shadedBlob(ctx, 10, 10, 9, 5.5, RAMPS.rock, { seed: 44, noise: 0.2, jag: 0.05, noiseScale: 3 });
  shadedBlob(ctx, 9, 7, 7, 3, ['#2f5a33', '#447a3f', '#5e9a4c', '#83b864'], {
    seed: 45,
    noise: 0.45,
    noiseScale: 1.5,
    jag: 0.45,
  });
}

export function stump(ctx: Ctx): void {
  cylinder(ctx, 3, 4, 10, 7, RAMPS.trunk, 46, 0.3);
  ellipse(ctx, 8, 4, 5, 2, '#c49a68');
  ellipse(ctx, 8, 4, 3, 1, '#a87d50');
  px(ctx, 8, 4, '#c49a68');
  rect(ctx, 2, 9, 2, 2, RAMPS.trunk[1]);
  rect(ctx, 12, 9, 2, 2, RAMPS.trunk[0]);
}

export function log(ctx: Ctx): void {
  for (let y = 2; y < 10; y++) {
    const ny = (y - 6) / 4;
    for (let x = 4; x < 27; x++) {
      const v = 0.6 + ny * -0.5 + (hash2(x, y, 47) - 0.5) * 0.15 - (y % 3 === 0 ? 0.1 : 0);
      px(ctx, x, y, rampAt(RAMPS.trunk, v, x, y, 0.3));
    }
  }
  ellipse(ctx, 4, 6, 2, 4, '#c49a68');
  ellipse(ctx, 4, 6, 1, 2, '#a87d50');
  for (const x of [10, 17, 22]) px(ctx, x, 3, '#6a9a4a');
}

export function mushroomGlow(ctx: Ctx): void {
  // two hand-placed toadstools with luminous teal caps
  const stem = '#e6eef2';
  const stemShade = '#a9bccb';
  const capDark = '#1f7590';
  const cap = '#38a9c6';
  const capLight = '#7fe3f2';
  const glow = '#d8fbff';
  // big one
  rect(ctx, 3, 6, 2, 4, stem);
  px(ctx, 4, 7, stemShade);
  px(ctx, 4, 8, stemShade);
  rect(ctx, 2, 2, 4, 1, cap);
  rect(ctx, 1, 3, 6, 2, cap);
  rect(ctx, 1, 5, 6, 1, capDark);
  rect(ctx, 2, 3, 2, 1, capLight);
  px(ctx, 3, 2, glow);
  px(ctx, 5, 4, capLight);
  // small one
  rect(ctx, 8, 7, 1, 3, stem);
  rect(ctx, 7, 5, 3, 1, cap);
  rect(ctx, 6, 6, 5, 1, capDark);
  px(ctx, 7, 5, capLight);
  px(ctx, 8, 4, glow);
}

export function mushroomRed(ctx: Ctx): void {
  for (const [x, y, r] of [
    [3, 5, 3],
    [7, 6, 2],
  ] as const) {
    rect(ctx, x, y, 2, 10 - y, '#f1e6d6');
    px(ctx, x + 1, y + 1, '#cdbfae');
    shadedBlob(ctx, x + 1, y, r + 0.5, r * 0.75, ['#7a1f24', '#b0302f', '#df4c40', '#f37a62'], {
      seed: 49 + x,
      noise: 0.1,
      jag: 0,
      mask: (_, yy) => yy <= y,
    });
    px(ctx, x, y - 1, '#ffffff');
    px(ctx, x + 2, y - 2, '#ffffff');
  }
}

export function reeds(ctx: Ctx): void {
  const greens = ['#3f6d3a', '#527f41', '#6b9a4f', '#88b562'];
  for (let i = 0; i < 7; i++) {
    const x = 1 + i * 2;
    const h = 9 + Math.floor(hash2(i, 0, 50) * 7);
    const lean = hash2(i, 1, 50) < 0.5 ? -1 : 1;
    for (let j = 0; j < h; j++) {
      const xx = x + (j > h * 0.65 ? lean : 0);
      px(ctx, xx, 17 - j, greens[Math.min(3, Math.floor((j / h) * 3 + (i % 2)))]);
    }
    if (i % 3 === 1) {
      rect(ctx, x, 17 - h - 3, 2, 4, '#7a4a2a');
      px(ctx, x, 17 - h - 3, '#a06a40');
      px(ctx, x, 17 - h - 4, greens[1]);
    }
  }
}

export function fern(ctx: Ctx): void {
  const greens = ['#2f5a33', '#447a3f', '#5e9a4c', '#83b864'];
  const fronds = [-2.6, -2.1, -1.57, -1.0, -0.5];
  fronds.forEach((a, k) => {
    for (let s = 0; s < 8; s++) {
      const x = Math.round(8 + Math.cos(a) * s * 1.1);
      const y = Math.round(11 + Math.sin(a) * s * 1.2 + (s * s) / 18);
      px(ctx, x, y, greens[1 + (s < 4 ? 1 : 0)]);
      if (s % 2 === 0 && s > 0) {
        px(ctx, x - 1, y, greens[k % 2 ? 2 : 3]);
        px(ctx, x + 1, y, greens[k % 2 ? 2 : 3]);
      }
    }
  });
}

export function lavender(ctx: Ctx): void {
  const purples = ['#5b3f8f', '#7b5cb8', '#a283dc', '#c9b3f0'];
  for (let i = 0; i < 6; i++) {
    const x = 1 + i * 2 + (i % 2);
    const h = 8 + Math.floor(hash2(i, 0, 51) * 5);
    for (let j = 0; j < h; j++) px(ctx, x, 13 - j, j < h - 5 ? '#5d8a4a' : purples[Math.floor(hash2(i, j, 51) * 4)]);
    px(ctx, x - 1, 13 - h + 2, purples[2]);
  }
  rect(ctx, 2, 12, 10, 2, '#4f7a40');
}

export function sunflower(ctx: Ctx): void {
  rect(ctx, 6, 9, 1, 17, '#4f8a3c');
  rect(ctx, 7, 9, 1, 17, '#3e6f31');
  ellipse(ctx, 3, 16, 3, 1, '#5e9a4c');
  ellipse(ctx, 9, 19, 3, 1, '#4f8a3c');
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    const x = Math.round(6.5 + Math.cos(ang) * 4.2);
    const y = Math.round(6 + Math.sin(ang) * 4.2);
    rect(ctx, x - 1, y - 1, 2, 2, a % 2 ? '#f6c437' : '#ffd95a');
  }
  ellipse(ctx, 6, 6, 3, 3, '#6b3f22');
  ellipse(ctx, 6, 6, 2, 2, '#8a5634');
  px(ctx, 5, 5, '#b07a48');
}

// ------------------------------------------------------------------ cave

function crystalShard(ctx: Ctx, cx: number, base: number, w: number, h: number, lean: number, ramp: Ramp): void {
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const half = Math.max(0.5, (w / 2) * Math.min(1, (1 - t) * 1.6));
    const mid = cx + lean * t * h * 0.3;
    for (let x = Math.floor(mid - half); x <= Math.ceil(mid + half - 1); x++) {
      const left = x < mid;
      let v = left ? 0.75 : 0.38;
      v += (1 - t) * -0.1 + t * 0.15;
      if (Math.abs(x + 0.5 - mid) < 0.6) v = 0.9;
      px(ctx, x, base - y, rampAt(ramp, v, x, y, 0.3));
    }
  }
}

function crystalCluster(ctx: Ctx, ramp: Ramp): void {
  ellipse(ctx, 8, 24, 7, 2, '#3a3550');
  crystalShard(ctx, 4, 24, 4, 12, -1.2, ramp);
  crystalShard(ctx, 12, 24, 4, 13, 1, ramp);
  crystalShard(ctx, 8, 24, 6, 22, 0.15, ramp);
  px(ctx, 7, 6, '#ffffff');
  px(ctx, 6, 9, '#ffffff');
}

export function crystalBlue(ctx: Ctx): void {
  crystalCluster(ctx, RAMPS.crystalBlue);
}

export function crystalPink(ctx: Ctx): void {
  crystalCluster(ctx, RAMPS.crystalPink);
}

export function stalagmite(ctx: Ctx): void {
  const ramp = ['#2b2838', '#3d3950', '#555068', '#716b84', '#8f89a0'];
  for (let y = 0; y < 20; y++) {
    const half = 1 + (y / 20) * 5.5;
    for (let x = Math.floor(7 - half); x <= Math.ceil(7 + half - 1); x++) {
      const nx = (x + 0.5 - 7) / half;
      const v = 0.6 - nx * 0.45 + (hash2(x, y, 52) - 0.5) * 0.15;
      px(ctx, x, 1 + y, rampAt(ramp, v, x, y, 0.3));
    }
  }
  ellipse(ctx, 7, 21, 6, 1, ramp[0]);
  px(ctx, 6, 1, '#b8f0ff');
}

export function caveRock(ctx: Ctx): void {
  const ramp = ['#23202e', '#353145', '#4a4560', '#635d7a', '#827b98'];
  shadedBlob(ctx, 11, 10, 10, 5.5, ramp, { seed: 53, noise: 0.2, jag: 0.05, noiseScale: 3 });
  shadedBlob(ctx, 7, 8, 5, 4, ramp, { seed: 54, noise: 0.2, jag: 0.05 });
  px(ctx, 14, 7, '#7fd6ff');
}
