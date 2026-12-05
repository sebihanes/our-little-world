import { hash2 } from '../art/pixel';
import { TIME } from '../config';

/**
 * Shared world time and weather. Both are pure functions of the Firebase server clock, so the
 * two players always agree on the hour, the sky colour and whether it rains, with no writes.
 */

export type RGB = [number, number, number];

export interface Sky {
  /** 0–24 */
  hour: number;
  day: number;
  /** Multiply colour for the scene (0–255). */
  ambient: RGB;
  /** 0 = full daylight, ~0.75 = deep night. */
  darkness: number;
  /** 0–1, strongest at sunrise and sunset. */
  golden: number;
  phase: 'dawn' | 'day' | 'dusk' | 'night';
}

export interface Weather {
  /** 0–1 */
  rain: number;
  storm: boolean;
  /** 0–1 */
  clouds: number;
  /** -1…1, horizontal wind for rain, clouds and grass. */
  wind: number;
  kind: 'clear' | 'cloudy' | 'rain' | 'storm';
}

const KEYS: Array<[number, RGB]> = [
  [0, [58, 64, 126]],
  [4.6, [58, 64, 126]],
  [5.5, [128, 108, 168]],
  [6.4, [255, 186, 160]],
  [7.6, [255, 240, 222]],
  [8.5, [255, 255, 255]],
  [16.6, [255, 255, 255]],
  [17.8, [255, 226, 186]],
  [19.0, [250, 168, 136]],
  [19.9, [170, 112, 160]],
  [20.9, [78, 78, 140]],
  [21.6, [58, 64, 126]],
  [24, [58, 64, 126]],
];

/** Days are counted from this date so the HUD shows small, friendly numbers. */
const EPOCH = Date.UTC(2026, 11, 1);

interface Override {
  hour?: number;
  rain?: number;
}
let override: Override | null = null;

/** Development preview only: pins the hour and/or rain. */
export function setClockOverride(o: Override | null): void {
  override = o;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function skyAt(serverMs: number): Sky {
  const hour = override?.hour ?? (((serverMs / TIME.dayMs) % 1) + 1) % 1 * 24;
  let ambient: RGB = KEYS[0][1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [h0, c0] = KEYS[i];
    const [h1, c1] = KEYS[i + 1];
    if (hour >= h0 && hour <= h1) {
      const t = (hour - h0) / Math.max(0.0001, h1 - h0);
      const s = t * t * (3 - 2 * t);
      ambient = [lerp(c0[0], c1[0], s), lerp(c0[1], c1[1], s), lerp(c0[2], c1[2], s)];
      break;
    }
  }
  const lum = (ambient[0] * 0.3 + ambient[1] * 0.55 + ambient[2] * 0.15) / 255;
  const darkness = Math.max(0, Math.min(1, 1 - lum));
  const golden = Math.max(0, 1 - Math.abs(hour - 19) / 1.4) + Math.max(0, 1 - Math.abs(hour - 6.4) / 1.1);
  const phase: Sky['phase'] =
    hour >= 5 && hour < 7.5 ? 'dawn' : hour >= 7.5 && hour < 18 ? 'day' : hour >= 18 && hour < 21 ? 'dusk' : 'night';
  return {
    hour,
    // a gentle 28-day cycle reads nicer in the HUD than an ever-growing counter
    day: ((Math.max(0, Math.floor((serverMs - EPOCH) / TIME.dayMs)) % 28) + 28) % 28 + 1,
    ambient,
    darkness,
    golden: Math.min(1, golden),
    phase,
  };
}

function blockWeather(block: number): { rain: number; storm: boolean; clouds: number } {
  const r = hash2(block, 17, 9091);
  if (r < TIME.stormChance) return { rain: 1, storm: true, clouds: 1 };
  if (r < TIME.rainChance) return { rain: 0.45 + hash2(block, 3, 9092) * 0.45, storm: false, clouds: 0.9 };
  return { rain: 0, storm: false, clouds: hash2(block, 5, 9093) * 0.7 };
}

/** True when the weather block is a rainy one (crops count as watered). */
export function isRainBlock(block: number): boolean {
  return hash2(block, 17, 9091) < TIME.rainChance;
}

export function weatherAt(serverMs: number): Weather {
  const block = Math.floor(serverMs / TIME.weatherBlockMs);
  const into = serverMs - block * TIME.weatherBlockMs;
  const cur = blockWeather(block);
  const prev = blockWeather(block - 1);
  let t = Math.min(1, into / TIME.weatherRampMs);
  t = t * t * (3 - 2 * t);
  let rain = lerp(prev.rain, cur.rain, t);
  const clouds = lerp(prev.clouds, cur.clouds, t);
  if (override?.rain !== undefined) rain = override.rain;
  const storm = cur.storm && t > 0.5 && rain > 0.6;
  const wind = Math.sin(serverMs / 95_000) * 0.6 + (rain > 0.1 ? 0.4 * Math.sign(Math.sin(block)) : 0);
  const kind: Weather['kind'] = storm ? 'storm' : rain > 0.15 ? 'rain' : clouds > 0.45 ? 'cloudy' : 'clear';
  return { rain, storm, clouds: Math.max(clouds, rain), wind: Math.max(-1, Math.min(1, wind)), kind };
}

export function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 6) * 10;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
