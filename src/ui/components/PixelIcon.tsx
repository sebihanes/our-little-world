import { useEffect, useRef } from 'react';

/**
 * Tiny hand-made pixel icons for the HUD (no emoji, no icon fonts). Each icon is a grid of
 * palette characters; '.' is transparent.
 */

const PALETTE: Record<string, string> = {
  o: '#3b2733',
  y: '#ffd35c',
  Y: '#ffb02e',
  w: '#fff8ee',
  g: '#c9c2d6',
  G: '#8f86a6',
  b: '#7cc6f0',
  B: '#3f8fd0',
  m: '#f4efd6',
  M: '#c9c09a',
  p: '#ff8fb0',
  P: '#e8506a',
  l: '#fff2a0',
};

const ICONS = {
  sun: [
    '....y....',
    '.y..y..y.',
    '..yYYYy..',
    '..YyyyY..',
    'yyYyyyYyy',
    '..YyyyY..',
    '..yYYYy..',
    '.y..y..y.',
    '....y....',
  ],
  moon: [
    '...mmm...',
    '..mmM....',
    '.mmM.....',
    '.mmM.....',
    '.mmM.....',
    '.mmmM....',
    '..mmmmmM.',
    '...mmmM..',
    '.........',
  ],
  cloud: [
    '.........',
    '.........',
    '...www...',
    '..wwwww..',
    '.wwwwwwg.',
    'wwwwwwwwg',
    '.ggggggG.',
    '.........',
    '.........',
  ],
  rain: [
    '...ggg...',
    '..gggggG.',
    '.gggggggG',
    '.GGGGGGG.',
    '.........',
    '.b..b..b.',
    'b..b..b..',
    '.........',
    '.b..b..b.',
  ],
  storm: [
    '...GGG...',
    '..GGGGGo.',
    '.GGGGGGGo',
    '.oooyoooo',
    '....yy...',
    '.b.yy..b.',
    'b..y..b..',
    '...y.....',
    '.b.....b.',
  ],
  heart: [
    '.........',
    '.PP...PP.',
    'PppP.PppP',
    'PpppPpppP',
    'PpppppppP',
    '.PpppppP.',
    '..PpppP..',
    '...PpP...',
    '....P....',
  ],
  map: [
    '.........',
    'oooooooo.',
    'obbwwwgo.',
    'obwwggwo.',
    'owwggwwo.',
    'owgPwwbo.',
    'oggwwbbo.',
    'oooooooo.',
    '.........',
  ],
} as const;

export type PixelIconName = keyof typeof ICONS;

export function PixelIcon({ name, scale = 3, className }: { name: PixelIconName; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rows = ICONS[name];
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 9, 9);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = PALETTE[row[x]];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    });
  }, [rows]);
  return (
    <canvas
      ref={ref}
      width={9}
      height={9}
      className={`pixel-canvas ${className ?? ''}`}
      style={{ width: 9 * scale, height: 9 * scale }}
      aria-hidden
    />
  );
}
