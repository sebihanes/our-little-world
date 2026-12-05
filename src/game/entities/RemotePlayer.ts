import Phaser from 'phaser';
import { SYNC } from '../config';
import type { RemotePlayerState } from '../network';
import { Character } from './Character';

/**
 * The partner as seen on this device. Network updates arrive ~10×/s; between them the
 * sprite eases toward the latest position so movement looks continuous.
 */
export class RemotePlayer {
  readonly character: Character;
  private target: RemotePlayerState;
  private lastEmoteAt: number | null;
  private visibleAlpha: number;

  constructor(scene: Phaser.Scene, state: RemotePlayerState) {
    const sprite = scene.add.sprite(state.x, state.y, '__DEFAULT');
    this.character = new Character(scene, sprite, state.name, state.appearance);
    this.target = state;
    // Never replay an emote that was sent before we arrived.
    this.lastEmoteAt = state.emote?.at ?? null;
    this.visibleAlpha = state.online ? 1 : 0;
    this.character.setVisibleAlpha(this.visibleAlpha);
    this.character.setFacing(state.dir, false);
  }

  get uid(): string {
    return this.target.uid;
  }

  get state(): RemotePlayerState {
    return this.target;
  }

  apply(state: RemotePlayerState): void {
    const wasOnline = this.target.online;
    this.target = state;
    this.character.setName(state.name);
    this.character.setAppearance(state.appearance);
    if (state.online && !wasOnline) {
      // Coming back online: appear where they are, not where they left.
      this.character.sprite.setPosition(state.x, state.y);
    }
    if (state.emote && state.emote.at !== this.lastEmoteAt) {
      this.lastEmoteAt = state.emote.at;
      if (state.online) this.character.showEmote(state.emote.type);
    }
  }

  update(deltaMs: number): void {
    const sprite = this.character.sprite;
    const dt = deltaMs / 1000;
    const dx = this.target.x - sprite.x;
    const dy = this.target.y - sprite.y;
    const dist = Math.hypot(dx, dy);
    if (dist > SYNC.snapDistance) {
      // A long jump (door, zone change): reappear softly at the new spot.
      sprite.setPosition(this.target.x, this.target.y);
      if (this.target.online) {
        this.visibleAlpha = 0;
        this.character.setVisibleAlpha(0);
      }
    } else if (dist > 0.05) {
      const k = 1 - Math.exp(-SYNC.remoteLerp * dt);
      sprite.setPosition(sprite.x + dx * k, sprite.y + dy * k);
    }
    const moving = this.target.online && (this.target.moving || dist > 2);
    this.character.setFacing(this.target.dir, moving);

    const wanted = this.target.online ? 1 : 0;
    if (wanted !== this.visibleAlpha) {
      this.visibleAlpha = Phaser.Math.Clamp(this.visibleAlpha + Math.sign(wanted - this.visibleAlpha) * dt * 3, 0, 1);
      this.character.setVisibleAlpha(this.visibleAlpha);
    }
    this.character.syncAttachments();
  }

  destroy(): void {
    this.character.destroy();
  }
}
