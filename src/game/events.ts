import Phaser from 'phaser';

/** Bridge between React UI and Phaser scenes. */
export const gameEvents = new Phaser.Events.EventEmitter();

export const GameEvent = {
  /** UI → game: play an emote (payload: EmoteType). */
  Emote: 'emote',
  /** game → UI: the world scene finished building. */
  Ready: 'ready',
} as const;
