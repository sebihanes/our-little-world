import { cylinder, planksV, px, RAMPS, rampAt, shadedBlob } from './paint';
import { disc, ellipse, hash2, rect, shade, type Ctx } from './pixel';

/** Outdoor props: fountains, lamps, benches, farm things, beach things. */

const WOOD = ['#4a2c22', '#6b4030', '#8a5634', '#a8703f', '#c18b5a'];
const STONE = ['#6e6660', '#8d857c', '#aaa298', '#c6bfb3', '#e0dacd'];

/** Animated flames: `frame` changes the flicker; drawn upward from `base`. */
export function flames(ctx: Ctx, cx: number, base: number, w: number, h: number, frame: number, seed = 1): void {
  const cols = ['#c2402a', '#ef6f35', '#ffa23f', '#ffd35a', '#fff3b8'];
  for (let i = 0; i < w; i++) {
    const nx = (i + 0.5) / w - 0.5;
    const env = 1 - Math.abs(nx) * 1.7;
    if (env <= 0) continue;
    const flick = hash2(i, frame, seed) * 0.45 + 0.6;
    const colH = Math.round(h * env * flick);
    for (let j = 0; j < colH; j++) {
      const t = j / Math.max(1, colH);
      const core = (1 - Math.abs(nx) * 2.2) * (1 - t);
      const idx = Math.max(0, Math.min(4, Math.floor(core * 4.2 + (1 - t) * 1.2)));
      px(ctx, Math.round(cx - w / 2 + i), base - j, cols[idx]);
    }
  }
  // sparks
  for (let k = 0; k < 2; k++) {
    const sx = Math.round(cx - w / 2 + hash2(k, frame, seed + 3) * w);
    const sy = base - h - 1 - Math.floor(hash2(frame, k, seed + 4) * 4);
    px(ctx, sx, sy, '#ffd35a');
  }
}

export function fountain(ctx: Ctx, frame: number): void {
  // basin
  ellipse(ctx, 28, 35, 27, 8, STONE[0]);
  for (let y = 27; y <= 43; y++) {
    for (let x = 1; x <= 55; x++) {
      const nx = (x + 0.5 - 28) / 27;
      const ny = (y + 0.5 - 35) / 8;
      if (nx * nx + ny * ny > 1) continue;
      const v = 0.6 - nx * 0.3 - ny * 0.2 + (hash2(x >> 1, y, 101) - 0.5) * 0.15;
      px(ctx, x, y, rampAt(STONE, v, x, y, 0.4));
    }
  }
  // water in the basin with moving ripples
  for (let y = 29; y <= 39; y++) {
    for (let x = 6; x <= 50; x++) {
      const nx = (x + 0.5 - 28) / 22.5;
      const ny = (y + 0.5 - 34) / 5.5;
      const d = Math.sqrt(nx * nx + ny * ny);
      if (d > 1) continue;
      const ring = Math.floor(d * 8 - frame * 0.9) % 3 === 0;
      px(ctx, x, y, ring && d > 0.25 ? '#8fd4ec' : d < 0.92 ? '#5fb3da' : '#4a95bf');
    }
  }
  // pedestal and upper bowl
  cylinder(ctx, 25, 14, 6, 20, STONE, 102, 0.1);
  ellipse(ctx, 28, 15, 10, 3, STONE[1]);
  ellipse(ctx, 28, 14, 9, 2, STONE[3]);
  ellipse(ctx, 28, 14, 7, 1, '#6cc0e4');
  cylinder(ctx, 27, 6, 3, 8, STONE, 103, 0.1);
  disc(ctx, 28, 5, 2, STONE[3]);
  // water arcs and drops
  for (let s = 0; s < 12; s++) {
    const t = s / 12;
    const y = Math.round(15 + t * t * 18);
    for (const dir of [-1, 1]) {
      const x = Math.round(28 + dir * (9 + t * 8));
      if ((s + frame) % 3 !== 0) px(ctx, x, y, '#bfeaf8');
      else px(ctx, x, y, '#ffffff');
    }
  }
  for (let k = 0; k < 4; k++) {
    const yy = 2 - ((frame * 2 + k * 3) % 6);
    if (yy >= 0) px(ctx, 28 + (k % 2 ? 1 : -1), yy, '#dff6ff');
  }
  px(ctx, 28, 3, '#dff6ff');
  // splash sparkles
  for (let k = 0; k < 5; k++) {
    const x = 8 + Math.floor(hash2(k, frame, 104) * 40);
    const y = 31 + Math.floor(hash2(frame, k, 105) * 6);
    px(ctx, x, y, '#ffffff');
  }
}

export function well(ctx: Ctx): void {
  for (let y = 17; y < 31; y++) {
    for (let x = 2; x < 24; x++) {
      const v = 0.62 - ((x - 13) / 11) * 0.35 + ((y - 17) % 4 === 0 ? -0.25 : 0) + ((x + (((y - 17) >> 2) % 2) * 3) % 6 === 0 ? -0.2 : 0);
      px(ctx, x, y, rampAt(STONE, v, x, y, 0.3));
    }
  }
  ellipse(ctx, 13, 18, 10, 3, STONE[3]);
  ellipse(ctx, 13, 18, 8, 2, '#2d5670');
  ellipse(ctx, 13, 18, 6, 1, '#3d6f8f');
  rect(ctx, 3, 5, 2, 14, WOOD[2]);
  rect(ctx, 21, 5, 2, 14, WOOD[1]);
  rect(ctx, 5, 8, 16, 1, WOOD[0]);
  rect(ctx, 12, 9, 1, 5, '#d9c7a0');
  rect(ctx, 10, 13, 5, 4, WOOD[2]);
  rect(ctx, 10, 13, 5, 1, WOOD[3]);
  for (let r = 0; r < 7; r++) {
    const left = Math.max(0, 5 - r);
    for (let x = left; x < 26 - left; x++) px(ctx, x, r, rampAt(RAMPS.roofRed, 0.8 - r / 9 - (r % 3 === 2 ? 0.2 : 0), x, r, 0.3));
  }
}

export function marketStall(ctx: Ctx, _frame = 0, flip = false): void {
  const a = flip ? '#7fbf8a' : '#f6a6bd';
  // posts
  rect(ctx, 3, 12, 2, 27, WOOD[1]);
  rect(ctx, 39, 12, 2, 27, WOOD[0]);
  // counter
  planksV(ctx, 2, 26, 40, 13, '#a8703f', 5, 106);
  rect(ctx, 1, 24, 42, 3, WOOD[3]);
  rect(ctx, 1, 24, 42, 1, WOOD[4]);
  // goods: fruit crates
  const goods = flip ? ['#e0344f', '#ffd36b', '#7b3fa0'] : ['#f08a3c', '#d8413e', '#9ccb6c'];
  for (let i = 0; i < 3; i++) {
    const gx = 5 + i * 12;
    rect(ctx, gx, 19, 10, 5, '#8a5634');
    for (let k = 0; k < 8; k++) {
      const c = goods[i];
      px(ctx, gx + 1 + (k % 4) * 2, 18 + Math.floor(k / 4), c);
      px(ctx, gx + 1 + (k % 4) * 2, 17 + Math.floor(k / 4), shade(c, 0.35));
    }
  }
  // striped canopy
  for (let y = 2; y < 12; y++) {
    const inset = Math.max(0, 6 - y);
    for (let x = inset; x < 44 - inset; x++) {
      const stripe = Math.floor(x / 5) % 2 === 0 ? a : '#fff6ee';
      px(ctx, x, y, shade(stripe, y < 4 ? 0.1 : y > 9 ? -0.15 : 0));
    }
  }
  for (let x = 0; x < 44; x++) if (x % 5 === 1 || x % 5 === 2) px(ctx, x, 12, shade(a, -0.2));
  rect(ctx, 16, 0, 12, 2, a);
}

export function noticeBoard(ctx: Ctx): void {
  rect(ctx, 3, 8, 2, 22, WOOD[1]);
  rect(ctx, 21, 8, 2, 22, WOOD[0]);
  rect(ctx, 1, 4, 24, 16, WOOD[0]);
  planksV(ctx, 2, 5, 22, 14, '#a8703f', 4, 107);
  rect(ctx, 0, 2, 26, 3, '#7d3f2f');
  rect(ctx, 0, 2, 26, 1, '#a3553f');
  for (const [x, y, w, h, c] of [
    [4, 7, 7, 8, '#fff6e2'],
    [13, 8, 8, 6, '#f7c6d6'],
    [9, 13, 6, 5, '#e8f6dc'],
  ] as const) {
    rect(ctx, x, y, w, h, c);
    px(ctx, x + Math.floor(w / 2), y, '#e0344f');
    for (let j = 2; j < h - 1; j += 2) rect(ctx, x + 1, y + j, w - 2, 1, '#b8a79a');
  }
}

export function signpost(ctx: Ctx): void {
  rect(ctx, 7, 4, 2, 20, WOOD[1]);
  rect(ctx, 8, 4, 1, 20, WOOD[0]);
  for (const [y, dir] of [
    [5, 1],
    [11, -1],
  ] as const) {
    const x0 = dir > 0 ? 3 : 1;
    rect(ctx, x0, y, 12, 4, WOOD[3]);
    rect(ctx, x0, y, 12, 1, WOOD[4]);
    px(ctx, dir > 0 ? x0 + 12 : x0 - 1, y + 1, WOOD[3]);
    px(ctx, dir > 0 ? x0 + 12 : x0 - 1, y + 2, WOOD[3]);
    rect(ctx, x0 + 2, y + 2, 7, 1, WOOD[1]);
  }
}

export function lamp(ctx: Ctx): void {
  const iron = ['#241c24', '#352a34', '#4a3b46', '#5f4f5a'];
  cylinder(ctx, 5, 10, 2, 19, iron, 108, 0);
  rect(ctx, 3, 28, 6, 4, iron[1]);
  rect(ctx, 3, 28, 6, 1, iron[3]);
  rect(ctx, 2, 4, 8, 8, iron[1]);
  rect(ctx, 3, 5, 6, 6, '#ffd98a');
  rect(ctx, 4, 5, 3, 4, '#fff4cf');
  rect(ctx, 5, 5, 1, 6, iron[2]);
  rect(ctx, 1, 2, 10, 2, iron[0]);
  rect(ctx, 3, 1, 6, 1, iron[0]);
  rect(ctx, 5, 0, 2, 1, iron[2]);
  rect(ctx, 2, 12, 8, 1, iron[0]);
}

export function lantern(ctx: Ctx): void {
  rect(ctx, 4, 8, 2, 14, '#3b2f38');
  rect(ctx, 2, 20, 6, 2, '#3b2f38');
  rect(ctx, 4, 0, 2, 2, '#3b2f38');
  rect(ctx, 1, 2, 8, 7, '#3b2f38');
  rect(ctx, 2, 3, 6, 5, '#ffc2d4');
  rect(ctx, 3, 3, 3, 3, '#fff0f5');
  rect(ctx, 0, 2, 10, 1, '#4a3b46');
}

export function bench(ctx: Ctx): void {
  rect(ctx, 3, 2, 2, 11, WOOD[1]);
  rect(ctx, 23, 2, 2, 11, WOOD[0]);
  for (const y of [1, 4]) {
    rect(ctx, 1, y, 26, 2, WOOD[3]);
    rect(ctx, 1, y, 26, 1, WOOD[4]);
  }
  rect(ctx, 2, 12, 2, 6, WOOD[0]);
  rect(ctx, 24, 12, 2, 6, WOOD[0]);
  rect(ctx, 0, 9, 28, 4, WOOD[3]);
  rect(ctx, 0, 9, 28, 1, WOOD[4]);
  rect(ctx, 0, 11, 28, 1, WOOD[2]);
  rect(ctx, 0, 13, 28, 1, WOOD[1]);
  rect(ctx, 1, 8, 2, 2, '#3b2f38');
  rect(ctx, 25, 8, 2, 2, '#3b2f38');
}

export function picnicBlanket(ctx: Ctx): void {
  for (let y = 2; y < 28; y++) {
    for (let x = 2; x < 42; x++) {
      const checker = (Math.floor(x / 5) + Math.floor(y / 4)) % 2 === 0;
      const stripe = Math.floor(x / 5) % 2 === 0 || Math.floor(y / 4) % 2 === 0;
      let c = checker ? '#e8506a' : stripe ? '#f4a3b4' : '#fff4f0';
      if (y === 2 || x === 2) c = shade(c, 0.1);
      if (y === 27 || x === 41) c = shade(c, -0.15);
      px(ctx, x, y, c);
    }
  }
  for (let x = 3; x < 42; x += 2) {
    px(ctx, x, 1, '#fff4f0');
    px(ctx, x, 28, '#f4a3b4');
  }
  // plates and a heart cookie
  for (const [x, y] of [
    [12, 9],
    [30, 18],
  ]) {
    ellipse(ctx, x, y, 4, 2, '#ffffff');
    ellipse(ctx, x, y, 2, 1, '#f1e6d6');
  }
  rect(ctx, 11, 8, 3, 2, '#c98a45');
  rect(ctx, 29, 17, 1, 1, '#e0344f');
  rect(ctx, 31, 17, 1, 1, '#e0344f');
  rect(ctx, 29, 18, 3, 1, '#e0344f');
  px(ctx, 30, 19, '#e0344f');
}

export function basket(ctx: Ctx): void {
  const w = ['#7a5230', '#9b6e40', '#b98d58', '#d2ab72'];
  for (let y = 4; y < 12; y++) {
    for (let x = 1; x < 13; x++) {
      const v = 0.55 - ((x - 7) / 6) * 0.3 + ((x + y) % 3 === 0 ? -0.2 : 0.05);
      px(ctx, x, y, rampAt(w, v, x, y, 0.2));
    }
  }
  rect(ctx, 1, 4, 12, 1, w[3]);
  for (let x = 3; x < 11; x++) px(ctx, x, 3 - Math.round(Math.sin(((x - 3) / 7) * Math.PI) * 3), w[1]);
  rect(ctx, 3, 3, 3, 2, '#f7a1c4');
  px(ctx, 9, 3, '#e0344f');
  px(ctx, 10, 3, '#9ccb6c');
}

export function roseArch(ctx: Ctx): void {
  const white = ['#9d948c', '#c9c2b6', '#ece7df', '#ffffff'];
  // posts
  cylinder(ctx, 3, 14, 3, 34, white, 109, 0);
  cylinder(ctx, 38, 14, 3, 34, white, 110, 0);
  // arch
  for (let a = 0; a <= 40; a++) {
    const t = a / 40;
    const ang = Math.PI * (1 - t);
    const x = Math.round(22 + Math.cos(ang) * 17.5);
    const y = Math.round(16 - Math.sin(ang) * 12);
    rect(ctx, x - 1, y, 3, 3, white[2]);
    px(ctx, x - 1, y, white[3]);
    px(ctx, x + 1, y + 2, white[1]);
  }
  // climbing roses and leaves
  for (let i = 0; i < 70; i++) {
    const t = hash2(i, 0, 111);
    let x: number;
    let y: number;
    if (i < 40) {
      const ang = Math.PI * (1 - t);
      x = Math.round(22 + Math.cos(ang) * 17.5 + (hash2(i, 1, 111) - 0.5) * 6);
      y = Math.round(16 - Math.sin(ang) * 12 + (hash2(i, 2, 111) - 0.5) * 5);
    } else {
      x = (i % 2 ? 4 : 39) + Math.round((hash2(i, 3, 111) - 0.5) * 6);
      y = 16 + Math.floor(t * 30);
    }
    const roseC = i % 5 === 0 ? '#e0344f' : i % 7 === 0 ? '#f7a1c4' : null;
    if (roseC) {
      rect(ctx, x, y, 2, 2, roseC);
      px(ctx, x, y, shade(roseC, 0.45));
    } else {
      px(ctx, x, y, i % 2 ? '#3f7a44' : '#5e9a4c');
    }
  }
}

export function fenceH(ctx: Ctx): void {
  for (const y of [5, 9]) {
    rect(ctx, 0, y - 1, 16, 1, '#6b4030');
    rect(ctx, 0, y, 16, 2, '#c4925e');
    rect(ctx, 0, y, 16, 1, '#d8a876');
    rect(ctx, 0, y + 2, 16, 1, '#8e6038');
  }
  rect(ctx, 5, 1, 6, 13, '#5a3826');
  rect(ctx, 6, 1, 4, 12, '#a87a4c');
  rect(ctx, 6, 1, 4, 2, '#d0a06c');
  rect(ctx, 9, 3, 1, 10, '#8e6038');
}

export function fenceV(ctx: Ctx): void {
  rect(ctx, 1, 0, 6, 18, '#6b4030');
  rect(ctx, 2, 0, 1, 18, '#d8a876');
  rect(ctx, 5, 0, 1, 18, '#c4925e');
  rect(ctx, 1, 6, 6, 13, '#5a3826');
  rect(ctx, 2, 7, 4, 11, '#a87a4c');
  rect(ctx, 2, 7, 4, 2, '#d0a06c');
}

export function mailbox(ctx: Ctx): void {
  rect(ctx, 5, 9, 2, 11, WOOD[2]);
  rect(ctx, 6, 9, 1, 11, WOOD[1]);
  rect(ctx, 2, 1, 8, 1, '#e3726b');
  rect(ctx, 1, 2, 10, 8, '#d9605a');
  rect(ctx, 1, 2, 10, 2, '#e88a82');
  rect(ctx, 1, 8, 10, 2, '#b84a46');
  for (const [x, y] of [
    [3, 4],
    [4, 4],
    [6, 4],
    [7, 4],
    [3, 5],
    [4, 5],
    [5, 5],
    [6, 5],
    [7, 5],
    [4, 6],
    [5, 6],
    [6, 6],
    [5, 7],
  ]) {
    px(ctx, x, y, '#ffd1dc');
  }
  rect(ctx, 10, 2, 2, 4, '#f6d55c');
}

export function scarecrow(ctx: Ctx): void {
  rect(ctx, 10, 12, 2, 22, WOOD[1]);
  rect(ctx, 1, 14, 20, 2, WOOD[2]);
  // shirt
  for (let y = 13; y < 25; y++) {
    for (let x = 5; x < 17; x++) {
      const plaid = (x % 4 === 0 || y % 4 === 0) ? '#8a3f3a' : '#c4574d';
      px(ctx, x, y, y === 13 ? shade(plaid, 0.15) : plaid);
    }
  }
  rect(ctx, 1, 14, 5, 3, '#c4574d');
  rect(ctx, 16, 14, 5, 3, '#c4574d');
  for (const x of [0, 21]) {
    px(ctx, x, 15, '#e8c56a');
    px(ctx, x, 16, '#d2ab52');
  }
  // head
  disc(ctx, 11, 8, 5, '#e8d2a0');
  px(ctx, 9, 8, '#3b2733');
  px(ctx, 13, 8, '#3b2733');
  rect(ctx, 10, 10, 3, 1, '#a06a40');
  // hat
  rect(ctx, 4, 3, 15, 2, '#7a5a2e');
  rect(ctx, 7, 0, 9, 4, '#9a7638');
  rect(ctx, 7, 2, 9, 1, '#e0344f');
  // straw
  for (const x of [6, 8, 14, 16]) px(ctx, x, 25, '#e8c56a');
}

export function hayBale(ctx: Ctx): void {
  const hay = ['#8a6a2e', '#b08e40', '#d0ae58', '#e8ca7a', '#f6e2a2'];
  for (let y = 3; y < 15; y++) {
    for (let x = 1; x < 19; x++) {
      const v = 0.75 - (y - 3) / 18 - ((x - 10) / 9) * 0.15 + (hash2(x, y, 112) - 0.5) * 0.35;
      px(ctx, x, y, rampAt(hay, v, x, y, 0.3));
    }
  }
  rect(ctx, 1, 3, 18, 1, hay[4]);
  rect(ctx, 6, 3, 1, 12, '#8a5634');
  rect(ctx, 13, 3, 1, 12, '#8a5634');
  for (let x = 1; x < 19; x += 3) px(ctx, x, 2, hay[3]);
}

export function trough(ctx: Ctx): void {
  planksV(ctx, 1, 4, 24, 9, '#8a5634', 6, 113);
  rect(ctx, 1, 3, 24, 2, WOOD[3]);
  rect(ctx, 3, 4, 20, 2, '#5fb3da');
  rect(ctx, 4, 4, 6, 1, '#bfeaf8');
  rect(ctx, 2, 12, 2, 2, WOOD[0]);
  rect(ctx, 22, 12, 2, 2, WOOD[0]);
}

export function crate(ctx: Ctx): void {
  planksV(ctx, 1, 2, 12, 12, '#b07b4b', 4, 114);
  rect(ctx, 1, 2, 12, 2, WOOD[4]);
  rect(ctx, 1, 2, 1, 12, WOOD[1]);
  rect(ctx, 12, 2, 1, 12, WOOD[0]);
  rect(ctx, 1, 13, 12, 1, WOOD[0]);
  for (let i = 0; i < 10; i++) px(ctx, 2 + i, 4 + i, WOOD[1]);
}

export function barrel(ctx: Ctx): void {
  cylinder(ctx, 1, 3, 10, 12, ['#5a3826', '#7a4e33', '#9a6a45', '#b8865a'], 115, 0.1);
  rect(ctx, 1, 5, 10, 1, '#4a3b46');
  rect(ctx, 1, 11, 10, 1, '#4a3b46');
  ellipse(ctx, 6, 3, 5, 1, '#c49a68');
  px(ctx, 4, 3, '#a87d50');
}

export function cabbage(ctx: Ctx): void {
  shadedBlob(ctx, 6, 6, 5, 3.5, ['#2f6a3c', '#438a4a', '#62a85c', '#8cc87a', '#c2e6a8'], { seed: 116, noise: 0.3, jag: 0.2 });
  px(ctx, 6, 5, '#d8f2c4');
  px(ctx, 5, 4, '#a8d690');
}

export function pumpkin(ctx: Ctx, _frame = 0, flip = false): void {
  const o = ['#8a3e14', '#b8561c', '#e07a2a', '#f39a42', '#ffbe6a'];
  shadedBlob(ctx, 7, 8, 6, 3.5, o, { seed: flip ? 117 : 118, noise: 0.1, jag: 0 });
  for (const x of [4, 7, 10]) for (let y = 5; y < 11; y++) if ((x - 7) ** 2 / 40 + (y - 8) ** 2 / 12 < 1) px(ctx, x, y, o[1]);
  rect(ctx, 6, 3, 2, 2, '#4f6a2a');
  px(ctx, 8, 3, '#6a8a3a');
  px(ctx, 9, 4, '#5e9a4c');
}

export function wheat(ctx: Ctx): void {
  const g = ['#a07a32', '#c49c45', '#ddb95c', '#f0d47c'];
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 3;
    const h = 12 + (i % 2) * 3;
    for (let j = 0; j < h; j++) px(ctx, x + (j > h - 5 && i % 2 ? 1 : 0), 17 - j, j < h - 5 ? '#9aa850' : g[(j + i) % 4]);
    px(ctx, x - 1, 17 - h + 2, g[3]);
    px(ctx, x + 1, 17 - h + 3, g[2]);
  }
}

export function carrot(ctx: Ctx): void {
  for (const [x, a] of [
    [3, -1],
    [5, 0],
    [7, 1],
  ]) {
    for (let j = 0; j < 5; j++) px(ctx, x + Math.round(a * j * 0.4), 6 - j, j % 2 ? '#5e9a4c' : '#83b864');
  }
  rect(ctx, 3, 7, 5, 2, '#e07a2a');
  rect(ctx, 3, 7, 5, 1, '#f39a42');
  rect(ctx, 1, 8, 8, 2, '#6b4a30');
}

export function beachUmbrella(ctx: Ctx): void {
  rect(ctx, 17, 10, 2, 34, '#efe6d8');
  rect(ctx, 18, 10, 1, 34, '#c9c2b6');
  for (let y = 0; y < 14; y++) {
    const half = Math.round(3 + y * 1.25);
    for (let x = 18 - half; x < 18 + half; x++) {
      const seg = Math.floor(((x - 18) / Math.max(1, half)) * 3 + 3);
      const c = seg % 2 ? '#e8506a' : '#fff6ee';
      px(ctx, x, y + 1, shade(c, y > 11 ? -0.15 : y < 3 ? 0.1 : 0));
    }
  }
  for (let x = 1; x < 35; x++) if (x % 4 < 2) px(ctx, x, 15, '#c23a52');
  rect(ctx, 17, 0, 2, 2, '#e0344f');
}

export function beachTowel(ctx: Ctx): void {
  for (let y = 1; y < 29; y++) {
    for (let x = 1; x < 19; x++) {
      const stripe = Math.floor(y / 4) % 3;
      const c = stripe === 0 ? '#5fb3da' : stripe === 1 ? '#fff6ee' : '#f6d55c';
      px(ctx, x, y, x === 1 || y === 1 ? shade(c, 0.1) : x === 18 || y === 28 ? shade(c, -0.15) : c);
    }
  }
}

export function campfire(ctx: Ctx, frame: number): void {
  // stone ring
  for (let a = 0; a < 10; a++) {
    const ang = (a / 10) * Math.PI * 2;
    const x = Math.round(11 + Math.cos(ang) * 9);
    const y = Math.round(17 + Math.sin(ang) * 3.5);
    rect(ctx, x - 1, y - 1, 3, 2, STONE[a % 2 ? 2 : 3]);
    px(ctx, x - 1, y, STONE[1]);
  }
  // crossed logs and embers
  for (let i = 0; i < 12; i++) {
    px(ctx, 5 + i, 19 - Math.floor(i / 3), WOOD[i % 3 ? 1 : 2]);
    px(ctx, 16 - i, 19 - Math.floor(i / 3), WOOD[i % 3 ? 2 : 1]);
  }
  rect(ctx, 8, 17, 7, 2, '#c2402a');
  px(ctx, 10, 17, '#ffd35a');
  flames(ctx, 11, 16, 9, 13, frame, 119);
}

export function logSeat(ctx: Ctx): void {
  for (let y = 2; y < 10; y++) {
    for (let x = 3; x < 24; x++) {
      const v = 0.65 - ((y - 6) / 4) * 0.45 + (hash2(x, y, 120) - 0.5) * 0.15;
      px(ctx, x, y, rampAt(RAMPS.trunk, v, x, y, 0.3));
    }
  }
  ellipse(ctx, 3, 6, 2, 4, '#c49a68');
  ellipse(ctx, 3, 6, 1, 2, '#a87d50');
  ellipse(ctx, 23, 6, 2, 4, '#a87d50');
}

export function rowboat(ctx: Ctx): void {
  for (let y = 3; y < 17; y++) {
    for (let x = 2; x < 42; x++) {
      const nx = (x + 0.5 - 22) / 20;
      const ny = (y + 0.5 - 10) / 7;
      if (nx * nx + ny * ny * (1 + Math.max(0, nx) * 0.6) > 1) continue;
      const inner = nx * nx * 1.15 + ny * ny * 1.6 < 0.72;
      let c = inner ? (x % 5 === 0 ? '#7a4e33' : '#9a6a45') : y < 10 ? '#d8605a' : '#b84a46';
      if (!inner && (y === 4 || y === 3)) c = '#f1e6d6';
      px(ctx, x, y, c);
    }
  }
  rect(ctx, 14, 6, 2, 9, '#6b4030');
  rect(ctx, 26, 6, 2, 9, '#6b4030');
  // oars
  for (let i = 0; i < 10; i++) {
    px(ctx, 10 + i, 2 - Math.floor(i / 4), '#c49a68');
    px(ctx, 30 + i, 17 + Math.floor(i / 4), '#c49a68');
  }
  // water line
  for (let x = 4; x < 41; x += 3) px(ctx, x, 17, '#bfeaf8');
}

export function driftwood(ctx: Ctx): void {
  const w = ['#7d6a58', '#9c8670', '#b9a48c', '#d4c2a8'];
  for (let x = 1; x < 23; x++) {
    const y = 3 + Math.round(Math.sin(x / 4) * 1.2);
    for (let j = 0; j < 3; j++) px(ctx, x, y + j, rampAt(w, 0.8 - j * 0.3 + (hash2(x, j, 121) - 0.5) * 0.2, x, y, 0.2));
  }
  px(ctx, 6, 1, w[1]);
  px(ctx, 7, 2, w[2]);
  px(ctx, 17, 7, w[1]);
}

export function heartStone(ctx: Ctx): void {
  ellipse(ctx, 10, 9, 9, 6, '#8d857c');
  ellipse(ctx, 10, 8, 8, 5, '#c6bfb3');
  ellipse(ctx, 10, 7, 7, 4, '#e0dacd');
  for (const [x, y] of [
    [7, 5],
    [8, 5],
    [12, 5],
    [13, 5],
    [6, 6],
    [7, 6],
    [8, 6],
    [9, 6],
    [11, 6],
    [12, 6],
    [13, 6],
    [14, 6],
    [7, 7],
    [8, 7],
    [9, 7],
    [10, 7],
    [11, 7],
    [12, 7],
    [13, 7],
    [8, 8],
    [9, 8],
    [10, 8],
    [11, 8],
    [12, 8],
    [9, 9],
    [10, 9],
    [11, 9],
    [10, 10],
  ]) {
    px(ctx, x, y, '#d9607e');
  }
  px(ctx, 7, 5, '#f7a8bd');
  px(ctx, 6, 6, '#f7a8bd');
}

export function bridgePlank(ctx: Ctx): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 32; x++) {
      const board = Math.floor(y / 4);
      let c = ['#b98a5a', '#a87a4c', '#c8985f', '#b07e50'][board];
      if (y % 4 === 3) c = '#6b4429';
      if (x < 2 || x > 29) c = '#5a3826';
      if ((x === 2 || x === 29) && y % 8 < 2) c = '#8a5634';
      px(ctx, x, y, hash2(x, y, 122) < 0.04 ? shade(c, -0.15) : c);
    }
  }
  // glowing heart rope lights along the rails
  px(ctx, 0, 4, '#ffd0de');
  px(ctx, 31, 12, '#ffd0de');
}
