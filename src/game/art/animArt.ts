import { hash2, makeCanvas, rect } from './pixel';

/**
 * One strip of 16×16 animated tiles used by the overlay tilemap: water and sea highlights,
 * waterfall streaks, shore foam, splash foam and swaying tall grass.
 */

export const ANIM_FRAMES = 4;
export const AnimTile = {
  water: 0, // 2 variants × 4 frames
  sea: 8, // 2 variants × 4 frames
  fall: 16, // 4 frames
  grass: 20, // 3 variants × 4 frames
  foam: 32, // 4 frames
  splash: 36, // 4 frames
  count: 40,
} as const;

function waves(ctx: CanvasRenderingContext2D, ox: number, variant: number, frame: number, light: string, mid: string, sea: boolean): void {
  const lines = sea ? 3 : 2;
  for (let k = 0; k < lines; k++) {
    const y = (k * 6 + variant * 3 + 2) % 16;
    const len = 3 + Math.floor(hash2(variant, k, 3) * 3);
    const start = Math.floor(hash2(variant, k, 4) * 16);
    // the crest drifts sideways and breathes in length over the 4 frames
    const shift = (frame * (sea ? 2 : 1) + start) % 16;
    const l = len + (frame === 1 || frame === 2 ? 1 : 0);
    for (let i = 0; i < l; i++) {
      const x = (shift + i) % 16;
      rect(ctx, ox + x, y, 1, 1, i === 0 || i === l - 1 ? mid : light);
    }
    if (sea) {
      const x = (shift + 1) % 16;
      rect(ctx, ox + x, (y + 1) % 16, Math.max(1, l - 2), 1, 'rgba(20,60,110,0.35)');
    }
  }
}

export function drawAnimTiles(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(AnimTile.count * 16, 16);
  const at = (index: number) => index * 16;

  for (let v = 0; v < 2; v++) {
    for (let f = 0; f < ANIM_FRAMES; f++) {
      waves(ctx, at(AnimTile.water + v * 4 + f), v, f, 'rgba(214,244,252,0.85)', 'rgba(170,226,244,0.6)', false);
      waves(ctx, at(AnimTile.sea + v * 4 + f), v + 2, f, 'rgba(226,250,250,0.9)', 'rgba(160,226,236,0.65)', true);
    }
  }

  // waterfall streaks scroll downward
  for (let f = 0; f < ANIM_FRAMES; f++) {
    const ox = at(AnimTile.fall + f);
    for (let x = 0; x < 16; x++) {
      const speed = 1 + Math.floor(hash2(x, 0, 5) * 2);
      const phase = Math.floor(hash2(x, 1, 6) * 16);
      for (let s = 0; s < 2; s++) {
        const y = (phase + f * 4 * speed + s * 8) % 16;
        const len = 2 + Math.floor(hash2(x, s, 7) * 3);
        for (let j = 0; j < len; j++) {
          rect(ctx, ox + x, (y + j) % 16, 1, 1, j === len - 1 ? 'rgba(255,255,255,0.95)' : 'rgba(220,245,255,0.7)');
        }
      }
    }
  }

  // tall grass: 3 variants, frames lean left / centre / right / centre
  const blades = ['#4d8a3e', '#5f9c47', '#74b052', '#8cc463', '#a8d877'];
  const lean = [-1, 0, 1, 0];
  for (let v = 0; v < 3; v++) {
    for (let f = 0; f < ANIM_FRAMES; f++) {
      const ox = at(AnimTile.grass + v * 4 + f);
      const count = 6 + v;
      for (let b = 0; b < count; b++) {
        const x = 1 + Math.floor(hash2(v, b, 8) * 14);
        const h = 6 + Math.floor(hash2(b, v, 9) * 7);
        const base = 15 - Math.floor(hash2(v, b, 10) * 3);
        for (let j = 0; j < h; j++) {
          const t = j / h;
          const dx = t > 0.45 ? lean[(f + b) % 4] * (t > 0.8 ? 2 : 1) : 0;
          const c = blades[Math.min(4, Math.floor(t * 4.2 + (b % 2)))];
          const xx = x + dx;
          if (xx >= 0 && xx < 16) rect(ctx, ox + xx, base - j, 1, 1, c);
        }
      }
    }
  }

  // shore foam: a lacy line that rolls in and out along the top of the tile
  const foamY = [1, 2, 3, 2];
  for (let f = 0; f < ANIM_FRAMES; f++) {
    const ox = at(AnimTile.foam + f);
    for (let x = 0; x < 16; x++) {
      const y = foamY[f] + (hash2(x, 0, 11) < 0.3 ? 1 : 0);
      rect(ctx, ox + x, y, 1, 1, 'rgba(255,255,255,0.95)');
      if (hash2(x, f, 12) < 0.45) rect(ctx, ox + x, y + 1, 1, 1, 'rgba(235,250,250,0.7)');
      if (hash2(x, f, 13) < 0.2) rect(ctx, ox + x, y + 3, 1, 1, 'rgba(235,250,250,0.55)');
    }
  }

  // splash foam under the waterfall
  for (let f = 0; f < ANIM_FRAMES; f++) {
    const ox = at(AnimTile.splash + f);
    for (let k = 0; k < 14; k++) {
      const x = Math.floor(hash2(k, f, 14) * 15);
      const y = Math.floor(hash2(f, k, 15) * 15);
      rect(ctx, ox + x, y, 2, 1, 'rgba(255,255,255,0.9)');
      if (k % 3 === 0) rect(ctx, ox + x, y + 1, 1, 1, 'rgba(220,245,255,0.7)');
    }
  }
  return canvas;
}
