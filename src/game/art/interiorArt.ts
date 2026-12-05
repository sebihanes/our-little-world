import { flames } from './propArt';
import { bricks, cylinder, planksV, px, rampAt, shadedBlob } from './paint';
import { disc, ellipse, hash2, rect, shade, type Ctx } from './pixel';

/** Furniture for the cottage and treasures of the cave. */

const WOOD = ['#3e2419', '#5a3826', '#7a4e33', '#9a6a45', '#b8865a', '#d1a576'];

function woodBox(ctx: Ctx, x: number, y: number, w: number, h: number, top = 3): void {
  planksV(ctx, x, y + top, w, h - top, WOOD[2], 5, x + y);
  rect(ctx, x, y, w, top, WOOD[4]);
  rect(ctx, x, y, w, 1, WOOD[5]);
  rect(ctx, x, y + h - 1, w, 1, WOOD[0]);
}

export function bed(ctx: Ctx): void {
  // headboard
  woodBox(ctx, 1, 0, 34, 12, 2);
  for (const x of [6, 13, 20, 27]) rect(ctx, x, 4, 2, 7, WOOD[1]);
  // mattress and blanket with a heart quilt
  rect(ctx, 2, 11, 32, 31, '#f6efe6');
  for (const x of [5, 19]) {
    rect(ctx, x, 12, 12, 7, '#ffffff');
    rect(ctx, x, 18, 12, 1, '#e5dcd2');
    rect(ctx, x, 12, 12, 1, '#fffdf9');
  }
  for (let y = 20; y < 41; y++) {
    for (let x = 2; x < 34; x++) {
      const quilt = (Math.floor((x - 2) / 4) + Math.floor((y - 20) / 4)) % 2 === 0;
      let c = quilt ? '#f19bb0' : '#f7c3cf';
      if (y === 20) c = '#ffd8e1';
      if (y > 38) c = shade(c, -0.15);
      px(ctx, x, y, c);
    }
  }
  for (const [x, y] of [
    [15, 27],
    [16, 27],
    [19, 27],
    [20, 27],
    [14, 28],
    [15, 28],
    [16, 28],
    [17, 28],
    [18, 28],
    [19, 28],
    [20, 28],
    [21, 28],
    [15, 29],
    [16, 29],
    [17, 29],
    [18, 29],
    [19, 29],
    [20, 29],
    [16, 30],
    [17, 30],
    [18, 30],
    [19, 30],
    [17, 31],
    [18, 31],
  ]) {
    px(ctx, x, y, '#e0344f');
  }
  rect(ctx, 1, 41, 34, 3, WOOD[1]);
  rect(ctx, 1, 41, 34, 1, WOOD[3]);
}

export function nightstand(ctx: Ctx): void {
  woodBox(ctx, 1, 6, 12, 12);
  rect(ctx, 3, 11, 8, 1, WOOD[0]);
  px(ctx, 7, 13, '#f2c75c');
  // little lamp
  rect(ctx, 6, 3, 2, 4, '#c9c2b6');
  rect(ctx, 4, 0, 6, 4, '#ffe7a6');
  rect(ctx, 4, 0, 6, 1, '#fff6d8');
}

export function fireplace(ctx: Ctx, frame: number): void {
  bricks(ctx, 0, 6, 44, 42, '#b9a48e', '#8e7c6a', 7, 4, 131);
  rect(ctx, 0, 6, 44, 2, '#d6c6b0');
  // mantel with candles and a heart frame
  rect(ctx, 0, 14, 44, 4, WOOD[2]);
  rect(ctx, 0, 14, 44, 1, WOOD[4]);
  for (const x of [5, 38]) {
    rect(ctx, x, 9, 2, 5, '#fff6e2');
    px(ctx, x, 8, '#ffd35a');
  }
  rect(ctx, 17, 6, 10, 8, WOOD[1]);
  rect(ctx, 18, 7, 8, 6, '#f7c6d6');
  px(ctx, 20, 9, '#e0344f');
  px(ctx, 23, 9, '#e0344f');
  rect(ctx, 20, 10, 4, 1, '#e0344f');
  rect(ctx, 21, 11, 2, 1, '#e0344f');
  // firebox
  rect(ctx, 8, 24, 28, 22, '#2a1c1c');
  for (let y = 24; y < 30; y++) rect(ctx, 8, y, 28, 1, shade('#2a1c1c', -0.2 + (y - 24) * 0.03));
  rect(ctx, 6, 22, 32, 3, '#8e7c6a');
  for (let i = 0; i < 16; i++) {
    px(ctx, 12 + i, 44 - Math.floor(i / 5), WOOD[1]);
    px(ctx, 31 - i, 44 - Math.floor(i / 5), WOOD[2]);
  }
  flames(ctx, 22, 43, 18, 16, frame, 132);
  rect(ctx, 4, 46, 36, 2, '#8e7c6a');
}

export function bookshelf(ctx: Ctx): void {
  woodBox(ctx, 0, 0, 32, 42, 2);
  const colors = ['#c4574d', '#5f87b8', '#7fae8a', '#e8c56a', '#a283dc', '#f19bb0', '#6b4a30'];
  for (const shelfY of [4, 15, 26]) {
    rect(ctx, 2, shelfY, 28, 10, WOOD[0]);
    let x = 3;
    let k = shelfY;
    while (x < 29) {
      const w = 2 + Math.floor(hash2(k, shelfY, 133) * 2);
      const h = 7 + Math.floor(hash2(shelfY, k, 134) * 3);
      const c = colors[Math.floor(hash2(k, 1, 135) * colors.length)];
      rect(ctx, x, shelfY + 10 - h, w, h, c);
      px(ctx, x, shelfY + 10 - h, shade(c, 0.3));
      x += w + (hash2(k, 2, 136) < 0.2 ? 2 : 0);
      k++;
    }
    rect(ctx, 1, shelfY + 10, 30, 1, WOOD[4]);
  }
  rect(ctx, 3, 37, 26, 3, WOOD[1]);
}

export function sofa(ctx: Ctx): void {
  const fab = ['#5a6f8f', '#6f86a8', '#8aa0c0', '#a9bcd6'];
  for (let y = 2; y < 24; y++) {
    for (let x = 1; x < 43; x++) {
      let v = 0.55;
      if (y < 10) v = 0.75 - y / 30;
      else if (y < 14) v = 0.85;
      else v = 0.45 - (y - 14) / 30;
      if (x < 6 || x > 37) v = 0.6 - (y - 2) / 40;
      px(ctx, x, y, rampAt(fab, v + (hash2(x, y, 137) - 0.5) * 0.08, x, y, 0.3));
    }
  }
  rect(ctx, 21, 4, 1, 9, fab[0]);
  // cushions
  rect(ctx, 9, 6, 8, 6, '#f7c6d6');
  rect(ctx, 27, 6, 8, 6, '#f6e2a2');
  rect(ctx, 9, 6, 8, 1, '#ffe0ea');
  rect(ctx, 2, 24, 3, 2, WOOD[0]);
  rect(ctx, 39, 24, 3, 2, WOOD[0]);
}

export function rugHeart(ctx: Ctx): void {
  for (let y = 0; y < 36; y++) {
    for (let x = 0; x < 56; x++) {
      const nx = (x + 0.5 - 28) / 27;
      const ny = (y + 0.5 - 18) / 17;
      const d = nx * nx + ny * ny;
      if (d > 1) continue;
      let c = d > 0.82 ? '#b84a5e' : d > 0.7 ? '#f6e2c8' : '#d9677c';
      const u = nx * 2.2;
      const v = -ny * 2.2 + 0.25;
      const k = u * u + v * v - 1;
      if (k * k * k - u * u * v * v * v <= 0) c = '#f7c6d6';
      if ((x + y) % 7 === 0 && d < 0.7 && c === '#d9677c') c = '#c95a6f';
      px(ctx, x, y, c);
    }
  }
}

export function table(ctx: Ctx): void {
  rect(ctx, 3, 12, 3, 14, WOOD[1]);
  rect(ctx, 28, 12, 3, 14, WOOD[0]);
  rect(ctx, 0, 4, 34, 10, WOOD[3]);
  rect(ctx, 0, 4, 34, 2, WOOD[5]);
  rect(ctx, 0, 13, 34, 2, WOOD[1]);
  // tablecloth runner, vase with flowers and two cups
  rect(ctx, 11, 4, 12, 11, '#fff6ee');
  rect(ctx, 11, 14, 12, 1, '#e8dccd');
  rect(ctx, 15, 1, 4, 5, '#9fd8ee');
  for (const [x, y, c] of [
    [14, -1, '#e0344f'],
    [17, -2, '#f7a1c4'],
    [19, 0, '#ffd36b'],
    [16, 0, '#e0344f'],
  ] as const) {
    if (y >= 0) rect(ctx, x, y, 2, 2, c);
  }
  px(ctx, 16, 0, '#e0344f');
  px(ctx, 18, 0, '#f7a1c4');
  rect(ctx, 4, 6, 3, 3, '#ffffff');
  rect(ctx, 27, 6, 3, 3, '#ffffff');
}

export function chair(ctx: Ctx): void {
  rect(ctx, 1, 0, 10, 9, WOOD[2]);
  rect(ctx, 1, 0, 10, 2, WOOD[4]);
  rect(ctx, 3, 3, 6, 4, '#f7c6d6');
  rect(ctx, 0, 9, 12, 3, WOOD[3]);
  rect(ctx, 0, 9, 12, 1, WOOD[5]);
  rect(ctx, 1, 12, 2, 6, WOOD[1]);
  rect(ctx, 9, 12, 2, 6, WOOD[0]);
}

export function kitchen(ctx: Ctx): void {
  // upper cabinets
  woodBox(ctx, 0, 0, 52, 10, 2);
  for (const x of [12, 25, 38]) rect(ctx, x, 2, 1, 8, WOOD[0]);
  // counter
  woodBox(ctx, 0, 16, 52, 20, 4);
  rect(ctx, 0, 16, 52, 3, '#e8e0d4');
  rect(ctx, 0, 16, 52, 1, '#ffffff');
  for (const x of [12, 25, 38]) rect(ctx, x, 20, 1, 15, WOOD[0]);
  // stove
  rect(ctx, 28, 12, 14, 7, '#4a3b46');
  rect(ctx, 30, 13, 4, 2, '#6b5a66');
  rect(ctx, 36, 13, 4, 2, '#6b5a66');
  // pot and kettle
  rect(ctx, 30, 9, 5, 4, '#c4574d');
  rect(ctx, 30, 9, 5, 1, '#e3726b');
  rect(ctx, 37, 10, 4, 3, '#7fae8a');
  // tiled backsplash
  for (let x = 0; x < 52; x += 4) {
    rect(ctx, x, 10, 3, 2, '#f1eadf');
    rect(ctx, x + 2, 13, 3, 2, '#e8f1f6');
  }
  // fruit bowl and jars
  ellipse(ctx, 8, 14, 5, 2, '#f1eadf');
  px(ctx, 6, 13, '#d8413e');
  px(ctx, 8, 12, '#f6c437');
  px(ctx, 10, 13, '#9ccb6c');
  for (const [x, c] of [
    [17, '#e8c56a'],
    [21, '#c79be0'],
  ] as const) {
    rect(ctx, x, 11, 3, 5, c);
    rect(ctx, x, 11, 3, 1, '#ffffff');
  }
}

export function plantPot(ctx: Ctx): void {
  rect(ctx, 3, 14, 8, 8, '#c4704d');
  rect(ctx, 2, 13, 10, 2, '#d98a62');
  rect(ctx, 3, 20, 8, 1, '#a35a3c');
  shadedBlob(ctx, 7, 8, 6, 6, ['#24502e', '#336a3a', '#478547', '#61a253', '#86be66'], { seed: 138, noise: 0.45, noiseScale: 1.5, jag: 0.35 });
}

export function window(ctx: Ctx): void {
  rect(ctx, 1, 1, 24, 18, '#7a4e33');
  for (let y = 3; y < 17; y++) {
    for (let x = 3; x < 23; x++) {
      const sky = y < 10 ? '#bfe6f6' : '#a6dbef';
      px(ctx, x, y, (x + y) % 11 === 0 ? '#e8f7fd' : sky);
    }
  }
  // view: hills and a little tree outside
  for (let x = 3; x < 23; x++) {
    const h = 12 + Math.round(Math.sin(x / 3) * 1.5);
    for (let y = h; y < 17; y++) px(ctx, x, y, y === h ? '#8cc87a' : '#6aa85c');
  }
  rect(ctx, 12, 3, 1, 14, '#7a4e33');
  rect(ctx, 3, 9, 20, 1, '#7a4e33');
  // curtains
  rect(ctx, 0, 0, 26, 2, '#9a6a45');
  for (const x of [1, 21]) {
    rect(ctx, x, 1, 4, 18, '#f7c6d6');
    rect(ctx, x + (x === 1 ? 3 : 0), 1, 1, 18, '#e8a2b4');
  }
  rect(ctx, 0, 19, 26, 3, '#b8865a');
  rect(ctx, 0, 19, 26, 1, '#d1a576');
}

export function picture(ctx: Ctx): void {
  rect(ctx, 0, 0, 18, 16, '#c49a68');
  rect(ctx, 1, 1, 16, 14, '#8a5634');
  rect(ctx, 2, 2, 14, 12, '#fdf0e4');
  // two little figures holding hands under a heart
  for (const [x, c] of [
    [6, '#5f87b8'],
    [11, '#f19bb0'],
  ] as const) {
    rect(ctx, x, 9, 2, 4, c);
    disc(ctx, x + 1, 7, 1, '#f1c9a5');
  }
  rect(ctx, 8, 10, 3, 1, '#f1c9a5');
  for (const [x, y] of [
    [8, 3],
    [10, 3],
    [8, 4],
    [9, 4],
    [10, 4],
    [9, 5],
  ]) {
    px(ctx, x, y, '#e0344f');
  }
}

export function doormat(ctx: Ctx): void {
  for (let y = 1; y < 10; y++) {
    for (let x = 1; x < 23; x++) {
      const edge = x === 1 || x === 22 || y === 1 || y === 9;
      px(ctx, x, y, edge ? '#8a5634' : (x + y) % 2 ? '#c49a68' : '#b8865a');
    }
  }
  for (const [x, y] of [
    [10, 4],
    [13, 4],
    [10, 5],
    [11, 5],
    [12, 5],
    [13, 5],
    [11, 6],
    [12, 6],
  ]) {
    px(ctx, x, y, '#e0344f');
  }
}

export function floorLamp(ctx: Ctx): void {
  rect(ctx, 5, 10, 2, 18, '#4a3b46');
  rect(ctx, 2, 27, 8, 3, '#3b2f38');
  for (let y = 0; y < 11; y++) {
    const half = 3 + Math.floor(y / 3);
    rect(ctx, 6 - half, y, half * 2, 1, y < 2 ? '#fff6d8' : y > 8 ? '#e8c27a' : '#ffe7a6');
  }
}

export function dresser(ctx: Ctx): void {
  woodBox(ctx, 1, 4, 28, 22, 3);
  for (const y of [9, 15, 21]) {
    rect(ctx, 3, y, 24, 1, WOOD[0]);
    px(ctx, 9, y + 2, '#f2c75c');
    px(ctx, 20, y + 2, '#f2c75c');
  }
  // mirror and a small plant on top
  rect(ctx, 8, 0, 8, 5, '#c49a68');
  rect(ctx, 9, 1, 6, 3, '#cfe9f2');
  px(ctx, 10, 1, '#ffffff');
  rect(ctx, 21, 1, 4, 3, '#c4704d');
  px(ctx, 22, 0, '#5e9a4c');
  px(ctx, 23, 0, '#86be66');
}

// ------------------------------------------------------------------ cave

export function altar(ctx: Ctx): void {
  const stone = ['#2b2838', '#3d3950', '#555068', '#716b84', '#8f89a0', '#b0abc0'];
  for (let y = 16; y < 34; y++) {
    for (let x = 2; x < 42; x++) {
      const step = y < 22 ? 4 : y < 28 ? 2 : 0;
      if (x < 2 + step || x >= 42 - step) continue;
      const v = 0.65 - ((x - 22) / 20) * 0.35 - (y % 6 === 5 ? 0.25 : 0) + (hash2(x >> 1, y, 139) - 0.5) * 0.15;
      px(ctx, x, y, rampAt(stone, v, x, y, 0.3));
    }
  }
  // glowing runes
  for (const x of [10, 16, 28, 34]) {
    px(ctx, x, 25, '#ff9fd6');
    px(ctx, x + 1, 26, '#ffcfe9');
  }
  // floating heart crystal
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 16; x++) {
      const u = (x + 0.5 - 8) / 7;
      const v = -(y + 0.5 - 7) / 7 + 0.25;
      const k = u * u + v * v - 1;
      if (k * k * k - u * u * v * v * v > 0) continue;
      const lit = 0.75 - u * 0.4 + v * 0.2;
      px(ctx, 14 + x, y + 1, rampAt(['#8c3383', '#c050a8', '#e57fc8', '#f8b8e4', '#ffffff'], lit, x, y, 0.4));
    }
  }
  px(ctx, 17, 4, '#ffffff');
  px(ctx, 18, 3, '#ffffff');
}

export function chest(ctx: Ctx): void {
  const wood = ['#4a2a1c', '#6b3f28', '#8a5634', '#a8703f', '#c18b5a'];
  for (let y = 2; y < 16; y++) {
    for (let x = 1; x < 19; x++) {
      const v = y < 7 ? 0.8 - y / 15 : 0.5 - (y - 7) / 25;
      px(ctx, x, y, rampAt(wood, v + (x % 6 === 0 ? -0.2 : 0), x, y, 0.3));
    }
  }
  for (const x of [1, 17]) rect(ctx, x, 2, 2, 14, '#c9a24a');
  rect(ctx, 1, 7, 18, 1, '#c9a24a');
  rect(ctx, 8, 7, 4, 4, '#e8c56a');
  px(ctx, 9, 8, '#4a2a1c');
  cylinder(ctx, 1, 1, 18, 1, ['#a08236', '#c9a24a', '#e8c56a'], 140, 0);
  px(ctx, 4, 3, '#ffe9a6');
}
