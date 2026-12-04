import type Phaser from 'phaser';
import type { GameNetwork } from '../network';
import type { WorldMap } from '../world/worldMap';

/**
 * Extension point for gameplay features. Farming, crafting, animals, buildings and quests
 * are each meant to be one GameSystem that owns its sprites, its input and its own slice of
 * synced data under worlds/{worldId}/state/{systemId}.
 */
export interface WorldContext {
  scene: Phaser.Scene;
  map: WorldMap;
  network: GameNetwork;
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

  update(time: number, deltaMs: number): void {
    for (const s of this.systems) s.update?.(time, deltaMs);
  }

  destroy(): void {
    for (const s of this.systems.splice(0).reverse()) s.destroy?.();
  }
}
