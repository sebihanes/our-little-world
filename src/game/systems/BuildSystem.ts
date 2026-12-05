import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { play, unlockAudio } from '../audio/sfx';
import { TILE } from '../config';
import { DEPTH } from '../depth';
import { BUILDABLE_BY_ID, type BuildableDef } from '../economy/content';
import { buildFootprint, type BuildState, type Economy } from '../economy/Economy';
import { plotKey } from '../economy/growth';
import { GATES } from '../economy/progression';
import { GameEvent, gameEvents, type BuildModeEvent, type PanelEvent } from '../events';
import { Ground } from '../world/ground';
import { OBJECTS, type ObjectType } from '../world/objectCatalog';
import { Region } from '../world/regions';
import { groundAt, objectColliders, regionAt } from '../world/worldMap';
import type { FarmSystem, Interaction, InteractionProvider, ObjectView } from './FarmSystem';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

type AddBlocker = (x: number, y: number, w: number, h: number) => Phaser.GameObjects.Zone;

interface BuiltView {
  sig: string;
  image: Phaser.GameObjects.Image;
  blockers: Phaser.GameObjects.Zone[];
  removeLights: Array<() => void>;
  x: number;
  y: number;
  item: string;
}

const NO_BUILD_GROUND = new Set<number>([Ground.Water, Ground.Sea, Ground.Waterfall, Ground.Cliff]);
const BUILD_REACH_TILES = 6;

/** The object drawn for a build, its anchor and mirroring. */
export function buildObject(def: BuildableDef, rot: number): { type: ObjectType; flip: boolean } {
  if (rot % 2 === 1 && def.rotated) return { type: def.rotated, flip: false };
  return { type: def.obj, flip: rot % 4 >= 2 };
}

export function buildAnchor(tx: number, ty: number, def: BuildableDef): { x: number; y: number } {
  return { x: (tx + def.w / 2) * TILE, y: (ty + def.h) * TILE };
}

/**
 * Everything the couple builds: renders placed builds (with colliders, lights and what they do),
 * runs Build Mode (ghost preview, grid, rotation, validity, confirmation, pick-up) and the
 * gates of new worlds (the cabin that becomes a cottage, the cave rockfall).
 */
export class BuildSystem implements GameSystem, InteractionProvider {
  readonly id = 'build';
  private ctx!: WorldContext;
  private views = new Map<string, BuiltView>();
  private dirty = true;
  private unsub: (() => void) | null = null;
  private keys: Phaser.Input.Keyboard.Key[] = [];

  // build mode
  private active = false;
  private item: string | null = null;
  private rot = 0;
  private ghost!: Phaser.GameObjects.Image;
  private grid!: Phaser.GameObjects.Graphics;
  private pointerAt = 0;
  private pointerTile: { tx: number; ty: number } | null = null;
  private lastEvent = '';
  private placing = false;
  private current: { tx: number; ty: number; valid: boolean; reason?: string; pickup: string | null } | null = null;

  // gates
  private gateViews: Partial<Record<'cabin' | 'cottage', ObjectView>> = {};
  private rockfall: ObjectView[] = [];
  private partition: ObjectView[] = [];
  private gateSig = '';
  private hintAt = 0;

  constructor(
    private readonly economy: Economy,
    private readonly farm: FarmSystem,
    private readonly objects: ObjectView[],
    private readonly addBlocker: AddBlocker,
  ) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { scene } = ctx;
    if (ctx.map.variant === 'wild') {
      for (const o of this.objects) {
        const t = o.obj.type;
        if (t === 'cabin' || t === 'cottage') this.gateViews[t] = o;
        else if (t === 'rockfall') this.rockfall.push(o);
        else if (t === 'woodWall') this.partition.push(o);
      }
    }
    this.ghost = scene.add.image(0, 0, TEX.object('chest')).setOrigin(0.5, 1).setAlpha(0.65).setVisible(false).setDepth(DEPTH.overlay - 10);
    this.grid = scene.add.graphics().setDepth(DEPTH.groundDecal + 60).setVisible(false);
    this.unsub = this.economy.subscribe(() => {
      this.dirty = true;
    });
    this.farm.addProvider(this);

    const kb = scene.input.keyboard;
    if (kb) {
      const bind = (key: string, fn: () => void) => {
        const k = kb.addKey(key, false);
        k.on('down', fn);
        this.keys.push(k);
      };
      bind('B', () => this.toggle());
      bind('R', () => this.active && this.rotate());
      bind('ESC', () => this.active && this.stop());
      bind('ENTER', () => this.active && this.confirm());
      bind('SPACE', () => this.active && this.confirm());
      bind('Q', () => this.active && this.pickup());
    }
    scene.input.on('pointermove', this.onPointerMove, this);
    scene.input.on('pointerdown', this.onPointerDown, this);
    gameEvents.on(GameEvent.StartBuild, this.start, this);
    gameEvents.on(GameEvent.BuildAction, this.onAction, this);
    gameEvents.on(GameEvent.UiBusy, this.onUiBusy, this);
  }

  // ---------------------------------------------------------------- gates

  private setShown(v: ObjectView, shown: boolean): void {
    v.view.setData('hidden', !shown);
    v.view.setVisible(shown);
    v.blockers.forEach((b) => ((b.body as Phaser.Physics.Arcade.StaticBody).enable = shown));
    v.lights.forEach((l) => (l.enabled = shown));
  }

  private syncGates(): void {
    if (this.ctx.map.variant !== 'wild') return;
    const house = this.economy.houseLevel;
    const caveOpen = this.economy.worldLevel >= GATES.cave;
    const sig = `${house}|${caveOpen}`;
    if (sig === this.gateSig) return;
    const first = this.gateSig === '';
    this.gateSig = sig;
    const { cabin, cottage } = this.gateViews;
    const rockfall = this.rockfall[0];
    if (cabin) this.setShown(cabin, house < 2);
    if (cottage) this.setShown(cottage, house >= 2);
    this.partition.forEach((p) => this.setShown(p, house < 2));
    this.rockfall.forEach((r) => this.setShown(r, !caveOpen));
    if (!first && cottage && house >= 2) {
      this.farm.burst(Math.floor(cottage.obj.x / TILE), Math.floor(cottage.obj.y / TILE) - 2, TEX.sparkle, 24, 70, 0xfff2a0);
      this.ctx.scene.cameras.main.shake(250, 0.002);
    }
    if (!first && rockfall && caveOpen) {
      this.farm.burst(Math.floor(rockfall.obj.x / TILE), Math.floor(rockfall.obj.y / TILE) - 1, TEX.chip('stone'), 20, 70);
      this.economy.toast('The rockfall in front of Moonstone Cave crumbled away!', 'good');
    }
  }

  // ---------------------------------------------------------------- placed builds

  private sigOf(b: BuildState): string {
    return `${b.o}|${b.r}`;
  }

  private syncBuilds(): void {
    const builds = this.economy.builds;
    for (const [id, v] of this.views) {
      if (builds[id] && this.sigOf(builds[id]) === v.sig) continue;
      this.removeView(id, v, !builds[id]);
    }
    for (const [id, b] of Object.entries(builds)) {
      if (this.views.has(id)) continue;
      const def = BUILDABLE_BY_ID[b.o];
      if (!def) continue;
      this.addView(id, b, def);
    }
  }

  private addView(id: string, b: BuildState, def: BuildableDef): void {
    const { scene, lights } = this.ctx;
    const f = buildFootprint(id, b);
    const { type, flip } = buildObject(def, b.r ?? 0);
    const { x, y } = buildAnchor(f.x, f.y, def);
    const odef = OBJECTS[type];
    const animated = (odef.frames ?? 1) > 1;
    const image = animated
      ? scene.add.sprite(x, y, TEX.object(type), '0').play(TEX.objectAnim(type))
      : scene.add.image(x, y, TEX.object(type));
    image.setOrigin(0.5, 1).setFlipX(flip);
    image.setDepth(odef.decal || def.flat ? DEPTH.groundDecal + 1 + y / 10000 : y);
    const blockers = def.flat ? [] : objectColliders({ type, x, y, flip }).map((r) => this.addBlocker(r.x, r.y, r.w, r.h));
    const removeLights = (odef.lights ?? []).map((l) => {
      const light: LightSource = { x: x + l.dx * (flip ? -1 : 1), y: y + l.dy, radius: l.radius, color: l.color, intensity: l.intensity ?? 0.9, flicker: l.flicker, seed: x * 0.37 };
      return lights.addDynamic(light);
    });
    // freshly placed: pop in
    if (this.economy.loaded && this.ctx.network.serverNow() - (b.at ?? 0) < 4000) {
      image.setScale(0.5).setAlpha(0.3);
      scene.tweens.add({ targets: image, scale: 1, alpha: 1, duration: 260, ease: 'Back.Out' });
      this.farm.burst(Math.floor(x / TILE), Math.floor((y - 4) / TILE), TEX.chip('wood'), 8, 40);
    }
    this.views.set(id, { sig: this.sigOf(b), image, blockers, removeLights, x, y, item: b.o });
  }

  private removeView(id: string, v: BuiltView, animate: boolean): void {
    this.views.delete(id);
    v.blockers.forEach((z) => z.destroy());
    v.removeLights.forEach((r) => r());
    if (animate) {
      this.farm.burst(Math.floor(v.x / TILE), Math.floor((v.y - 4) / TILE), TEX.sparkle, 8, 40);
      this.ctx.scene.tweens.add({ targets: v.image, scale: 0.3, alpha: 0, duration: 200, onComplete: () => v.image.destroy() });
    } else v.image.destroy();
  }

  interactions(): Interaction[] {
    const out: Interaction[] = [];
    for (const [id, v] of this.views) {
      if (v.item === 'chest') out.push({ label: 'Chest', x: v.x, y: v.y + 4, run: () => this.farm.openPanel({ panel: 'chest', chest: id } satisfies PanelEvent) });
      else if (v.item === 'shippingBin') out.push({ label: 'Ship', x: v.x, y: v.y + 4, run: () => this.farm.openPanel({ panel: 'ship' }) });
      else if (v.item === 'mailbox') out.push({ label: 'Journal', x: v.x, y: v.y + 4, run: () => this.farm.openPanel({ panel: 'journal' }) });
    }
    const rf = this.rockfall[0];
    if (rf && this.economy.worldLevel < GATES.cave) {
      out.push({
        label: 'Rockfall',
        x: rf.obj.x,
        y: rf.obj.y + 6,
        run: () => this.economy.toast(`Fallen rocks seal the cave. They give way when your world reaches level ${GATES.cave}.`, 'info'),
      });
    }
    return out;
  }

  // ---------------------------------------------------------------- build mode

  private onUiBusy(busy: boolean): void {
    if (busy && this.active) this.ghost.setVisible(false);
  }

  private toggle(): void {
    unlockAudio();
    if (this.active) {
      this.stop();
      return;
    }
    const sel = this.economy.selection();
    if (sel.kind === 'item' && BUILDABLE_BY_ID[sel.item]) this.start(sel.item);
    else gameEvents.emit(GameEvent.OpenPanel, { panel: 'build' } satisfies PanelEvent);
  }

  /** item = null: pick-up mode (move things around). */
  private start(item: string | null): void {
    if (item && !BUILDABLE_BY_ID[item]) return;
    this.active = true;
    this.item = item;
    this.rot = 0;
    this.lastEvent = '';
    play('open');
    gameEvents.emit(GameEvent.UiBusy, false);
  }

  private stop(): void {
    if (!this.active) return;
    this.active = false;
    this.item = null;
    this.ghost.setVisible(false);
    this.grid.setVisible(false);
    this.current = null;
    gameEvents.emit(GameEvent.BuildMode, null);
    play('click');
  }

  private rotate(): void {
    if (!this.item) return;
    this.rot = (this.rot + 1) % 4;
    play('click');
  }

  private onAction(action: 'rotate' | 'place' | 'pickup' | 'stop'): void {
    if (!this.active) return;
    if (action === 'rotate') this.rotate();
    else if (action === 'place') this.confirm();
    else if (action === 'pickup') this.pickup();
    else this.stop();
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (!this.active) return;
    this.pointerAt = this.ctx.scene.time.now;
    this.pointerTile = { tx: Math.floor(p.worldX / TILE), ty: Math.floor(p.worldY / TILE) };
  }

  private onPointerDown(p: Phaser.Input.Pointer): void {
    if (!this.active || (p.button !== 0 && !p.wasTouch)) return;
    this.onPointerMove(p);
    this.update(this.ctx.scene.time.now);
    if (this.item) this.confirm();
    else this.pickup();
  }

  /** Why the footprint at (tx, ty) can't take this build, or null. */
  private invalid(def: BuildableDef, tx: number, ty: number): string | null {
    const { map, local } = this.ctx;
    const eco = this.economy;
    const lock = eco.buildLock(def.id);
    if (lock) return `Locked: ${lock}`;
    const cx = tx + def.w / 2;
    const cy = ty + def.h / 2;
    if (Math.hypot(cx - local.sprite.x / TILE, cy - local.sprite.y / TILE) > BUILD_REACH_TILES + Math.max(def.w, def.h) / 2) return 'Too far away';
    for (let y = ty; y < ty + def.h; y++) {
      for (let x = tx; x < tx + def.w; x++) {
        const region = regionAt(map, x, y);
        const inside = region === Region.HouseInside;
        if (def.where === 'in' && !inside) return 'Only inside your house';
        if (def.where === 'out' && inside) return 'This goes outside';
        if (!inside && !this.farm.isOurLand(x, y)) return 'Only on your own land';
        if (this.farm.inHomeLot(x, y)) return 'Keep the space around your home free';
        if (NO_BUILD_GROUND.has(groundAt(map, x, y))) return 'Not on water';
        if (this.farm.staticBlocked(x, y)) return 'Something is in the way';
        if (this.farm.liveNodeAt(x, y)) return 'Clear this spot first';
        if (eco.buildAt(x, y)) return 'Something is already here';
        if (eco.plots[plotKey(x, y)]) return 'There is dug soil here';
      }
    }
    // don't trap a player inside a solid build
    if (!def.flat) {
      const players = [local.sprite, ...[...this.ctx.remotes()].map((r) => r.character.sprite)];
      for (const s of players) {
        const px = Math.floor(s.x / TILE);
        const py = Math.floor((s.y - 2) / TILE);
        if (px >= tx && px < tx + def.w && py >= ty && py < ty + def.h) return 'Someone is standing there';
      }
    }
    return null;
  }

  private targetTile(): { tx: number; ty: number } {
    if (this.pointerTile && this.ctx.scene.time.now - this.pointerAt < 2500) return this.pointerTile;
    const t = this.farm.target();
    return { tx: t.tx, ty: t.ty };
  }

  private confirm(): void {
    if (!this.active || this.placing || !this.item || !this.current) return;
    const def = BUILDABLE_BY_ID[this.item];
    if (!this.current.valid) {
      play('error');
      if (this.current.reason) this.economy.toast(this.current.reason, 'bad');
      return;
    }
    const { tx, ty } = this.current;
    const inside = regionAt(this.ctx.map, tx, ty) === Region.HouseInside;
    this.placing = true;
    play('craft');
    void this.economy.placeBuild(def.id, tx, ty, this.rot, inside).then((ok) => {
      this.placing = false;
      if (!ok) return;
      this.dirty = true;
      // keep building while there are more of the same in the bag
      if (this.economy.count(def.id) < 1) this.stop();
    });
  }

  private pickup(): void {
    if (!this.active || this.placing) return;
    const id = this.current?.pickup;
    if (!id) {
      this.economy.toast('Point at something you built to pick it up.', 'info');
      return;
    }
    this.placing = true;
    void this.economy.pickupBuild(id).then((ok) => {
      this.placing = false;
      if (ok) play('pop');
    });
  }

  private updateBuildMode(): void {
    const { tx, ty } = this.targetTile();
    const pickup = this.economy.buildAt(tx, ty);
    let ev: BuildModeEvent;
    this.grid.clear();
    if (this.item) {
      const def = BUILDABLE_BY_ID[this.item];
      const left = tx - Math.floor((def.w - 1) / 2);
      const top = ty - (def.h - 1);
      const reason = this.invalid(def, left, top);
      const valid = !reason && this.economy.count(def.id) > 0;
      this.current = { tx: left, ty: top, valid, reason: reason ?? undefined, pickup };
      const { type, flip } = buildObject(def, this.rot);
      const { x, y } = buildAnchor(left, top, def);
      this.ghost.setTexture(TEX.object(type), (OBJECTS[type].frames ?? 1) > 1 ? '0' : undefined);
      this.ghost.setPosition(x, y).setFlipX(flip).setVisible(true);
      this.ghost.setTint(valid ? 0xc8ffc8 : 0xff9a9a);
      // grid around the footprint
      const color = valid ? 0x9dff9d : 0xff7070;
      this.grid.lineStyle(1, 0xffffff, 0.18);
      for (let gy = top - 1; gy <= top + def.h; gy++) for (let gx = left - 1; gx <= left + def.w; gx++) this.grid.strokeRect(gx * TILE, gy * TILE, TILE, TILE);
      this.grid.fillStyle(color, 0.28);
      this.grid.fillRect(left * TILE, top * TILE, def.w * TILE, def.h * TILE);
      this.grid.lineStyle(1, color, 0.9);
      this.grid.strokeRect(left * TILE, top * TILE, def.w * TILE, def.h * TILE);
      ev = { item: this.item, valid, reason: reason ?? undefined, pickup, rotatable: true, count: this.economy.count(def.id) };
    } else {
      this.ghost.setVisible(false);
      this.current = { tx, ty, valid: false, pickup };
      if (pickup) {
        const f = buildFootprint(pickup, this.economy.builds[pickup]);
        this.grid.fillStyle(0xffe08a, 0.3);
        this.grid.fillRect(f.x * TILE, f.y * TILE, f.w * TILE, f.h * TILE);
        this.grid.lineStyle(1, 0xffe08a, 0.9);
        this.grid.strokeRect(f.x * TILE, f.y * TILE, f.w * TILE, f.h * TILE);
      } else {
        this.grid.lineStyle(1, 0xffffff, 0.5);
        this.grid.strokeRect(tx * TILE, ty * TILE, TILE, TILE);
      }
      ev = { item: null, valid: false, pickup, rotatable: false, count: 0 };
    }
    this.grid.setVisible(true);
    const key = JSON.stringify(ev);
    if (key !== this.lastEvent) {
      this.lastEvent = key;
      gameEvents.emit(GameEvent.BuildMode, ev);
    }
  }

  update(time: number): void {
    if (this.dirty) {
      this.dirty = false;
      this.syncBuilds();
      this.syncGates();
    }
    if (this.active) this.updateBuildMode();
    // a gentle hint the first time someone walks up to the closed cave
    const rf = this.rockfall[0];
    if (rf && rf.view.visible && time - this.hintAt > 20000) {
      const { local } = this.ctx;
      if (Math.hypot(local.sprite.x - rf.obj.x, local.sprite.y - rf.obj.y) < 40) {
        this.hintAt = time;
        this.economy.toast(`Fallen rocks block Moonstone Cave. They give way at world level ${GATES.cave}.`, 'info');
      }
    }
  }

  destroy(): void {
    this.unsub?.();
    this.keys.forEach((k) => k.removeAllListeners());
    const input = this.ctx.scene.input;
    input.off('pointermove', this.onPointerMove, this);
    input.off('pointerdown', this.onPointerDown, this);
    gameEvents.off(GameEvent.StartBuild, this.start, this);
    gameEvents.off(GameEvent.BuildAction, this.onAction, this);
    gameEvents.off(GameEvent.UiBusy, this.onUiBusy, this);
    for (const [id, v] of this.views) this.removeView(id, v, false);
    gameEvents.emit(GameEvent.BuildMode, null);
  }
}

