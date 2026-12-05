import Phaser from 'phaser';
import type { Appearance, Direction, EmoteType } from '../../shared/types';
import { FEET_Y, FRAME_H, frameName } from '../art/characterArt';
import { ensureCharacterTexture, idleAnimKey, TEX, walkAnimKey } from '../art/textures';
import { SYNC } from '../config';
import { DEPTH } from '../depth';

/**
 * Visual representation shared by the local and the remote player: animated body,
 * contact shadow, name tag and emote bubble.
 */
export class Character {
  readonly sprite: Phaser.GameObjects.Sprite;
  dir: Direction = 'down';
  moving = false;

  private textureKey: string;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private bubble: Phaser.GameObjects.Image | null = null;
  private bubbleTimer: Phaser.Time.TimerEvent | null = null;
  private bubbleLift = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    sprite: Phaser.GameObjects.Sprite,
    name: string,
    appearance: Appearance,
  ) {
    this.sprite = sprite;
    this.textureKey = ensureCharacterTexture(scene, appearance);
    sprite.setTexture(this.textureKey, frameName('down', 0));
    sprite.setOrigin(0.5, FEET_Y / FRAME_H);
    sprite.anims.play(idleAnimKey(this.textureKey, 'down'));
    this.shadow = scene.add.image(sprite.x, sprite.y, TEX.shadowSmall).setDepth(DEPTH.groundDecal);
    this.label = scene.add
      .text(sprite.x, sprite.y, name, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '8px',
        color: '#fffaf2',
        stroke: '#3b2733',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.overlay);
    this.syncAttachments();
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  setName(name: string): void {
    if (this.label.text !== name) this.label.setText(name);
  }

  setAppearance(appearance: Appearance): void {
    const key = ensureCharacterTexture(this.scene, appearance);
    if (key === this.textureKey) return;
    this.textureKey = key;
    this.sprite.anims.stop();
    this.sprite.setTexture(key, frameName(this.dir, 0));
    this.applyAnimation(true);
  }

  /** Matches the label's texture resolution to the camera zoom so text stays crisp. */
  setTextResolution(zoom: number): void {
    this.label.setResolution(Math.max(1, Math.round(zoom)));
  }

  setFacing(dir: Direction, moving: boolean, speedScale = 1): void {
    const changed = dir !== this.dir || moving !== this.moving;
    this.dir = dir;
    this.moving = moving;
    if (changed) this.applyAnimation();
    this.sprite.anims.timeScale = moving ? Phaser.Math.Clamp(speedScale, 0.6, 1.7) : 1;
  }

  showEmote(type: EmoteType): void {
    this.bubble?.destroy();
    this.bubbleTimer?.remove();
    this.bubble = this.scene.add.image(this.x, this.y, TEX.emote(type)).setOrigin(0.5, 1).setDepth(DEPTH.overlay + 1);
    this.bubble.setScale(0.4);
    this.bubbleLift = 0;
    this.scene.tweens.add({ targets: this.bubble, scale: 1, duration: 220, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this, bubbleLift: 3, duration: 600, ease: 'Sine.InOut', yoyo: true, repeat: -1 });
    this.bubbleTimer = this.scene.time.delayedCall(SYNC.emoteDurationMs, () => {
      const b = this.bubble;
      this.bubble = null;
      this.scene.tweens.killTweensOf(this);
      if (b) this.scene.tweens.add({ targets: b, alpha: 0, scale: 0.6, duration: 200, onComplete: () => b.destroy() });
    });
    this.syncAttachments();
  }

  setVisibleAlpha(alpha: number): void {
    this.sprite.setAlpha(alpha);
    this.shadow.setAlpha(alpha);
    this.label.setAlpha(alpha);
    this.bubble?.setAlpha(alpha);
  }

  /** Must run every frame after the sprite moved. */
  syncAttachments(): void {
    const { x, y } = this.sprite;
    this.sprite.setDepth(y);
    this.shadow.setPosition(x, y - 1);
    this.label.setPosition(Math.round(x), Math.round(y - 24));
    this.bubble?.setPosition(Math.round(x), Math.round(y - 33 - this.bubbleLift));
  }

  destroy(): void {
    this.bubbleTimer?.remove();
    this.scene.tweens.killTweensOf(this);
    this.bubble?.destroy();
    this.shadow.destroy();
    this.label.destroy();
    this.sprite.destroy();
  }

  private applyAnimation(force = false): void {
    const key = this.moving ? walkAnimKey(this.textureKey, this.dir) : idleAnimKey(this.textureKey, this.dir);
    this.sprite.anims.play(key, !force);
  }
}
