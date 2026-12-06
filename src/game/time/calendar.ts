/**
 * Real-world calendar moments: seasons, holidays and the world's own anniversaries. Everything
 * is computed from the date, so both players see the same celebration without any sync.
 */

let offsetMs = 0;

/** Dev preview only: pretend today is another date. */
export function setDateOverride(isoDate: string | null): void {
  if (!isoDate) {
    offsetMs = 0;
    return;
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, m - 1, d, new Date().getHours(), new Date().getMinutes()).getTime();
  offsetMs = Number.isFinite(target) ? target - Date.now() : 0;
}

export function calendarNow(serverMs: number): Date {
  return new Date(serverMs + offsetMs);
}

export interface Festival {
  id: string;
  title: string;
  lines: string[];
  /** Rain falls as snow; light snow on cloudy days too. */
  snow?: boolean;
  /** Fairy lights on the houses (colours). */
  lights?: number[];
  /** Hearts float around the world. */
  hearts?: boolean;
  /** Fireworks over the world at night. */
  fireworks?: boolean;
}

const WINTER_LIGHTS = [0xff6a6a, 0xffd25a, 0x7ad8ff, 0x8affb0, 0xff9ad8];
const SPOOKY_LIGHTS = [0xff9a3a, 0xb06aff, 0xffd25a];

function inRange(month: number, day: number, from: [number, number], to: [number, number]): boolean {
  const v = month * 100 + day;
  const a = from[0] * 100 + from[1];
  const b = to[0] * 100 + to[1];
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}

/** Festivals active on a date (months are 1–12). */
export function festivalsOn(date: Date): Festival[] {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const out: Festival[] = [];
  if (m === 12 || m === 1 || m === 2) {
    out.push({ id: 'winter', title: 'Winter has come', lines: ['On cold days the rain turns to snow. Stay close and keep warm.'], snow: true });
  }
  if (inRange(m, d, [12, 1], [1, 6])) {
    out.push({ id: 'lights', title: 'Winter lights are up ✨', lines: ['Fairy lights twinkle on the houses until Epiphany. They shine best at night.'], lights: WINTER_LIGHTS });
  }
  if (inRange(m, d, [12, 24], [12, 26])) {
    out.push({ id: 'christmas', title: 'Merry Christmas! 🎄', lines: ['Look up tonight: the sky is celebrating with you.'], fireworks: true });
  }
  if (inRange(m, d, [12, 31], [1, 1])) {
    out.push({ id: 'newyear', title: 'Happy New Year! 🎆', lines: ['Fireworks light up every night. Make a wish together.'], fireworks: true });
  }
  if (inRange(m, d, [2, 13], [2, 15])) {
    out.push({ id: 'valentine', title: "Happy Valentine's Day 💘", lines: ['Love is in the air (literally). Send each other a letter today.'], hearts: true });
  }
  if (inRange(m, d, [10, 29], [10, 31])) {
    out.push({ id: 'spooky', title: 'Spooky season 🎃', lines: ['Orange lanterns glow on the houses for a few nights.'], lights: SPOOKY_LIGHTS });
  }
  return out;
}

export interface Anniversary {
  days: number;
  label: string;
}

const DAY_MS = 86_400_000;
const SPECIAL_DAYS = [7, 50, 100, 200, 300, 500, 777, 1000];

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** The world's anniversary on `today`, if it is one. */
export function anniversaryOn(createdAt: number, today: Date): Anniversary | null {
  const created = new Date(createdAt);
  const days = Math.round((startOfDay(today) - startOfDay(created)) / DAY_MS);
  if (days <= 0) return null;
  if (created.getDate() === today.getDate()) {
    const months = (today.getFullYear() - created.getFullYear()) * 12 + today.getMonth() - created.getMonth();
    if (months >= 1) {
      if (months % 12 === 0) return { days, label: months === 12 ? '1 year' : `${months / 12} years` };
      return { days, label: months === 1 ? '1 month' : `${months} months` };
    }
  }
  if (SPECIAL_DAYS.includes(days)) return { days, label: `${days} days` };
  return null;
}
