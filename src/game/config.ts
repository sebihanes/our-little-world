export const TILE = 16;

export const PLAYER = {
  walkSpeed: 74,
  runSpeed: 122,
  /** Arcade body (feet) size inside the 20x28 character frame. */
  bodyWidth: 10,
  bodyHeight: 6,
} as const;

export const SYNC = {
  /** Position writes per second ≈ 1000 / sendIntervalMs. */
  sendIntervalMs: 100,
  /** Remote players ease toward their latest known position at this rate. */
  remoteLerp: 14,
  /** Above this distance (px) a remote player teleports instead of sliding. */
  snapDistance: 160,
  emoteDurationMs: 2200,
} as const;

export const CAMERA = {
  followLerp: 0.14,
  /** Target number of world pixels on the shorter screen side. */
  targetShortSide: 230,
  minZoom: 2,
  maxZoom: 6,
} as const;
