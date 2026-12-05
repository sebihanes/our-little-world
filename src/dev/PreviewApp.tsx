import { useMemo } from 'react';
import { PhaserGame } from '../game/PhaserGame';
import type { GameNetwork, LocalPlayerState, RemotePlayerState } from '../game/network';
import { setClockOverride } from '../game/time/worldClock';
import { getWorldMap } from '../game/world/worldMap';
import { DEFAULT_APPEARANCE } from '../shared/appearance';
import { ClockWidget, HintToast, Minimap, RegionBanner } from '../ui/components/WorldHud';
import { VirtualJoystick } from '../ui/components/VirtualJoystick';

/**
 * Development-only sandbox (`/?preview`): the real world and systems with an offline fake
 * network, so the art can be checked without Firebase. Query params:
 *   x, y (tiles)  start position     hour (0–24)  pin the clock     rain (0–1)  pin the weather
 *   partner=1     show a partner next to you     island=1  start with Heart Island open
 */
class FakeNetwork implements GameNetwork {
  readonly worldId = 'preview';
  readonly localUid = 'me';
  readonly localName = 'You';
  readonly localAppearance = DEFAULT_APPEARANCE;
  readonly spawn: LocalPlayerState;
  private state = new Map<string, Record<string, unknown>>();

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
    if (params.get('island') === '1') this.state.set('island', { unlocked: true, updatedAt: 0 });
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
  subscribeWorldState(key: string, cb: (value: unknown) => void): () => void {
    const t = window.setTimeout(() => cb(this.state.get(key) ?? null), 50);
    return () => window.clearTimeout(t);
  }
  async setWorldState(key: string, value: Record<string, unknown>): Promise<void> {
    this.state.set(key, value);
  }
}

export function PreviewApp() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const network = useMemo(() => {
    const hour = params.get('hour');
    const rain = params.get('rain');
    setClockOverride(hour || rain ? { hour: hour ? Number(hour) : undefined, rain: rain ? Number(rain) : undefined } : null);
    return new FakeNetwork(params);
  }, [params]);
  return (
    <div className="game-screen">
      <PhaserGame network={network} />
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
    </div>
  );
}
