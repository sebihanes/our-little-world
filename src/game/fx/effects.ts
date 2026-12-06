import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { DEPTH } from '../depth';

/** Short-lived visual effects shared by the couple, sky and celebration systems. */

const FIREWORK_COLORS = [0xff6a8a, 0xffd25a, 0x7ad8ff, 0xb48aff, 0x8affb0, 0xffffff];

function burst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  texture: string,
  config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig,
  count: number,
  depth: number,
): void {
  if (count <= 0) return;
  const e = scene.add.particles(x, y, texture, { ...config, emitting: false }).setDepth(depth);
  e.explode(count);
  scene.time.delayedCall(((config.lifespan as number) ?? 1200) + 300, () => e.destroy());
}

/** A burst of little hearts, e.g. for a hug. */
export function heartBurst(scene: Phaser.Scene, x: number, y: number, count = 10): void {
  burst(
    scene,
    x,
    y,
    TEX.heartSpark,
    {
      speed: { min: 18, max: 46 },
      angle: { min: 200, max: 340 },
      gravityY: -10,
      lifespan: 1300,
      scale: { start: 1, end: 0.4 },
      alpha: { start: 1, end: 0 },
    },
    count,
    DEPTH.overlay - 2,
  );
}

/** Hearts drifting slowly upwards from a point, e.g. for a kiss. */
export function floatHearts(scene: Phaser.Scene, x: number, y: number, count = 5): void {
  for (let i = 0; i < count; i++) {
    const h = scene.add
      .image(x + Phaser.Math.Between(-5, 5), y, TEX.heartSpark)
      .setDepth(DEPTH.overlay - 2)
      .setAlpha(0);
    scene.tweens.add({
      targets: h,
      y: y - 22 - Math.random() * 12,
      x: h.x + Phaser.Math.Between(-8, 8),
      alpha: { from: 1, to: 0 },
      scale: { from: 0.6, to: 1.1 },
      delay: i * 160,
      duration: 1400,
      ease: 'Sine.Out',
      onComplete: () => h.destroy(),
    });
  }
}

/** Music notes floating up from a dancer. */
export function musicNotes(scene: Phaser.Scene, x: number, y: number, count = 4, tint = 0xe8716a): void {
  for (let i = 0; i < count; i++) {
    const n = scene.add
      .image(x + Phaser.Math.Between(-8, 8), y, TEX.note)
      .setTint(i % 2 ? tint : 0x8a64c8)
      .setDepth(DEPTH.overlay - 2)
      .setAlpha(0);
    scene.tweens.add({
      targets: n,
      y: y - 18 - Math.random() * 10,
      x: n.x + Phaser.Math.Between(-10, 10),
      alpha: { from: 1, to: 0 },
      delay: i * 280,
      duration: 1200,
      ease: 'Sine.Out',
      onComplete: () => n.destroy(),
    });
  }
}

/** A little sparkle pop (wishes, album finds). */
export function sparklePop(scene: Phaser.Scene, x: number, y: number, tint = 0xfff2b0, count = 12): void {
  burst(
    scene,
    x,
    y,
    TEX.sparkle,
    {
      speed: { min: 20, max: 60 },
      lifespan: 700,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      blendMode: Phaser.BlendModes.ADD,
    },
    count,
    DEPTH.overlay - 1,
  );
}

/**
 * Rockets that rise from (x, y) and burst in colour. `spread` is how far apart the bursts are;
 * it all sits above the night overlay so it glows.
 */
export function fireworks(scene: Phaser.Scene, x: number, y: number, rockets = 5, spread = 70): void {
  for (let i = 0; i < rockets; i++) {
    scene.time.delayedCall(i * 380 + Math.random() * 220, () => {
      if (!scene.sys.isActive()) return;
      const tx = x + Phaser.Math.Between(-spread, spread);
      const ty = y - 60 - Math.random() * 60;
      const color = Phaser.Utils.Array.GetRandom(FIREWORK_COLORS) as number;
      const rocket = scene.add
        .image(x + Phaser.Math.Between(-6, 6), y, TEX.sparkle)
        .setTint(0xfff2c4)
        .setScale(0.6)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(DEPTH.weather + 2);
      scene.tweens.add({
        targets: rocket,
        x: tx,
        y: ty,
        duration: 650 + Math.random() * 200,
        ease: 'Quad.Out',
        onComplete: () => {
          rocket.destroy();
          burst(
            scene,
            tx,
            ty,
            TEX.sparkle,
            {
              speed: { min: 30, max: 95 },
              gravityY: 35,
              lifespan: 1300,
              scale: { start: 1.8, end: 0.2 },
              alpha: { start: 1, end: 0 },
              tint: color,
              blendMode: Phaser.BlendModes.ADD,
            },
            40,
            DEPTH.weather + 2,
          );
          burst(
            scene,
            tx,
            ty,
            TEX.heartSpark,
            { speed: { min: 8, max: 28 }, lifespan: 1000, scale: { start: 0.8, end: 0 }, alpha: { start: 1, end: 0 } },
            Math.random() < 0.4 ? 5 : 0,
            DEPTH.weather + 3,
          );
        },
      });
    });
  }
}
