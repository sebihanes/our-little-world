import Phaser from 'phaser';
import { createGroundBaker } from '../art/groundArt';
import { registerStaticTextures, TEX } from '../art/textures';
import { CHUNK_TILES, TILE } from '../config';
import type { GameNetwork } from '../network';
import { resolveSpawn } from '../world/spawn';
import { getWorldMap } from '../world/worldMap';

/**
 * Generates the procedural textures, then bakes only the ground chunks around the spawn point.
 * The rest of the ground is baked progressively by the world scene, nearest chunks first.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    registerStaticTextures(this);
    const map = getWorldMap();
    const network = this.registry.get('network') as GameNetwork;
    const spawn = resolveSpawn(map, network.spawn.x, network.spawn.y, 0);
    this.registry.set('spawn', spawn);

    const baker = createGroundBaker(map);
    this.registry.set('groundBaker', baker);
    const size = CHUNK_TILES * TILE;
    // only what the first frame shows; the world scene bakes the rest in the background
    const halfW = Math.min(480, this.scale.width / 4);
    const halfH = Math.min(320, this.scale.height / 4);
    for (let cy = Math.floor((spawn.y - halfH) / size); cy <= Math.floor((spawn.y + halfH) / size); cy++) {
      for (let cx = Math.floor((spawn.x - halfW) / size); cx <= Math.floor((spawn.x + halfW) / size); cx++) {
        if (cx < 0 || cy < 0 || cx >= baker.chunksX || cy >= baker.chunksY || baker.isEmpty(cx, cy)) continue;
        const key = TEX.ground(cx, cy);
        if (!this.textures.exists(key)) this.textures.addCanvas(key, baker.bake(cx, cy));
      }
    }
    this.scene.start('World');
  }
}
