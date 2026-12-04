import { get, ref, serverTimestamp, set, update } from 'firebase/database';
import { fb } from '../firebase/app';
import { paths } from '../firebase/paths';
import { normalizeAppearance } from '../shared/appearance';
import type { PlayerProfile, PlayerRecord, WorldSlots } from '../shared/types';
import { getSpawnPoint } from '../game/world/worldMap';

export function sanitizePlayerName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 16);
}

export async function getPlayer(worldId: string, uid: string): Promise<PlayerRecord | null> {
  const { db } = fb();
  const snap = await get(ref(db, paths.player(worldId, uid)));
  if (!snap.exists()) return null;
  const rec = snap.val() as PlayerRecord;
  return { ...rec, appearance: normalizeAppearance(rec.appearance) };
}

/** Creates the player's record on first visit, or updates name and look later. */
export async function saveProfile(worldId: string, uid: string, profile: PlayerProfile): Promise<void> {
  const { db } = fb();
  const name = sanitizePlayerName(profile.name);
  const appearance = normalizeAppearance(profile.appearance);
  const existing = await get(ref(db, paths.player(worldId, uid)));
  if (existing.exists()) {
    await update(ref(db, paths.player(worldId, uid)), { name, appearance });
    return;
  }
  const slotsSnap = await get(ref(db, paths.slots(worldId)));
  const slots = (slotsSnap.val() ?? {}) as WorldSlots;
  const spawn = getSpawnPoint(slots.partner?.uid === uid ? 1 : 0);
  await set(ref(db, paths.player(worldId, uid)), {
    name,
    appearance,
    x: spawn.x,
    y: spawn.y,
    dir: 'down',
    moving: false,
    updatedAt: serverTimestamp(),
  });
}
