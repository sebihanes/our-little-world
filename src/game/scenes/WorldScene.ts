import Phaser from 'phaser';
import { EMOTES, type EmoteType } from '../../shared/types';
import type { GroundBaker } from '../art/groundArt';
import { TEX } from '../art/textures';
import { CAMERA, CHUNK_TILES, TILE } from '../config';
import { DEPTH } from '../depth';
import { LocalPlayer } from '../entities/LocalPlayer';
import { RemotePlayer } from '../entities/RemotePlayer';
import { GameEvent, gameEvents, type ClockEvent, type MinimapEvent, type PhotoEvent } from '../events';
import { InputController } from '../input/InputController';
import type { GameNetwork, RemotePlayerState } from '../network';
import { AmbientSystem } from '../systems/AmbientSystem';
import { AnimatedTilesSystem } from '../systems/AnimatedTilesSystem';
import { SystemManager, type Environment } from '../systems/GameSystem';
import { IslandSystem } from '../systems/IslandSystem';
import { LightingSystem } from '../systems/LightingSystem';
import { LightRegistry } from '../systems/LightRegistry';
import { WeatherSystem } from '../systems/WeatherSystem';
import { ZoneSystem } from '../systems/ZoneSystem';
import { FarmSystem, type ObjectView } from '../systems/FarmSystem';
import { BuildSystem } from '../systems/BuildSystem';
import { AnimalSystem } from '../systems/AnimalSystem';
import { TogetherSystem } from '../systems/TogetherSystem';
import { SkySystem } from '../systems/SkySystem';
import { CelebrationSystem } from '../systems/CelebrationSystem';
import type { Couple } from '../economy/Couple';
import { GATES } from '../economy/progression';
import type { Economy } from '../economy/Economy';
import { skyAt, weatherAt } from '../time/worldClock';
import { calendarNow, festivalsOn } from '../time/calendar';
import { OBJECTS, type ObjectDef } from '../world/objectCatalog';
import { REGIONS } from '../world/regions';
import { getWorldMap, objectColliders, regionAtPx, zoneAt, type WorldMap, type ZoneId } from '../world/worldMap';

const CHUNK_PX = CHUNK_TILES * TILE;

interface Occluder {
  image: Phaser.GameObjects.Image;
  def: ObjectDef;
  x: number;
  y: number;
}

export class WorldScene extends Phaser.Scene {
  private network!: GameNetwork;
  private map!: WorldMap;
  private controls!: InputController;
  private local!: LocalPlayer;
  private remotes = new Map<string, RemotePlayer>();
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private systems!: SystemManager;
  private lightRegistry = new LightRegistry();
  private env!: Environment;
  private zone: ZoneId = 'overworld';
  private unsubscribeRemotes: (() => void) | null = null;

  private baker!: GroundBaker;
  private bakeQueue: Array<[number, number]> = [];
  private baking: { cx: number; cy: number; steps: Generator<void, HTMLCanvasElement, void> } | null = null;
  private chunkObjects = new Map<number, Phaser.GameObjects.GameObject[]>();
  private chunkVisible = new Map<number, boolean>();
  private occluders: Occluder[] = [];
  private objectViews: ObjectView[] = [];
  private lookX = 0;
  private lookY = 0;
  private uiAcc = 0;
  private clockAcc = 1000;
  private cullAcc = 1000;

  constructor() {
    super('World');
  }

  create(): void {
    this.network = this.registry.get('network') as GameNetwork;
    this.baker = this.registry.get('groundBaker') as GroundBaker;
    const spawn = this.registry.get('spawn') as { x: number; y: number };
    this.map = getWorldMap();

    this.buildGround();
    this.obstacles = this.physics.add.staticGroup();
    this.buildTileColliders();
    this.buildObjects();

    this.controls = new InputController(this);
    this.local = new LocalPlayer(this, { ...this.network.spawn, x: spawn.x, y: spawn.y }, this.network.localName, this.network.localAppearance);
    this.physics.world.setBounds(0, 0, this.map.width * TILE, this.map.height * TILE);
    this.physics.add.collider(this.local.sprite, this.obstacles);
    this.zone = zoneAt(this.map, spawn.x, spawn.y);

    const cam = this.cameras.main;
    cam.setRoundPixels(true);
    cam.startFollow(this.local.sprite, true, CAMERA.followLerp, CAMERA.followLerp);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    cam.fadeIn(700, 246, 215, 195);

    const now = this.network.serverNow();
    this.env = {
      now,
      sky: skyAt(now),
      weather: weatherAt(now),
      zone: this.zone,
      region: regionAtPx(this.map, spawn.x, spawn.y),
      view: { x: spawn.x - 200, y: spawn.y - 120, width: 400, height: 240 },
      lowPower: isLowPower(),
    };

    const ctx = {
      scene: this as Phaser.Scene,
      map: this.map,
      network: this.network,
      local: this.local,
      remotes: () => this.remotes.values(),
      lights: this.lightRegistry,
      env: this.env,
    };
    this.systems = new SystemManager(ctx);
    const lighting = new LightingSystem();
    this.systems
      .add(
        new ZoneSystem((zone) => {
          this.zone = zone;
          this.env.zone = zone;
          this.applyZoom();
        }),
      )
      .add(new AnimatedTilesSystem())
      .add(new AmbientSystem())
      .add(lighting)
      .add(new WeatherSystem(lighting))
    const economy = this.registry.get('economy') as Economy | undefined;
    // new worlds: Heart Island answers only to a grown world (the rules check it too)
    const islandGate = () =>
      this.map.variant === 'wild' && economy && economy.worldLevel < GATES.island ? `The heart stones stay dark... they wake at world level ${GATES.island}.` : null;
    this.systems.add(new IslandSystem(this.obstacles, (x, y, w, h, group) => this.addBlocker(x, y, w, h, group), islandGate));
    if (economy) {
      const farm = new FarmSystem(economy, this.objectViews);
      this.systems
        .add(farm)
        .add(new BuildSystem(economy, farm, this.objectViews, (x, y, w, h) => this.addBlocker(x, y, w, h)))
        .add(new AnimalSystem(economy, farm));
      const couple = this.registry.get('couple') as Couple | undefined;
      if (couple) this.systems.add(new TogetherSystem(couple)).add(new SkySystem(couple, farm));
    }
    this.systems.add(new CelebrationSystem());

    this.unsubscribeRemotes = this.network.subscribeRemotes((players) => this.syncRemotes(players));

    gameEvents.on(GameEvent.Emote, this.playEmote, this);
    gameEvents.on(GameEvent.Snapshot, this.takePhoto, this);
    const emoteKeys = ['Z', 'X', 'C', 'V'];
    emoteKeys.forEach((key, i) => this.input.keyboard?.on(`keydown-${key}`, () => this.playEmote(EMOTES[i])));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    this.updateCulling(true);
    gameEvents.emit(GameEvent.Ready);
  }

  update(time: number, delta: number): void {
    this.local.update(this.controls.read());
    this.network.publishState(this.local.state());
    for (const r of this.remotes.values()) r.update(delta);

    this.updateCamera(delta);
    const v = this.cameras.main.worldView;
    this.env.view.x = v.x;
    this.env.view.y = v.y;
    this.env.view.width = v.width;
    this.env.view.height = v.height;
    this.env.now = this.network.serverNow();
    this.env.sky = skyAt(this.env.now);
    this.env.weather = weatherAt(this.env.now);

    this.systems.update(time, delta);

    this.cullAcc += delta;
    if (this.cullAcc > 150) {
      this.cullAcc = 0;
      this.updateCulling(false);
    }
    this.updateOccluders(delta);
    this.bakeNext();
    this.emitUi(delta);
  }

  // ---------------- ground ----------------

  private chunkKey(cx: number, cy: number): number {
    return cy * 256 + cx;
  }

  private buildGround(): void {
    const all: Array<[number, number]> = [];
    for (let cy = 0; cy < this.baker.chunksY; cy++) {
      for (let cx = 0; cx < this.baker.chunksX; cx++) {
        if (this.baker.isEmpty(cx, cy)) continue;
        if (this.textures.exists(TEX.ground(cx, cy))) this.placeChunk(cx, cy);
        else all.push([cx, cy]);
      }
    }
    this.bakeQueue = all;
  }

  private placeChunk(cx: number, cy: number): void {
    const img = this.add.image(cx * CHUNK_PX, cy * CHUNK_PX, TEX.ground(cx, cy)).setOrigin(0).setDepth(DEPTH.ground);
    this.trackInChunk(cx, cy, img);
  }

  /**
   * Bakes pending chunks in small steps within a per-frame time budget, nearest to the camera
   * first. A chunk the camera is already looking at is finished immediately.
   */
  private bakeNext(): void {
    if (!this.baking && this.bakeQueue.length === 0) return;
    const c = this.cameras.main.worldView;
    const deadline = performance.now() + (this.env.lowPower ? 5 : 7);
    do {
      if (!this.baking) {
        const mx = (c.x + c.width / 2) / CHUNK_PX;
        const my = (c.y + c.height / 2) / CHUNK_PX;
        let best = 0;
        let bestD = Infinity;
        this.bakeQueue.forEach(([cx, cy], i) => {
          const d = (cx + 0.5 - mx) ** 2 + (cy + 0.5 - my) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        const [cx, cy] = this.bakeQueue.splice(best, 1)[0];
        this.baking = { cx, cy, steps: this.baker.bakeSteps(cx, cy) };
      }
      const job = this.baking;
      const x0 = job.cx * CHUNK_PX;
      const y0 = job.cy * CHUNK_PX;
      const onScreen = x0 < c.right && x0 + CHUNK_PX > c.x && y0 < c.bottom && y0 + CHUNK_PX > c.y;
      let r = job.steps.next();
      while (!r.done && (onScreen || performance.now() < deadline)) r = job.steps.next();
      if (!r.done) return;
      this.baking = null;
      const key = TEX.ground(job.cx, job.cy);
      if (!this.textures.exists(key)) this.textures.addCanvas(key, r.value);
      this.placeChunk(job.cx, job.cy);
      this.chunkVisible.delete(this.chunkKey(job.cx, job.cy));
    } while (this.bakeQueue.length > 0 && performance.now() < deadline);
  }

  // ---------------- objects & collisions ----------------

  private trackInChunk(cx: number, cy: number, obj: Phaser.GameObjects.GameObject): void {
    const k = this.chunkKey(cx, cy);
    const list = this.chunkObjects.get(k);
    if (list) list.push(obj);
    else this.chunkObjects.set(k, [obj]);
  }

  /** Merges blocked tiles into horizontal runs to keep the number of static bodies small. */
  private buildTileColliders(): void {
    const { width, height, blocked, lockedBridge } = this.map;
    for (let ty = 0; ty < height; ty++) {
      let start = -1;
      for (let tx = 0; tx <= width; tx++) {
        const i = ty * width + tx;
        // the island bridge tiles get their own removable blockers (IslandSystem)
        const isBlocked = tx < width && blocked[i] === 1 && lockedBridge[i] === 0;
        if (isBlocked && start < 0) start = tx;
        if (!isBlocked && start >= 0) {
          this.addBlocker(start * TILE, ty * TILE, (tx - start) * TILE, TILE);
          start = -1;
        }
      }
    }
  }

  private buildObjects(): void {
    let seed = 1;
    for (const o of this.map.objects) {
      const def = OBJECTS[o.type];
      const animated = (def.frames ?? 1) > 1;
      const obj = animated
        ? this.add.sprite(o.x, o.y, TEX.object(o.type), '0').play({ key: TEX.objectAnim(o.type), startFrame: (seed % (def.frames ?? 1)) })
        : this.add.image(o.x, o.y, TEX.object(o.type));
      obj.setOrigin(0.5, 1).setFlipX(!!o.flip);
      obj.setDepth(def.decal ? DEPTH.groundDecal + 1 + o.y / 10000 : o.y);
      this.trackInChunk(Math.floor(o.x / CHUNK_PX), Math.floor((o.y - 1) / CHUNK_PX), obj);
      if (def.occludes && obj instanceof Phaser.GameObjects.Image) this.occluders.push({ image: obj, def, x: o.x, y: o.y });

      const view: ObjectView = { obj: o, view: obj, blockers: [], lights: [] };
      this.objectViews.push(view);
      for (const r of objectColliders(o)) view.blockers.push(this.addBlocker(r.x, r.y, r.w, r.h));
      for (const l of def.lights ?? []) {
        const light = {
          x: o.x + l.dx * (o.flip ? -1 : 1),
          y: o.y + l.dy,
          radius: l.radius,
          color: l.color,
          intensity: l.intensity ?? 0.9,
          flicker: l.flicker,
          seed: seed++ * 1.7,
        };
        view.lights.push(light);
        this.lightRegistry.addStatic(light);
      }
      seed++;
    }
  }

  private addBlocker(x: number, y: number, w: number, h: number, group = this.obstacles): Phaser.GameObjects.Zone {
    const zone = this.add.zone(x + w / 2, y + h / 2, w, h);
    this.physics.add.existing(zone, true);
    group.add(zone);
    return zone;
  }

  /** Hides everything in chunks far from the camera; tall objects get a generous margin. */
  private updateCulling(force: boolean): void {
    const v = this.cameras.main.worldView;
    const mx = 48;
    const x0 = Math.floor((v.x - mx) / CHUNK_PX);
    const x1 = Math.floor((v.x + v.width + mx) / CHUNK_PX);
    const y0 = Math.floor((v.y - mx) / CHUNK_PX);
    const y1 = Math.floor((v.y + v.height + 140) / CHUNK_PX);
    for (const [k, list] of this.chunkObjects) {
      const cx = k % 256;
      const cy = Math.floor(k / 256);
      const vis = cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
      if (!force && this.chunkVisible.get(k) === vis) continue;
      this.chunkVisible.set(k, vis);
      for (const o of list) {
        const hidden = (o as Phaser.GameObjects.GameObject).getData?.('hidden') === true;
        (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(vis && !hidden);
        if (o instanceof Phaser.GameObjects.Sprite) {
          if (vis) o.anims.resume();
          else o.anims.pause();
        }
      }
    }
  }

  /** Trees and buildings fade while the local player is hidden behind them. */
  private updateOccluders(delta: number): void {
    const px = this.local.sprite.x;
    const py = this.local.sprite.y;
    const step = delta / 180;
    for (const o of this.occluders) {
      if (!o.image.visible) continue;
      const half = o.def.width / 2 - 4;
      const behind = py < o.y - 2 && py > o.y - o.def.height + 10 && px > o.x - half && px < o.x + half;
      const target = behind ? 0.5 : 1;
      if (o.image.alpha !== target) {
        o.image.setAlpha(target > o.image.alpha ? Math.min(target, o.image.alpha + step) : Math.max(target, o.image.alpha - step));
      }
    }
  }

  // ---------------- camera ----------------

  private updateCamera(delta: number): void {
    const v = this.local.velocity;
    const speed = Math.hypot(v.x, v.y);
    const tx = speed > 1 ? (v.x / speed) * CAMERA.lookAhead : 0;
    const ty = speed > 1 ? (v.y / speed) * CAMERA.lookAhead * 0.7 : 0;
    const k = Math.min(1, delta / 600);
    this.lookX += (tx - this.lookX) * k;
    this.lookY += (ty - this.lookY) * k;
    this.cameras.main.setFollowOffset(-this.lookX, -this.lookY);
  }

  /** Integer zoom keeps pixels crisp. Interiors are shown a step closer. */
  private applyZoom(): void {
    if (!this.map) return;
    const { width, height } = this.scale.gameSize;
    const def = this.map.zones[this.zone];
    let zoom = Math.round(Math.min(width, height) / CAMERA.targetShortSide);
    zoom = Phaser.Math.Clamp(zoom, CAMERA.minZoom, CAMERA.maxZoom);
    if (def.interior) zoom += 1;
    zoom = Math.max(zoom, Math.min(CAMERA.maxZoom + 1, Math.ceil(Math.max(width / def.bounds.w, height / def.bounds.h))));
    this.cameras.main.setZoom(zoom);
    this.local?.character.setTextResolution(zoom);
    for (const r of this.remotes.values()) r.character.setTextResolution(zoom);
  }

  // ---------------- UI bridge ----------------

  private emitUi(delta: number): void {
    this.uiAcc += delta;
    this.clockAcc += delta;
    if (this.uiAcc > 200) {
      this.uiAcc = 0;
      let partner: MinimapEvent['partner'] = null;
      let partnerPlace: string | null = null;
      for (const r of this.remotes.values()) {
        const s = r.state;
        partner = { x: r.character.x, y: r.character.y, zone: zoneAt(this.map, r.character.x, r.character.y), online: s.online, name: s.name };
        if (s.online) partnerPlace = REGIONS[regionAtPx(this.map, r.character.x, r.character.y)]?.name ?? null;
      }
      const lx = this.local.sprite.x;
      const ly = this.local.sprite.y;
      gameEvents.emit(GameEvent.Minimap, {
        local: { x: lx, y: ly, zone: this.zone, online: true, name: this.network.localName },
        partner,
        partnerPlace,
      } satisfies MinimapEvent);
    }
    if (this.clockAcc > 1000) {
      this.clockAcc = 0;
      gameEvents.emit(GameEvent.Clock, {
        hour: this.env.sky.hour,
        day: this.env.sky.day,
        weather: this.env.weather.kind,
        phase: this.env.sky.phase,
        snow: this.env.weather.kind !== 'clear' && festivalsOn(calendarNow(this.env.now)).some((f) => f.snow),
      } satisfies ClockEvent);
    }
  }

  // ---------------- photos ----------------

  /** Captures the game canvas (without the HTML HUD) for the polaroid. */
  private takePhoto(): void {
    const place = REGIONS[regionAtPx(this.map, this.local.sprite.x, this.local.sprite.y)]?.name ?? 'Our Little World';
    this.game.renderer.snapshot((image) => {
      gameEvents.emit(GameEvent.SnapshotReady, image instanceof HTMLImageElement ? ({ image, place } satisfies PhotoEvent) : null);
    });
  }

  // ---------------- multiplayer ----------------

  private playEmote(type: EmoteType): void {
    // couple moves and calls go through TogetherSystem (bond locks, effects)
    if (!(EMOTES as readonly string[]).includes(type)) return;
    this.local.character.showEmote(type);
    this.network.sendEmote(type);
  }

  private syncRemotes(players: RemotePlayerState[]): void {
    const seen = new Set<string>();
    for (const state of players) {
      seen.add(state.uid);
      const existing = this.remotes.get(state.uid);
      if (existing) existing.apply(state);
      else {
        const remote = new RemotePlayer(this, state);
        remote.character.setTextResolution(this.cameras.main.zoom);
        this.remotes.set(state.uid, remote);
      }
    }
    for (const [uid, remote] of this.remotes) {
      if (!seen.has(uid)) {
        remote.destroy();
        this.remotes.delete(uid);
      }
    }
  }

  private cleanup(): void {
    gameEvents.off(GameEvent.Emote, this.playEmote, this);
    gameEvents.off(GameEvent.Snapshot, this.takePhoto, this);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    this.unsubscribeRemotes?.();
    this.unsubscribeRemotes = null;
    this.systems?.destroy();
    for (const r of this.remotes.values()) r.destroy();
    this.remotes.clear();
  }
}

/** Phones and small touch screens get fewer particles. */
function isLowPower(): boolean {
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 8 : 8;
  return !!coarse || cores <= 4;
}

