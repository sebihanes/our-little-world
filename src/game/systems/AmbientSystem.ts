import Phaser from 'phaser';
import { BUTTERFLY_COLORS, TEX } from '../art/textures';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { Ground, groundAt } from '../world/worldMap';
import type { GameSystem, WorldContext } from './GameSystem';

/**
 * Purely cosmetic life: drifting blossom petals, butterflies and water glints.
 * Local-only on purpose; nothing here needs to be identical for both players.
 */
export class AmbientSystem implements GameSystem {
  readonly id = 'ambient';
  private scene!: Phaser.Scene;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];

  create({ scene, map }: WorldContext): void {
    this.scene = scene;
    const w = map.width * TILE;
    const h = map.height * TILE;

    const petals = scene.add.particles(0, 0, TEX.petal, {
      x: { min: -40, max: w },
      y: { min: -20, max: h },
      lifespan: { min: 6000, max: 10000 },
      speedX: { min: 6, max: 20 },
      speedY: { min: 5, max: 14 },
      rotate: { start: 0, end: 360 },
      alpha: { start: 0.95, end: 0, ease: 'Quad.In' },
      scale: { start: 1, end: 0.7 },
      frequency: 180,
      quantity: 1,
    });
    petals.setDepth(DEPTH.weather);
    this.objects.push(petals);

    // Butterflies wander around the open middle of the map.
    for (let i = 0; i < 6; i++) {
      const key = TEX.butterfly(i % BUTTERFLY_COLORS.length);
      const b = scene.add
        .sprite(Phaser.Math.Between(6, map.width - 6) * TILE, Phaser.Math.Between(6, map.height - 6) * TILE, key, '0')
        .setDepth(DEPTH.light - 1);
      b.play(`${key}:flap`);
      b.anims.setProgress(Math.random());
      this.objects.push(b);
      this.wander(b, w, h);
    }

    // Glints on open water.
    const deepWater: Array<[number, number]> = [];
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        let deep = true;
        for (let dy = -1; dy <= 1 && deep; dy++) {
          for (let dx = -1; dx <= 1 && deep; dx++) deep = groundAt(map, tx + dx, ty + dy) === Ground.Water;
        }
        if (deep) deepWater.push([tx, ty]);
      }
    }
    if (deepWater.length) {
      this.timers.push(
        scene.time.addEvent({
          delay: 350,
          loop: true,
          callback: () => {
            const [tx, ty] = deepWater[Math.floor(Math.random() * deepWater.length)];
            const s = scene.add
              .image(tx * TILE + Math.random() * TILE, ty * TILE + Math.random() * TILE, TEX.sparkle)
              .setDepth(DEPTH.groundDecal + 1)
              .setAlpha(0)
              .setScale(0.4);
            scene.tweens.add({
              targets: s,
              alpha: 0.9,
              scale: 1,
              duration: 450,
              yoyo: true,
              ease: 'Sine.InOut',
              onComplete: () => s.destroy(),
            });
          },
        }),
      );
    }
  }

  destroy(): void {
    this.timers.forEach((t) => t.remove());
    this.objects.forEach((o) => o.destroy());
    this.timers = [];
    this.objects = [];
  }

  private wander(b: Phaser.GameObjects.Sprite, w: number, h: number): void {
    if (!b.active) return;
    const tx = Phaser.Math.Clamp(b.x + Phaser.Math.Between(-70, 70), 3 * TILE, w - 3 * TILE);
    const ty = Phaser.Math.Clamp(b.y + Phaser.Math.Between(-50, 50), 3 * TILE, h - 3 * TILE);
    const dist = Phaser.Math.Distance.Between(b.x, b.y, tx, ty);
    b.setFlipX(tx < b.x);
    this.scene.tweens.add({
      targets: b,
      x: tx,
      y: ty,
      duration: Math.max(800, (dist / 18) * 1000),
      ease: 'Sine.InOut',
      delay: Phaser.Math.Between(0, 1500),
      onComplete: () => this.wander(b, w, h),
    });
  }
}
