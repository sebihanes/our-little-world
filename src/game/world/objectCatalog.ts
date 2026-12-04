/**
 * Static world objects. Each entry describes the texture size and the collision footprint at
 * the base of the sprite. New object kinds (crops, workbenches, animal pens, buildings) are
 * added here plus a draw function in art/objectArt.ts.
 */

export type ObjectType =
  | 'oak'
  | 'pine'
  | 'cherry'
  | 'bush'
  | 'berryBush'
  | 'rock'
  | 'cottage'
  | 'fenceH'
  | 'fenceV'
  | 'lamp'
  | 'bench'
  | 'mailbox'
  | 'well';

export interface ObjectDef {
  width: number;
  height: number;
  /** Collision box centred on x, ending at the sprite's base y (minus `lift`). */
  collider?: { w: number; h: number; lift?: number };
  /** Emits a warm light halo at this offset from the base. */
  light?: { dx: number; dy: number; radius: number };
}

export const OBJECTS: Record<ObjectType, ObjectDef> = {
  oak: { width: 32, height: 40, collider: { w: 10, h: 6 } },
  pine: { width: 24, height: 40, collider: { w: 8, h: 6 } },
  cherry: { width: 32, height: 40, collider: { w: 10, h: 6 } },
  bush: { width: 18, height: 15, collider: { w: 14, h: 7 } },
  berryBush: { width: 18, height: 15, collider: { w: 14, h: 7 } },
  rock: { width: 16, height: 12, collider: { w: 12, h: 6 } },
  cottage: { width: 80, height: 78, collider: { w: 72, h: 44, lift: 4 } },
  fenceH: { width: 16, height: 14, collider: { w: 16, h: 5 } },
  fenceV: { width: 8, height: 20, collider: { w: 6, h: 16 } },
  lamp: { width: 10, height: 30, collider: { w: 4, h: 3 }, light: { dx: 0, dy: -24, radius: 30 } },
  bench: { width: 26, height: 16, collider: { w: 24, h: 6 } },
  mailbox: { width: 12, height: 20, collider: { w: 6, h: 4 } },
  well: { width: 26, height: 32, collider: { w: 22, h: 12 } },
};

export interface PlacedObject {
  type: ObjectType;
  /** Base centre, in world pixels. */
  x: number;
  y: number;
}
