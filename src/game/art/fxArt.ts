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
