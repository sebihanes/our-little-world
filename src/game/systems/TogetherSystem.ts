import Phaser from 'phaser';
import { COUPLE_MOVES, type CoupleMove, type EmoteType } from '../../shared/types';
import { TEX } from '../art/textures';
import { play, unlockAudio } from '../audio/sfx';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { BOND_PERKS, perkLevel, type Couple } from '../economy/Couple';
import type { Character } from '../entities/Character';
import type { RemotePlayer } from '../entities/RemotePlayer';
import { GameEvent, gameEvents, type CompassEvent, type PanelEvent } from '../events';
import { fireworks, floatHearts, heartBurst, musicNotes } from '../fx/effects';
import type { LightSource } from './LightRegistry';
import { zoneAt } from '../world/worldMap';
import type { GameSystem, WorldContext } from './GameSystem';

/** Within this distance (px) you count as "together". */
const TOGETHER_PX = 6 * TILE;
/** Couple moves land on the partner within this distance. */
const CLOSE_PX = 34;
const BOND_TICK_MS = 10_000;
const MOVE_KEYS: Array<[string, CoupleMove]> = [
  ['H', 'hug'],
  ['K', 'kiss'],
  ['N', 'dance'],
  ['F', 'fireworks'],
];
const ZONE_NAMES: Record<string, string> = { house: 'at home, inside', cave: 'in Moonstone Cave' };

/**
 * The couple layer of the world: hugs, kisses, dances and fireworks (unlocked by the bond),
 * hearts when you're close, the bond growing while you spend time together, the compass that
 * points to your partner and the "call" that asks them to come over.
 */
export class TogetherSystem implements GameSystem {
  readonly id = 'together';
  private ctx!: WorldContext;
  private uiBusy = false;
  private togetherMs = 0;
  private heartAcc = 0;
  private trailAcc = 0;
  private compassAcc = 0;
  private lastCompass = '';
  private moveCooldown = new Map<string, number>();
  private lastRemoteEmote = new Map<string, number>();
  private glow: LightSource[] = [];
  private removers: Array<() => void> = [];

  constructor(private readonly couple: Couple) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const kb = ctx.scene.input.keyboard;
    if (kb) {
      for (const [key, move] of MOVE_KEYS) kb.on(`keydown-${key}`, () => this.tryMove(move));
      kb.on('keydown-G', () => this.call());
      kb.on('keydown-L', () => !this.uiBusy && gameEvents.emit(GameEvent.OpenPanel, { panel: 'us' } satisfies PanelEvent));
    }
    gameEvents.on(GameEvent.UiBusy, this.onUiBusy, this);
    gameEvents.on(GameEvent.Emote, this.onUiEmote, this);
    for (let i = 0; i < 2; i++) {
      const light: LightSource = { x: 0, y: 0, radius: 26, color: 0xffc8e0, intensity: 0, seed: 40 + i, enabled: false };
      this.glow.push(light);
      this.removers.push(ctx.lights.addDynamic(light));
    }
  }

  private onUiBusy(busy: boolean): void {
    this.uiBusy = busy;
  }

  /** The emote bar also sends couple moves and calls. */
  private onUiEmote(type: EmoteType): void {
    if ((COUPLE_MOVES as readonly string[]).includes(type)) this.tryMove(type as CoupleMove, true);
    else if (type === 'call') this.call(true);
  }

  private partner(): RemotePlayer | null {
    for (const r of this.ctx.remotes()) if (r.state.online) return r;
    return null;
  }

  private partnerDistance(): number {
    const p = this.partner();
    if (!p) return Infinity;
    const { local, map } = this.ctx;
    if (zoneAt(map, p.character.x, p.character.y) !== this.ctx.env.zone) return Infinity;
    return Math.hypot(p.character.x - local.sprite.x, p.character.y - local.sprite.y);
  }

  // ---------------------------------------------------------------- couple moves

  private tryMove(move: CoupleMove, fromUi = false): void {
    if (this.uiBusy && !fromUi) return;
    unlockAudio();
    const need = perkLevel(move);
    if (this.couple.bondLevel < need) {
      const perk = BOND_PERKS.find((p) => p.id === move);
      gameEvents.emit(GameEvent.Toast, { text: `${perk?.name ?? move} unlocks at bond level ${need}. Spend time together to grow your bond.`, kind: 'info' });
      return;
    }
    const { local, network } = this.ctx;
    local.character.showEmote(move);
    network.sendEmote(move);
    const close = this.partnerDistance() < CLOSE_PX;
    this.playMove(local.character, move, close ? this.partner()?.character ?? null : null);
    // the bond grows from moves shared with the partner, not from spamming them
    const now = this.ctx.env.now;
    if (close && (this.moveCooldown.get(move) ?? 0) < now) {
      this.moveCooldown.set(move, now + 30_000);
      this.couple.addBond(3);
    }
  }

  /** The effect of a move done by `who`; stronger when it lands on `other`. */
  private playMove(who: Character, move: CoupleMove, other: Character | null): void {
    const { scene } = this.ctx;
    const mx = other ? (who.x + other.x) / 2 : who.x;
    const my = other ? (who.y + other.y) / 2 : who.y;
    if (move === 'hug') {
      play('pop');
      heartBurst(scene, mx, my - 14, other ? 14 : 6);
      this.squeeze(who);
      if (other) this.squeeze(other);
    } else if (move === 'kiss') {
      play('pop');
      floatHearts(scene, mx, my - 16, other ? 7 : 3);
    } else if (move === 'dance') {
      this.wiggle(who);
      musicNotes(scene, who.x, who.y - 18, other ? 6 : 4);
    } else if (move === 'fireworks') {
      fireworks(scene, who.x, who.y - 30, other ? 7 : 5, 80);
    }
  }

  /** A small squeeze that doesn't touch the physics body (scale only, briefly). */
  private squeeze(c: Character): void {
    this.ctx.scene.tweens.add({ targets: c.sprite, scaleX: 1.12, scaleY: 0.92, duration: 140, yoyo: true, repeat: 1, ease: 'Sine.InOut' });
  }

  /** Dancing: a happy sway left and right. */
  private wiggle(c: Character): void {
    this.ctx.scene.tweens.add({
      targets: c.sprite,
      angle: { from: -10, to: 10 },
      duration: 220,
      yoyo: true,
      repeat: 6,
      ease: 'Sine.InOut',
      onComplete: () => c.sprite.setAngle(0),
    });
  }

  // ---------------------------------------------------------------- calling

  private call(fromUi = false): void {
    if ((this.uiBusy && !fromUi) || !this.partner()) {
      if (!this.partner()) gameEvents.emit(GameEvent.Toast, { text: 'Your partner is not in the world right now. Leave them a letter (L)!', kind: 'info' });
      return;
    }
    const now = this.ctx.env.now;
    if ((this.moveCooldown.get('call') ?? 0) > now) return;
    this.moveCooldown.set('call', now + 8000);
    this.ctx.local.character.showEmote('call');
    this.ctx.network.sendEmote('call');
    gameEvents.emit(GameEvent.Toast, { text: 'You called your partner. The compass shows them the way to you.', kind: 'info' });
  }

  /** Reacts to the partner's moves and calls (their emotes arrive through the network). */
  private watchRemote(r: RemotePlayer): void {
    const e = r.state.emote;
    const last = this.lastRemoteEmote.get(r.uid);
    this.lastRemoteEmote.set(r.uid, e?.at ?? 0);
    // whatever emote was already there when they appeared is history, not news
    if (!e || last === undefined || last === e.at || !r.state.online) return;
    if (e.type === 'call') {
      play('open');
      gameEvents.emit(GameEvent.Celebrate, { kind: 'call', title: `${r.state.name} is calling you 💞`, lines: ['Follow the heart arrow at the edge of the screen.'] });
      return;
    }
    if ((COUPLE_MOVES as readonly string[]).includes(e.type)) {
      const close = this.partnerDistance() < CLOSE_PX;
      this.playMove(r.character, e.type as CoupleMove, close ? this.ctx.local.character : null);
    }
  }

  // ---------------------------------------------------------------- per frame

  update(_time: number, delta: number): void {
    const { env, local, scene } = this.ctx;
    for (const r of this.ctx.remotes()) this.watchRemote(r);

    const dist = this.partnerDistance();
    const together = dist < TOGETHER_PX;
    const partner = together ? this.partner() : null;

    if (together && partner) {
      // the bond grows while you're side by side
      this.togetherMs += delta;
      if (this.togetherMs >= BOND_TICK_MS) {
        this.togetherMs -= BOND_TICK_MS;
        this.couple.addBond(1);
      }
      // now and then a heart rises between you
      this.heartAcc += delta;
      if (this.heartAcc > (dist < CLOSE_PX ? 1200 : 2600)) {
        this.heartAcc = 0;
        const mx = (local.sprite.x + partner.character.x) / 2;
        const my = (local.sprite.y + partner.character.y) / 2;
        floatHearts(scene, mx, my - 20, 1);
      }
      // heart trail while walking side by side
      if (this.couple.hasPerk('trail') && local.character.moving) {
        this.trailAcc += delta;
        if (this.trailAcc > 260) {
          this.trailAcc = 0;
          const h = scene.add.image(local.sprite.x + Phaser.Math.Between(-3, 3), local.sprite.y - 1, TEX.heartSpark).setDepth(DEPTH.groundDecal + 3).setScale(0.6);
          scene.tweens.add({ targets: h, alpha: 0, scale: 0.2, duration: 1400, onComplete: () => h.destroy() });
        }
      }
    } else {
      this.togetherMs = Math.max(0, this.togetherMs - delta);
    }

    // starlight glow at night when close
    const glowOn = !!partner && this.couple.hasPerk('glow') && env.sky.darkness > 0.4 && dist < TOGETHER_PX / 2;
    const chars = partner ? [local.character, partner.character] : [local.character];
    this.glow.forEach((l, i) => {
      const c = chars[i];
      l.enabled = glowOn && !!c;
      if (c) {
        l.x = c.x;
        l.y = c.y - 10;
      }
      l.intensity = glowOn ? 0.55 + Math.sin(env.now / 600 + i) * 0.1 : 0;
    });

    this.compassAcc += delta;
    if (this.compassAcc > 200) {
      this.compassAcc = 0;
      this.emitCompass();
    }
  }

  /** Points to the partner when they are off screen (or in another place). */
  private emitCompass(): void {
    let ev: CompassEvent | null = null;
    const p = this.partner();
    if (p) {
      const { env, local, map } = this.ctx;
      const v = env.view;
      const zone = zoneAt(map, p.character.x, p.character.y);
      const elsewhere = zone !== env.zone ? ZONE_NAMES[zone] ?? 'somewhere else' : null;
      const px = p.character.x;
      const py = p.character.y;
      const onScreen = !elsewhere && px > v.x + 8 && px < v.x + v.width - 8 && py > v.y + 8 && py < v.y + v.height - 8;
      if (!onScreen) {
        // in another zone the arrow points to where they went in (their overworld side is unknown), so show text only
        const angle = elsewhere ? -Math.PI / 2 : Math.atan2(py - (v.y + v.height / 2), px - (v.x + v.width / 2));
        ev = { angle, tiles: elsewhere ? 0 : Math.round(Math.hypot(px - local.sprite.x, py - local.sprite.y) / TILE), name: p.state.name, elsewhere };
      }
    }
    const sig = ev ? `${ev.angle.toFixed(2)}|${ev.tiles}|${ev.elsewhere}` : '';
    if (sig === this.lastCompass) return;
    this.lastCompass = sig;
    gameEvents.emit(GameEvent.Compass, ev);
  }

  destroy(): void {
    const kb = this.ctx.scene.input.keyboard;
    if (kb) for (const k of [...MOVE_KEYS.map(([key]) => key), 'G', 'L']) kb.off(`keydown-${k}`);
    gameEvents.off(GameEvent.UiBusy, this.onUiBusy, this);
    gameEvents.off(GameEvent.Emote, this.onUiEmote, this);
    this.removers.forEach((r) => r());
    gameEvents.emit(GameEvent.Compass, null);
  }
}
