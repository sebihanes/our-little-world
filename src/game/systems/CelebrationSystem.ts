import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { play } from '../audio/sfx';
import { DEPTH } from '../depth';
import { GameEvent, gameEvents } from '../events';
import { fireworks, floatHearts } from '../fx/effects';
import { anniversaryOn, calendarNow, festivalsOn, type Anniversary, type Festival } from '../time/calendar';
import { OBJECTS, type ObjectType } from '../world/objectCatalog';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

const GARLAND_HOUSES = new Set<ObjectType>(['cottage', 'cabin', 'villageHouseA', 'villageHouseB', 'bakery', 'flowerShop', 'generalStore', 'cafe', 'barn']);

/**
 * Calendar magic: fairy lights in winter, hearts on Valentine's Day, fireworks on holidays and on
 * the world's anniversaries, and a rainbow after the rain. Purely local and derived from the
 * date and the shared weather, so both players see the same thing.
 */
export class CelebrationSystem implements GameSystem {
  readonly id = 'celebration';
  private ctx!: WorldContext;
  private festivals: Festival[] = [];
  private anniversary: Anniversary | null = null;
  private dayChecked = '';
  private garland: Array<{ bulb: Phaser.GameObjects.Image; light: LightSource; phase: number }> = [];
  private removers: Array<() => void> = [];
  private nextFirework = 0;
  private heartAcc = 0;
  private rainbow!: Phaser.GameObjects.Image;
  private rainbowUntil = 0;
  private wasRaining = false;

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    this.rainbow = ctx.scene.add.image(0, 0, TEX.rainbow).setOrigin(0.5, 1).setDepth(DEPTH.light + 1).setAlpha(0).setVisible(false);
    this.refreshDay(true);
  }

  /** Re-evaluates the date once a minute (festivals start at midnight, even mid-session). */
  private refreshDay(force = false): void {
    const today = calendarNow(this.ctx.env.now);
    const key = today.toDateString();
    if (!force && key === this.dayChecked) return;
    this.dayChecked = key;
    const before = this.festivals.map((f) => f.id).join();
    this.festivals = festivalsOn(today);
    if (force || before !== this.festivals.map((f) => f.id).join()) this.buildGarlands();
    for (const f of this.festivals) this.announceOnce(`fest-${f.id}`, key, () => gameEvents.emit(GameEvent.Celebrate, { kind: 'festival', title: f.title, lines: f.lines }));
    this.checkAnniversary();
  }

  private checkAnniversary(): void {
    const created = this.ctx.network.worldCreatedAt();
    if (!created) return;
    const today = calendarNow(this.ctx.env.now);
    this.anniversary = anniversaryOn(created, today);
    const a = this.anniversary;
    if (!a) return;
    this.announceOnce('anniv', today.toDateString(), () =>
      gameEvents.emit(GameEvent.Celebrate, {
        kind: 'anniversary',
        title: `Happy ${a.label} in your little world! 🎉`,
        lines: [`${a.days} days ago you planted the first seed of this world.`, 'Tonight the sky celebrates with fireworks.'],
      }),
    );
  }

  private announceOnce(id: string, day: string, fn: () => void): void {
    const key = `olw-${id}-${this.ctx.network.worldId}`;
    try {
      if (localStorage.getItem(key) === day) return;
      localStorage.setItem(key, day);
    } catch {
      // without storage it shows once per session
    }
    fn();
  }

  private buildGarlands(): void {
    this.garland.forEach((g) => g.bulb.destroy());
    this.removers.forEach((r) => r());
    this.garland = [];
    this.removers = [];
    const colors = this.festivals.find((f) => f.lights)?.lights;
    if (!colors) return;
    const { scene, map, lights } = this.ctx;
    let i = 0;
    for (const o of map.objects) {
      if (!GARLAND_HOUSES.has(o.type)) continue;
      const def = OBJECTS[o.type];
      const c = def.colliders?.[0];
      if (!c) continue;
      const span = c.w - 6;
      const y0 = o.y - c.h - 6;
      const n = Math.max(4, Math.round(span / 9));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const x = o.x - span / 2 + span * t;
        const y = y0 + Math.sin(Math.PI * t) * 4;
        const color = colors[i++ % colors.length];
        const bulb = scene.add.image(x, y, TEX.bulb).setTint(color).setDepth(o.y + 1);
        const light: LightSource = { x, y, radius: 9, color, intensity: 0.7, seed: i * 3.1, flicker: true };
        this.removers.push(lights.addDynamic(light));
        this.garland.push({ bulb, light, phase: i * 0.7 });
      }
    }
  }

  update(_time: number, delta: number): void {
    const { env, scene } = this.ctx;
    if (Math.floor(env.now / 60_000) !== Math.floor((env.now - delta) / 60_000) || !this.anniversary) {
      // cheap: string compare once a minute, and keep trying until the creation date is known
      if (!this.anniversary && Math.random() < 0.02) this.checkAnniversary();
      this.refreshDay();
    }

    // twinkle
    for (const g of this.garland) {
      const on = 0.55 + 0.45 * Math.sin(env.now / 450 + g.phase);
      g.bulb.setAlpha(0.7 + on * 0.3);
      g.light.intensity = env.sky.darkness > 0.3 ? 0.35 + on * 0.45 : 0;
    }

    const outdoors = env.zone === 'overworld';
    const night = env.sky.darkness > 0.45;
    const v = env.view;

    // fireworks on holidays and anniversaries
    const party = this.festivals.some((f) => f.fireworks) || !!this.anniversary;
    if (party && outdoors && night && env.weather.rain < 0.3) {
      if (env.now > this.nextFirework) {
        this.nextFirework = env.now + 4000 + Math.random() * 6000;
        fireworks(scene, v.x + v.width * (0.25 + Math.random() * 0.5), v.y + v.height * 0.55, 3 + Math.floor(Math.random() * 3), 60);
        scene.time.delayedCall(900, () => play('boom'));
      }
    }

    // hearts in the air on Valentine's
    if (this.festivals.some((f) => f.hearts) && outdoors) {
      this.heartAcc += delta;
      if (this.heartAcc > 900) {
        this.heartAcc = 0;
        floatHearts(scene, v.x + Math.random() * v.width, v.y + v.height * (0.3 + Math.random() * 0.6), 1);
      }
    }

    // a rainbow when the rain stops in daylight
    const raining = env.weather.rain > 0.25;
    if (this.wasRaining && env.weather.rain < 0.05 && !night && outdoors && !this.festivals.some((f) => f.snow)) {
      this.rainbowUntil = env.now + 50_000;
      gameEvents.emit(GameEvent.Hint, 'A rainbow! 🌈');
    }
    if (raining) this.wasRaining = true;
    else if (env.weather.rain < 0.05) this.wasRaining = false;
    const showRainbow = env.now < this.rainbowUntil && outdoors && !night;
    const target = showRainbow ? 0.42 : 0;
    const a = this.rainbow.alpha + (target - this.rainbow.alpha) * Math.min(1, delta / 1500);
    this.rainbow.setAlpha(a).setVisible(a > 0.01);
    if (a > 0.01) this.rainbow.setPosition(v.x + v.width * 0.62, v.y + v.height * 0.62).setScale(Math.max(0.8, v.width / 420));
  }

  destroy(): void {
    this.garland.forEach((g) => g.bulb.destroy());
    this.removers.forEach((r) => r());
    this.rainbow.destroy();
  }
}
