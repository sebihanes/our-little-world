import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { GameEvent, gameEvents } from '../events';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

/**
 * Heart Island. Two heart stones wait at the end of the beach pier; when both partners stand
 * on them at the same time, a bridge of light planks rises to the island. The unlock is stored
 * in worlds/{id}/state/island, so it stays open for both players forever.
 */

const STONE_RADIUS = 11;

export class IslandSystem implements GameSystem {
  readonly id = 'island';
  private ctx!: WorldContext;
  private unlocked = false;
  private writing = false;
  private blockers: Phaser.GameObjects.Zone[] = [];
  private planks: Phaser.GameObjects.Image[] = [];
  private stoneLights: LightSource[] = [];
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hintAt = 0;
  private unsub: (() => void) | null = null;
  private removers: Array<() => void> = [];

  constructor(
    private readonly obstacles: Phaser.Physics.Arcade.StaticGroup,
    private readonly addBlocker: (x: number, y: number, w: number, h: number, group?: Phaser.Physics.Arcade.StaticGroup) => Phaser.GameObjects.Zone,
    /** Returns why the stones can't wake yet (new worlds need a high world level), or null. */
    private readonly gate: () => string | null = () => null,
  ) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { map, scene } = ctx;

    // Invisible walls over the sea where the bridge will appear.
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (map.lockedBridge[ty * map.width + tx]) this.blockers.push(this.addBlocker(tx * TILE, ty * TILE, TILE, TILE, this.obstacles));
      }
    }

    for (const s of map.island.stones) {
      const light: LightSource = { x: s.x, y: s.y - 4, radius: 34, color: 0xff8fb0, intensity: 0, seed: s.x };
      this.stoneLights.push(light);
      this.removers.push(ctx.lights.addDynamic(light));
    }

    this.sparks = scene.add.particles(0, 0, TEX.heartSpark, {
      lifespan: 1100,
      speedY: { min: -28, max: -12 },
      speedX: { min: -8, max: 8 },
      alpha: { start: 1, end: 0 },
      scale: { start: 1, end: 0.4 },
      emitting: false,
    });
    this.sparks.setDepth(DEPTH.overlay - 1);

    this.unsub = ctx.network.subscribeWorldState('island', (value) => {
      const v = value as { unlocked?: boolean; updatedAt?: number } | null;
      if (!v?.unlocked || this.unlocked) return;
      const fresh = typeof v.updatedAt === 'number' && this.ctx.network.serverNow() - v.updatedAt < 15_000;
      this.unlock(fresh);
    });
  }

  private onStone(x: number, y: number): number {
    const stones = this.ctx.map.island.stones;
    for (let i = 0; i < stones.length; i++) {
      if (Math.hypot(stones[i].x - x, (stones[i].y - 4 - y) * 1.4) < STONE_RADIUS) return i;
    }
    return -1;
  }

  update(time: number): void {
    if (this.unlocked) return;
    const { local } = this.ctx;
    const mine = this.onStone(local.sprite.x, local.sprite.y);
    let partner = -1;
    for (const r of this.ctx.remotes()) {
      const s = r.state;
      if (s.online) partner = Math.max(partner, this.onStone(r.character.x, r.character.y));
    }

    this.stoneLights.forEach((l, i) => {
      const lit = mine === i || partner === i;
      l.intensity += ((lit ? 1 : 0.25) - l.intensity) * 0.08;
    });
    for (const i of [mine, partner]) {
      if (i < 0 || Math.random() > 0.15) continue;
      const s = this.ctx.map.island.stones[i];
      this.sparks.emitParticleAt(s.x + (Math.random() - 0.5) * 14, s.y - 6);
    }

    const closed = mine >= 0 ? this.gate() : null;
    if (closed) {
      if (time - this.hintAt > 9000) {
        this.hintAt = time;
        gameEvents.emit(GameEvent.Hint, closed);
      }
      return;
    }
    if (mine >= 0 && partner >= 0 && mine !== partner && !this.writing) {
      this.writing = true;
      void this.ctx.network
        .setWorldState('island', { unlocked: true, by: this.ctx.network.localUid })
        .catch((err) => {
          console.warn('[island] unlock failed', err);
          this.writing = false;
        });
      this.unlock(true);
      return;
    }
    if (mine >= 0 && partner < 0 && time - this.hintAt > 9000) {
      this.hintAt = time;
      gameEvents.emit(GameEvent.Hint, 'The heart stone glows... it is waiting for someone on the other stone.');
    }
  }

  private unlock(celebrate: boolean): void {
    this.unlocked = true;
    gameEvents.emit(GameEvent.Island, true);
    this.blockers.forEach((b) => {
      this.obstacles.remove(b, true, true);
    });
    this.blockers = [];
    const { scene, map } = this.ctx;
    map.island.planks.forEach((p, i) => {
      const img = scene.add.image(p.x, p.y, TEX.object('bridgePlank')).setOrigin(0.5, 1).setDepth(-9000);
      this.planks.push(img);
      if (celebrate) {
        img.setAlpha(0).setScale(0.6);
        scene.tweens.add({ targets: img, alpha: 1, scale: 1, delay: 250 + i * 220, duration: 380, ease: 'Back.Out' });
        scene.time.delayedCall(250 + i * 220, () => {
          for (let k = 0; k < 6; k++) this.sparks.emitParticleAt(p.x + (Math.random() - 0.5) * 30, p.y - 8);
        });
      }
    });
    this.stoneLights.forEach((l) => (l.intensity = 0.8));
    if (celebrate) {
      scene.cameras.main.shake(300, 0.002);
      gameEvents.emit(GameEvent.Hint, 'A bridge of light rises from the sea. Heart Island is open!');
    }
  }

  destroy(): void {
    this.unsub?.();
    this.removers.forEach((r) => r());
    this.sparks.destroy();
    this.planks.forEach((p) => p.destroy());
  }
}
