import { GameEvent, gameEvents } from '../events';
import { REGIONS, type RegionId } from '../world/regions';
import { regionAtPx, zoneAt, type Door, type ZoneId } from '../world/worldMap';
import type { GameSystem, WorldContext } from './GameSystem';

export interface RegionEvent {
  id: RegionId;
  name: string;
  tagline: string;
}

/**
 * Doors between the overworld and the interiors (fade out, move, fade in), camera bounds per
 * zone, and the region banner shown when you walk into a new part of the world.
 */
export class ZoneSystem implements GameSystem {
  readonly id = 'zones';
  private ctx!: WorldContext;
  private busy = false;
  private zone: ZoneId = 'overworld';
  private region: RegionId | null = null;
  private pendingRegion: RegionId | null = null;
  private pendingSince = 0;

  constructor(private readonly onZoneChanged: (zone: ZoneId) => void) {}

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    this.zone = zoneAt(ctx.map, ctx.local.sprite.x, ctx.local.sprite.y);
    this.applyZone(this.zone);
  }

  get current(): ZoneId {
    return this.zone;
  }

  private applyZone(zone: ZoneId): void {
    const def = this.ctx.map.zones[zone];
    const cam = this.ctx.scene.cameras.main;
    cam.setBounds(def.bounds.x, def.bounds.y, def.bounds.w, def.bounds.h);
    cam.setBackgroundColor(def.interior ? '#0b0812' : '#2f5a7a');
    this.onZoneChanged(zone);
    cam.centerOn(this.ctx.local.sprite.x, this.ctx.local.sprite.y);
  }

  update(time: number): void {
    const { local, map } = this.ctx;
    const x = local.sprite.x;
    const y = local.sprite.y;

    if (!this.busy) {
      const v = local.velocity;
      for (const door of map.doors) {
        if (door.zone !== this.zone) continue;
        const t = door.trigger;
        if (x < t.x || x > t.x + t.w || y < t.y || y > t.y + t.h) continue;
        const pushing =
          (door.dir === 'up' && v.y < -5) ||
          (door.dir === 'down' && v.y > 5) ||
          (door.dir === 'left' && v.x < -5) ||
          (door.dir === 'right' && v.x > 5);
        if (pushing) {
          this.use(door);
          break;
        }
      }
    }

    // Region banner, after a short settle so walking along a border doesn't spam it.
    const r = regionAtPx(map, x, y);
    if (r !== this.pendingRegion) {
      this.pendingRegion = r;
      this.pendingSince = time;
    }
    if (this.pendingRegion !== this.region && time - this.pendingSince > 450) {
      const first = this.region === null;
      this.region = this.pendingRegion;
      const info = REGIONS[this.region];
      if (!first || info) gameEvents.emit(GameEvent.Region, { id: this.region, name: info.name, tagline: info.tagline } satisfies RegionEvent);
    }
    this.ctx.env.region = this.region ?? r;
  }

  private use(door: Door): void {
    this.busy = true;
    const { local, scene } = this.ctx;
    const cam = scene.cameras.main;
    local.frozen = true;
    cam.fadeOut(220, 16, 10, 22);
    cam.once('camerafadeoutcomplete', () => {
      local.teleport(door.to.x, door.to.y, door.to.dir);
      this.zone = door.to.zone;
      this.ctx.env.zone = this.zone;
      this.applyZone(this.zone);
      cam.fadeIn(360, 16, 10, 22);
      scene.time.delayedCall(140, () => {
        local.frozen = false;
        this.busy = false;
      });
    });
  }
}
