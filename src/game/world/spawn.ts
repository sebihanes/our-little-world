import { PLAYER, TILE } from '../config';
import { getSpawnPoint, objectColliders, type Rect, type WorldMap } from './worldMap';

/**
 * Saved positions may come from an older, smaller map. A position is kept only if it is on a
 * walkable tile that can be reached from home (or inside an interior) and the body would not
 * be stuck inside an object; otherwise the nearest good tile is used, or home.
 */

let reachable: Uint8Array | null = null;
let colliderIndex: Map<number, Rect[]> | null = null;

function key(tx: number, ty: number): number {
  return ty * 4096 + tx;
}

function buildIndex(map: WorldMap): Map<number, Rect[]> {
  const index = new Map<number, Rect[]>();
  for (const o of map.objects) {
    for (const r of objectColliders(o)) {
      for (let ty = Math.floor(r.y / TILE); ty <= Math.floor((r.y + r.h) / TILE); ty++) {
        for (let tx = Math.floor(r.x / TILE); tx <= Math.floor((r.x + r.w) / TILE); tx++) {
          const k = key(tx, ty);
          const list = index.get(k);
          if (list) list.push(r);
          else index.set(k, [r]);
        }
      }
    }
  }
  return index;
}

function flood(map: WorldMap, seeds: Array<{ x: number; y: number }>): Uint8Array {
  const { width, height } = map;
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const walkable = (i: number) => map.blocked[i] === 0 || map.lockedBridge[i] === 1;
  for (const s of seeds) {
    const i = Math.floor(s.y / TILE) * width + Math.floor(s.x / TILE);
    if (!seen[i] && walkable(i)) {
      seen[i] = 1;
      queue.push(i);
    }
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    const y = (i - x) / width;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const j = ny * width + nx;
      if (!seen[j] && walkable(j)) {
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return seen;
}

function bodyFits(map: WorldMap, x: number, y: number): boolean {
  colliderIndex ??= buildIndex(map);
  const body = { x: x - PLAYER.bodyWidth / 2, y: y - PLAYER.bodyHeight, w: PLAYER.bodyWidth, h: PLAYER.bodyHeight };
  const tx0 = Math.floor(body.x / TILE);
  const tx1 = Math.floor((body.x + body.w) / TILE);
  const ty0 = Math.floor(body.y / TILE);
  const ty1 = Math.floor((body.y + body.h) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
      if (map.blocked[ty * map.width + tx] && !map.lockedBridge[ty * map.width + tx]) return false;
      for (const r of colliderIndex.get(key(tx, ty)) ?? []) {
        if (body.x < r.x + r.w && body.x + body.w > r.x && body.y < r.y + r.h && body.y + body.h > r.y) return false;
      }
    }
  }
  return true;
}

export function isValidStandingSpot(map: WorldMap, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  reachable ??= flood(map, [
    map.home,
    ...map.doors.map((d) => ({ x: d.to.x, y: d.to.y })),
  ]);
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return reachable[ty * map.width + tx] === 1 && bodyFits(map, x, y);
}

export function resolveSpawn(map: WorldMap, x: number, y: number, slot: 0 | 1): { x: number; y: number } {
  if (isValidStandingSpot(map, x, y)) return { x, y };
  if (Number.isFinite(x) && Number.isFinite(y)) {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    for (let r = 1; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cx = (tx + dx) * TILE + TILE / 2;
          const cy = (ty + dy) * TILE + TILE - 3;
          if (isValidStandingSpot(map, cx, cy)) return { x: cx, y: cy };
        }
      }
    }
  }
  return getSpawnPoint(slot);
}
