import { HAIR_COLORS, OUTFIT_COLORS, SKIN_TONES } from '../../shared/appearance';
import type { Appearance, Direction } from '../../shared/types';
import { makeCanvas, outline, rect, shade, type Ctx } from './pixel';

/**
 * Procedural chibi characters. Every look is drawn from the same code, so the character
 * creator preview and the in-game sprite are pixel-identical.
 *
 * Sheet layout: 8 columns (2 idle + 6 walk) × 4 rows (down, left, right, up).
 */

export const FRAME_W = 20;
export const FRAME_H = 28;
/** Row of the feet inside a frame; used as the sprite origin so (x, y) = where the feet touch the ground. */
export const FEET_Y = 26;
export const SHEET_ROWS: readonly Direction[] = ['down', 'left', 'right', 'up'];

const OX = 2;
const OY = 5;
const EYE = '#2b1d24';
const BLUSH = '#f2958f';
const SHOES = '#5a3b2e';
const TIE = '#f27a8a';

interface Palette {
  skin: string;
  skinShade: string;
  mouth: string;
  hair: string;
  hairDark: string;
  hairLight: string;
  shirt: string;
  shirtDark: string;
  shirtLight: string;
  pants: string;
  pantsDark: string;
}

function palette(a: Appearance): Palette {
  const skin = SKIN_TONES[a.skin].color;
  const hair = HAIR_COLORS[a.hair].color;
  const shirt = OUTFIT_COLORS[a.outfit].color;
  const pants = shade(shirt, -0.55);
  return {
    skin,
    skinShade: shade(skin, -0.18),
    mouth: shade(skin, -0.4),
    hair,
    hairDark: shade(hair, -0.28),
    hairLight: shade(hair, 0.25),
    shirt,
    shirtDark: shade(shirt, -0.2),
    shirtLight: shade(shirt, 0.3),
    pants,
    pantsDark: shade(pants, -0.25),
  };
}

type Pen = (x: number, y: number, w: number, h: number, color: string) => void;

function accessory(p: Pen, a: Appearance, x: number, y: number): void {
  if (a.accessory === 1) {
    p(x + 1, y, 1, 3, '#f7a1c4');
    p(x, y + 1, 3, 1, '#f7a1c4');
    p(x + 1, y + 1, 1, 1, '#ffe27a');
  } else if (a.accessory === 2) {
    p(x - 1, y, 2, 2, '#e8506a');
    p(x + 2, y, 2, 2, '#e8506a');
    p(x + 1, y, 1, 2, '#b83a52');
  }
}

interface Pose {
  /** Upper body drop in px (bounce). */
  bob: number;
  liftL: number;
  liftR: number;
  armL: number;
  armR: number;
  /** Side view: horizontal offsets of the near/far leg (negative = forward). */
  near: number;
  far: number;
}

const P0: Pose = { bob: 0, liftL: 0, liftR: 0, armL: 0, armR: 0, near: 0, far: 0 };

/**
 * Columns: 0–1 idle (breathing), 2–7 walk cycle.
 * The walk is a 6-frame loop: pass, step, stride, pass, step, stride (other leg).
 */
export const SHEET_COLS = 8;
export const IDLE_FRAMES = [0, 0, 0, 1, 1, 1] as const;
export const WALK_FRAMES = [2, 3, 4, 5, 6, 7] as const;

const POSES: Pose[] = [
  P0,
  { ...P0, bob: 1 },
  P0,
  { ...P0, bob: 1, liftL: 1, armR: -1, near: -1, far: 1 },
  { ...P0, bob: 1, liftL: 2, armR: -1, near: -2, far: 2 },
  P0,
  { ...P0, bob: 1, liftR: 1, armL: -1, near: 1, far: -1 },
  { ...P0, bob: 1, liftR: 2, armL: -1, near: 2, far: -2 },
];

function drawFront(p: Pen, c: Palette, a: Appearance, pose: Pose, back: boolean): void {
  const b = pose.bob;
  const style = a.hairStyle;

  // Legs
  p(5, 16, 2, 3 - pose.liftL, c.pants);
  p(5, 19 - pose.liftL, 2, 1, SHOES);
  p(9, 16, 2, 3 - pose.liftR, c.pants);
  p(9, 19 - pose.liftR, 2, 1, SHOES);
  p(6, 16, 1, 3 - pose.liftL, c.pantsDark);

  // Hair falling behind the shoulders (front view)
  if (style === 1 && !back) p(2, 3 + b, 12, 10, c.hairDark);

  // Body
  p(4, 11 + b, 8, 5, c.shirt);
  p(11, 11 + b, 1, 4, c.shirtDark);
  p(4, 15 + b, 8, 1, c.shirtDark);
  if (!back) {
    p(6, 11 + b, 4, 1, c.shirtLight);
    p(5, 12 + b, 1, 1, c.shirtLight);
  }

  // Arms swing opposite to the lifted leg
  p(3, 12 + b + pose.armL, 1, 3, c.shirtDark);
  p(3, 15 + b + pose.armL, 1, 1, c.skin);
  p(12, 12 + b + pose.armR, 1, 3, c.shirtDark);
  p(12, 15 + b + pose.armR, 1, 1, c.skin);

  // Pigtails sit behind the head
  if (style === 3) {
    p(0, 5 + b, 3, 5, c.hair);
    p(0, 9 + b, 3, 1, c.hairDark);
    p(13, 5 + b, 3, 5, c.hair);
    p(13, 9 + b, 3, 1, c.hairDark);
  }

  // Head
  p(3, 1 + b, 10, 10, c.skin);
  p(2, 2 + b, 12, 8, c.skin);
  p(4, 10 + b, 8, 1, c.skinShade);
  p(12, 3 + b, 1, 6, c.skinShade);

  if (!back) {
    p(5, 6 + b, 1, 2, EYE);
    p(10, 6 + b, 1, 2, EYE);
    p(5, 6 + b, 1, 1, '#5a4652');
    p(10, 6 + b, 1, 1, '#5a4652');
    p(4, 8 + b, 2, 1, BLUSH);
    p(10, 8 + b, 2, 1, BLUSH);
    p(7, 9 + b, 2, 1, c.mouth);
    // Hair, front
    p(3, 0 + b, 10, 2, c.hair);
    p(2, 1 + b, 12, 3, c.hair);
    p(2, 4 + b, 2, 2, c.hair);
    p(12, 4 + b, 2, 2, c.hair);
    p(4, 4 + b, 2, 1, c.hair);
    p(8, 4 + b, 3, 1, c.hair);
    p(5, 1 + b, 3, 1, c.hairLight);
    p(4, 2 + b, 1, 1, c.hairLight);
    p(11, 2 + b, 2, 2, c.hairDark);
    if (style === 0) {
      p(2, 6 + b, 1, 2, c.hair);
      p(13, 6 + b, 1, 2, c.hair);
    } else if (style === 1) {
      p(2, 6 + b, 2, 5, c.hair);
      p(12, 6 + b, 2, 5, c.hair);
      p(13, 7 + b, 1, 4, c.hairDark);
    }
  } else {
    // Hair, back of the head
    p(3, 0 + b, 10, 2, c.hair);
    p(2, 1 + b, 12, 8, c.hair);
    p(3, 9 + b, 10, 1, c.hairDark);
    p(5, 1 + b, 4, 1, c.hairLight);
    p(11, 3 + b, 2, 5, c.hairDark);
    if (style === 1) {
      p(2, 9 + b, 12, 5, c.hair);
      p(3, 14 + b, 10, 1, c.hairDark);
    }
  }

  if (style === 2) {
    p(6, -3 + b, 4, 3, c.hair);
    p(5, -2 + b, 6, 2, c.hair);
    p(6, -2 + b, 2, 1, c.hairLight);
  }
  if (style === 3) {
    p(1, 5 + b, 2, 1, TIE);
    p(13, 5 + b, 2, 1, TIE);
  }

  accessory(p, a, back ? 2 : 11, 0 + b);
}

function drawSide(p: Pen, c: Palette, a: Appearance, pose: Pose): void {
  const b = pose.bob;
  const style = a.hairStyle;

  // Legs (facing left): far leg first, darker; the back foot lifts its heel at full stride
  const farLift = pose.far >= 2 ? 1 : 0;
  const nearLift = pose.near >= 2 ? 1 : 0;
  p(8 + pose.far, 16, 2, 3 - farLift, c.pantsDark);
  p(7 + pose.far, 19 - farLift, 3, 1, shade(SHOES, -0.2));
  p(6 + pose.near, 16, 2, 3 - nearLift, c.pants);
  p(5 + pose.near, 19 - nearLift, 3, 1, SHOES);

  if (style === 1) p(8, 3 + b, 6, 10, c.hairDark);
  if (style === 3) {
    p(12, 5 + b, 3, 5, c.hair);
    p(12, 9 + b, 3, 1, c.hairDark);
  }

  // Body
  p(5, 11 + b, 6, 5, c.shirt);
  p(10, 11 + b, 1, 4, c.shirtDark);
  p(5, 15 + b, 6, 1, c.shirtDark);
  p(5, 11 + b, 3, 1, c.shirtLight);

  // Head
  p(3, 1 + b, 10, 10, c.skin);
  p(2, 2 + b, 12, 8, c.skin);
  p(1, 6 + b, 1, 2, c.skin);
  p(4, 10 + b, 8, 1, c.skinShade);
  p(4, 6 + b, 1, 2, EYE);
  p(4, 6 + b, 1, 1, '#5a4652');
  p(3, 8 + b, 2, 1, BLUSH);
  p(2, 9 + b, 1, 1, c.mouth);

  // Hair
  p(3, 0 + b, 10, 2, c.hair);
  p(2, 1 + b, 12, 3, c.hair);
  p(8, 1 + b, 6, 8, c.hair);
  p(2, 4 + b, 3, 1, c.hair);
  p(2, 4 + b, 1, 2, c.hair);
  p(4, 1 + b, 3, 1, c.hairLight);
  p(11, 3 + b, 2, 5, c.hairDark);
  p(7, 5 + b, 2, 2, c.skin);
  p(8, 6 + b, 1, 1, c.skinShade);
  if (style === 0) p(9, 8 + b, 4, 1, c.hairDark);
  if (style === 1) p(9, 8 + b, 5, 6, c.hair);
  if (style === 2) {
    p(10, -2 + b, 4, 3, c.hair);
    p(11, -3 + b, 2, 1, c.hair);
    p(11, -2 + b, 1, 1, c.hairLight);
  }
  if (style === 3) p(12, 5 + b, 2, 1, TIE);

  // Arm swings opposite to the near leg
  const sw = pose.near === 0 ? 0 : pose.near < 0 ? 1 : -1;
  p(7 + sw, 12 + b, 2, 3, c.shirtDark);
  p(7 + sw, 15 + b, 2, 1, c.skin);

  accessory(p, a, 10, 0 + b);
}

function drawFrame(ctx: Ctx, fx: number, fy: number, a: Appearance, dir: Direction, col: number): void {
  const c = palette(a);
  const pose = POSES[col];
  const p: Pen = (x, y, w, h, color) => rect(ctx, fx + OX + x, fy + OY + y, w, h, color);
  if (dir === 'left') drawSide(p, c, a, pose);
  else drawFront(p, c, a, pose, dir === 'up');
  outline(ctx, fx, fy, FRAME_W, FRAME_H);
}

export function frameName(dir: Direction, col: number): string {
  return `${dir}-${col}`;
}

/** Builds the full 8×4 sprite sheet for a look. */
export function buildCharacterSheet(a: Appearance): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(FRAME_W * SHEET_COLS, FRAME_H * SHEET_ROWS.length);
  const [side, sideCtx] = makeCanvas(FRAME_W * SHEET_COLS, FRAME_H);
  for (let col = 0; col < SHEET_COLS; col++) {
    drawFrame(ctx, col * FRAME_W, 0, a, 'down', col);
    drawFrame(ctx, col * FRAME_W, 3 * FRAME_H, a, 'up', col);
    drawFrame(sideCtx, col * FRAME_W, 0, a, 'left', col);
  }
  for (let col = 0; col < SHEET_COLS; col++) {
    ctx.drawImage(side, col * FRAME_W, 0, FRAME_W, FRAME_H, col * FRAME_W, FRAME_H, FRAME_W, FRAME_H);
    ctx.save();
    ctx.translate(col * FRAME_W + FRAME_W, 2 * FRAME_H);
    ctx.scale(-1, 1);
    ctx.drawImage(side, col * FRAME_W, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H);
    ctx.restore();
  }
  return canvas;
}

export function frameRect(dir: Direction, col: number): { x: number; y: number; w: number; h: number } {
  return { x: col * FRAME_W, y: SHEET_ROWS.indexOf(dir) * FRAME_H, w: FRAME_W, h: FRAME_H };
}
