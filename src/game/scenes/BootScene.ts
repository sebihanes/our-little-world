import Phaser from 'phaser';
import { registerStaticTextures, TEX } from '../art/textures';
import { bakeGround } from '../art/groundArt';
import { getWorldMap } from '../world/worldMap';

/** Generates every procedural texture once, then hands over to the world. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    registerStaticTextures(this);
    if (!this.textures.exists(TEX.ground)) this.textures.addCanvas(TEX.ground, bakeGround(getWorldMap()));
    this.scene.start('World');
  }
}
