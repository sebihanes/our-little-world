import Phaser from 'phaser';
import { virtualStick } from './virtualStick';

export interface MoveInput {
  /** Direction with length ≤ 1. */
  x: number;
  y: number;
  run: boolean;
}

type KeyName = 'W' | 'A' | 'S' | 'D' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'SHIFT';

/** Merges keyboard (WASD + arrows, Shift to run) and the on-screen joystick. */
export class InputController {
  private readonly keys: Record<KeyName, Phaser.Input.Keyboard.Key> | null;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    this.keys = kb ? (kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT') as Record<KeyName, Phaser.Input.Keyboard.Key>) : null;
  }

  read(): MoveInput {
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (k) {
      if (k.A.isDown || k.LEFT.isDown) x -= 1;
      if (k.D.isDown || k.RIGHT.isDown) x += 1;
      if (k.W.isDown || k.UP.isDown) y -= 1;
      if (k.S.isDown || k.DOWN.isDown) y += 1;
    }
    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len, run: !!k?.SHIFT.isDown };
    }
    if (virtualStick.active) {
      const len = Math.hypot(virtualStick.x, virtualStick.y);
      if (len > 0.18) {
        const scale = Math.min(1, len) / len;
        return { x: virtualStick.x * scale, y: virtualStick.y * scale, run: len > 0.97 };
      }
    }
    return { x: 0, y: 0, run: false };
  }
}
