import Phaser from 'phaser';
import { BUTTERFLY_COLORS, LEAF_COLORS, TEX } from '../art/textures';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { Ground } from '../world/ground';
import { Region, type RegionId } from '../world/regions';
import { groundAt, regionAt } from '../world/worldMap';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

/**
 * Purely cosmetic life around the camera: butterflies by day, fireflies at night, birds and
 * seagulls, falling leaves and petals, forest spores, fish jumping, water glints, chimney
 * smoke and cave drips. Local-only on purpose; none of it needs to match between players.
 */

interface Critter {
  sprite: Phaser.GameObjects.Sprite;
  vx: number;
  vy: number;
  t: number;
  light?: LightSource;
}

const DAY_REGIONS = new Set<RegionId>([Region.Meadow, Region.Garden, Region.Countryside, Region.Home, Region.Farm, Region.Island, Region.Lake]);
const NIGHT_REGIONS = new Set<RegionId>([Region.Forest, Region.Meadow, Region.Garden, Region.Lake, Region.Falls, Region.Countryside, Region.Island, Region.Home]);

export class AmbientSystem implements GameSystem {
  readonly id = 'ambient';
  private ctx!: WorldContext;
  private butterflies: Critter[] = [];
  private fireflies: Critter[] = [];
  private birds: Array<{ sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Sprite; vx: number; vy: number }> = [];
  private leaves!: Phaser.GameObjects.Particles.ParticleEmitter[];
  private petals!: Phaser.GameObjects.Particles.ParticleEmitter;
  private spores!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smoke: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private drips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private motes!: Phaser.GameObjects.Particles.ParticleEmitter;
  private nextBirds = 0;
  private nextFish = 0;
  private glintAcc = 0;
  private removers: Array<() => void> = [];
  private readonly area = new Phaser.Geom.Rectangle(0, 0, 1, 1);

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { scene } = ctx;
    const n = ctx.env.lowPower ? 0.6 : 1;

    for (let i = 0; i < Math.round(9 * n); i++) {
      const key = TEX.butterfly(i % BUTTERFLY_COLORS.length);
      const s = scene.add.sprite(0, 0, key, '0').setDepth(DEPTH.light - 3).setVisible(false);
      s.play(`${key}:flap`);
      s.anims.setProgress(Math.random());
      this.butterflies.push({ sprite: s, vx: 0, vy: 0, t: Math.random() * 10 });
    }
    for (let i = 0; i < Math.round(26 * n); i++) {
      const s = scene.add.sprite(0, 0, TEX.firefly).setDepth(DEPTH.light + 2).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      const light: LightSource = { x: 0, y: 0, radius: 14, color: 0xd8ff8a, intensity: 0, seed: i * 13, enabled: false };
      this.removers.push(ctx.lights.addDynamic(light));
      this.fireflies.push({ sprite: s, vx: 0, vy: 0, t: Math.random() * 10, light });
    }

    const emitterBase = {
      x: 0,
      y: 0,
      emitZone: { type: 'random', source: this.area, quantity: 1 },
      emitting: false,
    } as const;
    this.leaves = LEAF_COLORS.map((_, i) =>
      scene.add
        .particles(0, 0, TEX.leaf(i), {
          ...emitterBase,
          lifespan: { min: 4000, max: 7000 },
          speedX: { min: 6, max: 18 },
          speedY: { min: 10, max: 18 },
          rotate: { start: 0, end: 300 },
          alpha: { start: 1, end: 0, ease: 'Quad.In' },
          frequency: 900,
        } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig)
        .setDepth(DEPTH.weather - 1),
    );
    this.petals = scene.add
      .particles(0, 0, TEX.petal, {
        ...emitterBase,
        lifespan: { min: 5000, max: 8000 },
        speedX: { min: 8, max: 20 },
        speedY: { min: 5, max: 12 },
        rotate: { start: 0, end: 360 },
        alpha: { start: 0.95, end: 0, ease: 'Quad.In' },
        frequency: 260,
      } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig)
      .setDepth(DEPTH.weather - 1);
    this.spores = scene.add
      .particles(0, 0, TEX.spore, {
        ...emitterBase,
        lifespan: { min: 3000, max: 6000 },
        speedX: { min: -5, max: 5 },
        speedY: { min: -10, max: -3 },
        alpha: { start: 0, end: 0, ease: 'Sine.InOut' },
        frequency: 220,
      } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig)
      .setDepth(DEPTH.light + 2)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.spores.ops.alpha.loadConfig({ alpha: { values: [0, 0.9, 0.9, 0] } } as never);
    this.drips = scene.add
      .particles(0, 0, TEX.sparkle, {
        ...emitterBase,
        lifespan: 1600,
        scale: { start: 0.5, end: 0.1 },
        alpha: { start: 0.9, end: 0 },
        speedY: { min: -4, max: 4 },
        tint: [0x9fe6ff, 0xffb8e6, 0xffffff],
        frequency: 160,
      } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig)
      .setDepth(DEPTH.light + 2)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.motes = scene.add
      .particles(0, 0, TEX.spore, {
        ...emitterBase,
        lifespan: 5000,
        speedX: { min: -3, max: 3 },
        speedY: { min: -3, max: 3 },
        alpha: { start: 0.5, end: 0 },
        tint: 0xfff2d0,
        frequency: 400,
      } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig)
      .setDepth(DEPTH.light + 2);

    // chimney smoke at the cottage and the village houses
    for (const o of ctx.map.objects) {
      const chimney =
        o.type === 'cottage' ? { dx: 30, dy: -100 } : o.type === 'villageHouseA' ? { dx: 18, dy: -70 } : o.type === 'villageHouseB' ? { dx: -16, dy: -70 } : null;
      if (!chimney) continue;
      const e = scene.add
        .particles(o.x + chimney.dx, o.y + chimney.dy, TEX.smoke, {
          lifespan: { min: 2600, max: 3800 },
          speedY: { min: -14, max: -8 },
          speedX: { min: 2, max: 7 },
          scale: { start: 0.7, end: 1.8 },
          alpha: { start: 0.55, end: 0 },
          frequency: 520,
        })
        .setDepth(o.y + 1);
      this.smoke.push(e);
    }
  }

  update(time: number, delta: number): void {
    const { env } = this.ctx;
    const dt = delta / 1000;
    const v = env.view;
    const outdoors = env.zone === 'overworld';
    const raining = env.weather.rain > 0.3;
    const night = env.sky.darkness > 0.42;
    const region = env.region;

    this.area.setTo(v.x - 40, v.y - 30, v.width + 40, v.height + 20);

    // ---- butterflies
    const wantButterflies = outdoors && !night && !raining;
    for (const b of this.butterflies) {
      const s = b.sprite;
      if (!wantButterflies) {
        s.setVisible(false);
        continue;
      }
      const off = s.x < v.x - 80 || s.x > v.x + v.width + 80 || s.y < v.y - 80 || s.y > v.y + v.height + 80;
      if (!s.visible || off) {
        const p = this.randomSpot(DAY_REGIONS, (g) => g === Ground.Grass || g === Ground.FlowerBed);
        if (!p) continue;
        s.setPosition(p.x, p.y).setVisible(true).setAlpha(0);
      }
      b.t += dt;
      s.setAlpha(Math.min(1, s.alpha + dt));
      b.vx += (Math.random() - 0.5) * 60 * dt;
      b.vy += (Math.random() - 0.5) * 60 * dt;
      b.vx = Phaser.Math.Clamp(b.vx, -22, 22);
      b.vy = Phaser.Math.Clamp(b.vy, -16, 16);
      s.x += b.vx * dt;
      s.y += (b.vy + Math.sin(b.t * 6) * 10) * dt;
      s.setFlipX(b.vx < 0);
    }

    // ---- fireflies
    const wantFireflies = outdoors && night && env.weather.rain < 0.5;
    for (const f of this.fireflies) {
      const s = f.sprite;
      const l = f.light!;
      if (!wantFireflies) {
        s.setVisible(false);
        l.enabled = false;
        continue;
      }
      const off = s.x < v.x - 40 || s.x > v.x + v.width + 40 || s.y < v.y - 40 || s.y > v.y + v.height + 40;
      if (!s.visible || off) {
        const p = this.randomSpot(NIGHT_REGIONS, (g) => g === Ground.Grass || g === Ground.Water || g === Ground.FlowerBed);
        if (!p) continue;
        s.setPosition(p.x, p.y - 8).setVisible(true);
      }
      f.t += dt;
      f.vx = Math.sin(f.t * 0.9 + l.seed) * 10;
      f.vy = Math.cos(f.t * 1.3 + l.seed) * 7;
      s.x += f.vx * dt;
      s.y += f.vy * dt;
      const glow = 0.35 + 0.65 * Math.max(0, Math.sin(f.t * 2.2 + l.seed));
      s.setAlpha(glow);
      l.enabled = true;
      l.x = s.x;
      l.y = s.y;
      l.intensity = glow * 0.55;
    }

    // ---- birds
    if (outdoors && !night && !raining && time > this.nextBirds) {
      this.nextBirds = time + 14000 + Math.random() * 16000;
      this.spawnFlock(region === Region.Beach || region === Region.Island ? 1 : 0);
    }
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i];
      b.sprite.x += b.vx * dt;
      b.sprite.y += b.vy * dt;
      b.shadow.setPosition(b.sprite.x + 18, b.sprite.y + 46);
      if (b.sprite.x < v.x - 160 || b.sprite.x > v.x + v.width + 160) {
        b.sprite.destroy();
        b.shadow.destroy();
        this.birds.splice(i, 1);
      }
    }

    // ---- particles that depend on the region
    const inForest = outdoors && (region === Region.Forest || region === Region.Falls);
    const inVillage = outdoors && region === Region.Village;
    this.leaves.forEach((e, i) => {
      e.emitting = (inForest && i !== 3) || (inVillage && i !== 2);
      e.frequency = env.lowPower ? 1400 : 800;
      e.speedX = 6 + env.weather.wind * 14;
    });
    this.petals.emitting = outdoors && (region === Region.Garden || region === Region.Island || region === Region.Meadow || region === Region.Home);
    this.spores.emitting = outdoors && region === Region.Forest;
    this.spores.frequency = night ? 120 : 380;
    this.drips.emitting = env.zone === 'cave';
    this.motes.emitting = env.zone === 'house' && !night;
    for (const e of this.smoke) e.emitting = outdoors;

    // ---- water glints, stronger and golden at sunset
    if (outdoors) {
      this.glintAcc += delta;
      const every = 260 - env.sky.golden * 160;
      while (this.glintAcc > every) {
        this.glintAcc -= every;
        this.glint(env.sky.golden);
      }
      if (time > this.nextFish && !night) {
        this.nextFish = time + 5000 + Math.random() * 7000;
        this.fishJump();
      }
    }
  }

  private randomSpot(regions: Set<RegionId>, ground: (g: number) => boolean): { x: number; y: number } | null {
    const { view } = this.ctx.env;
    const map = this.ctx.map;
    for (let k = 0; k < 8; k++) {
      const x = view.x + Math.random() * view.width;
      const y = view.y + Math.random() * view.height;
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (regions.has(regionAt(map, tx, ty)) && ground(groundAt(map, tx, ty))) return { x, y };
    }
    return null;
  }

  private spawnFlock(kind: number): void {
    const { scene, env } = this.ctx;
    const v = env.view;
    const fromLeft = Math.random() < 0.5;
    const count = 3 + Math.floor(Math.random() * 3);
    const baseY = v.y + v.height * (0.15 + Math.random() * 0.6);
    const vx = (fromLeft ? 1 : -1) * (46 + Math.random() * 20);
    const vy = (Math.random() - 0.5) * 12;
    for (let i = 0; i < count; i++) {
      const x = (fromLeft ? v.x - 40 : v.x + v.width + 40) - Math.sign(vx) * i * 14;
      const y = baseY + (i % 2 ? 8 : -6) * Math.ceil(i / 2);
      const key = TEX.bird(kind);
      const sprite = scene.add.sprite(x, y, key, '0').setDepth(DEPTH.weather - 2).setFlipX(vx < 0);
      sprite.play(`${key}:flap`);
      sprite.anims.setProgress(Math.random());
      const shadow = scene.add.sprite(x + 18, y + 46, key, '0').setDepth(DEPTH.groundDecal + 3).setTint(0x000000).setAlpha(0.18);
      shadow.play(`${key}:flap`);
      this.birds.push({ sprite, shadow, vx, vy });
    }
  }

  private glint(golden: number): void {
    const p = this.randomSpot(
      new Set([Region.Lake, Region.Beach, Region.Island, Region.Falls, Region.Countryside, Region.Farm]),
      (g) => g === Ground.Water || g === Ground.Sea,
    );
    if (!p) return;
    const s = this.ctx.scene.add
      .image(p.x, p.y, TEX.sparkle)
      .setDepth(DEPTH.groundDecal + 1)
      .setAlpha(0)
      .setScale(0.4)
      .setTint(golden > 0.3 ? 0xffd9a0 : 0xffffff);
    this.ctx.scene.tweens.add({ targets: s, alpha: 0.9, scale: 1, duration: 420, yoyo: true, ease: 'Sine.InOut', onComplete: () => s.destroy() });
  }

  private fishJump(): void {
    const p = this.randomSpot(new Set([Region.Lake]), (g) => g === Ground.Water);
    if (!p) return;
    const { scene } = this.ctx;
    const ripple = scene.add.image(p.x, p.y, TEX.ripple).setDepth(DEPTH.groundDecal + 2).setAlpha(0.9);
    scene.tweens.add({ targets: ripple, scale: 2.2, alpha: 0, duration: 1400, onComplete: () => ripple.destroy() });
    const fish = scene.add.image(p.x - 6, p.y, TEX.fish).setDepth(p.y + 2);
    scene.tweens.add({ targets: fish, x: p.x + 8, duration: 520, onComplete: () => fish.destroy() });
    scene.tweens.add({ targets: fish, y: p.y - 12, angle: 60, duration: 260, yoyo: true, ease: 'Sine.Out' });
    scene.time.delayedCall(520, () => {
      const r2 = scene.add.image(p.x + 8, p.y, TEX.ripple).setDepth(DEPTH.groundDecal + 2).setAlpha(0.8);
      scene.tweens.add({ targets: r2, scale: 1.8, alpha: 0, duration: 1100, onComplete: () => r2.destroy() });
    });
  }

  destroy(): void {
    this.removers.forEach((r) => r());
    this.butterflies.forEach((b) => b.sprite.destroy());
    this.fireflies.forEach((f) => f.sprite.destroy());
    this.birds.forEach((b) => {
      b.sprite.destroy();
      b.shadow.destroy();
    });
    this.leaves.forEach((e) => e.destroy());
    this.petals.destroy();
    this.spores.destroy();
    this.drips.destroy();
    this.motes.destroy();
    this.smoke.forEach((e) => e.destroy());
  }
}
