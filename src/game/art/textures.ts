import Phaser from 'phaser';
import { appearanceKey } from '../../shared/appearance';
import { ALL_EMOTES, type Appearance } from '../../shared/types';
import { OBJECT_TYPES, OBJECTS, type ObjectType } from '../world/objectCatalog';
import { drawAnimTiles } from './animArt';
import { ALL_CROP_IDS, CROP_H, CROP_W, drawCropSheet, drawFertilizerSpecks, drawItemIcon, drawSprinkler, drawTargetCursor, drawTilledSoil, drawToolIcon } from './cropArt';
import { makeCanvas, rect } from './pixel';
import { ITEM_IDS, TOOLS } from '../economy/catalog';
import { ANIMALS, type AnimalKind } from '../economy/content';
import { ANIMAL_SIZE, drawAnimalSheet, drawBobber, drawRodIcon } from './progressArt';
import { buildCharacterSheet, frameName, frameRect, IDLE_FRAMES, SHEET_COLS, SHEET_ROWS, WALK_FRAMES } from './characterArt';
import {
  drawBirdSheet,
  drawBulb,
  drawNote,
  drawRainbow,
  drawSnowflake,
  drawStar,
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
  crop: (id: string) => `crop-${id}`,
  item: (id: string) => `item-${id}`,
  tool: (tool: string, level: number) => `tool-${tool}-${level}`,
  soil: 'soil',
  bobber: 'bobber',
  animal: (k: string) => `animal-${k}`,
  animalAnim: (k: string) => `animal-${k}:anim`,
  soilWet: 'soil-wet',
  fertilized: 'fertilized',
  sprinkler: 'sprinkler',
  cursor: 'cursor',
  note: 'note',
  snowflake: 'snowflake',
  bulb: 'bulb',
  star: 'shooting-star',
  rainbow: 'rainbow',
  chip: (kind: 'dirt' | 'wood' | 'stone' | 'water' | 'leaf') => `chip-${kind}`,
} as const;

function chip(color: string, light: string): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(3, 3);
  rect(ctx, 0, 0, 3, 3, color);
  rect(ctx, 0, 0, 1, 1, light);
  return canvas;
}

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
  for (const e of ALL_EMOTES) addCanvas(scene, TEX.emote(e), drawEmoteBubble(e));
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
  addCanvas(scene, TEX.note, drawNote());
  addCanvas(scene, TEX.snowflake, drawSnowflake());
  addCanvas(scene, TEX.bulb, drawBulb());
  addCanvas(scene, TEX.star, drawStar());
  addCanvas(scene, TEX.rainbow, drawRainbow())?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  BUTTERFLY_COLORS.forEach((color, i) => twoFrameAnim(scene, TEX.butterfly(i), drawButterflySheet(color), 7, 6, 7));
  BIRDS.forEach(([body, wing], i) => twoFrameAnim(scene, TEX.bird(i), drawBirdSheet(body, wing), 9, 6, 6));
  registerFarmTextures(scene);
}

function registerFarmTextures(scene: Phaser.Scene): void {
  for (const id of ALL_CROP_IDS) {
    const tex = addCanvas(scene, TEX.crop(id), drawCropSheet(id));
    if (tex) for (let f = 0; f < 5; f++) tex.add(String(f), 0, f * CROP_W, 0, CROP_W, CROP_H);
  }
  for (const id of ITEM_IDS) addCanvas(scene, TEX.item(id), drawItemIcon(id));
  for (const t of TOOLS) for (let l = 1; l <= 4; l++) addCanvas(scene, TEX.tool(t, l), drawToolIcon(t, l));
  addCanvas(scene, TEX.tool('rod', 1), drawRodIcon());
  const bob = addCanvas(scene, TEX.bobber, drawBobber());
  if (bob) for (let f = 0; f < 2; f++) bob.add(String(f), 0, f * 8, 0, 8, 8);
  for (const k of Object.keys(ANIMALS) as AnimalKind[]) {
    const [w, h] = ANIMAL_SIZE[k];
    twoFrameAnim(scene, TEX.animal(k), drawAnimalSheet(k), w, h, 3);
  }
  addCanvas(scene, TEX.soil, drawTilledSoil(false));
  addCanvas(scene, TEX.soilWet, drawTilledSoil(true));
  addCanvas(scene, TEX.fertilized, drawFertilizerSpecks());
  const [sp, spCtx] = makeCanvas(16, 16);
  drawSprinkler(spCtx);
  addCanvas(scene, TEX.sprinkler, sp);
  addCanvas(scene, TEX.cursor, drawTargetCursor());
  addCanvas(scene, TEX.chip('dirt'), chip('#6b4428', '#9a6a44'));
  addCanvas(scene, TEX.chip('wood'), chip('#a8703f', '#e0b07a'));
  addCanvas(scene, TEX.chip('stone'), chip('#787181', '#b0a9b6'));
  addCanvas(scene, TEX.chip('water'), chip('#5aa9d6', '#d6f4fc'));
  addCanvas(scene, TEX.chip('leaf'), chip('#4f9e45', '#8fd46a'));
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
