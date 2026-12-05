import Phaser from 'phaser';
import { ANIM_FRAMES, AnimTile } from '../art/animArt';
import { hash2 } from '../art/pixel';
import { TEX } from '../art/textures';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { Ground } from '../world/ground';
import type { GameSystem, WorldContext } from './GameSystem';

/**
 * Animated water, shore foam, waterfall and swaying tall grass, as two overlay tilemap
 * layers. Only tiles inside the camera view are touched each tick, so a huge world costs
 * the same as a small one.
 */

type Kind = 'water' | 'sea' | 'fall' | 'foam' | 'splash';

const TICK_MS = 140;

export class AnimatedTilesSystem implements GameSystem {
  readonly id = 'animated-tiles';
  private ctx!: WorldContext;
  private map!: Phaser.Tilemaps.Tilemap;
  private waterLayer!: Phaser.Tilemaps.TilemapLayer;
  private grassLayer!: Phaser.Tilemaps.TilemapLayer;
  private kinds!: Uint8Array;
  private acc = 0;
  private frame = 0;
  private windPhase = 0;

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { scene, map: world } = ctx;
    const W = world.width;
    const H = world.height;
    this.map = scene.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: W, height: H });
    const tileset = this.map.addTilesetImage('anim', TEX.animTiles, TILE, TILE, 0, 0)!;
    this.waterLayer = this.map.createBlankLayer('water', tileset)!.setDepth(DEPTH.ground + 1);
    this.grassLayer = this.map.createBlankLayer('grass', tileset)!.setDepth(DEPTH.ground + 2);

    // 1 water, 2 sea, 3 fall, 4 foam, 5 splash
    const code: Record<Kind, number> = { water: 1, sea: 2, fall: 3, foam: 4, splash: 5 };
    this.kinds = new Uint8Array(W * H);
    const g = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? Ground.Void : world.ground[y * W + x]);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = g(x, y);
        let kind = 0;
        if (k === Ground.Waterfall) kind = code.fall;
        else if (k === Ground.Water) kind = g(x, y - 1) === Ground.Waterfall || g(x, y - 2) === Ground.Waterfall ? code.splash : code.water;
        else if (k === Ground.Sea) kind = code.sea;
        if (world.lockedBridge[y * W + x]) kind = code.sea;
        const wet = (gx: number, gy: number) => {
          const n = g(gx, gy);
          return n === Ground.Water || n === Ground.Sea || n === Ground.Waterfall || n === Ground.Bridge || n === Ground.Dock;
        };
        if ((kind === code.water || kind === code.sea) && !(wet(x - 1, y) && wet(x + 1, y) && wet(x, y - 1) && wet(x, y + 1))) kind = 0;
        this.kinds[y * W + x] = kind;
        if (kind) this.waterLayer.putTileAt(this.indexFor(kind, x, y, 0), x, y);
        if (world.tallGrass[y * W + x]) this.grassLayer.putTileAt(AnimTile.grass + (Math.floor(hash2(x, y, 3) * 3) * 4), x, y);
      }
    }
  }

  private indexFor(kind: number, x: number, y: number, frame: number): number {
    const phase = Math.floor(hash2(x, y, 9) * 4);
    const f = (frame + phase) % ANIM_FRAMES;
    switch (kind) {
      case 1:
        return AnimTile.water + ((x + y) % 2) * 4 + f;
      case 2:
        return AnimTile.sea + ((x * 3 + y) % 2) * 4 + f;
      case 3:
        return AnimTile.fall + (frame % ANIM_FRAMES);
      case 4:
        return AnimTile.foam + ((frame + Math.floor(x / 3)) % ANIM_FRAMES);
      default:
        return AnimTile.splash + f;
    }
  }

  update(_time: number, delta: number): void {
    this.acc += delta;
    const wind = this.ctx.env.weather.wind;
    this.windPhase += (delta / 1000) * (1.4 + Math.abs(wind) * 2.2 + this.ctx.env.weather.rain);
    if (this.acc < TICK_MS) return;
    this.acc %= TICK_MS;
    this.frame = (this.frame + 1) % 1024;

    const { view } = this.ctx.env;
    const W = this.ctx.map.width;
    const tx0 = Math.max(0, Math.floor(view.x / TILE) - 1);
    const ty0 = Math.max(0, Math.floor(view.y / TILE) - 1);
    const tx1 = Math.min(W - 1, Math.ceil((view.x + view.width) / TILE) + 1);
    const ty1 = Math.min(this.ctx.map.height - 1, Math.ceil((view.y + view.height) / TILE) + 1);

    const water = this.waterLayer.layer.data;
    const grass = this.grassLayer.layer.data;
    // characters push the grass aside as they walk through it
    const pushers: Array<{ x: number; y: number }> = [{ x: this.ctx.local.sprite.x, y: this.ctx.local.sprite.y }];
    for (const r of this.ctx.remotes()) pushers.push({ x: r.character.x, y: r.character.y });
    const dir = wind >= 0 ? 1 : -1;

    for (let y = ty0; y <= ty1; y++) {
      const wrow = water[y];
      const grow = grass[y];
      for (let x = tx0; x <= tx1; x++) {
        const kind = this.kinds[y * W + x];
        if (kind) {
          const t = wrow[x];
          if (t && t.index >= 0) t.index = this.indexFor(kind, x, y, this.frame);
        }
        const gt = grow[x];
        if (gt && gt.index >= 0) {
          const variant = Math.floor((gt.index - AnimTile.grass) / 4);
          const wave = Math.sin(this.windPhase - (x * dir) * 0.45 - y * 0.18);
          let f = wave > 0.35 ? (dir > 0 ? 2 : 0) : wave < -0.55 ? (dir > 0 ? 0 : 2) : 1;
          const cx = x * TILE + 8;
          const cy = y * TILE + 12;
          for (const p of pushers) {
            if (Math.abs(p.x - cx) < 11 && Math.abs(p.y - cy) < 9) f = p.x < cx ? 2 : 0;
          }
          gt.index = AnimTile.grass + variant * 4 + f;
        }
      }
    }
  }

  destroy(): void {
    this.map.destroy();
  }
}
