import type { Appearance, Direction, EmoteEvent, EmoteType } from '../shared/types';

/**
 * The game only talks to the outside world through this interface. The Phaser code never
 * imports Firebase, which keeps the transport swappable and the scenes testable.
 */

export interface LocalPlayerState {
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
}

export interface RemotePlayerState extends LocalPlayerState {
  uid: string;
  name: string;
  appearance: Appearance;
  online: boolean;
  emote: EmoteEvent | null;
}

export interface GameNetwork {
  readonly worldId: string;
  readonly localUid: string;
  readonly localName: string;
  readonly localAppearance: Appearance;
  /** Where the local player starts (their last saved position). */
  readonly spawn: LocalPlayerState;
  /** Called every frame; the implementation throttles network writes. */
  publishState(state: LocalPlayerState): void;
  sendEmote(type: EmoteType): void;
  subscribeRemotes(cb: (players: RemotePlayerState[]) => void): () => void;
  /** Current server time (ms); drives the shared day/night cycle and weather. */
  serverNow(): number;
  /** The other member of the world, once they joined (null before). */
  partnerUid(): string | null;
  /** When the world was created (ms), for anniversaries; null until known. */
  worldCreatedAt(): number | null;
  /** Shared world state for one system, stored under worlds/{id}/state/{key}. */
  subscribeWorldState(key: string, cb: (value: unknown) => void): () => void;
  setWorldState(key: string, value: Record<string, unknown>): Promise<void>;
  /**
   * Atomic read-modify-write of state/{key} (a Firebase transaction). `fn` gets the current
   * value (null if empty) and returns the new value, or undefined to abort. It may run several
   * times when both players write at once, so it must be pure.
   */
  transactWorldState<T>(key: string, fn: (current: T | null) => T | null | undefined): Promise<{ committed: boolean; value: T | null }>;
  /** Multi-path write relative to state/ (null deletes). */
  updateWorldState(updates: Record<string, unknown>): Promise<void>;
}
