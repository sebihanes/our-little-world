import type { WorldVariant } from '../game/world/worldMap';
import {
  onDisconnect,
  get,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type DatabaseReference,
} from 'firebase/database';
import { fb } from '../firebase/app';
import { paths } from '../firebase/paths';
import { normalizeAppearance } from '../shared/appearance';
import type { GameNetwork, LocalPlayerState, RemotePlayerState } from '../game/network';
import type {
  Appearance,
  EmoteType,
  PartnerInfo,
  PlayerRecord,
  PresenceRecord,
  WorldSlots,
} from '../shared/types';
import { SYNC } from '../game/config';

type Listener<T> = (value: T) => void;

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Live connection to one world: position sync, presence (online/offline with onDisconnect),
 * emotes and partner status. Firebase reconnects automatically; on every reconnect presence
 * is re-registered and the latest local state is flushed.
 */
export class WorldSession implements GameNetwork {
  readonly localName: string;
  readonly localAppearance: Appearance;
  readonly spawn: LocalPlayerState;

  private readonly db = fb().db;
  private unsubs: Array<() => void> = [];
  private connectionRef: DatabaseReference | null = null;
  private connected = false;
  private disposed = false;

  private latest: LocalPlayerState;
  private lastSent: LocalPlayerState | null = null;
  private lastSentAt = 0;
  private flushTimer: number | undefined;

  private serverOffset = 0;
  private createdAt: number | null = null;
  private players: Record<string, PlayerRecord> = {};
  private presence: Record<string, PresenceRecord> = {};
  private slots: WorldSlots = {};

  private remoteListeners = new Set<Listener<RemotePlayerState[]>>();
  private partnerListeners = new Set<Listener<PartnerInfo | null>>();
  private connectionListeners = new Set<Listener<boolean>>();

  constructor(
    readonly worldId: string,
    readonly worldName: string,
    readonly localUid: string,
    record: PlayerRecord,
  ) {
    this.localName = record.name;
    this.localAppearance = normalizeAppearance(record.appearance);
    this.spawn = { x: record.x, y: record.y, dir: record.dir ?? 'down', moving: false };
    this.latest = { ...this.spawn };
    this.start();
  }

  // ---------- GameNetwork ----------

  publishState(state: LocalPlayerState): void {
    this.latest = { x: round(state.x), y: round(state.y), dir: state.dir, moving: state.moving };
    // Starting/stopping is sent right away so the partner's animation reacts instantly.
    if (this.lastSent && this.lastSent.moving !== this.latest.moving) this.flush();
  }

  sendEmote(type: EmoteType): void {
    if (!this.connected) return;
    void update(ref(this.db, paths.player(this.worldId, this.localUid)), {
      emote: { type, at: serverTimestamp() },
    }).catch((err) => console.warn('[session] emote failed', err));
  }

  subscribeRemotes(cb: Listener<RemotePlayerState[]>): () => void {
    this.remoteListeners.add(cb);
    cb(this.remoteStates());
    return () => this.remoteListeners.delete(cb);
  }

  serverNow(): number {
    return Date.now() + this.serverOffset;
  }

  partnerUid(): string | null {
    return this.partnerInfo()?.uid ?? null;
  }

  worldCreatedAt(): number | null {
    return this.createdAt;
  }

  /** Which map this world uses: 'wild' (created after the start-from-scratch update) or 'classic'. */
  async loadVariant(): Promise<WorldVariant> {
    try {
      const snap = await get(ref(this.db, paths.state(this.worldId, 'world/start')));
      return snap.val() === 'wild' ? 'wild' : 'classic';
    } catch (e) {
      console.warn('[session] could not read the world type', e);
      return 'classic';
    }
  }

  subscribeWorldState(key: string, cb: Listener<unknown>): () => void {
    const off = onValue(
      ref(this.db, paths.state(this.worldId, key)),
      (snap) => cb(snap.val()),
      (err) => console.warn(`[session] state/${key} listener failed`, err),
    );
    this.unsubs.push(off);
    return off;
  }

  async setWorldState(key: string, value: Record<string, unknown>): Promise<void> {
    await update(ref(this.db, paths.state(this.worldId, key)), { ...value, updatedAt: serverTimestamp() });
  }

  /**
   * Atomic read-modify-write. `fn` returns undefined for "no change". The SDK runs `fn` first on
   * the locally cached value (possibly null before data arrives), and aborting on that would
   * never consult the server, so "no change" is written back as the current value instead: the
   * server then confirms it or reruns `fn` with the real data. `committed` is true only when the
   * final run made a change.
   */
  async transactWorldState<T>(key: string, fn: (current: T | null) => T | null | undefined): Promise<{ committed: boolean; value: T | null }> {
    let applied = false;
    const res = await runTransaction(ref(this.db, paths.state(this.worldId, key)), (cur) => {
      const current = (cur ?? null) as T | null;
      const next = fn(current);
      applied = next !== undefined;
      return next === undefined ? current : next;
    });
    return { committed: res.committed && applied, value: (res.snapshot.val() ?? null) as T | null };
  }
  async updateWorldState(updates: Record<string, unknown>): Promise<void> {
    await update(ref(this.db, `worlds/${this.worldId}/state`), updates);
  }

  // ---------- UI-facing ----------

  subscribePartner(cb: Listener<PartnerInfo | null>): () => void {
    this.partnerListeners.add(cb);
    cb(this.partnerInfo());
    return () => this.partnerListeners.delete(cb);
  }

  subscribeConnection(cb: Listener<boolean>): () => void {
    this.connectionListeners.add(cb);
    cb(this.connected);
    return () => this.connectionListeners.delete(cb);
  }

  /** Leaves the world cleanly: marks this device offline and stops all listeners. */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    window.clearInterval(this.flushTimer);
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.remoteListeners.clear();
    this.partnerListeners.clear();
    this.connectionListeners.clear();
    if (this.connected) {
      const playerRef = ref(this.db, paths.player(this.worldId, this.localUid));
      const writes: Promise<unknown>[] = [
        update(playerRef, { ...this.latest, moving: false, updatedAt: serverTimestamp() }),
        set(ref(this.db, paths.presenceLastSeen(this.worldId, this.localUid)), serverTimestamp()),
      ];
      if (this.connectionRef) {
        writes.push(onDisconnect(this.connectionRef).cancel(), remove(this.connectionRef));
      }
      await Promise.allSettled(writes);
    }
  }

  // ---------- internals ----------

  private start(): void {
    const { db, worldId } = this;

    void get(ref(db, `${paths.meta(worldId)}/createdAt`))
      .then((snap) => {
        if (typeof snap.val() === 'number') this.createdAt = snap.val() as number;
      })
      .catch(() => undefined);

    this.unsubs.push(
      onValue(ref(db, '.info/connected'), (snap) => {
        this.connected = snap.val() === true;
        this.connectionListeners.forEach((l) => l(this.connected));
        if (this.connected) void this.registerPresence();
      }),
    );

    this.unsubs.push(
      onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
        this.serverOffset = Number(snap.val()) || 0;
      }),
    );

    this.unsubs.push(
      onValue(ref(db, paths.players(worldId)), (snap) => {
        this.players = (snap.val() ?? {}) as Record<string, PlayerRecord>;
        this.emitRemotes();
        this.emitPartner();
      }),
    );

    this.unsubs.push(
      onValue(ref(db, paths.presence(worldId)), (snap) => {
        this.presence = (snap.val() ?? {}) as Record<string, PresenceRecord>;
        this.emitRemotes();
        this.emitPartner();
      }),
    );

    this.unsubs.push(
      onValue(ref(db, paths.slots(worldId)), (snap) => {
        this.slots = (snap.val() ?? {}) as WorldSlots;
        this.emitPartner();
      }),
    );

    this.flushTimer = window.setInterval(() => this.flush(), SYNC.sendIntervalMs);

    const onHide = () => {
      if (document.visibilityState === 'hidden') this.flush(true);
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    this.unsubs.push(() => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    });
  }

  private async registerPresence(): Promise<void> {
    const { db, worldId, localUid } = this;
    try {
      const connRef = push(ref(db, paths.presenceConnections(worldId, localUid)));
      const lastSeenRef = ref(db, paths.presenceLastSeen(worldId, localUid));
      const movingRef = ref(db, `${paths.player(worldId, localUid)}/moving`);
      // Register the server-side cleanup first, then announce ourselves.
      await onDisconnect(connRef).remove();
      await onDisconnect(lastSeenRef).set(serverTimestamp());
      await onDisconnect(movingRef).set(false);
      if (this.disposed) {
        await onDisconnect(connRef).cancel();
        return;
      }
      await set(connRef, true);
      await set(lastSeenRef, serverTimestamp());
      this.connectionRef = connRef;
      // Push whatever happened while we were offline.
      this.lastSent = null;
      this.flush(true);
    } catch (err) {
      console.warn('[session] presence registration failed', err);
    }
  }

  private flush(force = false): void {
    if (!this.connected || this.disposed) return;
    const s = this.latest;
    const prev = this.lastSent;
    const changed =
      !prev || prev.x !== s.x || prev.y !== s.y || prev.dir !== s.dir || prev.moving !== s.moving;
    const now = performance.now();
    if (!changed && !force) return;
    if (!force && now - this.lastSentAt < SYNC.sendIntervalMs * 0.5) return;
    this.lastSent = { ...s };
    this.lastSentAt = now;
    void update(ref(this.db, paths.player(this.worldId, this.localUid)), {
      x: s.x,
      y: s.y,
      dir: s.dir,
      moving: s.moving,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.warn('[session] position sync failed', err));
  }

  private isOnline(uid: string): boolean {
    const conns = this.presence[uid]?.connections;
    return !!conns && Object.keys(conns).length > 0;
  }

  private remoteStates(): RemotePlayerState[] {
    return Object.entries(this.players)
      .filter(([uid, p]) => uid !== this.localUid && p && typeof p.x === 'number')
      .map(([uid, p]) => ({
        uid,
        name: p.name,
        appearance: normalizeAppearance(p.appearance),
        x: p.x,
        y: p.y,
        dir: p.dir ?? 'down',
        moving: !!p.moving,
        online: this.isOnline(uid),
        emote: p.emote ?? null,
      }));
  }

  private partnerInfo(): PartnerInfo | null {
    const { owner, partner } = this.slots;
    const uid = owner?.uid === this.localUid ? partner?.uid : owner?.uid;
    if (!uid) return null;
    return {
      uid,
      name: this.players[uid]?.name ?? null,
      online: this.isOnline(uid),
      lastSeen: this.presence[uid]?.lastSeen ?? null,
    };
  }

  private emitRemotes(): void {
    if (!this.remoteListeners.size) return;
    const states = this.remoteStates();
    this.remoteListeners.forEach((l) => l(states));
  }

  private emitPartner(): void {
    if (!this.partnerListeners.size) return;
    const info = this.partnerInfo();
    this.partnerListeners.forEach((l) => l(info));
  }
}
