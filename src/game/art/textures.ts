import Phaser from 'phaser';
import { appearanceKey } from '../../shared/appearance';
import { EMOTES, type Appearance } from '../../shared/types';
import { OBJECT_TYPES, OBJECTS, type ObjectType } from '../world/objectCatalog';
import { drawAnimTiles } from './animArt';
import { buildCharacterSheet, frameName, frameRect, IDLE_FRAMES, SHEET_COLS, SHEET_ROWS, WALK_FRAMES } from './characterArt';
import {
  drawBirdSheet,
  drawButterflySheet,
  drawCloudShadow,
  drawEmoteBubble,
  drawFirefly,
  drawFish,
  drawGlow,
  drawHeartSpark,
  drawLeaf,
  drawLight,
  drawPetal,
  drawRaindrop,
  drawRipple,
  drawSmoke,
  drawSparkle,
  drawSplash,
  drawSpore,
} from './fxArt';
import { drawObject, drawShadow } from './objectArt';

/** Turns procedural canvases into Phaser textures. Safe to call repeatedly. */

export const TEX = {
  ground: (cx: number, cy: number) => `ground-${cx}-${cy}`,
  animTiles: 'anim-tiles',
  object: (t: ObjectType) => `obj-${t}`,
  objectAnim: (t: ObjectType) => `obj-${t}:anim`,
  emote: (t: string) => `emote-${t}`,
  shadowSmall: 'shadow-sm',
  shadowLarge: 'shadow-lg',
  petal: 'petal',
  sparkle: 'sparkle',
  glow: 'glow',
  light: 'light',
  raindrop: 'raindrop',
  splash: 'splash',
  leaf: (i: number) => `leaf-${i}`,
  firefly: 'firefly',
  spore: 'spore',
  smoke: 'smoke',
  ripple: 'ripple',
  fish: 'fish',
  cloud: 'cloud-shadow',
  heartSpark: 'heart-spark',
  butterfly: (i: number) => `butterfly-${i}`,
  bird: (i: number) => `bird-${i}`,
} as const;

export const BUTTERFLY_COLORS = ['#f7c6dc', '#fff1a8', '#c9b3f0', '#a8dcf0'];
export const LEAF_COLORS = ['#c98a3c', '#b4692e', '#8aa83f', '#e0a04a'];
const BIRDS: Array<[string, string]> = [
  ['#5a4652', '#3b2733'],
  ['#f6f2ec', '#c9c2b6'],
];

function addCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return null;
  return scene.textures.addCanvas(key, canvas);
}

function twoFrameAnim(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, fw: number, fh: number, rate: number): void {
  const tex = addCanvas(scene, key, canvas);
  if (!tex) return;
  tex.add('0', 0, 0, 0, fw, fh);
  tex.add('1', 0, fw, 0, fw, fh);
  scene.anims.create({
    key: `${key}:flap`,
    frames: [
      { key, frame: '0' },
      { key, frame: '1' },
    ],
    frameRate: rate,
    repeat: -1,
  });
}

/** Everything except the ground chunks; cheap enough to run synchronously at boot. */
export function registerStaticTextures(scene: Phaser.Scene): void {
  for (const type of OBJECT_TYPES) {
    const def = OBJECTS[type];
    const tex = addCanvas(scene, TEX.object(type), drawObject(type));
    if (tex && def.frames && def.frames > 1) {
      for (let f = 0; f < def.frames; f++) tex.add(String(f), 0, f * def.width, 0, def.width, def.height);
      scene.anims.create({
        key: TEX.objectAnim(type),
        frames: Array.from({ length: def.frames }, (_, f) => ({ key: TEX.object(type), frame: String(f) })),
        frameRate: def.fps ?? 6,
        repeat: -1,
      });
    }
  }
  for (const e of EMOTES) addCanvas(scene, TEX.emote(e), drawEmoteBubble(e));
  addCanvas(scene, TEX.shadowSmall, drawShadow(14, 5));
  addCanvas(scene, TEX.shadowLarge, drawShadow(22, 7));
  addCanvas(scene, TEX.petal, drawPetal());
  addCanvas(scene, TEX.sparkle, drawSparkle());
  addCanvas(scene, TEX.glow, drawGlow());
  addCanvas(scene, TEX.light, drawLight())?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  addCanvas(scene, TEX.raindrop, drawRaindrop());
  addCanvas(scene, TEX.splash, drawSplash());
  LEAF_COLORS.forEach((c, i) => addCanvas(scene, TEX.leaf(i), drawLeaf(c)));
  addCanvas(scene, TEX.firefly, drawFirefly());
  addCanvas(scene, TEX.spore, drawSpore());
  addCanvas(scene, TEX.smoke, drawSmoke());
  addCanvas(scene, TEX.ripple, drawRipple());
  addCanvas(scene, TEX.fish, drawFish());
  addCanvas(scene, TEX.cloud, drawCloudShadow());
  addCanvas(scene, TEX.heartSpark, drawHeartSpark());
  addCanvas(scene, TEX.animTiles, drawAnimTiles());
  BUTTERFLY_COLORS.forEach((color, i) => twoFrameAnim(scene, TEX.butterfly(i), drawButterflySheet(color), 7, 6, 7));
  BIRDS.forEach(([body, wing], i) => twoFrameAnim(scene, TEX.bird(i), drawBirdSheet(body, wing), 9, 6, 6));
}

export function walkAnimKey(textureKey: string, dir: string): string {
  return `${textureKey}:walk-${dir}`;
}

export function idleAnimKey(textureKey: string, dir: string): string {
  return `${textureKey}:idle-${dir}`;
}

/** Builds (once) the sprite sheet + walk/idle animations for a character look. */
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
      frames: WALK_FRAMES.map((col) => ({ key, frame: frameName(dir, col) })),
      frameRate: 11,
      repeat: -1,
    });
    scene.anims.create({
      key: idleAnimKey(key, dir),
      frames: IDLE_FRAMES.map((col) => ({ key, frame: frameName(dir, col) })),
      frameRate: 3,
      repeat: -1,
    });
  }
  return key;
}
