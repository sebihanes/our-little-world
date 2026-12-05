import Phaser from 'phaser';
import type { Direction } from '../../shared/types';
import { TEX } from '../art/textures';
import { play, unlockAudio } from '../audio/sfx';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { CROP_BY_ID, ITEMS, itemName, NODES, TOOL_ENERGY, TOOL_LEVEL_NAMES, toolArea, type NodeKind, type ToolId } from '../economy/catalog';
import { FISH, type WaterKind } from '../economy/content';
import { HOTBAR_ITEM_SLOTS, HOTBAR_TOOLS, type Economy } from '../economy/Economy';
import { isWet, minutesLeft, parsePlotKey, plotKey } from '../economy/growth';
import { GameEvent, gameEvents, type FishingEvent, type PanelEvent, type PromptEvent } from '../events';
import { Ground } from '../world/ground';
import { HOME_LOT, OUR_LAND } from '../world/mapgen/overworld';
import type { ObjectType, PlacedObject } from '../world/objectCatalog';
import { Region } from '../world/regions';
import { groundAt, objectColliders, regionAt, zoneAt } from '../world/worldMap';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

/** One placed world object as built by the scene, so systems can hide or change it. */
export interface ObjectView {
  obj: PlacedObject;
  view: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  blockers: Phaser.GameObjects.Zone[];
  lights: LightSource[];
}

/** Something the interact key (E) can do near the player. */
export interface Interaction {
  label: string;
  x: number;
  y: number;
  run: () => void;
}

export interface InteractionProvider {
  interactions(): Interaction[];
}

interface NodeView extends ObjectView {
  id: string;
  kind: NodeKind;
  /** On the couple's own land in a new world: cleared for good, never respawns. */
  permanent: boolean;
  tx: number;
  ty: number;
  hits: number;
  depleted: boolean;
  stump?: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Ellipse;
}

interface PlotView {
  soil: Phaser.GameObjects.Image;
  fert?: Phaser.GameObjects.Image;
  crop?: Phaser.GameObjects.Sprite;
  sprinkler?: Phaser.GameObjects.Image;
  sig: string;
}

interface FishingState {
  phase: 'waiting' | 'bite';
  water: WaterKind;
  biteAt: number;
  until: number;
  bobber: Phaser.GameObjects.Sprite;
  line: Phaser.GameObjects.Graphics;
  bx: number;
  by: number;
}

const TREES = new Set<ObjectType>(['oak', 'oakDark', 'birch', 'pine', 'maple']);
const PROTECTED_REGIONS = new Set<number>([Region.Home, Region.Garden, Region.Village, Region.Island, Region.Farm, Region.HouseInside]);
const ROCKS = new Set<ObjectType>(['rock', 'rockLarge', 'mossRock', 'caveRock', 'stalagmite']);
const ORES: Partial<Record<ObjectType, NodeKind>> = {
  oreCopper: 'copper',
  oreIron: 'iron',
  oreGold: 'gold',
  crystalBlue: 'crystal',
  crystalPink: 'crystal',
};
const FORAGE: Partial<Record<ObjectType, NodeKind>> = {
  berryBush: 'berry',
  mushroomRed: 'mushroom',
  appleTree: 'apple',
};
const TILLABLE = new Set<number>([Ground.Grass, Ground.Soil]);
const REACH = 46;
const COOLDOWN = 300;
const TOGETHER_PX = 52;

const eco0 = (e: Economy) => e.loaded;

const FACING: Record<Direction, [number, number]> = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

export class FarmSystem implements GameSystem {
  readonly id = 'farm';
  private ctx!: WorldContext;
  /** Tiles covered by static (never changing) object colliders. */
  private staticOcc!: Uint8Array;
  private plotViews = new Map<string, PlotView>();
  private nodes: NodeView[] = [];
  private nodeIndex = new Map<string, NodeView[]>();
  private nodeTile = new Map<string, NodeView>();
  private cursor!: Phaser.GameObjects.Image;
  private dirty = true;
  private syncAcc = 0;
  private sparkleAcc = 0;
  private busyUntil = 0;
  private uiBusy = false;
  private building = false;
  private prompt: string | null = null;
  private hintAt = new Map<string, number>();
  private pointerTarget: { tx: number; ty: number; until: number } | null = null;
  private unsub: (() => void) | null = null;
  private keys: Phaser.Input.Keyboard.Key[] = [];
  private providers: InteractionProvider[] = [];
  private fishing: FishingState | null = null;
  private lastRegion = -1;

  constructor(
    private readonly economy: Economy,
    private readonly objects: ObjectView[],
  ) {}

  get wild(): boolean {
    return this.ctx.map.variant === 'wild';
  }

  addProvider(p: InteractionProvider): void {
    this.providers.push(p);
  }

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { map, scene } = ctx;

    for (const o of this.objects) {
      const t = o.obj.type;
      const tx = Math.floor(o.obj.x / TILE);
      const ty = Math.floor((o.obj.y - 1) / TILE);
      const region = regionAt(map, tx, ty);
      const ours = this.wild && OUR_LAND.has(region);
      let kind: NodeKind | null = null;
      if (t === 'weed') kind = 'weed';
      else if (TREES.has(t) && (ours || !PROTECTED_REGIONS.has(region))) kind = 'tree';
      else if (ROCKS.has(t) && (ours || !PROTECTED_REGIONS.has(region))) kind = 'rock';
      else if (ORES[t]) kind = ORES[t]!;
      else if (FORAGE[t]) kind = FORAGE[t]!;
      if (!kind) continue;
      const prefix = ours ? (kind === 'tree' ? 't' : kind === 'rock' ? 'r' : 'w') : kind === 'tree' ? 't' : kind === 'rock' ? 'r' : FORAGE[t] ? 'f' : 'o';
      const node: NodeView = { ...o, id: `${prefix}_${tx}_${ty}`, kind, permanent: ours, tx, ty, hits: 0, depleted: false };
      if (ours && kind !== 'weed') {
        // shadows of things that can vanish are drawn live, not baked into the ground
        const big = kind === 'tree';
        node.shadow = scene.add
          .ellipse(o.obj.x + (big ? 5 : 2), o.obj.y - 1, big ? 30 : 14, big ? 10 : 5, 0x2a1a28, 0.22)
          .setDepth(DEPTH.groundDecal + 1);
      }
      this.nodes.push(node);
      this.nodeTile.set(plotKey(tx, ty), node);
      for (const k of [plotKey(tx, ty), plotKey(tx, ty - 1)]) {
        const list = this.nodeIndex.get(k);
        if (list) list.push(node);
        else this.nodeIndex.set(k, [node]);
      }
    }

    // static occupancy: every object that is not a node
    const nodeObjs = new Set(this.nodes.map((n) => n.obj));
    this.staticOcc = new Uint8Array(map.width * map.height);
    for (const o of this.objects) {
      if (nodeObjs.has(o.obj)) continue;
      for (const r of objectColliders(o.obj)) {
        for (let ty = Math.floor(r.y / TILE); ty <= Math.floor((r.y + r.h - 1) / TILE); ty++) {
          for (let tx = Math.floor(r.x / TILE); tx <= Math.floor((r.x + r.w - 1) / TILE); tx++) {
            if (tx >= 0 && ty >= 0 && tx < map.width && ty < map.height) this.staticOcc[ty * map.width + tx] = 1;
          }
        }
      }
    }
    // door triggers stay clear
    for (const d of map.doors) {
      for (let ty = Math.floor(d.trigger.y / TILE) - 1; ty <= Math.floor((d.trigger.y + d.trigger.h) / TILE) + 1; ty++) {
        for (let tx = Math.floor(d.trigger.x / TILE); tx <= Math.floor((d.trigger.x + d.trigger.w - 1) / TILE); tx++) {
          if (tx >= 0 && ty >= 0 && tx < map.width && ty < map.height) this.staticOcc[ty * map.width + tx] = 1;
        }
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
      i.on('down', () => !this.uiBusy && !this.building && gameEvents.emit(GameEvent.OpenPanel, { panel: 'inventory' } satisfies PanelEvent));
      const j = kb.addKey('J');
      j.on('down', () => !this.uiBusy && !this.building && gameEvents.emit(GameEvent.OpenPanel, { panel: 'journal' } satisfies PanelEvent));
      const digits = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'ZERO'];
      digits.forEach((d, n) => {
        const key = kb.addKey(d);
        key.on('down', () => {
          if (this.uiBusy || this.building) return;
          this.economy.select(n);
          play('click');
        });
        this.keys.push(key);
      });
      this.keys.push(space, e, i, j);
    }
    scene.input.on('pointerdown', this.onPointer, this);
    scene.input.on('wheel', this.onWheel, this);
    gameEvents.on(GameEvent.UseTool, this.useTool, this);
    gameEvents.on(GameEvent.Interact, this.interact, this);
    gameEvents.on(GameEvent.UiBusy, this.onUiBusy, this);
    gameEvents.on(GameEvent.BuildMode, this.onBuildMode, this);
  }

  // ---------------------------------------------------------------- land queries (shared with BuildSystem)

  isOurLand(tx: number, ty: number): boolean {
    return OUR_LAND.has(regionAt(this.ctx.map, tx, ty));
  }

  inHomeLot(tx: number, ty: number): boolean {
    return this.wild && tx >= HOME_LOT.x0 && tx <= HOME_LOT.x1 && ty >= HOME_LOT.y0 && ty <= HOME_LOT.y1 + 1;
  }

  staticBlocked(tx: number, ty: number): boolean {
    const { map } = this.ctx;
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return true;
    const i = ty * map.width + tx;
    return map.blocked[i] === 1 || this.staticOcc[i] === 1;
  }

  liveNodeAt(tx: number, ty: number): boolean {
    const n = this.nodeTile.get(plotKey(tx, ty));
    return !!n && !n.depleted;
  }

  canTill(tx: number, ty: number): boolean {
    if (!this.isOurLand(tx, ty) || this.inHomeLot(tx, ty)) return false;
    if (!TILLABLE.has(groundAt(this.ctx.map, tx, ty))) return false;
    if (this.staticBlocked(tx, ty) || this.liveNodeAt(tx, ty)) return false;
    return !this.economy.buildAt(tx, ty);
  }

  // ---------------------------------------------------------------- input

  private onUiBusy(busy: boolean): void {
    this.uiBusy = busy;
    this.ctx.local.frozen = busy;
    if (busy) this.cancelFishing();
  }

  private onBuildMode(ev: { item: string | null } | null): void {
    this.building = !!ev;
    if (ev) this.cancelFishing();
  }

  private onWheel(_p: unknown, _o: unknown, _dx: number, dy: number): void {
    if (this.uiBusy || this.building || Math.abs(dy) < 1) return;
    const n = HOTBAR_TOOLS.length + HOTBAR_ITEM_SLOTS;
    this.economy.select((this.economy.slot + (dy > 0 ? 1 : n - 1)) % n);
  }

  /** Clicking/tapping a tile within reach acts on it. */
  private onPointer(pointer: Phaser.Input.Pointer): void {
    unlockAudio();
    if (this.uiBusy || this.building || (pointer.button !== 0 && !pointer.wasTouch)) return;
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

  target(): { tx: number; ty: number; dir: Direction } {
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

  /** Working right next to the partner completes the "together" objective. */
  private together(): void {
    if (this.economy.quests.together?.done) return;
    const { local } = this.ctx;
    for (const r of this.ctx.remotes()) {
      if (Math.hypot(r.character.sprite.x - local.sprite.x, r.character.sprite.y - local.sprite.y) < TOGETHER_PX) {
        void this.economy.progressQuest('together');
        return;
      }
    }
  }

  // ---------------------------------------------------------------- actions

  useTool(): void {
    unlockAudio();
    const { scene } = this.ctx;
    if (this.uiBusy || this.building || !this.economy.loaded) return;
    if (this.fishing) {
      this.reel();
      return;
    }
    if (scene.time.now < this.busyUntil) return;
    const eco = this.economy;
    const { tx, ty, dir } = this.target();
    const key = plotKey(tx, ty);

    // a ready crop is always harvested, whatever is in hand
    if (eco.plotStage(key) === 4) {
      this.harvest(key);
      return;
    }
    // weeds come out with anything in hand
    const weed = this.nodeAt(tx, ty, 'any');
    if (weed && weed.kind === 'weed') {
      this.swing('hoe', eco.toolLevel('hoe'), dir);
      this.hitNode(weed, 1);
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
      if (!plot) {
        if (this.canTill(tx, ty)) return this.hint('seed-till', 'Dig this ground with the hoe (1) first.');
        return this.hint('seed-farm', 'Seeds grow on your own land, in soil you dug with the hoe.');
      }
      if (plot.c || plot.s) return;
      const crop = CROP_BY_ID[def.crop!];
      if ((crop.level ?? 1) > eco.worldLevel) return this.hint('seed-lvl', `${crop.name} needs world level ${crop.level}.`);
      this.lock(220);
      this.squash();
      play('plant');
      this.burst(tx, ty, TEX.chip('dirt'), 5, 30);
      void eco.plant(key, def.crop!).then((ok) => {
        if (!ok) return;
        this.floatIcon(tx * TILE + 8, ty * TILE + 8, item, '-1');
        this.together();
      });
    } else if (item === 'fertilizer') {
      if (!plot || plot.f || plot.s) return this.hint('fert', 'Use fertilizer on a dug plot.');
      this.lock(220);
      play('plant');
      this.burst(tx, ty, TEX.sparkle, 8, 30, 0x9fd6ff);
      void eco.fertilize(key);
    } else if (item === 'sprinkler') {
      if (!plot || plot.c || plot.s) return this.hint('sprink', 'Place a sprinkler on an empty dug plot.');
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

  private waterAt(tx: number, ty: number): WaterKind | null {
    const { map } = this.ctx;
    const build = this.economy.buildAt(tx, ty);
    if (build && this.economy.builds[build]?.o === 'pond') return 'pond';
    if (build && this.economy.builds[build]?.o === 'well') return 'river';
    const g = groundAt(map, tx, ty);
    if (map.lockedBridge[ty * map.width + tx]) return null;
    if (g === Ground.Sea) return 'sea';
    if (g !== Ground.Water && g !== Ground.Waterfall) return null;
    const region = regionAt(map, tx, ty);
    if (region === Region.Cave) return 'cave';
    if (region === Region.Lake) return 'lake';
    return 'river';
  }

  private useToolAt(tool: ToolId, tx: number, ty: number, dir: Direction): void {
    const eco = this.economy;
    const level = eco.toolLevel(tool);
    const cost = TOOL_ENERGY[tool][level] ?? 2;
    const key = plotKey(tx, ty);

    if (tool === 'rod') {
      this.cast(tx, ty, dir);
      return;
    }

    if (tool === 'hoe') {
      const tiles = this.areaTiles(tx, ty, dir, level)
        .filter(([x, y]) => this.canTill(x, y) && !eco.plots[plotKey(x, y)])
        .map(([x, y]) => plotKey(x, y));
      this.swing(tool, level, dir);
      if (!tiles.length) {
        if (this.liveNodeAt(tx, ty)) this.hint('hoe-node', 'Clear it first: rocks need the pickaxe, trees the axe.');
        else if (!this.isOurLand(tx, ty)) this.hint('hoe', 'You can only dig on your own land (around your home and the farm).');
        return;
      }
      if (!eco.spendEnergy(cost)) return;
      play('hoe');
      for (const k of tiles) {
        const [x, y] = parsePlotKey(k);
        this.burst(x, y, TEX.chip('dirt'), 6, 40);
      }
      void eco.till(tiles).then((n) => n > 0 && eco.gainXp('farming', n));
      return;
    }

    if (tool === 'can') {
      const water = this.waterAt(tx, ty);
      if (water && water !== 'pond') {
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
      if (eco.water < 1) return this.hint('empty-can', 'Your watering can is empty. Refill it at the lake, a river or a well.');
      if (!eco.spendEnergy(cost)) return;
      play('water');
      for (const k of tiles.slice(0, Math.floor(eco.water))) {
        const [x, y] = parsePlotKey(k);
        this.burst(x, y, TEX.chip('water'), 6, 26, undefined, true);
      }
      void eco.waterPlots(tiles).then((n) => {
        if (n > 0) {
          eco.gainXp('farming', 1);
          this.together();
        }
      });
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
    if (def.worldLevel && eco.worldLevel < def.worldLevel) {
      this.swing(tool, level, dir);
      play('error');
      this.hint(`wl-${node.kind}`, `This vein is sealed by old magic. It opens at world level ${def.worldLevel}.`);
      return;
    }
    if (!eco.spendEnergy(cost)) return;
    this.swing(tool, level, dir);
    this.hitNode(node, level);
  }

  private nodeAt(tx: number, ty: number, tool: 'axe' | 'pick' | 'any'): NodeView | null {
    const cx = tx * TILE + 8;
    const cy = ty * TILE + 8;
    let best: NodeView | null = null;
    let bestD = 18;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const n of this.nodeIndex.get(plotKey(tx + dx, ty + dy)) ?? []) {
          if (n.depleted || NODES[n.kind].tool !== tool || NODES[n.kind].forage) continue;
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
    if (node.kind === 'weed') {
      play('plant');
      this.burst(tx, ty, TEX.chip('leaf'), 7, 35);
    } else {
      play(isTree ? 'chop' : 'mine');
      this.burst(tx, ty, isTree ? TEX.chip('wood') : TEX.chip('stone'), 6, 40);
      if (isTree) this.burst(tx, ty - 2, TEX.chip('leaf'), 5, 30);
      const v = node.view;
      this.ctx.scene.tweens.add({ targets: v, x: node.obj.x + 1.5, duration: 40, yoyo: true, repeat: 2, onComplete: () => v.setX(node.obj.x) });
    }
    if (node.hits < needed) return;
    node.hits = 0;
    const claim = node.permanent ? this.economy.clear(node.id, node.kind) : this.economy.gather(node.id, node.kind);
    void claim.then((drops) => {
      if (!drops) return;
      this.deplete(node, true);
      this.showDrops(node.obj.x, node.obj.y - 14, drops);
      this.together();
    });
  }

  private showDrops(x: number, y: number, drops: Record<string, number>): void {
    let i = 0;
    for (const [item, n] of Object.entries(drops)) {
      this.floatIcon(x, y - i * 10, item, `+${n}`);
      i++;
    }
    const entries = Object.entries(drops);
    if (entries.length) {
      this.economy.toast(entries.map(([id, n]) => `+${n} ${itemName(id)}`).join('  '), 'good', entries[0][0]);
    }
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
      this.together();
    });
  }

  // ---------------------------------------------------------------- fishing

  private cast(tx: number, ty: number, dir: Direction): void {
    const eco = this.economy;
    let water = this.waterAt(tx, ty);
    let bx = tx;
    let by = ty;
    if (!water) {
      // cast a little further out
      const [fx, fy] = FACING[dir];
      bx = tx + fx;
      by = ty + fy;
      water = this.waterAt(bx, by);
    }
    if (!water) return this.hint('rod', 'Face the water (lake, river, sea or a pond) to cast.');
    if (!eco.spendEnergy(TOOL_ENERGY.rod[1])) return;
    this.swing('rod', 1, dir);
    play('water');
    const { scene } = this.ctx;
    const x = bx * TILE + 8;
    const y = by * TILE + 9;
    const bobber = scene.add.sprite(x, y, TEX.bobber, '0').setDepth(DEPTH.overlay - 6);
    bobber.setScale(0.4);
    scene.tweens.add({ targets: bobber, scale: 1, duration: 250, ease: 'Back.Out' });
    const line = scene.add.graphics().setDepth(DEPTH.overlay - 7);
    const skill = eco.skillLevel('fishing');
    const wait = 1500 + Math.random() * Math.max(1500, 5000 - skill * 120);
    this.fishing = { phase: 'waiting', water, biteAt: scene.time.now + wait, until: 0, bobber, line, bx: x, by: y };
    this.ctx.local.frozen = true;
    gameEvents.emit(GameEvent.Fishing, { state: 'waiting' } satisfies FishingEvent);
  }

  private reel(): void {
    const f = this.fishing;
    if (!f) return;
    if (f.phase === 'waiting') {
      this.economy.toast('Too soon! Wait for the bobber to dip.', 'info');
      this.endFishing('missed');
      return;
    }
    const fish = this.pickFish(f.water);
    const { local } = this.ctx;
    this.endFishing('caught');
    if (!fish) return;
    play('harvest');
    void this.economy.catchFish(fish).then((ok) => {
      if (!ok) return;
      this.flyToPlayer(f.bx, f.by, fish);
      this.floatIcon(local.sprite.x, local.sprite.y - 30, fish, '+1');
      this.economy.toast(`You caught a ${itemName(fish)}!`, 'good', fish);
      this.together();
    });
  }

  private pickFish(water: WaterKind): string | null {
    const skill = this.economy.skillLevel('fishing');
    const night = this.ctx.env.sky.phase === 'night';
    const pool = FISH.filter((f) => f.water.includes(water) && f.skill <= skill && (!f.night || night));
    if (!pool.length) return null;
    const total = pool.reduce((s, f) => s + f.weight, 0);
    let r = Math.random() * total;
    for (const f of pool) {
      r -= f.weight;
      if (r <= 0) return f.id;
    }
    return pool[0].id;
  }

  private endFishing(state: FishingEvent['state']): void {
    const f = this.fishing;
    if (!f) return;
    this.fishing = null;
    const { scene, local } = this.ctx;
    scene.tweens.add({ targets: f.bobber, alpha: 0, scale: 0.3, duration: 200, onComplete: () => f.bobber.destroy() });
    f.line.destroy();
    if (!this.uiBusy) local.frozen = false;
    this.busyUntil = scene.time.now + 350;
    gameEvents.emit(GameEvent.Fishing, { state } satisfies FishingEvent);
    scene.time.delayedCall(1200, () => !this.fishing && gameEvents.emit(GameEvent.Fishing, null));
  }

  private cancelFishing(): void {
    if (this.fishing) this.endFishing('missed');
  }

  private updateFishing(time: number): void {
    const f = this.fishing;
    if (!f) return;
    const { local } = this.ctx;
    // the line
    f.line.clear();
    f.line.lineStyle(1, 0xf0f0ff, 0.7);
    f.line.beginPath();
    f.line.moveTo(local.sprite.x + (local.character.dir === 'left' ? -8 : 8), local.sprite.y - 22);
    f.line.lineTo(f.bobber.x, f.bobber.y - 2);
    f.line.strokePath();
    if (f.phase === 'waiting') {
      f.bobber.y = f.by + Math.sin(time / 300) * 0.8;
      if (time >= f.biteAt) {
        f.phase = 'bite';
        const skill = this.economy.skillLevel('fishing');
        f.until = time + 650 + Math.min(500, skill * 25);
        f.bobber.setFrame('1');
        play('pop');
        this.burst(Math.floor(f.bx / TILE), Math.floor(f.by / TILE), TEX.chip('water'), 6, 30);
        this.ctx.scene.cameras.main.shake(80, 0.0015);
        gameEvents.emit(GameEvent.Fishing, { state: 'bite' } satisfies FishingEvent);
      }
    } else if (time > f.until) {
      this.economy.toast('It got away...', 'info');
      this.endFishing('missed');
    } else {
      f.bobber.y = f.by + 2 + Math.sin(time / 40);
    }
  }

  // ---------------------------------------------------------------- interact

  interact(): void {
    unlockAudio();
    if (this.uiBusy || this.building) return;
    if (this.fishing) {
      this.reel();
      return;
    }
    const near = this.nearestInteraction();
    if (near) {
      near.run();
      return;
    }
    const { tx, ty } = this.target();
    const key = plotKey(tx, ty);
    if (this.economy.plotStage(key) === 4) this.harvest(key);
  }

  /** Map interactables, forage spots and whatever other systems offer (chests, animals...). */
  private allInteractions(): Interaction[] {
    const { map } = this.ctx;
    const out: Interaction[] = [];
    for (const it of map.interactables) {
      if (it.kind === 'bed') out.push({ label: 'Sleep', x: it.x, y: it.y, run: () => this.sleep() });
      else if (it.kind === 'bin') out.push({ label: 'Ship', x: it.x, y: it.y, run: () => this.openPanel({ panel: 'ship' }) });
      else if (it.kind === 'chest') out.push({ label: 'Chest', x: it.x, y: it.y, run: () => this.openPanel({ panel: 'chest', chest: it.chest! }) });
      else if (it.kind === 'shop') out.push({ label: 'Shop', x: it.x, y: it.y, run: () => this.openPanel({ panel: 'shop', shop: it.shop! }) });
    }
    const { local } = this.ctx;
    for (const n of this.nodesNear(local.sprite.x, local.sprite.y, 2)) {
      if (n.depleted || !NODES[n.kind].forage) continue;
      out.push({ label: n.kind === 'berry' ? 'Pick berries' : n.kind === 'apple' ? 'Pick apples' : 'Pick up', x: n.obj.x, y: n.obj.y + 4, run: () => this.forage(n) });
    }
    for (const p of this.providers) out.push(...p.interactions());
    return out;
  }

  private nodesNear(x: number, y: number, r: number): NodeView[] {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const out = new Set<NodeView>();
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) for (const n of this.nodeIndex.get(plotKey(tx + dx, ty + dy)) ?? []) out.add(n);
    return [...out];
  }

  nearestInteraction(): Interaction | null {
    const { local } = this.ctx;
    let best: Interaction | null = null;
    let bestD = 26;
    for (const it of this.allInteractions()) {
      const d = Math.hypot(it.x - local.sprite.x, (it.y - local.sprite.y) * 1.2);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  openPanel(panel: PanelEvent): void {
    play('open');
    gameEvents.emit(GameEvent.OpenPanel, panel);
  }

  private sleep(): void {
    play('open');
    const cam = this.ctx.scene.cameras.main;
    cam.fadeOut(400, 10, 8, 20);
    cam.once('camerafadeoutcomplete', () => {
      this.economy.sleep();
      cam.fadeIn(700, 10, 8, 20);
    });
  }

  private forage(n: NodeView): void {
    if (this.ctx.scene.time.now < this.busyUntil) return;
    this.lock(300);
    this.squash();
    play('pop');
    this.ctx.scene.tweens.add({ targets: n.view, scaleY: 0.9, duration: 80, yoyo: true });
    void this.economy.gather(n.id, n.kind).then((drops) => {
      if (!drops) return;
      this.deplete(n, true);
      this.burst(n.tx, n.ty, TEX.chip('leaf'), 5, 30);
      this.showDrops(n.obj.x, n.obj.y - 14, drops);
    });
  }

  // ---------------------------------------------------------------- feedback

  private lock(ms: number): void {
    const { local, scene } = this.ctx;
    this.busyUntil = scene.time.now + Math.max(ms, COOLDOWN);
    local.frozen = true;
    scene.time.delayedCall(Math.min(ms, 220), () => {
      if (!this.uiBusy && !this.fishing) local.frozen = false;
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
      .image(x + ox, y + oy, TEX.tool(tool, tool === 'rod' ? 1 : level))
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

  burst(tx: number, ty: number, tex: string, count: number, speed: number, tint?: number, drip = false): void {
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

  floatIcon(x: number, y: number, item: string, text: string): void {
    const { scene } = this.ctx;
    const icon = scene.add.image(x - 6, y, TEX.item(item)).setDepth(DEPTH.overlay - 2);
    const label = scene.add
      .text(x + 4, y, text, { fontFamily: '"Pixelify Sans", monospace', fontSize: '8px', color: '#fffaf2', stroke: '#3b2733', strokeThickness: 2 })
      .setOrigin(0, 0.5)
      .setResolution(Math.max(1, Math.round(scene.cameras.main.zoom)))
      .setDepth(DEPTH.overlay - 2);
    scene.tweens.add({ targets: [icon, label], y: y - 16, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Cubic.Out', onComplete: () => (icon.destroy(), label.destroy()) });
  }

  flyToPlayer(x: number, y: number, item: string): void {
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
      const depleted = n.permanent ? !!this.economy.cleared[n.id] : this.economy.nodeDepleted(n.id, now);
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
    if (NODES[n.kind].forage) {
      // the bush stays, only its fruit is gone
      if (n.kind === 'berry') v.setTexture(TEX.object('bush'));
      else if (n.kind === 'mushroom') {
        v.setData('hidden', true);
        v.setVisible(false);
      }
      return;
    }
    v.setData('hidden', true);
    n.lights.forEach((l) => (l.enabled = false));
    n.shadow?.setVisible(false);
    const fadeShadow = () => n.shadow?.setVisible(false);
    if (n.kind === 'tree') {
      if (n.permanent) n.blockers.forEach((b) => ((b.body as Phaser.Physics.Arcade.StaticBody).enable = false));
      else n.stump = scene.add.image(n.obj.x, n.obj.y, TEX.object('stump')).setOrigin(0.5, 1).setDepth(n.obj.y - 1);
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
            fadeShadow();
            this.burst(Math.floor((n.obj.x + fallDir * 24) / TILE), Math.floor(n.obj.y / TILE), TEX.chip('leaf'), 12, 50);
            scene.cameras.main.shake(140, 0.002);
          },
        });
        return;
      }
    } else {
      n.blockers.forEach((b) => ((b.body as Phaser.Physics.Arcade.StaticBody).enable = false));
      if (animate) {
        if (n.kind !== 'weed') {
          play('rockBreak');
          this.burst(n.tx, n.ty, TEX.chip('stone'), 14, 60);
          if (n.kind !== 'rock') this.burst(n.tx, n.ty, TEX.sparkle, 8, 40);
        }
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
    if (n.kind === 'berry') v.setTexture(TEX.object('berryBush'));
    v.setData('hidden', false);
    v.setVisible(true).setAlpha(0);
    this.ctx.scene.tweens.add({ targets: v, alpha: 1, duration: 800 });
    n.lights.forEach((l) => (l.enabled = true));
    n.shadow?.setVisible(true);
    n.blockers.forEach((b) => ((b.body as Phaser.Physics.Arcade.StaticBody).enable = true));
    n.stump?.destroy();
    n.stump = undefined;
  }

  update(time: number, delta: number): void {
    const now = this.ctx.env.now;
    this.syncAcc += delta;
    if (this.dirty || this.syncAcc > 1000) {
      this.dirty = false;
      this.syncAcc = 0;
      this.syncPlots(now);
      this.syncNodes(now);
    }
    this.updateFishing(time);
    if (this.ctx.env.region !== this.lastRegion && eco0(this.economy)) {
      this.lastRegion = this.ctx.env.region;
      void this.economy.visitRegion(String(this.lastRegion));
    }

    // target cursor
    const eco = this.economy;
    const { tx, ty } = this.target();
    const key = plotKey(tx, ty);
    const sel = eco.selection();
    let show = false;
    if (eco.plotStage(key) === 4) show = true;
    else if (this.nodeAt(tx, ty, 'any')) show = true;
    else if (sel.kind === 'tool') {
      if (sel.tool === 'hoe') show = this.canTill(tx, ty) && !eco.plots[key];
      else if (sel.tool === 'can') show = !!eco.plots[key] || !!this.waterAt(tx, ty);
      else if (sel.tool === 'rod') show = !!this.waterAt(tx, ty);
      else show = !!this.nodeAt(tx, ty, sel.tool === 'axe' ? 'axe' : 'pick') || (sel.tool === 'pick' && !!eco.plots[key] && !eco.plots[key].c);
    } else if (sel.kind === 'item') show = !!eco.plots[key] && ITEMS[sel.item].kind !== 'food';
    this.cursor.setVisible(show && !this.uiBusy && !this.building && !this.fishing);
    if (show) this.cursor.setPosition(tx * TILE + 8, ty * TILE + 8);

    // interact prompt (UI shows it next to the E / hand button)
    let label: string | null = this.fishing ? (this.fishing.phase === 'bite' ? 'Reel in!' : 'Waiting for a bite...') : null;
    if (!label && !this.building) label = this.nearestInteraction()?.label ?? null;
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
    this.cancelFishing();
    gameEvents.off(GameEvent.UseTool, this.useTool, this);
    gameEvents.off(GameEvent.Interact, this.interact, this);
    gameEvents.off(GameEvent.UiBusy, this.onUiBusy, this);
    gameEvents.off(GameEvent.BuildMode, this.onBuildMode, this);
    this.ctx.scene.input.off('pointerdown', this.onPointer, this);
    this.ctx.scene.input.off('wheel', this.onWheel, this);
    this.keys.forEach((k) => k.removeAllListeners());
    gameEvents.emit(GameEvent.Prompt, null);
  }
}

