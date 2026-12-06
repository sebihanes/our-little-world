import type { EmoteType } from '../../shared/types';
import { makeCanvas, outline, rect } from './pixel';

/** Small effect textures: emote bubbles, petals, sparkles, butterflies and light halos. */

const ICONS: Record<EmoteType, { grid: string[]; colors: Record<string, string> }> = {
  heart: {
    grid: [
      '.HH...HH.',
      'HLHH.HHHH',
      'HLHHHHHHH',
      'HHHHHHHHH',
      '.HHHHHHH.',
      '..HHHHH..',
      '...HHH...',
      '....H....',
    ],
    colors: { H: '#e8506a', L: '#ffb3c2' },
  },
  happy: {
    grid: [
      '....S....',
      '....S....',
      '...SSS...',
      'SSSSLSSSS',
      '...SSS...',
      '..SS.SS..',
      '.S.....S.',
    ],
    colors: { S: '#f2b630', L: '#fff1a8' },
  },
  music: {
    grid: [
      '...NNNNN.',
      '...N...N.',
      '...N...N.',
      '...N...N.',
      '.NNN.NNN.',
      'NNNN.NNN.',
      '.NN...N..',
    ],
    colors: { N: '#8a64c8' },
  },
  flower: {
    grid: [
      '...PPP...',
      '..PPYPP..',
      '...PPP...',
      '....G....',
      '..GGG....',
      '....GGG..',
      '....G....',
    ],
    colors: { P: '#f48fb8', Y: '#ffe27a', G: '#5b9442' },
  },
  hug: {
    grid: [
      'A.......A',
      'A.HH.HH.A',
      'AHLHHHHHA',
      'A.HHHHH.A',
      '.A.HHH.A.',
      '..A.H.A..',
    ],
    colors: { H: '#e8506a', L: '#ffb3c2', A: '#e0a878' },
  },
  kiss: {
    grid: [
      '..LL.LL..',
      '.LWLLLLL.',
      'LLLDDDLLL',
      '.LLLLLLL.',
      '..LLLLL..',
      '.........',
      '......H.H',
      '.......H.',
    ],
    colors: { L: '#e8506a', D: '#a83248', W: '#ffc2cf', H: '#f48fb8' },
  },
  dance: {
    grid: [
      'S...NNNN.',
      '....N..N.',
      '.S..N..N.',
      '..NNN.NNN',
      '.NNNN.NNN',
      '..NN...N.',
      'S........',
    ],
    colors: { N: '#e8716a', S: '#f2b630' },
  },
  fireworks: {
    grid: [
      '..Y.R.Y..',
      'R..YRY..R',
      '.Y.RRR.Y.',
      'RRRRYRRRR',
      '.Y.RRR.Y.',
      'R..YRY..R',
      '..Y.R.Y..',
    ],
    colors: { R: '#e8506a', Y: '#f2b630' },
  },
  call: {
    grid: [
      '.W..R..W.',
      'W...R...W',
      'W...R...W',
      '.W..R..W.',
      '....R....',
      '.........',
      '....R....',
    ],
    colors: { R: '#e8506a', W: '#6fa8dc' },
  },
};

export const EMOTE_BUBBLE = { w: 17, h: 17 };

export function drawEmoteBubble(type: EmoteType): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(EMOTE_BUBBLE.w, EMOTE_BUBBLE.h);
  const bg = '#fffaf2';
  rect(ctx, 2, 1, 13, 12, bg);
  rect(ctx, 1, 2, 15, 10, bg);
  rect(ctx, 7, 13, 3, 1, bg);
  rect(ctx, 8, 14, 1, 1, bg);
  rect(ctx, 2, 11, 13, 1, '#f1e4d4');
  outline(ctx, 0, 0, EMOTE_BUBBLE.w, EMOTE_BUBBLE.h);
  const icon = ICONS[type];
  const top = icon.grid.length >= 8 ? 2 : 3;
  icon.grid.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = icon.colors[ch];
      if (color) rect(ctx, 4 + x, top + y, 1, 1, color);
    });
  });
  return canvas;
}

export function drawPetal(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(4, 3);
  rect(ctx, 1, 0, 2, 1, '#fbd3e3');
  rect(ctx, 0, 1, 4, 1, '#f4a9c7');
  rect(ctx, 1, 2, 2, 1, '#e88fb3');
  return canvas;
}

export function drawSparkle(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(5, 5);
  rect(ctx, 2, 0, 1, 5, '#ffffff');
  rect(ctx, 0, 2, 5, 1, '#ffffff');
  rect(ctx, 2, 2, 1, 1, '#fff7d6');
  return canvas;
}

/** Two-frame butterfly sheet (wings open / folded), 7×6 per frame. */
export function drawButterflySheet(wing: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(14, 6);
  // open
  rect(ctx, 0, 0, 3, 3, wing);
  rect(ctx, 4, 0, 3, 3, wing);
  rect(ctx, 1, 3, 2, 2, wing);
  rect(ctx, 4, 3, 2, 2, wing);
  rect(ctx, 3, 1, 1, 4, '#4a3240');
  // folded
  rect(ctx, 9, 0, 2, 4, wing);
  rect(ctx, 11, 0, 2, 4, wing);
  rect(ctx, 10, 1, 1, 4, '#4a3240');
  return canvas;
}

/** Smooth radial glow, used with additive blending for lamps and windows. */
export function drawGlow(size = 64, color = '255,214,140'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${color},0.9)`);
  g.addColorStop(0.4, `rgba(${color},0.35)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

// ------------------------------------------------------------------ ambience & weather

/** Soft white radial light, stamped (tinted) into the night light map. */
export function drawLight(size = 64): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // Opaque black-to-white: drawn additively, black adds nothing, so there is no quad edge.
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, '#c8c8c8');
  g.addColorStop(0.62, '#4a4a4a');
  g.addColorStop(0.85, '#0e0e0e');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function drawRaindrop(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(2, 7);
  rect(ctx, 1, 0, 1, 2, 'rgba(220,235,255,0.35)');
  rect(ctx, 1, 2, 1, 3, 'rgba(220,235,255,0.65)');
  rect(ctx, 0, 5, 1, 2, 'rgba(240,248,255,0.85)');
  return canvas;
}

export function drawSplash(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(7, 3);
  rect(ctx, 1, 0, 1, 1, 'rgba(230,242,255,0.8)');
  rect(ctx, 5, 0, 1, 1, 'rgba(230,242,255,0.8)');
  rect(ctx, 0, 1, 1, 1, 'rgba(230,242,255,0.6)');
  rect(ctx, 6, 1, 1, 1, 'rgba(230,242,255,0.6)');
  rect(ctx, 2, 2, 3, 1, 'rgba(230,242,255,0.7)');
  return canvas;
}

export function drawLeaf(color: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(4, 3);
  rect(ctx, 1, 0, 2, 1, color);
  rect(ctx, 0, 1, 3, 1, color);
  rect(ctx, 1, 2, 2, 1, color);
  rect(ctx, 3, 2, 1, 1, '#6b4a2a');
  return canvas;
}

export function drawFirefly(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(3, 3);
  rect(ctx, 1, 0, 1, 3, 'rgba(230,255,150,0.6)');
  rect(ctx, 0, 1, 3, 1, 'rgba(230,255,150,0.6)');
  rect(ctx, 1, 1, 1, 1, '#fbffd8');
  return canvas;
}

export function drawSpore(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(2, 2);
  rect(ctx, 0, 0, 2, 2, 'rgba(160,255,230,0.7)');
  rect(ctx, 0, 0, 1, 1, '#ffffff');
  return canvas;
}

/** Two-frame bird sheet (wings up / down), 9×6 per frame. */
export function drawBirdSheet(body: string, wing: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(18, 6);
  // wings up
  rect(ctx, 0, 0, 1, 1, wing);
  rect(ctx, 1, 1, 2, 1, wing);
  rect(ctx, 3, 2, 3, 2, body);
  rect(ctx, 6, 1, 2, 1, wing);
  rect(ctx, 8, 0, 1, 1, wing);
  rect(ctx, 4, 4, 1, 1, body);
  // wings down
  rect(ctx, 9 + 3, 1, 3, 2, body);
  rect(ctx, 9 + 1, 3, 2, 1, wing);
  rect(ctx, 9 + 0, 4, 1, 1, wing);
  rect(ctx, 9 + 6, 3, 2, 1, wing);
  rect(ctx, 9 + 8, 4, 1, 1, wing);
  return canvas;
}

export function drawSmoke(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(7, 6);
  rect(ctx, 2, 0, 3, 1, 'rgba(235,232,240,0.7)');
  rect(ctx, 1, 1, 5, 4, 'rgba(225,222,232,0.75)');
  rect(ctx, 0, 2, 7, 2, 'rgba(215,212,226,0.7)');
  rect(ctx, 2, 5, 3, 1, 'rgba(205,202,218,0.6)');
  rect(ctx, 2, 1, 2, 1, 'rgba(255,255,255,0.8)');
  return canvas;
}

export function drawRipple(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(11, 5);
  rect(ctx, 3, 0, 5, 1, 'rgba(225,248,255,0.85)');
  rect(ctx, 1, 1, 2, 1, 'rgba(225,248,255,0.85)');
  rect(ctx, 8, 1, 2, 1, 'rgba(225,248,255,0.85)');
  rect(ctx, 0, 2, 1, 1, 'rgba(225,248,255,0.85)');
  rect(ctx, 10, 2, 1, 1, 'rgba(225,248,255,0.85)');
  rect(ctx, 1, 3, 2, 1, 'rgba(225,248,255,0.6)');
  rect(ctx, 8, 3, 2, 1, 'rgba(225,248,255,0.6)');
  rect(ctx, 3, 4, 5, 1, 'rgba(225,248,255,0.6)');
  return canvas;
}

export function drawFish(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(7, 4);
  rect(ctx, 1, 1, 4, 2, '#e8a25a');
  rect(ctx, 2, 0, 2, 1, '#f6c27a');
  rect(ctx, 5, 0, 2, 1, '#d0843e');
  rect(ctx, 5, 3, 2, 1, '#d0843e');
  rect(ctx, 1, 1, 1, 1, '#3b2733');
  return canvas;
}

/** A large, very soft cloud silhouette drifting over the land. */
export function drawCloudShadow(w = 160, h = 80): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const blobs = [
    [0.3, 0.55, 0.28],
    [0.5, 0.45, 0.33],
    [0.7, 0.55, 0.26],
    [0.45, 0.65, 0.3],
  ];
  for (const [bx, by, br] of blobs) {
    const g = ctx.createRadialGradient(bx * w, by * h, 0, bx * w, by * h, br * w);
    g.addColorStop(0, 'rgba(40,40,80,0.55)');
    g.addColorStop(0.6, 'rgba(40,40,80,0.35)');
    g.addColorStop(1, 'rgba(40,40,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  return canvas;
}

/** Stardust twinkle used by the island bridge and the heart stones. */
export function drawHeartSpark(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(5, 5);
  rect(ctx, 1, 0, 1, 1, '#ffb3c8');
  rect(ctx, 3, 0, 1, 1, '#ffb3c8');
  rect(ctx, 0, 1, 5, 1, '#ff8fb0');
  rect(ctx, 1, 2, 3, 1, '#ff8fb0');
  rect(ctx, 2, 3, 1, 1, '#ff8fb0');
  rect(ctx, 1, 1, 1, 1, '#ffffff');
  return canvas;
}

// ------------------------------------------------------------------ couple & sky

export function drawNote(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(6, 7);
  rect(ctx, 3, 0, 3, 1, '#ffffff');
  rect(ctx, 3, 0, 1, 5, '#ffffff');
  rect(ctx, 5, 0, 1, 2, '#ffffff');
  rect(ctx, 0, 4, 3, 2, '#ffffff');
  rect(ctx, 1, 6, 1, 1, '#ffffff');
  return canvas;
}

export function drawSnowflake(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(5, 5);
  rect(ctx, 2, 0, 1, 5, 'rgba(255,255,255,0.95)');
  rect(ctx, 0, 2, 5, 1, 'rgba(255,255,255,0.95)');
  rect(ctx, 1, 1, 1, 1, 'rgba(255,255,255,0.6)');
  rect(ctx, 3, 3, 1, 1, 'rgba(255,255,255,0.6)');
  rect(ctx, 3, 1, 1, 1, 'rgba(255,255,255,0.6)');
  rect(ctx, 1, 3, 1, 1, 'rgba(255,255,255,0.6)');
  return canvas;
}

/** A white festive bulb; tinted per light. */
export function drawBulb(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(3, 4);
  rect(ctx, 1, 0, 1, 1, '#5a4652');
  rect(ctx, 0, 1, 3, 2, '#ffffff');
  rect(ctx, 1, 3, 1, 1, '#ffffff');
  return canvas;
}

/** Head of a shooting star (the tail is drawn live). */
export function drawStar(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(7, 7);
  rect(ctx, 3, 0, 1, 7, 'rgba(255,248,214,0.7)');
  rect(ctx, 0, 3, 7, 1, 'rgba(255,248,214,0.7)');
  rect(ctx, 2, 2, 3, 3, '#fff8d6');
  rect(ctx, 3, 3, 1, 1, '#ffffff');
  return canvas;
}

/** Soft rainbow arc, drawn smooth (it's a sky effect, not a sprite). */
export function drawRainbow(w = 320, h = 170): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const bands = ['#ff6a7a', '#ffa25a', '#ffe27a', '#8fdc7a', '#6fc3ff', '#9a8aff', '#d08aff'];
  const r0 = h - 6;
  const band = 6;
  bands.forEach((c, i) => {
    ctx.beginPath();
    ctx.strokeStyle = c;
    ctx.lineWidth = band;
    ctx.arc(w / 2, h, r0 - i * band, Math.PI, 0);
    ctx.stroke();
  });
  // fade the ends into the sky
  ctx.globalCompositeOperation = 'destination-out';
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}
