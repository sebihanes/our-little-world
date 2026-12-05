import { get, push, ref, serverTimestamp, set } from 'firebase/database';
import { fb } from '../firebase/app';
import { isPermissionDenied, paths } from '../firebase/paths';
import type { WorldMeta, WorldSummary } from '../shared/types';

const TOKEN_ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomToken(length = 28): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += TOKEN_ALPHABET[b % TOKEN_ALPHABET.length];
  return out;
}

export function sanitizeWorldName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 32) || 'Our Little World';
}

/** Creates a world owned by `uid`. Returns the new world id. */
export async function createWorld(uid: string, rawName: string): Promise<string> {
  const { db } = fb();
  const name = sanitizeWorldName(rawName);
  const worldRef = push(ref(db, paths.worlds()));
  const worldId = worldRef.key!;
  await set(worldRef, {
    meta: { name, createdAt: serverTimestamp(), createdBy: uid },
    invite: { token: randomToken() },
    slots: { owner: { uid, joinedAt: serverTimestamp() } },
  });
  await set(ref(db, paths.userWorld(uid, worldId)), { name, joinedAt: serverTimestamp() });
  // New worlds start from scratch (wild land, tiny cabin). If the database rules don't know
  // this field yet the world simply stays "classic".
  await set(ref(db, paths.state(worldId, 'world')), { start: 'wild', house: 1, at: serverTimestamp() }).catch((e) =>
    console.warn('[world] could not mark the world as a fresh start', e),
  );
  return worldId;
}

/** Reading meta only succeeds for members, so this doubles as a membership check. */
export async function getWorldMetaIfMember(worldId: string): Promise<WorldMeta | null> {
  const { db } = fb();
  try {
    const snap = await get(ref(db, paths.meta(worldId)));
    return snap.exists() ? (snap.val() as WorldMeta) : null;
  } catch (err) {
    if (isPermissionDenied(err)) return null;
    throw err;
  }
}

export class JoinError extends Error {}

/**
 * Claims the partner slot with the invite token. The security rules only allow this when
 * the token matches and the slot is still free, which caps every world at two players.
 */
export async function joinWorld(uid: string, worldId: string, token: string): Promise<WorldMeta> {
  const { db } = fb();
  let meta = await getWorldMetaIfMember(worldId);
  if (!meta) {
    try {
      await set(ref(db, paths.partnerSlot(worldId)), { uid, token, joinedAt: serverTimestamp() });
    } catch (err) {
      if (isPermissionDenied(err)) {
        throw new JoinError('This invitation is not valid anymore, or the world already has two players.');
      }
      throw err;
    }
    meta = await getWorldMetaIfMember(worldId);
    if (!meta) throw new JoinError('Could not open the world after joining. Please try again.');
  }
  await set(ref(db, paths.userWorld(uid, worldId)), { name: meta.name, joinedAt: serverTimestamp() });
  return meta;
}

export async function getInviteToken(worldId: string): Promise<string | null> {
  const { db } = fb();
  const snap = await get(ref(db, `${paths.invite(worldId)}/token`));
  return snap.exists() ? String(snap.val()) : null;
}

export async function listMyWorlds(uid: string): Promise<WorldSummary[]> {
  const { db } = fb();
  const snap = await get(ref(db, paths.userWorlds(uid)));
  if (!snap.exists()) return [];
  const raw = snap.val() as Record<string, { name: string; joinedAt: number }>;
  return Object.entries(raw)
    .map(([id, v]) => ({ id, name: v.name, joinedAt: v.joinedAt }))
    .sort((a, b) => b.joinedAt - a.joinedAt);
}

// ---------- Invite links ----------

export interface InviteParams {
  worldId: string;
  token: string;
}

export function buildInviteLink(worldId: string, token: string): string {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set('world', worldId);
  url.searchParams.set('invite', token);
  return url.toString();
}

const WORLD_ID_RE = /^[A-Za-z0-9_-]{10,40}$/;
const TOKEN_RE = /^[A-Za-z0-9]{20,64}$/;

/** Accepts a full invite link, or a bare "worldId.token" code. */
export function parseInvite(input: string): InviteParams | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    const worldId = url.searchParams.get('world') ?? '';
    const token = url.searchParams.get('invite') ?? '';
    if (WORLD_ID_RE.test(worldId) && TOKEN_RE.test(token)) return { worldId, token };
  } catch {
    // Not a URL, fall through to code format.
  }
  const [worldId, token] = text.split('.');
  if (worldId && token && WORLD_ID_RE.test(worldId) && TOKEN_RE.test(token)) return { worldId, token };
  return null;
}

export function readUrlParams(): { worldId: string | null; invite: InviteParams | null } {
  const params = new URLSearchParams(window.location.search);
  const worldId = params.get('world');
  const token = params.get('invite');
  const invite = worldId && token ? parseInvite(`${worldId}.${token}`) : null;
  return { worldId: worldId && WORLD_ID_RE.test(worldId) ? worldId : null, invite };
}

/** Keeps `?world=` in the address bar (so refresh re-enters) but never the invite token. */
export function setUrlWorld(worldId: string | null): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('invite');
  if (worldId) url.searchParams.set('world', worldId);
  else url.searchParams.delete('world');
  window.history.replaceState(null, '', url.toString());
}
