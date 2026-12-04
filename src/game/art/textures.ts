import Phaser from 'phaser';
import { appearanceKey } from '../../shared/appearance';
import { EMOTES, type Appearance } from '../../shared/types';
import { OBJECTS, type ObjectType } from '../world/objectCatalog';
import { buildCharacterSheet, frameName, frameRect, SHEET_COLS, SHEET_ROWS } from './characterArt';
import { drawButterflySheet, drawEmoteBubble, drawGlow, drawPetal, drawSparkle } from './fxArt';
import { drawObject, drawShadow } from './objectArt';

/** Turns procedural canvases into Phaser textures. Safe to call repeatedly. */

export const TEX = {
  ground: 'ground',
  object: (t: ObjectType) => `obj-${t}`,
  emote: (t: string) => `emote-${t}`,
  shadowSmall: 'shadow-sm',
  shadowLarge: 'shadow-lg',
  petal: 'petal',
  sparkle: 'sparkle',
  glow: 'glow',
  butterfly: (i: number) => `butterfly-${i}`,
} as const;

export const BUTTERFLY_COLORS = ['#f7c6dc', '#fff1a8', '#c9b3f0'];

function addCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return null;
  return scene.textures.addCanvas(key, canvas);
}

export function registerStaticTextures(scene: Phaser.Scene): void {
  for (const type of Object.keys(OBJECTS) as ObjectType[]) addCanvas(scene, TEX.object(type), drawObject(type));
  for (const e of EMOTES) addCanvas(scene, TEX.emote(e), drawEmoteBubble(e));
  addCanvas(scene, TEX.shadowSmall, drawShadow(14, 5));
  addCanvas(scene, TEX.shadowLarge, drawShadow(22, 7));
  addCanvas(scene, TEX.petal, drawPetal());
  addCanvas(scene, TEX.sparkle, drawSparkle());
  addCanvas(scene, TEX.glow, drawGlow());
  BUTTERFLY_COLORS.forEach((color, i) => {
    const tex = addCanvas(scene, TEX.butterfly(i), drawButterflySheet(color));
    if (!tex) return;
    tex.add('0', 0, 0, 0, 7, 6);
    tex.add('1', 0, 7, 0, 7, 6);
    scene.anims.create({
      key: `${TEX.butterfly(i)}:flap`,
      frames: [
        { key: TEX.butterfly(i), frame: '0' },
        { key: TEX.butterfly(i), frame: '1' },
      ],
      frameRate: 7,
      repeat: -1,
    });
  });
}

export function walkAnimKey(textureKey: string, dir: string): string {
  return `${textureKey}:walk-${dir}`;
}

/** Builds (once) the sprite sheet + walk animations for a character look. */
export function ensureCharacterTexture(scene: Phaser.Scene, appearance: Appearance): string {
  const key = `char-${appearanceKey(appearance)}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.addCanvas(key, buildCharacterSheet(appearance));
  if (!tex) return key;
  for (const dir of SHEET_ROWS) {
    for (let col = 0; col < SHEET_COLS; col++) {
      const r = frameRect(dir, col);
      tex.add(frameName(dir, col), 0, r.x, r.y, r.w, r.h);
    }
    scene.anims.create({
      key: walkAnimKey(key, dir),
      frames: [1, 0, 2, 0].map((col) => ({ key, frame: frameName(dir, col) })),
      frameRate: 8,
      repeat: -1,
    });
  }
  return key;
}
