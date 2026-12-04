import Phaser from 'phaser';
import { EMOTES, type EmoteType } from '../../shared/types';
import { TEX } from '../art/textures';
import { CAMERA, TILE } from '../config';
import { DEPTH } from '../depth';
import { LocalPlayer } from '../entities/LocalPlayer';
import { RemotePlayer } from '../entities/RemotePlayer';
import { GameEvent, gameEvents } from '../events';
import { InputController } from '../input/InputController';
import type { GameNetwork, RemotePlayerState } from '../network';
import { AmbientSystem } from '../systems/AmbientSystem';
import { SystemManager } from '../systems/GameSystem';
import { OBJECTS } from '../world/objectCatalog';
import { getWorldMap, objectBounds, type WorldMap } from '../world/worldMap';

const TREE_TYPES = new Set(['oak', 'pine', 'cherry']);

export class WorldScene extends Phaser.Scene {
  private network!: GameNetwork;
  private map!: WorldMap;
  private controls!: InputController;
  private local!: LocalPlayer;
  private remotes = new Map<string, RemotePlayer>();
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private systems!: SystemManager;
  private unsubscribeRemotes: (() => void) | null = null;

  constructor() {
    super('World');
  }

  create(): void {
    this.network = this.registry.get('network') as GameNetwork;
    this.map = getWorldMap();
    const worldW = this.map.width * TILE;
    const worldH = this.map.height * TILE;

    this.add.image(0, 0, TEX.ground).setOrigin(0).setDepth(DEPTH.ground);
    this.obstacles = this.physics.add.staticGroup();
    this.buildTileColliders();
    this.buildObjects();

    this.controls = new InputController(this);
    this.local = new LocalPlayer(this, this.network.spawn, this.network.localName, this.network.localAppearance);
    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.physics.add.collider(this.local.sprite, this.obstacles);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, worldW, worldH);
    cam.setRoundPixels(true);
    cam.startFollow(this.local.sprite, true, CAMERA.followLerp, CAMERA.followLerp);
    this.applyZoom();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    cam.fadeIn(600, 246, 215, 195);

    this.systems = new SystemManager({ scene: this, map: this.map, network: this.network });
    this.systems.add(new AmbientSystem());

    this.unsubscribeRemotes = this.network.subscribeRemotes((players) => this.syncRemotes(players));

    gameEvents.on(GameEvent.Emote, this.playEmote, this);
    const emoteKeys = ['ONE', 'TWO', 'THREE', 'FOUR'];
    emoteKeys.forEach((key, i) => this.input.keyboard?.on(`keydown-${key}`, () => this.playEmote(EMOTES[i])));

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
    gameEvents.emit(GameEvent.Ready);
  }

  update(time: number, delta: number): void {
    this.local.update(this.controls.read());
    this.network.publishState(this.local.state());
    for (const r of this.remotes.values()) r.update(delta);
    this.systems.update(time, delta);
  }

  private playEmote(type: EmoteType): void {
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

  /** Integer zoom keeps pixels crisp; never zoom out past the map edges. */
  private applyZoom(): void {
    const { width, height } = this.scale.gameSize;
    const worldW = this.map.width * TILE;
    const worldH = this.map.height * TILE;
    let zoom = Math.round(Math.min(width, height) / CAMERA.targetShortSide);
    zoom = Phaser.Math.Clamp(zoom, CAMERA.minZoom, CAMERA.maxZoom);
    zoom = Math.max(zoom, Math.ceil(Math.max(width / worldW, height / worldH)));
    this.cameras.main.setZoom(zoom);
    this.local?.character.setTextResolution(zoom);
    for (const r of this.remotes.values()) r.character.setTextResolution(zoom);
  }

  /** Merges blocked tiles into horizontal runs to keep the number of static bodies small. */
  private buildTileColliders(): void {
    const { width, height, blocked } = this.map;
    for (let ty = 0; ty < height; ty++) {
      let start = -1;
      for (let tx = 0; tx <= width; tx++) {
        const isBlocked = tx < width && blocked[ty * width + tx] === 1;
        if (isBlocked && start < 0) start = tx;
        if (!isBlocked && start >= 0) {
          this.addBlocker(start * TILE, ty * TILE, (tx - start) * TILE, TILE);
          start = -1;
        }
      }
    }
  }

  private buildObjects(): void {
    for (const o of this.map.objects) {
      const def = OBJECTS[o.type];
      if (TREE_TYPES.has(o.type)) this.add.image(o.x, o.y - 2, TEX.shadowLarge).setDepth(DEPTH.groundDecal);
      this.add.image(o.x, o.y, TEX.object(o.type)).setOrigin(0.5, 1).setDepth(o.y);
      const b = objectBounds(o);
      if (b) this.addBlocker(b.x, b.y, b.w, b.h);
      if (def.light) {
        const glow = this.add
          .image(o.x + def.light.dx, o.y + def.light.dy, TEX.glow)
          .setDepth(DEPTH.light)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setScale((def.light.radius * 2) / 64)
          .setAlpha(0.45);
        this.tweens.add({
          targets: glow,
          alpha: 0.3,
          duration: 1800 + Math.random() * 800,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.InOut',
        });
      }
    }
  }

  private addBlocker(x: number, y: number, w: number, h: number): void {
    const zone = this.add.zone(x + w / 2, y + h / 2, w, h);
    this.physics.add.existing(zone, true);
    this.obstacles.add(zone);
  }

  private cleanup(): void {
    gameEvents.off(GameEvent.Emote, this.playEmote, this);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.applyZoom, this);
    this.unsubscribeRemotes?.();
    this.unsubscribeRemotes = null;
    this.systems?.destroy();
    for (const r of this.remotes.values()) r.destroy();
    this.remotes.clear();
  }
}
