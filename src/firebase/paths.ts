/** Single source of truth for database paths. Mirrors database.rules.json. */
export const paths = {
  worlds: () => 'worlds',
  meta: (w: string) => `worlds/${w}/meta`,
  slots: (w: string) => `worlds/${w}/slots`,
  partnerSlot: (w: string) => `worlds/${w}/slots/partner`,
  invite: (w: string) => `worlds/${w}/invite`,
  players: (w: string) => `worlds/${w}/players`,
  player: (w: string, uid: string) => `worlds/${w}/players/${uid}`,
  presence: (w: string) => `worlds/${w}/presence`,
  presenceConnections: (w: string, uid: string) => `worlds/${w}/presence/${uid}/connections`,
  presenceLastSeen: (w: string, uid: string) => `worlds/${w}/presence/${uid}/lastSeen`,
  /** Reserved for future systems (farming, crafting, animals, buildings, quests). */
  state: (w: string, system: string) => `worlds/${w}/state/${system}`,
  userWorlds: (uid: string) => `users/${uid}/worlds`,
  userWorld: (uid: string, w: string) => `users/${uid}/worlds/${w}`,
} as const;

export function isPermissionDenied(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const text = `${e?.code ?? ''} ${e?.message ?? ''}`.toLowerCase();
  return text.includes('permission');
}
