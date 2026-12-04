export type Direction = 'down' | 'up' | 'left' | 'right';
export const DIRECTIONS: readonly Direction[] = ['down', 'left', 'right', 'up'];

export interface Appearance {
  skin: number;
  hair: number;
  hairStyle: number;
  outfit: number;
  accessory: number;
}

export type EmoteType = 'heart' | 'happy' | 'music' | 'flower';
export const EMOTES: readonly EmoteType[] = ['heart', 'happy', 'music', 'flower'];

export interface EmoteEvent {
  type: EmoteType;
  at: number;
}

/** What is stored at worlds/{worldId}/players/{uid}. */
export interface PlayerRecord {
  name: string;
  appearance: Appearance;
  x: number;
  y: number;
  dir: Direction;
  moving: boolean;
  updatedAt?: number;
  emote?: EmoteEvent;
}

export interface PlayerProfile {
  name: string;
  appearance: Appearance;
}

export interface WorldMeta {
  name: string;
  createdAt: number;
  createdBy: string;
}

export interface WorldSlots {
  owner?: { uid: string; joinedAt: number };
  partner?: { uid: string; joinedAt: number };
}

export interface PresenceRecord {
  connections?: Record<string, boolean>;
  lastSeen?: number;
}

export interface WorldSummary {
  id: string;
  name: string;
  joinedAt: number;
}

export interface PartnerInfo {
  uid: string;
  /** null until the partner has created their character. */
  name: string | null;
  online: boolean;
  lastSeen: number | null;
}
