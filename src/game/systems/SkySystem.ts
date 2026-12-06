import Phaser from 'phaser';
import { hash2 } from '../art/pixel';
import { TEX } from '../art/textures';
import { play, unlockAudio } from '../audio/sfx';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { itemName } from '../economy/catalog';
import type { Couple } from '../economy/Couple';
import { GameEvent, gameEvents, type StarEvent } from '../events';
import { sparklePop } from '../fx/effects';
import { calendarNow } from '../time/calendar';
import type { FarmSystem } from './FarmSystem';
import type { GameSystem, WorldContext } from './GameSystem';

/** A normal night has a chance of a star every 75 s; Saturday nights bring a star shower. */
const SLOT_MS = 75_000;
const SHOWER_SLOT_MS = 9_000;
const FLIGHT_MS = 1600;
/** You can still wish a moment after the star is gone. */
const GRACE_MS = 2600;

export interface Star {
  /** Start of the star's slot, in seconds: unique per star, the same for both players. */
  slot: number;
  appear: number;
  shower: boolean;
  /** 0..1 values that shape the flight, identical on both screens. */
  u: number;
  v: number;
  dir: 1 | -1;
}

let forceStars = false;
/** Dev preview: a star in every slot. */
export function setForceStars(on: boolean): void {
  forceStars = on;
}

export function isShowerNight(serverMs: number): boolean {
  return calendarNow(serverMs).getDay() === 6;
}

/** The shooting star (if any) whose wish window contains `now`. Pure: depends on time only. */
export function starAt(now: number): Star | null {
  const shower = isShowerNight(now);
  const len = forceStars ? 6000 : shower ? SHOWER_SLOT_MS : SLOT_MS;
  const start = Math.floor(now / len) * len;
  const slot = Math.floor(start / 1000);
  const h = hash2(slot, 7, 4441);
  if (!shower && !forceStars && h > 0.5) return null;
  const appear = start + hash2(slot, 11, 4441) * (len - FLIGHT_MS - GRACE_MS);
  if (now < appear || now > appear + FLIGHT_MS + GRACE_MS) return null;
  return { slot, appear, shower, u: hash2(slot, 3, 77), v: hash2(slot, 5, 77), dir: hash2(slot, 9, 77) < 0.5 ? 1 : -1 };
}

/**
 * Shooting stars at night. They are computed from the server clock, so both of you see the
 * same star at the same moment, and a wish is one tiny write.
 */
export class SkySystem implements GameSystem {
  readonly id = 'sky';
  private ctx!: WorldContext;
  private head!: Phaser.GameObjects.Image;
  private trail!: Phaser.GameObjects.Graphics;
  private current: Star | null = null;
  private wishing = false;
  private lastEmit = '';
  private announcedShower = '';

  constructor(
    private readonly couple: Couple,
    private readonly farm: FarmSystem,
  ) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { scene } = ctx;
    this.head = scene.add.image(0, 0, TEX.star).setDepth(DEPTH.weather + 1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.trail = scene.add.graphics().setDepth(DEPTH.weather + 1).setBlendMode(Phaser.BlendModes.ADD);
    this.farm.addProvider({
      interactions: () => {
        const s = this.current;
        if (!s || this.wishing || this.couple.hasWished(s.slot)) return [];
        const { local } = this.ctx;
        return [{ label: 'Make a wish ✨', x: local.sprite.x, y: local.sprite.y, run: () => void this.wish() }];
      },
    });
    gameEvents.on(GameEvent.Wish, this.onUiWish, this);
  }

  private onUiWish(): void {
    void this.wish();
  }

  private visibleSky(): boolean {
    const { env } = this.ctx;
    return env.zone === 'overworld' && env.sky.darkness > 0.45 && env.weather.rain < 0.35;
  }

  update(): void {
    const { env } = this.ctx;
    const now = env.now;
    const star = this.visibleSky() ? starAt(now) : null;
    if (star && this.current?.slot !== star.slot) {
      play('star');
      this.firstStarHint();
      if (star.shower) this.announceShower();
    }
    this.current = star;
    this.draw(now);

    const ev: StarEvent | null = star ? { slot: star.slot, shower: star.shower, wished: this.couple.hasWished(star.slot) } : null;
    const sig = ev ? `${ev.slot}|${ev.wished}` : '';
    if (sig !== this.lastEmit) {
      this.lastEmit = sig;
      gameEvents.emit(GameEvent.Star, ev);
    }
  }

  private draw(now: number): void {
    const s = this.current;
    const t = s ? (now - s.appear) / FLIGHT_MS : 2;
    this.trail.clear();
    if (!s || t > 1) {
      this.head.setVisible(false);
      return;
    }
    const v = this.ctx.env.view;
    // the flight is laid out relative to each player's view, from the same random numbers
    const x0 = v.x + v.width * (s.dir > 0 ? 0.1 + s.u * 0.45 : 0.45 + s.u * 0.45);
    const y0 = v.y + 8 + s.v * v.height * 0.2;
    const len = Math.min(v.width * 0.5, 190);
    const ease = 1 - (1 - t) * (1 - t);
    const hx = x0 + s.dir * len * ease;
    const hy = y0 + len * 0.42 * ease;
    const fade = t > 0.8 ? (1 - t) / 0.2 : 1;
    this.head.setVisible(true).setPosition(hx, hy).setAlpha(fade);
    const tail = 46 * Math.min(1, t * 3);
    for (let i = 0; i < 8; i++) {
      const a = i / 8;
      const b = (i + 1) / 8;
      this.trail.lineStyle(2 - a * 1.5, 0xfff2c4, (1 - a) * 0.8 * fade);
      this.trail.lineBetween(hx - s.dir * tail * a, hy - tail * 0.42 * a, hx - s.dir * tail * b, hy - tail * 0.42 * b);
    }
  }

  private async wish(): Promise<void> {
    const s = this.current;
    if (!s || this.wishing || this.couple.hasWished(s.slot)) return;
    unlockAudio();
    this.wishing = true;
    const { local, remotes } = this.ctx;
    let together = false;
    for (const r of remotes()) {
      if (r.state.online && Math.hypot(r.character.x - local.sprite.x, r.character.y - local.sprite.y) < 6 * TILE) together = true;
    }
    const items = await this.couple.wish(s.slot, together, s.shower);
    this.wishing = false;
    if (!items) return;
    play('wish');
    sparklePop(this.ctx.scene, local.sprite.x, local.sprite.y - 14, 0xfff2b0, 16);
    local.character.showEmote('happy');
    const got = Object.entries(items)
      .map(([id, n]) => `${n} ${itemName(id)}`)
      .join(', ');
    gameEvents.emit(GameEvent.Toast, { text: `${together ? 'You wished together' : 'Your wish was heard'}: ${got}`, kind: 'good', icon: items.wishStar ? 'wishStar' : 'stardust' });
    this.lastEmit = '';
  }

  private firstStarHint(): void {
    try {
      if (localStorage.getItem('olw-star-hint')) return;
      localStorage.setItem('olw-star-hint', '1');
    } catch {
      return;
    }
    gameEvents.emit(GameEvent.Celebrate, {
      kind: 'wish',
      title: 'A shooting star! ✨',
      lines: ['Quick, make a wish: press E (or tap the star button) while it crosses the sky.', 'Wishing next to your partner counts for both of you.'],
    });
  }

  private announceShower(): void {
    const day = calendarNow(this.ctx.env.now).toDateString();
    if (this.announcedShower === day) return;
    this.announcedShower = day;
    try {
      if (localStorage.getItem('olw-shower') === day) return;
      localStorage.setItem('olw-shower', day);
    } catch {
      // still show it this session
    }
    gameEvents.emit(GameEvent.Celebrate, {
      kind: 'wish',
      title: 'A star shower is falling tonight',
      lines: ['Every Saturday night the sky rains stars. Make as many wishes as you can, together.'],
    });
  }

  destroy(): void {
    gameEvents.off(GameEvent.Wish, this.onUiWish, this);
    gameEvents.emit(GameEvent.Star, null);
    this.head.destroy();
    this.trail.destroy();
  }
}
