import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { play } from '../audio/sfx';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { itemName } from '../economy/catalog';
import { ANIMALS, type AnimalKind } from '../economy/content';
import { buildFootprint, type Economy } from '../economy/Economy';
import type { FarmSystem, Interaction, InteractionProvider } from './FarmSystem';
import type { GameSystem, WorldContext } from './GameSystem';

interface AnimalView {
  kind: AnimalKind;
  sprite: Phaser.GameObjects.Sprite;
  bubble: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
}

const SEG_MS = 7000;
const WALK_MS = 2600;

function hash(s: string, n: number): number {
  let h = 2166136261 ^ n;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Farm animals live around their coop or barn. Their wandering is a pure function of the
 * server clock and their id, so both players see them in the same place without any writes.
 */
export class AnimalSystem implements GameSystem, InteractionProvider {
  readonly id = 'animals';
  private ctx!: WorldContext;
  private views = new Map<string, AnimalView>();
  private dirty = true;
  private unsub: (() => void) | null = null;

  constructor(
    private readonly economy: Economy,
    private readonly farm: FarmSystem,
  ) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    this.unsub = this.economy.subscribe(() => {
      this.dirty = true;
    });
    this.farm.addProvider(this);
  }

  /** A spot in front of the animal's home for time segment `seg`. */
  private spot(id: string, seg: number): { x: number; y: number } {
    const a = this.economy.animals[id];
    const home = a && this.economy.builds[a.h];
    if (!home) return { x: 0, y: 0 };
    const f = buildFootprint(a.h, home);
    const x0 = (f.x - 1) * TILE;
    const w = (f.w + 2) * TILE;
    const y0 = (f.y + f.h) * TILE + 6;
    return { x: x0 + hash(id, seg) * w, y: y0 + hash(id, seg + 7919) * 2 * TILE };
  }

  private positionAt(id: string, t: number): { x: number; y: number; moving: boolean; left: boolean } {
    const seg = Math.floor(t / SEG_MS);
    const into = t - seg * SEG_MS;
    const from = this.spot(id, seg - 1);
    const to = this.spot(id, seg);
    const k = Math.min(1, into / WALK_MS);
    const e = k * k * (3 - 2 * k);
    return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, moving: k < 1, left: to.x < from.x };
  }

  private sync(): void {
    const { scene } = this.ctx;
    const animals = this.economy.animals;
    for (const [id, v] of this.views) {
      if (animals[id] && this.economy.builds[animals[id].h]) continue;
      v.sprite.destroy();
      v.bubble.destroy();
      v.shadow.destroy();
      this.views.delete(id);
    }
    for (const [id, a] of Object.entries(animals)) {
      if (this.views.has(id) || !ANIMALS[a.k] || !this.economy.builds[a.h]) continue;
      const tex = TEX.animal(a.k);
      const sprite = scene.add.sprite(0, 0, tex, '0').setOrigin(0.5, 1);
      sprite.play({ key: `${tex}:flap`, startFrame: Math.floor(hash(id, 3) * 2) });
      sprite.anims.pause();
      const bubble = scene.add.image(0, 0, TEX.item(ANIMALS[a.k].produce)).setVisible(false).setDepth(DEPTH.overlay - 4);
      const shadow = scene.add.ellipse(0, 0, sprite.width * 0.7, 4, 0x2a1a28, 0.25).setDepth(DEPTH.groundDecal + 2);
      this.views.set(id, { kind: a.k, sprite, bubble, shadow });
    }
  }

  interactions(): Interaction[] {
    const out: Interaction[] = [];
    const now = this.ctx.env.now;
    for (const [id, v] of this.views) {
      const ready = this.economy.animalReady(id, now);
      const def = ANIMALS[v.kind];
      out.push({
        label: ready ? `Collect ${itemName(def.produce).toLowerCase()}` : `Pet the ${def.name.toLowerCase()}`,
        x: v.sprite.x,
        y: v.sprite.y + 2,
        run: () => this.tend(id),
      });
    }
    return out;
  }

  private tend(id: string): void {
    const v = this.views.get(id);
    if (!v) return;
    this.ctx.scene.tweens.add({ targets: v.sprite, scaleY: 0.85, scaleX: 1.1, duration: 90, yoyo: true });
    void this.economy.tendAnimal(id).then((res) => {
      if (!res) return;
      const tx = Math.floor(v.sprite.x / TILE);
      const ty = Math.floor((v.sprite.y - 8) / TILE);
      if (res.collected) {
        play('harvest');
        this.farm.flyToPlayer(v.sprite.x, v.sprite.y - 12, res.collected);
        this.farm.floatIcon(this.ctx.local.sprite.x, this.ctx.local.sprite.y - 30, res.collected, '+1');
      } else if (res.petted) {
        play('pop');
        this.farm.burst(tx, ty, TEX.heartSpark, 6, 30);
      } else {
        this.economy.toast(`The ${ANIMALS[v.kind].name.toLowerCase()} is happy. Come back in a little while.`, 'info');
      }
    });
  }

  update(time: number): void {
    if (this.dirty) {
      this.dirty = false;
      this.sync();
    }
    const now = this.ctx.env.now;
    for (const [id, v] of this.views) {
      const p = this.positionAt(id, now);
      v.sprite.setPosition(Math.round(p.x), Math.round(p.y)).setDepth(p.y).setFlipX(p.left);
      if (p.moving) {
        if (v.sprite.anims.isPaused) v.sprite.anims.resume();
      } else if (!v.sprite.anims.isPaused) v.sprite.anims.pause();
      v.shadow.setPosition(Math.round(p.x), Math.round(p.y) - 1);
      const ready = this.economy.animalReady(id, now);
      v.bubble.setVisible(ready);
      if (ready) v.bubble.setPosition(Math.round(p.x), Math.round(p.y - v.sprite.height - 6 + Math.sin(time / 300 + p.x) * 1.5));
    }
  }

  destroy(): void {
    this.unsub?.();
    for (const v of this.views.values()) {
      v.sprite.destroy();
      v.bubble.destroy();
      v.shadow.destroy();
    }
    this.views.clear();
  }
}
