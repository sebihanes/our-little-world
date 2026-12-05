import Phaser from 'phaser';
import type { Direction } from '../../shared/types';
import { TEX } from '../art/textures';
import { play, unlockAudio } from '../audio/sfx';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import {
  CROP_BY_ID,
  ITEMS,
  itemName,
  NODES,
  TOOL_ENERGY,
  TOOL_LEVEL_NAMES,
  toolArea,
  type NodeKind,
  type ToolId,
} from '../economy/catalog';
import type { Economy } from '../economy/Economy';
import { isWet, minutesLeft, parsePlotKey, plotKey } from '../economy/growth';
import { GameEvent, gameEvents, type PanelEvent, type PromptEvent } from '../events';
import { Ground } from '../world/ground';
import type { ObjectType, PlacedObject } from '../world/objectCatalog';
import { Region } from '../world/regions';
import { groundAt, regionAt, zoneAt, type Interactable } from '../world/worldMap';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

/** One placed world object as built by the scene, so systems can hide or change it. */
export interface ObjectView {
  obj: PlacedObject;
  view: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  blockers: Phaser.GameObjects.Zone[];
  lights: LightSource[];
}

interface NodeView extends ObjectView {
  id: string;
  kind: NodeKind;
  hits: number;
  depleted: boolean;
  stump?: Phaser.GameObjects.Image;
}

interface PlotView {
  soil: Phaser.GameObjects.Image;
  fert?: Phaser.GameObjects.Image;
  crop?: Phaser.GameObjects.Sprite;
  sprinkler?: Phaser.GameObjects.Image;
  sig: string;
}

const CHOPPABLE = new Set<ObjectType>(['oak', 'oakDark', 'birch', 'pine', 'maple']);
const PROTECTED_REGIONS = new Set<number>([Region.Home, Region.Garden, Region.Village, Region.Island, Region.Farm, Region.HouseInside]);
const ROCKS = new Set<ObjectType>(['rock', 'rockLarge', 'mossRock', 'caveRock', 'stalagmite']);
const ORES: Partial<Record<ObjectType, NodeKind>> = {
  oreCopper: 'copper',
  oreIron: 'iron',
  oreGold: 'gold',
  crystalBlue: 'crystal',
  crystalPink: 'crystal',
};
const REACH = 46;
const COOLDOWN = 300;

const FACING: Record<Direction, [number, number]> = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

export class FarmSystem implements GameSystem {
  readonly id = 'farm';
  private ctx!: WorldContext;
  private farmable = new Set<string>();
  private plotViews = new Map<string, PlotView>();
  private nodes: NodeView[] = [];
  private nodeIndex = new Map<string, NodeView[]>();
  private cursor!: Phaser.GameObjects.Image;
  private dirty = true;
  private syncAcc = 0;
  private sparkleAcc = 0;
  private busyUntil = 0;
  private uiBusy = false;
  private prompt: string | null = null;
  private hintAt = new Map<string, number>();
  private pointerTarget: { tx: number; ty: number; until: number } | null = null;
  private unsub: (() => void) | null = null;
  private keys: Phaser.Input.Keyboard.Key[] = [];

  constructor(
    private readonly economy: Economy,
    private readonly objects: ObjectView[],
  ) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { map, scene } = ctx;

    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        if (groundAt(map, tx, ty) === Ground.Soil && regionAt(map, tx, ty) === Region.Farm && !map.blocked[ty * map.width + tx]) {
          this.farmable.add(plotKey(tx, ty));
        }
      }
    }

    for (const o of this.objects) {
      const t = o.obj.type;
      const tx = Math.floor(o.obj.x / TILE);
      const ty = Math.floor((o.obj.y - 1) / TILE);
      let kind: NodeKind | null = null;
      if (CHOPPABLE.has(t) && !PROTECTED_REGIONS.has(regionAt(map, tx, ty))) kind = 'tree';
      else if (ROCKS.has(t) && !PROTECTED_REGIONS.has(regionAt(map, tx, ty))) kind = 'rock';
      else if (ORES[t]) kind = ORES[t]!;
      if (!kind) continue;
      const prefix = kind === 'tree' ? 't' : kind === 'rock' ? 'r' : 'o';
      const node: NodeView = { ...o, id: `${prefix}_${tx}_${ty}`, kind, hits: 0, depleted: false };
      this.nodes.push(node);
      for (const k of [plotKey(tx, ty), plotKey(tx, ty - 1)]) {
        const list = this.nodeIndex.get(k);
        if (list) list.push(node);
        else this.nodeIndex.set(k, [node]);
      }
    }

    this.cursor = scene.add.image(0, 0, TEX.cursor).setDepth(DEPTH.groundDecal + 50).setVisible(false);
    scene.tweens.add({ targets: this.cursor, alpha: 0.55, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.unsub = this.economy.subscribe(() => {
      this.dirty = true;
    });

    const kb = scene.input.keyboard;
    if (kb) {
      const space = kb.addKey('SPACE');
      space.on('down', () => this.useTool());
      const e = kb.addKey('E');
      e.on('down', () => this.interact());
      const i = kb.addKey('I');
      i.on('down', () => !this.uiBusy && gameEvents.emit(GameEvent.OpenPanel, { panel: 'inventory' } satisfies PanelEvent));
      const digits = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
      digits.forEach((d, n) => {
        const key = kb.addKey(d);
        key.on('down', () => {
          if (this.uiBusy) return;
          this.economy.select(n);
          play('click');
        });
        this.keys.push(key);
      });
      this.keys.push(space, e, i);
    }
    scene.input.on('pointerdown', this.onPointer, this);
    scene.input.on('wheel', this.onWheel, this);
    gameEvents.on(GameEvent.UseTool, this.useTool, this);
    gameEvents.on(GameEvent.Interact, this.interact, this);
    gameEvents.on(GameEvent.UiBusy, this.onUiBusy, this);
  }

  // ---------------------------------------------------------------- input

  private onUiBusy(busy: boolean): void {
    this.uiBusy = busy;
    this.ctx.local.frozen = busy;
  }

  private onWheel(_p: unknown, _o: unknown, _dx: number, dy: number): void {
    if (this.uiBusy || Math.abs(dy) < 1) return;
    const n = 9;
    this.economy.select((this.economy.slot + (dy > 0 ? 1 : n - 1)) % n);
  }

  /** Clicking/tapping a tile within reach acts on it. */
  private onPointer(pointer: Phaser.Input.Pointer): void {
    unlockAudio();
    if (this.uiBusy || (pointer.button !== 0 && !pointer.wasTouch)) return;
    const { local } = this.ctx;
    const wx = pointer.worldX;
    const wy = pointer.worldY;
    const dx = wx - local.sprite.x;
    const dy = wy - (local.sprite.y - 6);
    if (Math.hypot(dx, dy) > REACH) return;
    const dir: Direction = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    local.character.setFacing(dir, false);
    this.pointerTarget = { tx: Math.floor(wx / TILE), ty: Math.floor(wy / TILE), until: this.ctx.scene.time.now + 600 };
    this.useTool();
  }

  private target(): { tx: number; ty: number; dir: Direction } {
    const { local, scene } = this.ctx;
    const dir = local.character.dir;
    if (this.pointerTarget && this.pointerTarget.until > scene.time.now) return { ...this.pointerTarget, dir };
    // the tile next to the one the player's feet are on, in the facing direction
    const [fx, fy] = FACING[dir];
    return { tx: Math.floor(local.sprite.x / TILE) + fx, ty: Math.floor((local.sprite.y - 4) / TILE) + fy, dir };
  }

  private areaTiles(tx: number, ty: number, dir: Direction, level: number): Array<[number, number]> {
    return toolArea(level).map(([s, f]) => {
      switch (dir) {
        case 'down':
          return [tx + s, ty + f];
        case 'up':
          return [tx - s, ty - f];
        case 'left':
          return [tx - f, ty + s];
        default:
          return [tx + f, ty + s];
      }
    });
  }

  private hint(key: string, text: string): void {
    const now = this.ctx.scene.time.now;
    if ((this.hintAt.get(key) ?? 0) > now) return;
    this.hintAt.set(key, now + 5000);
    this.economy.toast(text, 'info');
  }

  // ---------------------------------------------------------------- actions

  useTool(): void {
    unlockAudio();
    const { scene } = this.ctx;
    if (this.uiBusy || scene.time.now < this.busyUntil || !this.economy.loaded) return;
    const eco = this.economy;
    const { tx, ty, dir } = this.target();
    const key = plotKey(tx, ty);

    // a ready crop is always harvested, whatever is in hand
    if (eco.plotStage(key) === 4) {
      this.harvest(key);
      return;
    }

    const sel = eco.selection();
    if (sel.kind === 'tool') {
      this.useToolAt(sel.tool, tx, ty, dir);
      return;
    }
    if (sel.kind === 'empty') return;

    const item = sel.item;
    const def = ITEMS[item];
    const plot = eco.plots[key];
    if (def.kind === 'seed') {
      if (!this.farmable.has(key)) return this.hint('seed-farm', 'Seeds grow in the farm fields. Dig the soil with the hoe first.');
      if (!plot) return this.hint('seed-till', 'Dig this soil with the hoe first.');
      if (plot.c || plot.s) return;
      this.lock(220);
      this.squash();
      play('plant');
      this.burst(tx, ty, TEX.chip('dirt'), 5, 30);
      void eco.plant(key, def.crop!).then((ok) => ok && this.floatIcon(tx * TILE + 8, ty * TILE + 8, item, '-1'));
    } else if (item === 'fertilizer') {
      if (!plot || plot.f || plot.s) return this.hint('fert', 'Use fertilizer on a tilled plot.');
      this.lock(220);
      play('plant');
      this.burst(tx, ty, TEX.sparkle, 8, 30, 0x9fd6ff);
      void eco.fertilize(key);
    } else if (item === 'sprinkler') {
      if (!plot || plot.c || plot.s) return this.hint('sprink', 'Place a sprinkler on an empty tilled plot.');
      this.lock(260);
      play('craft');
      void eco.placeSprinkler(key).then((ok) => ok && this.economy.toast('Sprinkler placed! It waters the plots around it.', 'good', 'sprinkler'));
    } else if (def.energy) {
      this.lock(400);
      void eco.eat(item).then((ok) => {
        if (!ok) return;
        play('eat');
        this.burst(Math.floor(this.ctx.local.sprite.x / TILE), Math.floor((this.ctx.local.sprite.y - 14) / TILE), TEX.sparkle, 8, 30, 0xfff2a0);
      });
    }
  }

  private useToolAt(tool: ToolId, tx: number, ty: number, dir: Direction): void {
    const eco = this.economy;
    const level = eco.toolLevel(tool);
    const cost = TOOL_ENERGY[tool][level];
    const { map } = this.ctx;
    const key = plotKey(tx, ty);

    if (tool === 'hoe') {
      const tiles = this.areaTiles(tx, ty, dir, level)
        .map(([x, y]) => plotKey(x, y))
        .filter((k) => this.farmable.has(k) && !eco.plots[k]);
      this.swing(tool, level, dir);
      if (!tiles.length) {
        if (!this.farmable.has(key)) this.hint('hoe', 'The hoe digs the soil in the farm fields.');
        return;
      }
      if (!eco.spendEnergy(cost)) return;
      play('hoe');
      for (const k of tiles) {
        const [x, y] = parsePlotKey(k);
        this.burst(x, y, TEX.chip('dirt'), 6, 40);
      }
      void eco.till(tiles);
      return;
    }

    if (tool === 'can') {
      const g = groundAt(map, tx, ty);
      if ((g === Ground.Water || g === Ground.Sea || g === Ground.Waterfall) && !map.lockedBridge[ty * map.width + tx]) {
        this.swing(tool, level, dir);
        if (eco.refill()) {
          play('refill');
          this.burst(tx, ty, TEX.chip('water'), 10, 50);
          eco.toast(`Watering can filled (${eco.canCapacity})`, 'info');
        }
        return;
      }
      const tiles = this.areaTiles(tx, ty, dir, level)
        .map(([x, y]) => plotKey(x, y))
        .filter((k) => eco.plots[k] && !eco.plots[k].s);
      this.swing(tool, level, dir);
      if (!tiles.length) return;
      if (eco.water < 1) return this.hint('empty-can', 'Your watering can is empty. Refill it at the lake or the river.');
      if (!eco.spendEnergy(cost)) return;
      play('water');
      for (const k of tiles.slice(0, Math.floor(eco.water))) {
        const [x, y] = parsePlotKey(k);
        this.burst(x, y, TEX.chip('water'), 6, 26, undefined, true);
      }
      void eco.waterPlots(tiles);
      return;
    }

    // axe & pickaxe
    const node = this.nodeAt(tx, ty, tool === 'axe' ? 'axe' : 'pick');
    if (!node) {
      if (tool === 'pick') {
        const plot = eco.plots[key];
        if (plot?.s) {
          this.swing(tool, level, dir);
          play('mine');
          void eco.removeSprinkler(key);
          return;
        }
        if (plot && !plot.c) {
          this.swing(tool, level, dir);
          play('hoe');
          this.burst(tx, ty, TEX.chip('dirt'), 5, 30);
          void eco.untill(key);
          return;
        }
      }
      this.swing(tool, level, dir);
      return;
    }
    const def = NODES[node.kind];
    if (level < def.minLevel) {
      this.swing(tool, level, dir);
      play('error');
      this.hint(`lvl-${node.kind}`, `This ${node.kind} ore needs a ${TOOL_LEVEL_NAMES[def.minLevel]} pickaxe. Upgrade it at the General Store.`);
      return;
    }
    if (!eco.spendEnergy(TOOL_ENERGY[tool][level])) return;
    this.swing(tool, level, dir);
    this.hitNode(node, level);
  }

  private nodeAt(tx: number, ty: number, tool: 'axe' | 'pick'): NodeView | null {
    const cx = tx * TILE + 8;
    const cy = ty * TILE + 8;
    let best: NodeView | null = null;
    let bestD = 18;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const n of this.nodeIndex.get(plotKey(tx + dx, ty + dy)) ?? []) {
          if (n.depleted || NODES[n.kind].tool !== tool) continue;
          if (zoneAt(this.ctx.map, n.obj.x, n.obj.y) !== this.ctx.env.zone) continue;
          const d = Math.hypot(n.obj.x - cx, n.obj.y - 6 - cy);
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
      }
    }
    return best;
  }

  private hitNode(node: NodeView, level: number): void {
    const def = NODES[node.kind];
    const needed = Math.max(1, def.hits - (level - 1));
    node.hits++;
    const isTree = node.kind === 'tree';
    const tx = Math.floor(node.obj.x / TILE);
    const ty = Math.floor((node.obj.y - 6) / TILE);
    play(isTree ? 'chop' : 'mine');
    this.burst(tx, ty, isTree ? TEX.chip('wood') : TEX.chip('stone'), 6, 40);
    if (isTree) this.burst(tx, ty - 2, TEX.chip('leaf'), 5, 30);
    const v = node.view;
    this.ctx.scene.tweens.add({ targets: v, x: node.obj.x + 1.5, duration: 40, yoyo: true, repeat: 2, onComplete: () => v.setX(node.obj.x) });
    if (node.hits < needed) return;
    node.hits = 0;
    void this.economy.gather(node.id, node.kind).then((drops) => {
      if (!drops) return;
      this.deplete(node, true);
      let i = 0;
      for (const [item, n] of Object.entries(drops)) {
        this.floatIcon(node.obj.x, node.obj.y - 14 - i * 10, item, `+${n}`);
        i++;
      }
      this.economy.toast(
        Object.entries(drops)
          .map(([id, n]) => `+${n} ${itemName(id)}`)
          .join('  '),
        'good',
        Object.keys(drops)[0],
      );
    });
  }

  private harvest(key: string): void {
    const [tx, ty] = parsePlotKey(key);
    this.lock(260);
    this.squash();
    const crop = this.plotViews.get(key)?.crop;
    if (crop) this.ctx.scene.tweens.add({ targets: crop, scaleY: 1.25, scaleX: 0.85, duration: 90, yoyo: true });
    void this.economy.harvest(key).then((res) => {
      if (!res) return;
      play('harvest');
      this.burst(tx, ty, TEX.sparkle, 10, 40, 0xfff2a0);
      this.burst(tx, ty, TEX.chip('leaf'), 4, 30);
      this.flyToPlayer(tx * TILE + 8, ty * TILE + 6, res.crop);
      this.floatIcon(this.ctx.local.sprite.x, this.ctx.local.sprite.y - 30, res.crop, `+${res.amount}`);
    });
  }

  interact(): void {
    unlockAudio();
    if (this.uiBusy) return;
    const near = this.nearestInteractable();
    if (near) {
      if (near.kind === 'bed') {
        play('open');
        const cam = this.ctx.scene.cameras.main;
        cam.fadeOut(400, 10, 8, 20);
        cam.once('camerafadeoutcomplete', () => {
          this.economy.sleep();
          cam.fadeIn(700, 10, 8, 20);
        });
        return;
      }
      play('open');
      const panel: PanelEvent =
        near.kind === 'bin' ? { panel: 'ship' } : near.kind === 'chest' ? { panel: 'chest', chest: near.chest! } : { panel: 'shop', shop: near.shop! };
      gameEvents.emit(GameEvent.OpenPanel, panel);
      return;
    }
    const { tx, ty } = this.target();
    const key = plotKey(tx, ty);
    if (this.economy.plotStage(key) === 4) this.harvest(key);
  }

  private nearestInteractable(): Interactable | null {
    const { local, map } = this.ctx;
    let best: Interactable | null = null;
    let bestD = 26;
    for (const it of map.interactables) {
      const d = Math.hypot(it.x - local.sprite.x, (it.y - local.sprite.y) * 1.2);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- feedback

  private lock(ms: number): void {
    const { local, scene } = this.ctx;
    this.busyUntil = scene.time.now + Math.max(ms, COOLDOWN);
    local.frozen = true;
    scene.time.delayedCall(Math.min(ms, 220), () => {
      if (!this.uiBusy) local.frozen = false;
    });
  }

  private squash(): void {
    const s = this.ctx.local.sprite;
    this.ctx.scene.tweens.add({ targets: s, scaleY: 0.9, scaleX: 1.08, duration: 80, yoyo: true, onComplete: () => s.setScale(1) });
  }

  /** The tool swings in an arc in front of the character. */
  private swing(tool: ToolId, level: number, dir: Direction): void {
    this.lock(COOLDOWN);
    this.squash();
    const { scene, local } = this.ctx;
    const x = local.sprite.x;
    const y = local.sprite.y;
    const side = dir === 'left' ? -1 : 1;
    const offs: Record<Direction, [number, number]> = { down: [5, -6], up: [-5, -14], left: [-7, -9], right: [7, -9] };
    const [ox, oy] = offs[dir];
    const img = scene.add
      .image(x + ox, y + oy, TEX.tool(tool, level))
      .setOrigin(0.2, 0.85)
      .setFlipX(side < 0)
      .setDepth(dir === 'up' ? y - 1 : y + 1);
    const from = tool === 'can' ? 0 : -70 * side;
    const to = tool === 'can' ? 35 * side : 50 * side;
    img.setAngle(from);
    scene.tweens.add({
      targets: img,
      angle: to,
      duration: tool === 'can' ? 260 : 150,
      ease: tool === 'can' ? 'Sine.InOut' : 'Cubic.In',
      onComplete: () => scene.tweens.add({ targets: img, alpha: 0, duration: 90, delay: 60, onComplete: () => img.destroy() }),
    });
  }

  private burst(tx: number, ty: number, tex: string, count: number, speed: number, tint?: number, drip = false): void {
    const { scene } = this.ctx;
    const n = this.ctx.env.lowPower ? Math.ceil(count / 2) : count;
    const e = scene.add.particles(tx * TILE + 8, ty * TILE + (drip ? 4 : 10), tex, {
      speed: { min: speed * 0.4, max: speed },
      angle: drip ? { min: 80, max: 100 } : { min: 200, max: 340 },
      gravityY: drip ? 120 : 160,
      lifespan: { min: 300, max: 550 },
      scale: { start: 1, end: 0.4 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    e.setDepth(ty * TILE + 20);
    e.explode(n);
    scene.time.delayedCall(800, () => e.destroy());
  }

  private floatIcon(x: number, y: number, item: string, text: string): void {
    const { scene } = this.ctx;
    const icon = scene.add.image(x - 6, y, TEX.item(item)).setDepth(DEPTH.overlay - 2);
    const label = scene.add
      .text(x + 4, y, text, { fontFamily: '"Pixelify Sans", monospace', fontSize: '8px', color: '#fffaf2', stroke: '#3b2733', strokeThickness: 2 })
      .setOrigin(0, 0.5)
      .setResolution(Math.max(1, Math.round(scene.cameras.main.zoom)))
      .setDepth(DEPTH.overlay - 2);
    scene.tweens.add({ targets: [icon, label], y: y - 16, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Cubic.Out', onComplete: () => (icon.destroy(), label.destroy()) });
  }

  private flyToPlayer(x: number, y: number, item: string): void {
    const { scene, local } = this.ctx;
    const img = scene.add.image(x, y, TEX.item(item)).setDepth(DEPTH.overlay - 3).setScale(0.6);
    scene.tweens.add({ targets: img, y: y - 14, scale: 1.1, duration: 180, ease: 'Quad.Out' });
    scene.tweens.add({
      targets: img,
      x: { value: () => local.sprite.x, delay: 180 },
      y: { value: () => local.sprite.y - 14, delay: 180 },
      scale: { value: 0.4, delay: 180 },
      duration: 260,
      ease: 'Quad.In',
      onComplete: () => {
        img.destroy();
        play('pop');
      },
    });
  }

  // ---------------------------------------------------------------- rendering

  private plotSig(key: string, now: number): string {
    const p = this.economy.plots[key];
    if (!p) return '';
    const [tx, ty] = parsePlotKey(key);
    const spr = this.economy.isSprinkled(tx, ty);
    return [isWet(p, now, spr) ? 'w' : 'd', p.f ? 'f' : '', p.s ? 's' : '', p.c ?? '', p.c ? this.economy.plotStage(key, now) : ''].join('|');
  }

  private syncPlots(now: number): void {
    const { scene } = this.ctx;
    const plots = this.economy.plots;
    for (const [key, view] of this.plotViews) {
      if (plots[key]) continue;
      view.soil.destroy();
      view.fert?.destroy();
      view.crop?.destroy();
      view.sprinkler?.destroy();
      this.plotViews.delete(key);
      const [tx, ty] = parsePlotKey(key);
      this.burst(tx, ty, TEX.chip('dirt'), 4, 25);
    }
    for (const key of Object.keys(plots)) {
      const sig = this.plotSig(key, now);
      let view = this.plotViews.get(key);
      if (view && view.sig === sig) continue;
      const [tx, ty] = parsePlotKey(key);
      const x = tx * TILE + 8;
      const y = ty * TILE + 8;
      const isNew = !view;
      if (!view) {
        view = { soil: scene.add.image(x, y, TEX.soil).setDepth(DEPTH.groundDecal + 2 + ty / 1000), sig: '' };
        this.plotViews.set(key, view);
        view.soil.setScale(0.6);
        scene.tweens.add({ targets: view.soil, scale: 1, duration: 160, ease: 'Back.Out' });
      }
      const [wet, fert, spr, crop, stageStr] = sig.split('|');
      view.soil.setTexture(wet === 'w' ? TEX.soilWet : TEX.soil);
      if (fert && !view.fert) view.fert = scene.add.image(x, y, TEX.fertilized).setDepth(DEPTH.groundDecal + 3 + ty / 1000);
      if (!fert && view.fert) {
        view.fert.destroy();
        view.fert = undefined;
      }
      if (spr && !view.sprinkler) {
        view.sprinkler = scene.add.image(x, ty * TILE + 15, TEX.sprinkler).setOrigin(0.5, 1).setDepth(ty * TILE + 15);
        view.sprinkler.setScale(0.4);
        scene.tweens.add({ targets: view.sprinkler, scale: 1, duration: 260, ease: 'Back.Out' });
      }
      if (!spr && view.sprinkler) {
        view.sprinkler.destroy();
        view.sprinkler = undefined;
      }
      if (crop && CROP_BY_ID[crop]) {
        const stage = Number(stageStr);
        const prevStage = view.crop ? Number(view.sig.split('|')[4]) : -1;
        if (!view.crop) {
          view.crop = scene.add.sprite(x, ty * TILE + 15, TEX.crop(crop), String(stage)).setOrigin(0.5, 25 / 28).setDepth(ty * TILE + 14);
          view.crop.setScale(0.3);
          scene.tweens.add({ targets: view.crop, scale: 1, duration: 220, ease: 'Back.Out' });
        } else {
          view.crop.setTexture(TEX.crop(crop), String(stage));
          if (stage > prevStage && !isNew) {
            scene.tweens.add({ targets: view.crop, scaleY: 1.18, scaleX: 0.9, duration: 120, yoyo: true });
            if (stage === 4) this.burst(tx, ty, TEX.sparkle, 6, 25, 0xfff2a0);
          }
        }
      } else if (view.crop) {
        view.crop.destroy();
        view.crop = undefined;
      }
      if (!isNew && view.sig && view.sig.split('|')[0] !== wet && wet === 'w') this.burst(tx, ty, TEX.chip('water'), 3, 15, undefined, true);
      view.sig = sig;
    }
  }

  private syncNodes(now: number): void {
    for (const n of this.nodes) {
      const depleted = this.economy.nodeDepleted(n.id, now);
      if (depleted === n.depleted) continue;
      if (depleted) this.deplete(n, false);
      else this.restore(n);
    }
  }

  private deplete(n: NodeView, animate: boolean): void {
    if (n.depleted) return;
    n.depleted = true;
    const { scene } = this.ctx;
    const v = n.view;
    v.setData('hidden', true);
    n.lights.forEach((l) => (l.enabled = false));
    if (n.kind === 'tree') {
      n.stump = scene.add.image(n.obj.x, n.obj.y, TEX.object('stump')).setOrigin(0.5, 1).setDepth(n.obj.y - 1);
      if (animate) {
        play('treeFall');
        const fallDir = this.ctx.local.sprite.x < n.obj.x ? 1 : -1;
        scene.tweens.add({
          targets: v,
          angle: 85 * fallDir,
          alpha: 0,
          duration: 700,
          ease: 'Quad.In',
          onComplete: () => {
            v.setVisible(false).setAngle(0).setAlpha(1);
            this.burst(Math.floor((n.obj.x + fallDir * 24) / TILE), Math.floor(n.obj.y / TILE), TEX.chip('leaf'), 12, 50);
            scene.cameras.main.shake(140, 0.002);
          },
        });
        return;
      }
    } else {
      n.blockers.forEach((b) => ((b.body as Phaser.Physics.Arcade.StaticBody).enable = false));
      if (animate) {
        play('rockBreak');
        const tx = Math.floor(n.obj.x / TILE);
        const ty = Math.floor((n.obj.y - 4) / TILE);
        this.burst(tx, ty, TEX.chip('stone'), 14, 60);
        if (n.kind !== 'rock') this.burst(tx, ty, TEX.sparkle, 8, 40);
        scene.tweens.add({ targets: v, scale: 0.2, alpha: 0, duration: 200, onComplete: () => v.setVisible(false).setScale(1).setAlpha(1) });
        return;
      }
    }
    v.setVisible(false);
  }

  private restore(n: NodeView): void {
    n.depleted = false;
    n.hits = 0;
    const v = n.view;
    v.setData('hidden', false);
    v.setVisible(true).setAlpha(0);
    this.ctx.scene.tweens.add({ targets: v, alpha: 1, duration: 800 });
    n.lights.forEach((l) => (l.enabled = true));
    n.blockers.forEach((b) => ((b.body as Phaser.Physics.Arcade.StaticBody).enable = true));
    n.stump?.destroy();
    n.stump = undefined;
  }

  update(_time: number, delta: number): void {
    const now = this.ctx.env.now;
    this.syncAcc += delta;
    if (this.dirty || this.syncAcc > 1000) {
      this.dirty = false;
      this.syncAcc = 0;
      this.syncPlots(now);
      this.syncNodes(now);
    }

    // target cursor
    const eco = this.economy;
    const { tx, ty } = this.target();
    const key = plotKey(tx, ty);
    const sel = eco.selection();
    let show = false;
    if (eco.plotStage(key) === 4) show = true;
    else if (sel.kind === 'tool') {
      if (sel.tool === 'hoe') show = this.farmable.has(key);
      else if (sel.tool === 'can') show = !!eco.plots[key] || groundAt(this.ctx.map, tx, ty) === Ground.Water;
      else show = !!this.nodeAt(tx, ty, sel.tool === 'axe' ? 'axe' : 'pick') || (sel.tool === 'pick' && !!eco.plots[key] && !eco.plots[key].c);
    } else if (sel.kind === 'item') show = this.farmable.has(key) && ITEMS[sel.item].kind !== 'food';
    this.cursor.setVisible(show && !this.uiBusy);
    if (show) this.cursor.setPosition(tx * TILE + 8, ty * TILE + 8);

    // interact prompt (UI shows it next to the E / hand button)
    let label: string | null = this.nearestInteractable()?.label ?? null;
    if (!label && eco.plotStage(key) === 4) label = 'Harvest';
    if (!label && eco.plots[key]?.c) {
      const p = eco.plots[key];
      const mins = minutesLeft(p, now, eco.isSprinkled(tx, ty));
      label = `${CROP_BY_ID[p.c!].name}: ${mins} min`;
    }
    if (label !== this.prompt) {
      this.prompt = label;
      gameEvents.emit(GameEvent.Prompt, label ? ({ label } satisfies PromptEvent) : null);
    }

    // ready crops twinkle now and then
    this.sparkleAcc += delta;
    if (this.sparkleAcc > 700) {
      this.sparkleAcc = 0;
      const ready = [...this.plotViews.entries()].filter(([, v]) => v.crop && v.sig.endsWith('|4'));
      if (ready.length) {
        const [k] = ready[Math.floor(Math.random() * ready.length)];
        const [x, y] = parsePlotKey(k);
        const s = this.ctx.scene.add.image(x * TILE + 4 + Math.random() * 8, y * TILE + Math.random() * 6, TEX.sparkle).setDepth(DEPTH.overlay - 5).setScale(0.3);
        this.ctx.scene.tweens.add({ targets: s, scale: 0.9, alpha: 0, y: s.y - 6, duration: 700, onComplete: () => s.destroy() });
      }
    }
  }

  destroy(): void {
    this.unsub?.();
    gameEvents.off(GameEvent.UseTool, this.useTool, this);
    gameEvents.off(GameEvent.Interact, this.interact, this);
    gameEvents.off(GameEvent.UiBusy, this.onUiBusy, this);
    this.ctx.scene.input.off('pointerdown', this.onPointer, this);
    this.ctx.scene.input.off('wheel', this.onWheel, this);
    this.keys.forEach((k) => k.removeAllListeners());
    gameEvents.emit(GameEvent.Prompt, null);
  }
}

