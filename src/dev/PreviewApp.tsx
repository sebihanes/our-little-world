import { useEffect, useMemo } from 'react';
import { Economy } from '../game/economy/Economy';
import { Couple } from '../game/economy/Couple';
import { setDateOverride } from '../game/time/calendar';
import { setForceStars } from '../game/systems/SkySystem';
import { CelebrationBanner, CoupleBadge, PartnerCompass, PhotoMode, StarButton, UsButtons, UsPanel } from '../ui/components/CoupleHud';
import { FarmHud } from '../ui/components/FarmHud';
import { EmoteBar } from '../ui/components/EmoteBar';
import { PhaserGame } from '../game/PhaserGame';
import type { GameNetwork, LocalPlayerState, RemotePlayerState } from '../game/network';
import { setClockOverride } from '../game/time/worldClock';
import { getWorldMap, setWorldVariant } from '../game/world/worldMap';
import { DEFAULT_APPEARANCE } from '../shared/appearance';
import { ClockWidget, HintToast, Minimap, RegionBanner } from '../ui/components/WorldHud';
import { VirtualJoystick } from '../ui/components/VirtualJoystick';

/**
 * Development-only sandbox (`/?preview`): the real world and systems with an offline fake
 * network, so the art can be checked without Firebase. Query params:
 *   x, y (tiles)  start position     hour (0–24)  pin the clock     rain (0–1)  pin the weather
 *   partner=1     show a partner next to you     island=1  start with Heart Island open
 *   date=YYYY-MM-DD  pretend it's that day (festivals)   age=N  world created N days ago
 *   star=1        a shooting star every few seconds
 */
class FakeNetwork implements GameNetwork {
  readonly worldId = 'preview';
  readonly localUid = 'me';
  readonly localName = 'You';
  readonly localAppearance = DEFAULT_APPEARANCE;
  readonly spawn: LocalPlayerState;
  /** Nested in-memory copy of worlds/{id}/state, with path listeners like the real database. */
  private root: Record<string, unknown> = {};
  private watchers = new Map<string, Set<(value: unknown) => void>>();

  constructor(private readonly params: URLSearchParams) {
    const map = getWorldMap();
    const tx = params.get('x');
    const ty = params.get('y');
    this.spawn = {
      x: tx ? Number(tx) * map.tile + 8 : map.home.x,
      y: ty ? Number(ty) * map.tile + 12 : map.home.y,
      dir: 'down',
      moving: false,
    };
    if (params.get('island') === '1') this.write('island', { unlocked: true, updatedAt: 0 });
    if (params.get('wild') === '1') this.write('world', { start: 'wild', house: params.get('house') === '2' ? 2 : 1 });
    // ?level=N starts the preview world at that level
    const level = Number(params.get('level') ?? 0);
    if (level > 1) this.write('progress/world', { xp: 30 * (level - 1) ** 2 + 70 * (level - 1) });
  }

  publishState(): void {}
  sendEmote(): void {}
  subscribeRemotes(cb: (players: RemotePlayerState[]) => void): () => void {
    if (this.params.get('partner') === '1') {
      cb([
        {
          uid: 'partner',
          name: 'Partner',
          appearance: { skin: 2, hair: 3, hairStyle: 1, outfit: 1, accessory: 1 },
          online: true,
          emote: null,
          x: this.spawn.x + 26,
          y: this.spawn.y,
          dir: 'left',
          moving: false,
        },
      ]);
    }
    return () => {};
  }
  serverNow(): number {
    return Date.now();
  }
  partnerUid(): string | null {
    return this.params.get('partner') === '1' ? 'partner' : null;
  }
  /** ?age=N pretends the world was created N days ago (anniversaries). */
  worldCreatedAt(): number | null {
    return Date.now() - Number(this.params.get('age') ?? 3) * 86_400_000;
  }
  private read(path: string): unknown {
    let cur: unknown = this.root;
    for (const part of path.split('/')) {
      if (!cur || typeof cur !== 'object') return null;
      cur = (cur as Record<string, unknown>)[part];
    }
    return cur === undefined ? null : JSON.parse(JSON.stringify(cur));
  }
  private write(path: string, value: unknown): void {
    const parts = path.split('/');
    let cur = this.root;
    for (const part of parts.slice(0, -1)) {
      if (!cur[part] || typeof cur[part] !== 'object') cur[part] = {};
      cur = cur[part] as Record<string, unknown>;
    }
    const last = parts[parts.length - 1];
    if (value === null || value === undefined) delete cur[last];
    else cur[last] = JSON.parse(JSON.stringify(value));
  }
  private notify(path: string): void {
    for (const [key, set] of this.watchers) {
      if (key === path || key.startsWith(`${path}/`) || path.startsWith(`${key}/`)) set.forEach((cb) => cb(this.read(key)));
    }
  }
  subscribeWorldState(key: string, cb: (value: unknown) => void): () => void {
    let set = this.watchers.get(key);
    if (!set) this.watchers.set(key, (set = new Set()));
    set.add(cb);
    const t = window.setTimeout(() => cb(this.read(key)), 50);
    return () => {
      window.clearTimeout(t);
      set!.delete(cb);
    };
  }
  async setWorldState(key: string, value: Record<string, unknown>): Promise<void> {
    this.write(key, { ...((this.read(key) as Record<string, unknown>) ?? {}), ...value });
    this.notify(key);
  }
  async transactWorldState<T>(key: string, fn: (current: T | null) => T | null | undefined): Promise<{ committed: boolean; value: T | null }> {
    await new Promise((r) => setTimeout(r, 30));
    const next = fn(this.read(key) as T | null);
    if (next === undefined) return { committed: false, value: this.read(key) as T | null }; // nothing to confirm offline
    this.write(key, next);
    this.notify(key);
    return { committed: true, value: next };
  }
  async updateWorldState(updates: Record<string, unknown>): Promise<void> {
    for (const [k, v] of Object.entries(updates)) this.write(k, v);
    for (const k of Object.keys(updates)) this.notify(k);
  }
}

export function PreviewApp() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const network = useMemo(() => {
    const hour = params.get('hour');
    const rain = params.get('rain');
    setClockOverride(hour || rain ? { hour: hour ? Number(hour) : undefined, rain: rain ? Number(rain) : undefined } : null);
    // ?wild=1 previews a freshly created (start-from-scratch) world
    setWorldVariant(params.get('wild') === '1' ? 'wild' : 'classic');
    setDateOverride(params.get('date'));
    setForceStars(params.get('star') === '1');
    return new FakeNetwork(params);
  }, [params]);
  const economy = useMemo(() => new Economy(network, params.get('wild') === '1' ? 'wild' : 'classic'), [network, params]);
  const couple = useMemo(() => new Couple(network, economy), [network, economy]);
  useEffect(() => {
    void economy.start().then(() => {
      // a richer bag for checking the art: ?rich=1
      if (params.get('rich') === '1') void economy.give({ wood: 20, stone: 30, copper: 12, iron: 8, gold: 4, crystal: 3, seed_pumpkin: 5, seed_rose: 5, seed_corn: 5, fertilizer: 4, sprinkler: 2, tomato: 3, lettuce: 2 });
      // ?bond=N previews the couple at that bond level
      const bond = Number(params.get('bond') ?? 0);
      if (bond > 1) void network.transactWorldState('bond', () => ({ xp: 25 * (bond - 1) ** 2 + 25 * (bond - 1) }));
      void couple.start();
    });
    return () => {
      couple.dispose();
      economy.dispose();
    };
  }, [economy, couple, network, params]);
  return (
    <div className="game-screen">
      <PhaserGame network={network} economy={economy} couple={couple} />
      <div className="vignette" aria-hidden />
      {params.get('hud') !== '0' && (
        <div className="hud hud--side">
          <ClockWidget />
          <Minimap />
        </div>
      )}
      <RegionBanner />
      <HintToast />
      <VirtualJoystick />
      <EmoteBar bondLevel={Number(params.get('bond') ?? 1)} />
      {params.get('hud') !== '0' && <FarmHud economy={economy} />}
      {params.get('hud') !== '0' && (
        <div className="hud hud--top">
          <div className="hud__left">
            <CoupleBadge couple={couple} />
          </div>
          <div className="hud__menu">
            <UsButtons couple={couple} />
          </div>
        </div>
      )}
      <PartnerCompass />
      <StarButton />
      <UsPanel couple={couple} economy={economy} partnerName="Partner" />
      <PhotoMode worldName="Preview World" names="You & Partner" couple={couple} />
      <CelebrationBanner />
    </div>
  );
}
