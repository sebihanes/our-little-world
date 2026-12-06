import { GameEvent, gameEvents, type CelebrateEvent } from '../events';
import type { GameNetwork } from '../network';
import type { CoupleMove } from '../../shared/types';
import { CROPS, ITEMS, itemName, seedId, STACK_MAX } from './catalog';
import { FISH } from './content';
import type { Economy } from './Economy';

/**
 * Everything that is about the two of you rather than the farm. Shared data under
 * worlds/{id}/state:
 *
 *   days/{YYYY-MM-DD}/{uid}  true                 who played on which day (claims the daily gift)
 *   bond                     { xp }               the couple's bond, grows when you're together
 *   letters/{id}             Letter               love letters, optionally with a gift inside
 *   wishes/{uid}/{slot}      true                 shooting stars this player wished on
 *   album/{item}             { by, at }           things the couple has found, first finder wins
 *   albumClaims/{n}          true                 album milestone rewards, claimed once
 *
 * Each write is tiny and happens on a player action, so none of this changes the Firebase bill.
 */

// ------------------------------------------------------------------ bond

/** The rules cap one bond write at this much. */
export const BOND_MAX_STEP = 60;
export const BOND_MAX_LEVEL = 50;

export function bondXpForLevel(level: number): number {
  const k = Math.max(1, Math.min(BOND_MAX_LEVEL, level)) - 1;
  return 25 * k * k + 25 * k;
}

export function bondLevelForXp(xp: number): number {
  let l = 1;
  while (l < BOND_MAX_LEVEL && bondXpForLevel(l + 1) <= xp) l++;
  return l;
}

export function bondProgress(xp: number): number {
  const l = bondLevelForXp(xp);
  if (l >= BOND_MAX_LEVEL) return 1;
  const a = bondXpForLevel(l);
  return (xp - a) / (bondXpForLevel(l + 1) - a);
}

export type BondPerkId = CoupleMove | 'trail' | 'twinwish' | 'glow';

export interface BondPerk {
  level: number;
  id: BondPerkId;
  name: string;
  description: string;
  key?: string;
}

export const BOND_PERKS: BondPerk[] = [
  { level: 1, id: 'hug', name: 'Hug', key: 'H', description: 'Hold each other close. Stand next to your partner and press H.' },
  { level: 2, id: 'kiss', name: 'Kiss', key: 'K', description: 'A little kiss, with hearts. Next to your partner, press K.' },
  { level: 3, id: 'dance', name: 'Dance', key: 'N', description: 'Dance together! Press N next to your partner.' },
  { level: 4, id: 'trail', name: 'Heart trail', description: 'Little hearts bloom behind you when you walk side by side.' },
  { level: 5, id: 'twinwish', name: 'Twin wishes', description: 'A wish made together on a shooting star brings twice the gift.' },
  { level: 7, id: 'glow', name: 'Starlight glow', description: 'At night you softly glow when you stand close together.' },
  { level: 10, id: 'fireworks', name: 'Fireworks', key: 'F', description: 'Light up the sky for the two of you. Press F.' },
];

export function perkLevel(id: BondPerkId): number {
  return BOND_PERKS.find((p) => p.id === id)?.level ?? 1;
}

// ------------------------------------------------------------------ days

/** The local calendar day of a timestamp, e.g. "2026-12-06". */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function previousDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1, 12).getTime());
}

// ------------------------------------------------------------------ letters

export interface Letter {
  from: string;
  to: string;
  text: string;
  at: number;
  /** An item gift inside the envelope. */
  item?: string;
  n?: number;
  read?: boolean;
  claimed?: boolean;
}

export const LETTER_MAX = 280;

// ------------------------------------------------------------------ album

export type AlbumGroup = 'Harvest' | 'Fish' | 'Wild finds' | 'Animals' | 'Kitchen' | 'Treasures';
export const ALBUM_GROUPS: AlbumGroup[] = ['Harvest', 'Fish', 'Wild finds', 'Animals', 'Kitchen', 'Treasures'];

export interface AlbumEntry {
  by: string;
  at: number;
}

const KITCHEN = ['salad', 'jam', 'pie', 'berrymix', 'grilledfish', 'fishstew', 'omelette', 'cheese', 'cake'];
const TREASURES = ['copper', 'iron', 'gold', 'crystal', 'bouquet', 'necklace', 'stardust', 'wishStar'];

export const ALBUM: Array<{ id: string; group: AlbumGroup }> = [
  ...CROPS.map((c) => ({ id: c.id, group: 'Harvest' as const })),
  ...FISH.map((f) => ({ id: f.id, group: 'Fish' as const })),
  ...['wildberry', 'mushroom', 'apple'].map((id) => ({ id, group: 'Wild finds' as const })),
  ...['egg', 'milk', 'wool'].map((id) => ({ id, group: 'Animals' as const })),
  ...KITCHEN.map((id) => ({ id, group: 'Kitchen' as const })),
  ...TREASURES.map((id) => ({ id, group: 'Treasures' as const })),
].filter((e) => ITEMS[e.id]);

const ALBUM_IDS = new Set(ALBUM.map((e) => e.id));

export interface AlbumMilestone {
  n: number;
  coins: number;
  xp: number;
}

export const ALBUM_MILESTONES: AlbumMilestone[] = [
  { n: 5, coins: 100, xp: 50 },
  { n: 15, coins: 300, xp: 120 },
  { n: 30, coins: 800, xp: 250 },
  { n: 45, coins: 1500, xp: 400 },
  { n: ALBUM.length, coins: 5000, xp: 1000 },
];

// ------------------------------------------------------------------ helpers

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

type Listener = () => void;

export class Couple {
  days: Record<string, Record<string, boolean>> = {};
  bondXp = 0;
  letters: Record<string, Letter> = {};
  album: Record<string, AlbumEntry> = {};
  albumClaims: Record<string, boolean> = {};
  loaded = false;

  private myWishes: Record<string, boolean> = {};
  private listeners = new Set<Listener>();
  private unsubs: Array<() => void> = [];
  private version = 0;
  private got = new Set<string>();
  private pendingBond = 0;
  private bondTimer = 0;
  private lastBondLevel = 0;
  private albumPending = new Set<string>();
  /** Saves the server refused (e.g. rules not published yet): not retried this session. */
  private albumFailed = new Set<string>();
  private seenLetters = new Set<string>();

  constructor(
    readonly net: GameNetwork,
    readonly economy: Economy,
  ) {
    const watch = <T>(key: string, apply: (v: T | null) => void) =>
      this.unsubs.push(
        net.subscribeWorldState(key, (v) => {
          apply(v as T | null);
          this.got.add(key);
          this.changed();
        }),
      );
    watch<Couple['days']>('days', (v) => (this.days = v ?? {}));
    watch<{ xp?: number }>('bond', (v) => {
      this.bondXp = v?.xp ?? 0;
      this.checkBondLevel();
    });
    watch<Couple['letters']>('letters', (v) => {
      this.letters = v ?? {};
      this.announceLetters();
    });
    watch<Record<string, boolean>>(`wishes/${net.localUid}`, (v) => (this.myWishes = v ?? {}));
    watch<Couple['album']>('album', (v) => (this.album = v ?? {}));
    watch<Couple['albumClaims']>('albumClaims', (v) => (this.albumClaims = v ?? {}));
    this.unsubs.push(economy.subscribe(() => this.scanAlbum(false)));
  }

  /** Waits for the economy and the couple data, then hands out today's gift. */
  async start(): Promise<void> {
    await this.waitFor(() => this.economy.loaded && ['days', 'bond', 'letters', 'album'].every((k) => this.got.has(k)), 15_000);
    this.lastBondLevel = this.bondLevel;
    for (const id of Object.keys(this.letters)) this.seenLetters.add(id);
    this.loaded = true;
    this.scanAlbum(true);
    this.changed();
    await this.claimDailyGift();
    this.cleanupWishes();
    const unread = this.unreadCount;
    if (unread > 0) {
      this.celebrate({
        kind: 'letter',
        title: unread === 1 ? 'A letter is waiting for you' : `${unread} letters are waiting for you`,
        lines: ['Open your mailbox: press L, or the 💌 button.'],
      });
    }
  }

  dispose(): void {
    void this.flushBond();
    this.unsubs.forEach((u) => u());
    this.listeners.clear();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getVersion(): number {
    return this.version;
  }

  private changed(): void {
    this.version++;
    for (const l of [...this.listeners]) l();
  }

  private waitFor(cond: () => boolean, timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
      if (cond()) return resolve();
      const done = () => {
        window.clearTimeout(timer);
        offA();
        offB();
        resolve();
      };
      const check = () => cond() && done();
      // never block the game forever (e.g. while new rules are not published yet)
      const timer = window.setTimeout(done, timeoutMs);
      const offA = this.subscribe(check);
      const offB = this.economy.subscribe(check);
    });
  }

  private celebrate(e: CelebrateEvent): void {
    gameEvents.emit(GameEvent.Celebrate, e);
  }

  private get me(): string {
    return this.net.localUid;
  }

  // ---------------------------------------------------------------- days together

  get today(): string {
    return dayKey(this.net.serverNow());
  }

  /** Days on which both of you came by. */
  get daysTogether(): number {
    return Object.values(this.days).filter((d) => d && Object.keys(d).length >= 2).length;
  }

  get daysPlayed(): number {
    return Object.values(this.days).filter((d) => d?.[this.me]).length;
  }

  /** Consecutive days (up to today, or yesterday if today isn't shared yet) you both played. */
  get streak(): number {
    const both = (k: string) => Object.keys(this.days[k] ?? {}).length >= 2;
    let k = both(this.today) ? this.today : previousDay(this.today);
    let n = 0;
    while (both(k) && n < 3650) {
      n++;
      k = previousDay(k);
    }
    return n;
  }

  private async claimDailyGift(): Promise<void> {
    const key = this.today;
    if (this.days[key]?.[this.me]) return;
    const r = await this.net
      .transactWorldState<boolean>(`days/${key}/${this.me}`, (cur) => (cur ? undefined : true))
      .catch((e) => {
        console.warn('[couple] daily gift unavailable', e);
        return { committed: false };
      });
    if (!r.committed) return;
    const partnerToday = Object.keys(this.days[key] ?? {}).some((u) => u !== this.me);
    const streak = this.streak;
    const level = this.economy.worldLevel;
    const unlocked = CROPS.filter((c) => (c.level ?? 1) <= level);
    const items: Record<string, number> = {};
    const add = (id: string, n: number) => {
      if (ITEMS[id] && this.economy.count(id) + (items[id] ?? 0) + n <= STACK_MAX) items[id] = (items[id] ?? 0) + n;
    };
    add(seedId(pick(unlocked).id), 3);
    add(pick(['wildberry', 'apple', 'mushroom']), 2);
    if (Math.random() < 0.35) add('fertilizer', 1);
    if (Math.random() < 0.15) add(seedId(pick(unlocked).id), 2);
    const coins = 20 + level * 4 + Math.min(200, streak * 10) + (partnerToday ? 30 : 0);
    if (Object.keys(items).length) await this.economy.give(items);
    await this.economy.addCoins(coins);
    const lines = Object.entries(items).map(([id, n]) => `${n} × ${itemName(id)}`);
    lines.push(`${coins} coins`);
    if (partnerToday) lines.push('Your partner already stopped by today. They left a little extra 💗');
    if (streak >= 2) lines.push(`${streak} days in a row together!`);
    this.celebrate({ kind: 'gift', title: 'A gift basket was waiting at your door', lines });
  }

  // ---------------------------------------------------------------- bond

  get bondLevel(): number {
    return bondLevelForXp(this.bondXp + this.pendingBond);
  }

  hasPerk(id: BondPerkId): boolean {
    return this.bondLevel >= perkLevel(id);
  }

  /** Bond XP is batched and saved every few seconds. */
  addBond(n: number): void {
    if (n <= 0 || !this.loaded) return;
    this.pendingBond += n;
    this.checkBondLevel();
    this.changed();
    window.clearTimeout(this.bondTimer);
    this.bondTimer = window.setTimeout(() => void this.flushBond(), 3000);
  }

  private async flushBond(): Promise<void> {
    window.clearTimeout(this.bondTimer);
    let left = this.pendingBond;
    try {
      while (left > 0) {
        const step = Math.min(left, BOND_MAX_STEP);
        await this.net.transactWorldState<{ xp: number }>('bond', (cur) => ({ xp: (cur?.xp ?? 0) + step }));
        left -= step;
        this.pendingBond -= step;
      }
    } catch (e) {
      console.warn('[couple] could not save the bond', e);
    }
  }

  private checkBondLevel(): void {
    if (!this.loaded) return;
    const level = this.bondLevel;
    if (level <= this.lastBondLevel) return;
    for (let l = this.lastBondLevel + 1; l <= level; l++) {
      const perks = BOND_PERKS.filter((p) => p.level === l);
      this.celebrate({
        kind: 'bond',
        title: `Your bond grew to level ${l}`,
        lines: perks.length ? perks.map((p) => `New: ${p.name}${p.key ? ` (${p.key})` : ''}. ${p.description}`) : ['You feel closer than ever.'],
      });
    }
    this.lastBondLevel = level;
  }

  // ---------------------------------------------------------------- letters

  get inbox(): Array<[string, Letter]> {
    return Object.entries(this.letters)
      .filter(([, l]) => l?.to === this.me)
      .sort((a, b) => b[1].at - a[1].at);
  }

  get sent(): Array<[string, Letter]> {
    return Object.entries(this.letters)
      .filter(([, l]) => l?.from === this.me)
      .sort((a, b) => b[1].at - a[1].at);
  }

  get unreadCount(): number {
    return this.inbox.filter(([, l]) => !l.read).length;
  }

  private announceLetters(): void {
    if (!this.loaded) return;
    for (const [id, l] of Object.entries(this.letters)) {
      if (this.seenLetters.has(id)) continue;
      this.seenLetters.add(id);
      if (l?.to === this.me) {
        this.celebrate({ kind: 'letter', title: 'You got a letter 💌', lines: [l.item ? 'There is something inside the envelope...' : 'Press L to read it.'] });
      }
    }
  }

  async sendLetter(text: string, gift?: { item: string; n: number }): Promise<boolean> {
    const to = this.net.partnerUid();
    const body = text.trim().slice(0, LETTER_MAX);
    if (!to) {
      this.economy.toast('Invite your partner first, then you can write to them.', 'bad');
      return false;
    }
    if (!body) return false;
    if (gift && (gift.n < 1 || this.economy.count(gift.item) < gift.n)) return false;
    if (gift && !(await this.economy.take({ [gift.item]: gift.n }))) return false;
    const now = this.net.serverNow();
    const id = `l${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const letter: Letter = { from: this.me, to, text: body, at: now };
    if (gift) {
      letter.item = gift.item;
      letter.n = gift.n;
    }
    try {
      await this.net.updateWorldState({ [`letters/${id}`]: letter });
    } catch (e) {
      console.warn('[couple] letter failed', e);
      if (gift) await this.economy.give({ [gift.item]: gift.n });
      this.economy.toast('The letter could not be sent. Try again in a moment.', 'bad');
      return false;
    }
    this.seenLetters.add(id);
    this.addBond(6);
    this.economy.toast('Your letter is on its way 💌', 'good');
    return true;
  }

  async markRead(id: string): Promise<void> {
    const l = this.letters[id];
    if (!l || l.to !== this.me || l.read) return;
    await this.net.updateWorldState({ [`letters/${id}/read`]: true }).catch(() => undefined);
  }

  /** Takes the gift out of the envelope (only once, only by the recipient). */
  async claimGift(id: string): Promise<boolean> {
    let gift: { item: string; n: number } | null = null;
    const r = await this.net
      .transactWorldState<Letter>(`letters/${id}`, (cur) => {
        gift = null;
        if (!cur || cur.to !== this.me || !cur.item || cur.claimed) return undefined;
        gift = { item: cur.item, n: cur.n ?? 1 };
        return { ...cur, claimed: true, read: true };
      })
      .catch(() => ({ committed: false }));
    const g = gift as { item: string; n: number } | null;
    if (!r.committed || !g) return false;
    await this.economy.give({ [g.item]: g.n });
    this.addBond(3);
    this.economy.toast(`You unwrapped ${g.n} × ${itemName(g.item)}`, 'good', g.item);
    return true;
  }

  /** The recipient can throw a letter away once any gift has been taken out. */
  async removeLetter(id: string): Promise<boolean> {
    const l = this.letters[id];
    if (!l || l.to !== this.me || (l.item && !l.claimed)) return false;
    try {
      await this.net.updateWorldState({ [`letters/${id}`]: null });
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------- wishes

  hasWished(slot: number): boolean {
    return !!this.myWishes[String(slot)];
  }

  /** A wish on the shooting star of `slot` (its start, in seconds); one per star per player. */
  async wish(slot: number, together: boolean, shower: boolean): Promise<Record<string, number> | null> {
    if (this.hasWished(slot)) return null;
    const r = await this.net
      .transactWorldState<boolean>(`wishes/${this.me}/${slot}`, (cur) => (cur ? undefined : true))
      .catch((e) => {
        console.warn('[couple] wish failed', e);
        return { committed: false };
      });
    if (!r.committed) return null;
    const twin = together && this.hasPerk('twinwish') ? 2 : 1;
    const items: Record<string, number> = { stardust: (shower ? 1 : 2) * twin };
    const roll = Math.random();
    if (roll < (shower ? 0.03 : 0.08) * twin) items.wishStar = 1;
    else if (roll < 0.4) {
      const unlocked = CROPS.filter((c) => (c.level ?? 1) <= this.economy.worldLevel);
      items[seedId(pick(unlocked).id)] = 2 * twin;
    }
    await this.economy.give(items);
    this.economy.rewardXp('exploring', 4 * twin);
    if (together) this.addBond(4);
    return items;
  }

  /** Old wishes are removed so the list stays small (stars are only wishable while visible). */
  private cleanupWishes(): void {
    // a wish slot is the star's start time in seconds
    const old = Math.floor((this.net.serverNow() - 3 * 86_400_000) / 1000);
    const updates: Record<string, null> = {};
    for (const slot of Object.keys(this.myWishes)) if (Number(slot) < old) updates[`wishes/${this.me}/${slot}`] = null;
    if (Object.keys(updates).length) void this.net.updateWorldState(updates).catch(() => undefined);
  }

  // ---------------------------------------------------------------- album

  get albumCount(): number {
    return ALBUM.filter((e) => this.album[e.id]).length;
  }

  /** Records every album-worthy item that has reached a bag. The first finder is remembered. */
  private scanAlbum(silent: boolean): void {
    if (!this.loaded) return;
    const fresh = Object.entries(this.economy.inventory.items ?? {})
      .filter(([id, n]) => n > 0 && ALBUM_IDS.has(id) && !this.album[id] && !this.albumPending.has(id) && !this.albumFailed.has(id))
      .map(([id]) => id);
    if (!fresh.length) return;
    if (silent && fresh.length > 2) {
      // existing worlds: quietly remember what you already have
      fresh.forEach((id) => void this.register(id, true));
      this.economy.toast(`Your new album remembers ${fresh.length} things you've found. Press L to look.`, 'info');
      return;
    }
    fresh.forEach((id) => void this.register(id, silent));
  }

  private async register(id: string, silent: boolean): Promise<void> {
    this.albumPending.add(id);
    const now = this.net.serverNow();
    const r = await this.net
      .transactWorldState<AlbumEntry>(`album/${id}`, (cur) => (cur ? undefined : { by: this.me, at: now }))
      .catch(() => {
        this.albumFailed.add(id);
        return { committed: false };
      });
    this.albumPending.delete(id);
    if (!r.committed || silent) return;
    this.economy.toast(`New in your album: ${itemName(id)}`, 'good', id);
    this.economy.rewardXp('exploring', 5);
    const next = ALBUM_MILESTONES.find((m) => !this.albumClaims[`m${m.n}`] && this.albumCount >= m.n);
    if (next) this.economy.toast(`Album milestone reached! Claim it in the album (L).`, 'good');
  }

  async claimMilestone(n: number): Promise<boolean> {
    const m = ALBUM_MILESTONES.find((x) => x.n === n);
    if (!m || this.albumCount < n || this.albumClaims[`m${n}`]) return false;
    const r = await this.net
      .transactWorldState<boolean>(`albumClaims/m${n}`, (cur) => (cur ? undefined : true))
      .catch(() => ({ committed: false }));
    if (!r.committed) return false;
    await this.economy.addCoins(m.coins);
    this.economy.rewardXp('exploring', m.xp);
    this.economy.toast(`Album reward: ${m.coins} coins and ${m.xp} XP`, 'coin');
    return true;
  }
}
