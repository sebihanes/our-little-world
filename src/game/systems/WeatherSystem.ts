import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { DEPTH } from '../depth';
import { GameEvent, gameEvents } from '../events';
import { calendarNow, festivalsOn } from '../time/calendar';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightingSystem } from './LightingSystem';

/**
 * Rain, storms and drifting cloud shadows. Intensity comes from the shared weather clock,
 * so both players are rained on together. Weather only exists outdoors.
 */
export class WeatherSystem implements GameSystem {
  readonly id = 'weather';
  private ctx!: WorldContext;
  private rain!: Phaser.GameObjects.Particles.ParticleEmitter;
  private snow!: Phaser.GameObjects.Particles.ParticleEmitter;
  private winter = false;
  private winterCheckedAt = -Infinity;
  private wasSnowing = false;
  private splashes!: Phaser.GameObjects.Particles.ParticleEmitter;
  private clouds: Phaser.GameObjects.Image[] = [];
  private nextStrike = 0;
  private dim!: Phaser.GameObjects.Rectangle;
  private readonly rainArea = new Phaser.Geom.Rectangle(0, 0, 1, 1);
  private readonly splashArea = new Phaser.Geom.Rectangle(0, 0, 1, 1);

  constructor(private readonly lighting: LightingSystem) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { scene, map } = ctx;

    this.rain = scene.add.particles(0, 0, TEX.raindrop, {
      lifespan: 700,
      speedY: { min: 240, max: 300 },
      speedX: { min: -30, max: -10 },
      alpha: { start: 0.9, end: 0.6 },
      frequency: 30,
      quantity: 0,
      emitting: false,
    });
    this.rain.setDepth(DEPTH.weather);
    this.rain.addEmitZone({ type: 'random', source: this.rainArea, quantity: 1 } as Phaser.Types.GameObjects.Particles.EmitZoneData);

    this.snow = scene.add.particles(0, 0, TEX.snowflake, {
      lifespan: 5200,
      speedY: { min: 18, max: 34 },
      speedX: { min: -12, max: 12 },
      scale: { min: 0.5, max: 1 },
      alpha: { start: 0.95, end: 0.2 },
      rotate: { min: 0, max: 360 },
      frequency: 60,
      quantity: 0,
      emitting: false,
    });
    this.snow.setDepth(DEPTH.weather);
    this.snow.addEmitZone({ type: 'random', source: this.rainArea, quantity: 1 } as Phaser.Types.GameObjects.Particles.EmitZoneData);

    this.splashes = scene.add.particles(0, 0, TEX.splash, {
      lifespan: 260,
      scale: { start: 0.5, end: 1.2 },
      alpha: { start: 0.8, end: 0 },
      frequency: 40,
      quantity: 0,
      emitting: false,
    });
    this.splashes.setDepth(DEPTH.groundDecal + 2);
    this.splashes.addEmitZone({ type: 'random', source: this.splashArea, quantity: 1 } as Phaser.Types.GameObjects.Particles.EmitZoneData);

    const ow = map.zones.overworld.bounds;
    for (let i = 0; i < 7; i++) {
      const c = scene.add
        .image(Math.random() * ow.w, Math.random() * ow.h, TEX.cloud)
        .setDepth(DEPTH.light - 2)
        .setScale(1.6 + Math.random() * 1.6, 1.3 + Math.random() * 1.2)
        .setAlpha(0);
      this.clouds.push(c);
    }

    // a cool, desaturating veil while it rains
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x40506a, 0).setOrigin(0).setDepth(DEPTH.light - 1);
  }

  update(time: number, delta: number): void {
    const { env } = this.ctx;
    const outdoors = env.zone === 'overworld';
    const w = env.weather;
    const v = env.view;
    if (env.now - this.winterCheckedAt > 60_000) {
      this.winterCheckedAt = env.now;
      this.winter = festivalsOn(calendarNow(env.now)).some((f) => f.snow);
    }
    // in winter the rain falls as snow, and grey days bring a light flurry
    const snowAmount = this.winter && outdoors ? Math.min(1, Math.max(w.rain, w.clouds > 0.5 ? (w.clouds - 0.5) * 1.4 : 0)) : 0;
    const rain = outdoors && !this.winter ? w.rain : 0;
    if (snowAmount > 0.05) {
      this.snow.emitting = true;
      this.snow.setPosition(v.x - 40, v.y - 60);
      this.rainArea.setSize(v.width + 80, v.height + 40);
      this.snow.quantity = Math.max(1, Math.round((snowAmount * (env.lowPower ? 0.5 : 1) * (v.width * v.height)) / 14000));
      this.snow.speedX = w.wind * 25;
      if (!this.wasSnowing) gameEvents.emit(GameEvent.Hint, 'It’s snowing ❄');
      this.wasSnowing = true;
    } else {
      this.snow.emitting = false;
      if (snowAmount < 0.01) this.wasSnowing = false;
    }

    // rain covers the view plus a margin upwind
    const density = rain * (env.lowPower ? 0.55 : 1);
    if (density > 0.02) {
      this.rain.emitting = true;
      this.rain.setPosition(v.x - 60, v.y - 80);
      this.rainArea.setSize(v.width + 160, v.height + 40);
      this.rain.quantity = Math.max(1, Math.round(density * (v.width * v.height) / 9000));
      this.rain.frequency = 30;
      this.rain.speedX = -20 + w.wind * 60;
      this.splashes.emitting = true;
      this.splashes.setPosition(v.x, v.y);
      this.splashArea.setSize(v.width, v.height);
      this.splashes.quantity = Math.max(1, Math.round(density * 4));
    } else {
      this.rain.emitting = false;
      this.splashes.emitting = false;
    }
    this.dim.setPosition(v.x - 4, v.y - 4).setSize(v.width + 8, v.height + 8);
    this.dim.setFillStyle(this.winter ? 0x8a98b8 : 0x40506a, this.winter ? snowAmount * 0.12 : rain * 0.18);

    // storms: lightning flashes now and then
    if (outdoors && w.storm) {
      if (this.nextStrike === 0) this.nextStrike = time + 4000 + Math.random() * 8000;
      if (time > this.nextStrike) {
        this.lighting.strike();
        this.ctx.scene.cameras.main.shake(120, 0.0015);
        this.nextStrike = time + 6000 + Math.random() * 14000;
      }
    } else this.nextStrike = 0;

    // cloud shadows drift with the wind and wrap around the overworld
    const ow = this.ctx.map.zones.overworld.bounds;
    const targetAlpha = outdoors ? 0.1 + w.clouds * 0.22 : 0;
    const dt = delta / 1000;
    const speed = 6 + Math.abs(w.wind) * 14;
    const dir = w.wind >= 0 ? 1 : -1;
    this.clouds.forEach((c, i) => {
      const visibleShare = i / this.clouds.length < w.clouds + 0.25 ? 1 : 0;
      c.x += dir * speed * dt;
      c.y += speed * 0.25 * dt;
      if (c.x > ow.w + 260) c.x = -260;
      if (c.x < -260) c.x = ow.w + 260;
      if (c.y > ow.h + 160) c.y = -160;
      const a = targetAlpha * visibleShare;
      c.setAlpha(c.alpha + (a - c.alpha) * Math.min(1, dt * 0.8));
    });
  }

  destroy(): void {
    this.rain.destroy();
    this.snow.destroy();
    this.splashes.destroy();
    this.dim.destroy();
    this.clouds.forEach((c) => c.destroy());
  }
}
