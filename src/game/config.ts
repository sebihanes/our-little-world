export const TILE = 16;

/** Ground is baked and culled in square chunks of this many tiles. */
export const CHUNK_TILES = 32;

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
  followLerp: 0.12,
  /** How far (px) the camera leads in the walking direction. */
  lookAhead: 18,
  /** Target number of world pixels on the shorter screen side. */
  targetShortSide: 230,
  minZoom: 2,
  maxZoom: 6,
} as const;

/**
 * World time is derived from the Firebase server clock, so both players always see the
 * same hour and the same weather without writing anything to the database.
 */
export const TIME = {
  /** One full in-game day (24 h) lasts this long in real time: 1 game hour = 1 real minute. */
  dayMs: 24 * 60 * 1000,
  /** Weather is rolled per block of real time. */
  weatherBlockMs: 6 * 60 * 1000,
  /** Fade between weather blocks. */
  weatherRampMs: 45 * 1000,
  rainChance: 0.24,
  stormChance: 0.07,
} as const;
