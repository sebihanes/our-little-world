import Phaser from 'phaser';
import type { Appearance, Direction } from '../../shared/types';
import { FEET_Y, FRAME_W } from '../art/characterArt';
import { PLAYER } from '../config';
import type { MoveInput } from '../input/InputController';
import type { LocalPlayerState } from '../network';
import { Character } from './Character';

/** The player controlled on this device. Owns an Arcade body at its feet. */
export class LocalPlayer {
  readonly character: Character;
  readonly sprite: Phaser.Physics.Arcade.Sprite;

  constructor(scene: Phaser.Scene, spawn: LocalPlayerState, name: string, appearance: Appearance) {
    this.sprite = scene.physics.add.sprite(spawn.x, spawn.y, '__DEFAULT');
    this.character = new Character(scene, this.sprite, name, appearance);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(PLAYER.bodyWidth, PLAYER.bodyHeight);
    body.setOffset((FRAME_W - PLAYER.bodyWidth) / 2, FEET_Y - PLAYER.bodyHeight);
    this.sprite.setCollideWorldBounds(true);
    this.character.setFacing(spawn.dir, false);
  }

  /** While frozen (door transitions) input is ignored. */
  frozen = false;

  get velocity(): { x: number; y: number } {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    return { x: body.velocity.x, y: body.velocity.y };
  }

  teleport(x: number, y: number, dir: Direction): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.reset(x, y);
    this.character.setFacing(dir, false);
    this.character.syncAttachments();
  }

  update(input: MoveInput): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    if (this.frozen) input = { x: 0, y: 0, run: false };
    const len = Math.hypot(input.x, input.y);
    const moving = len > 0.01;
    const speed = input.run ? PLAYER.runSpeed : PLAYER.walkSpeed;
    body.setVelocity(input.x * speed, input.y * speed);

    let dir = this.character.dir;
    if (moving) dir = pickDirection(input.x, input.y, dir);
    this.character.setFacing(dir, moving, (len * speed) / PLAYER.walkSpeed);
    this.character.syncAttachments();
  }

  state(): LocalPlayerState {
    return { x: this.sprite.x, y: this.sprite.y, dir: this.character.dir, moving: this.character.moving };
  }

  destroy(): void {
    this.character.destroy();
  }
}

/** Dominant axis wins; on near-diagonals keep the current facing to avoid flicker. */
function pickDirection(x: number, y: number, current: Direction): Direction {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const horizontal: Direction = x < 0 ? 'left' : 'right';
  const vertical: Direction = y < 0 ? 'up' : 'down';
  if (Math.abs(ax - ay) < 0.2 && (current === horizontal || current === vertical)) return current;
  return ax > ay ? horizontal : vertical;
}
