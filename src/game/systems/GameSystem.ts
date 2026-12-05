import type Phaser from 'phaser';
import type { LocalPlayer } from '../entities/LocalPlayer';
import type { RemotePlayer } from '../entities/RemotePlayer';
import type { GameNetwork } from '../network';
import type { Sky, Weather } from '../time/worldClock';
import type { RegionId } from '../world/regions';
import type { WorldMap, ZoneId } from '../world/worldMap';
import type { LightRegistry } from './LightRegistry';

/**
 * Extension point for gameplay features. Farming, crafting, animals, buildings and quests
 * are each meant to be one GameSystem that owns its sprites, its input and its own slice of
 * synced data under worlds/{worldId}/state/{systemId}.
 */

/** Shared, per-frame facts about the world, refreshed by the scene before systems update. */
export interface Environment {
  now: number;
  sky: Sky;
  weather: Weather;
  zone: ZoneId;
  region: RegionId;
  /** Camera view in world pixels. */
  view: { x: number; y: number; width: number; height: number };
  /** Lower particle counts on phones. */
  lowPower: boolean;
}

export interface WorldContext {
  scene: Phaser.Scene;
  map: WorldMap;
  network: GameNetwork;
  local: LocalPlayer;
  remotes(): Iterable<RemotePlayer>;
  lights: LightRegistry;
  env: Environment;
}

export interface GameSystem {
  readonly id: string;
  create(ctx: WorldContext): void;
  update?(time: number, deltaMs: number): void;
  destroy?(): void;
}

export class SystemManager {
  private readonly systems: GameSystem[] = [];

  constructor(private readonly ctx: WorldContext) {}

  add(system: GameSystem): this {
    if (this.systems.some((s) => s.id === system.id)) throw new Error(`System "${system.id}" registered twice`);
    this.systems.push(system);
    system.create(this.ctx);
    return this;
  }

  get<T extends GameSystem>(id: string): T | undefined {
    return this.systems.find((s) => s.id === id) as T | undefined;
  }

  update(time: number, deltaMs: number): void {
    for (const s of this.systems) s.update?.(time, deltaMs);
  }

  destroy(): void {
    for (const s of this.systems.splice(0).reverse()) s.destroy?.();
  }
}
