import { hash2, mix, rect, shade, valueNoise, type Ctx } from './pixel';

/**
 * Higher-level pixel painting: lit volumes with ordered dithering, planks, shingles, windows.
 * Light always comes from the upper left so every object in the world agrees.
 */

export type Ramp = readonly string[];

export const LIGHT: [number, number] = [-0.55, -0.72];

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export function bayer(x: number, y: number): number {
  return BAYER4[(y & 3) * 4 + (x & 3)];
}

/** Picks a ramp colour for v ∈ [0,1] with light ordered dithering between neighbouring tones. */
export function rampAt(ramp: Ramp, v: number, x: number, y: number, dither = 0.55): string {
  const n = ramp.length;
  const f = Math.max(0, Math.min(0.9999, v)) * n + (bayer(x, y) - 0.5) * dither;
  return ramp[Math.max(0, Math.min(n - 1, Math.floor(f)))];
}

export function px(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

export interface BlobOpts {
  seed?: number;
  /** Amplitude of the clumpy texture noise. */
  noise?: number;
  noiseScale?: number;
  /** Ragged edge (0 = smooth). */
  jag?: number;
  bias?: number;
  /** Blend with the shading of a larger enclosing volume so clumps read as one crown. */
  global?: { cx: number; cy: number; rx: number; ry: number; weight?: number };
  dither?: number;
  /** Only paint where this returns true. */
  mask?: (x: number, y: number) => boolean;
}

function lit(nx: number, ny: number): number {
  const d2 = nx * nx + ny * ny;
  const nz = Math.sqrt(Math.max(0, 1 - d2));
  return 0.46 + (nx * LIGHT[0] + ny * LIGHT[1]) * 0.42 + nz * 0.2;
}

/** A lit ellipsoid with leafy/rocky texture. */
export function shadedBlob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, ramp: Ramp, o: BlobOpts = {}): void {
  const { seed = 1, noise = 0.32, noiseScale = 2.4, jag = 0.16, bias = 0, global, dither = 0.55, mask } = o;
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      if (mask && !mask(x, y)) continue;
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1 - hash2(x, y, seed) * jag) continue;
      let v = lit(nx, ny);
      if (global) {
        const gx = (x + 0.5 - global.cx) / global.rx;
        const gy = (y + 0.5 - global.cy) / global.ry;
        const w = global.weight ?? 0.45;
        v = v * (1 - w) + lit(Math.max(-1, Math.min(1, gx)), Math.max(-1, Math.min(1, gy))) * w;
      }
      v += (valueNoise(x / noiseScale, y / noiseScale, seed) - 0.5) * noise + bias;
      px(ctx, x, y, rampAt(ramp, v, x, y, dither));
    }
  }
}

export interface Clump {
  x: number;
  y: number;
  rx: number;
  ry: number;
  bias?: number;
}

/** A tree crown made of several lit clumps, back to front. */
export function crown(ctx: Ctx, clumps: Clump[], ramp: Ramp, seed: number, extra: Partial<BlobOpts> = {}): void {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of clumps) {
    x0 = Math.min(x0, c.x - c.rx);
    y0 = Math.min(y0, c.y - c.ry);
    x1 = Math.max(x1, c.x + c.rx);
    y1 = Math.max(y1, c.y + c.ry);
  }
  const global = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2, weight: 0.5 };
  clumps.forEach((c, i) => shadedBlob(ctx, c.x, c.y, c.rx, c.ry, ramp, { seed: seed + i * 7, global, bias: c.bias ?? 0, ...extra }));
}

/** Vertical cylinder (trunks, posts, towers) lit from the left. */
export function cylinder(ctx: Ctx, x: number, y: number, w: number, h: number, ramp: Ramp, seed = 3, noise = 0.18): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const nx = (i + 0.5) / w - 0.5;
      let v = 0.62 - nx * 1.1 - Math.abs(nx) * 0.3;
      v += (hash2(x + i, Math.floor((y + j) / 2), seed) - 0.5) * noise;
      px(ctx, x + i, y + j, rampAt(ramp, v, x + i, y + j, 0.4));
    }
  }
}

/** Trunk with root flare at the bottom. */
export function trunk(ctx: Ctx, cx: number, base: number, w: number, h: number, ramp: Ramp, seed = 5): void {
  const x = Math.round(cx - w / 2);
  cylinder(ctx, x, base - h, w, h, ramp, seed, 0.3);
  // bark lines
  for (let j = 0; j < h; j += 3) {
    if (hash2(cx, j, seed) < 0.5) px(ctx, x + 1 + Math.floor(hash2(j, cx, seed + 1) * (w - 2)), base - h + j, ramp[0]);
  }
  // roots
  rect(ctx, x - 1, base - 3, 2, 3, ramp[1]);
  rect(ctx, x + w - 1, base - 2, 2, 2, ramp[0]);
  px(ctx, x - 2, base - 1, ramp[1]);
  px(ctx, x + w + 1, base - 1, ramp[0]);
}

/** Horizontal siding boards. */
export function siding(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, seed = 1): void {
  const light = shade(base, 0.12);
  const dark = shade(base, -0.22);
  for (let j = 0; j < h; j++) {
    const row = Math.floor(j / 4);
    const c = j % 4 === 3 ? dark : j % 4 === 0 ? light : base;
    rect(ctx, x, y + j, w, 1, c);
    if (j % 4 === 1) {
      for (let i = 0; i < w; i++) {
        if (hash2(i + x, row, seed) < 0.04) px(ctx, x + i, y + j, dark);
      }
    }
  }
}

/** Vertical planks (barn, fences, doors). */
export function planksV(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, every = 4, seed = 2): void {
  const dark = shade(base, -0.25);
  const light = shade(base, 0.12);
  for (let i = 0; i < w; i++) {
    const col = i % every;
    const c = col === every - 1 ? dark : col === 0 ? light : base;
    rect(ctx, x + i, y, 1, h, c);
  }
  for (let k = 0; k < (w * h) / 30; k++) {
    px(ctx, x + Math.floor(hash2(k, x, seed) * w), y + Math.floor(hash2(x, k, seed) * h), dark);
  }
}

/** Brick or stone courses. */
export function bricks(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, mortar: string, bw = 6, bh = 3, seed = 4): void {
  rect(ctx, x, y, w, h, mortar);
  for (let row = 0; row * (bh + 1) < h; row++) {
    const off = row % 2 ? Math.floor(bw / 2) : 0;
    for (let col = -1; col * (bw + 1) < w; col++) {
      const bx = x + col * (bw + 1) + off;
      const by = y + row * (bh + 1);
      const tint = (hash2(col, row, seed) - 0.5) * 0.16;
      const c = tint > 0 ? shade(base, tint) : shade(base, tint);
      for (let j = 0; j < bh; j++) {
        for (let i = 0; i < bw; i++) {
          const xx = bx + i;
          const yy = by + j;
          if (xx < x || xx >= x + w || yy >= y + h) continue;
          px(ctx, xx, yy, j === 0 ? shade(c, 0.1) : j === bh - 1 ? shade(c, -0.1) : c);
        }
      }
    }
  }
}

/** Staggered roof shingles between two rows, with a lit top and darker eaves. */
export function shingles(
  ctx: Ctx,
  rowSpan: (row: number) => [number, number] | null,
  y0: number,
  y1: number,
  ramp: Ramp,
  seed = 6,
  tile = 4,
): void {
  for (let y = y0; y <= y1; y++) {
    const span = rowSpan(y);
    if (!span) continue;
    const [a, b] = span;
    const t = (y - y0) / Math.max(1, y1 - y0);
    const course = Math.floor((y - y0) / 3);
    const inCourse = (y - y0) % 3;
    for (let x = a; x <= b; x++) {
      const off = course % 2 ? tile / 2 : 0;
      const edge = (x + off) % tile === 0;
      let v = 0.78 - t * 0.5;
      if (inCourse === 2) v -= 0.22;
      if (inCourse === 0) v += 0.08;
      if (edge && inCourse !== 2) v -= 0.12;
      v += (hash2(Math.floor((x + off) / tile), course, seed) - 0.5) * 0.14;
      px(ctx, x, y, rampAt(ramp, v, x, y, 0.3));
    }
  }
}

export interface WindowOpts {
  frame?: string;
  glass?: string;
  shutters?: string;
  box?: boolean;
  curtains?: string;
  arch?: boolean;
}

/** A small lit window with mullions, reflections and optional shutters and flower box. */
export function windowPane(ctx: Ctx, x: number, y: number, w: number, h: number, o: WindowOpts = {}): void {
  const frame = o.frame ?? '#6b3f2a';
  const glass = o.glass ?? '#ffe7a6';
  if (o.shutters) {
    rect(ctx, x - 3, y, 3, h + 1, o.shutters);
    rect(ctx, x + w, y, 3, h + 1, o.shutters);
    rect(ctx, x - 3, y, 1, h + 1, shade(o.shutters, -0.25));
    rect(ctx, x + w + 2, y, 1, h + 1, shade(o.shutters, -0.25));
    for (let j = 2; j < h; j += 3) {
      rect(ctx, x - 2, y + j, 1, 1, shade(o.shutters, -0.2));
      rect(ctx, x + w + 1, y + j, 1, 1, shade(o.shutters, -0.2));
    }
  }
  rect(ctx, x - 1, y - 1, w + 2, h + 2, frame);
  for (let j = 0; j < h; j++) {
    const g = mix(glass, shade(glass, 0.5), Math.max(0, 1 - j / (h * 0.7)) * 0.4);
    rect(ctx, x, y + j, w, 1, g);
  }
  if (o.arch) {
    px(ctx, x, y, frame);
    px(ctx, x + w - 1, y, frame);
  }
  if (o.curtains) {
    rect(ctx, x, y, 2, h, o.curtains);
    rect(ctx, x + w - 2, y, 2, h, o.curtains);
    rect(ctx, x, y, w, 1, shade(o.curtains, -0.15));
  }
  const mx = x + Math.floor(w / 2);
  rect(ctx, mx, y, 1, h, frame);
  rect(ctx, x, y + Math.floor(h / 2), w, 1, frame);
  // reflections
  px(ctx, x + 1, y + 1, '#fffbea');
  px(ctx, x + 2, y + 1, '#fffbea');
  px(ctx, x + 1, y + 2, '#fffbea');
  px(ctx, mx + 2, y + Math.floor(h / 2) + 2, '#fffbea');
  // sill
  rect(ctx, x - 2, y + h + 1, w + 4, 1, shade(frame, 0.15));
  if (o.box) {
    rect(ctx, x - 1, y + h + 2, w + 2, 3, '#8a5634');
    rect(ctx, x - 1, y + h + 2, w + 2, 1, '#a8703f');
    const flowers = ['#e8506a', '#f7a1c4', '#ffd36b', '#ffffff'];
    for (let i = 0; i < w + 1; i += 2) {
      px(ctx, x + i, y + h + 1, flowers[Math.floor(hash2(i, x, y) * flowers.length)]);
      px(ctx, x + i - 1 + 1, y + h, '#4f8a3c');
    }
  }
}

export function door(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, knob = '#f2c75c', arch = true): void {
  const dark = shade(color, -0.3);
  rect(ctx, x - 1, y - 1, w + 2, h + 1, dark);
  planksV(ctx, x, y, w, h, color, 3, x);
  if (arch) {
    px(ctx, x, y, dark);
    px(ctx, x + w - 1, y, dark);
  }
  rect(ctx, x, y + Math.floor(h * 0.45), w, 1, dark);
  px(ctx, x + w - 3, y + Math.floor(h * 0.55), knob);
}

/** Striped shop awning that hangs over the front. */
export function awning(ctx: Ctx, x: number, y: number, w: number, h: number, a: string, b: string): void {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const stripe = Math.floor(i / 4) % 2 === 0 ? a : b;
      const v = j === 0 ? 0.15 : j === h - 1 ? -0.2 : 0;
      px(ctx, x + i, y + j, v ? shade(stripe, v) : stripe);
    }
  }
  // scalloped edge
  for (let i = 0; i < w; i++) {
    const stripe = Math.floor(i / 4) % 2 === 0 ? a : b;
    if (i % 4 === 1 || i % 4 === 2) px(ctx, x + i, y + h, shade(stripe, -0.2));
  }
}

/** Soft dark ellipse used as a baked contact shadow inside sprites. */
export function softShadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color = 'rgba(40,24,40,0.28)'): void {
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2 + 1, 1);
  }
}

export const RAMPS = {
  trunk: ['#3a2418', '#553522', '#74492c', '#94633c', '#b07e52'],
  trunkDark: ['#2a1c18', '#3e2a22', '#58402f', '#735540'],
  birchTrunk: ['#6d6660', '#a8a198', '#d8d2c6', '#f1ede4', '#ffffff'],
  oak: ['#1d3a2a', '#28513a', '#356b3f', '#4a8a45', '#68a850', '#93c867'],
  oakDark: ['#162e26', '#1f4232', '#2a5839', '#3a7041', '#518a4b', '#71a65c'],
  pine: ['#122a26', '#1a3c31', '#24513b', '#316944', '#43834f', '#5f9e5e'],
  birch: ['#2f5428', '#456f2f', '#628d38', '#83ab45', '#a8c95a', '#d0e57e'],
  cherry: ['#8f3b62', '#b4517a', '#d36d94', '#ea93b1', '#f6b9cf', '#ffe0ec'],
  maple: ['#6b2419', '#932f1f', '#bd4a26', '#de6f2f', '#f1983f', '#f8c264'],
  willow: ['#24432c', '#335c36', '#467743', '#5f9350', '#7fad60', '#a6c97a'],
  magic: ['#1a2448', '#243a69', '#2d5a86', '#3b8a9e', '#56b8b0', '#8fe0cb', '#d6fff0'],
  palm: ['#1f4a2a', '#2c6332', '#3f7f38', '#5a9c40', '#7fba52'],
  apple: ['#21422b', '#2f5c35', '#3f763c', '#559246', '#73ad55', '#9ccb6c'],
  rock: ['#3f3b47', '#57525f', '#736e78', '#928d95', '#b4b0b4', '#d8d5d4'],
  sandstone: ['#6e5b4b', '#8d7660', '#ab9378', '#c7b092', '#e0cfb0'],
  bush: ['#1d3b29', '#27523a', '#33693f', '#478547', '#61a253', '#86be66'],
  hedge: ['#183527', '#214a33', '#2c613b', '#3b7a44', '#529451', '#73b061'],
  crystalBlue: ['#1c2d66', '#2d4fa0', '#3f7fd0', '#6cb8f0', '#b4e6ff', '#ffffff'],
  crystalPink: ['#5a1f5e', '#8c3383', '#c050a8', '#e57fc8', '#f8b8e4', '#ffffff'],
  roofRed: ['#5e2420', '#7f3127', '#a3432f', '#c45b3e', '#dc7a55', '#eba07a'],
  roofBlue: ['#1f2f4f', '#2b4369', '#3a5b85', '#4d76a0', '#6893b8', '#8fb1cc'],
  roofTeal: ['#1c3d3e', '#265453', '#326d68', '#43887d', '#5fa394', '#86c0ad'],
  roofBrown: ['#33211d', '#4a2f26', '#653f30', '#82533c', '#9f6b4b', '#bb875f'],
  roofPlum: ['#3a1f38', '#52294d', '#6c3662', '#874679', '#a35e92', '#c07fad'],
  roofThatch: ['#5a4122', '#7a5a2e', '#9a7638', '#b89346', '#d2ae5c', '#e8ca7a'],
};
