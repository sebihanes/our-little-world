import { useEffect, useRef, useState } from 'react';
import { GameEvent, gameEvents, type ClockEvent, type MinimapEvent } from '../../game/events';
import type { RegionEvent } from '../../game/systems/ZoneSystem';
import { formatHour } from '../../game/time/worldClock';
import { Ground } from '../../game/world/ground';
import { Region, REGIONS, type RegionId } from '../../game/world/regions';
import { getWorldMap } from '../../game/world/worldMap';
import { PixelIcon, type PixelIconName } from './PixelIcon';

/** In-game overlays fed by the Phaser scene: region banner, hints, clock and minimap. */

function useGameEvent<T>(event: string, initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const on = (v: T) => setValue(v);
    gameEvents.on(event, on);
    return () => {
      gameEvents.off(event, on);
    };
  }, [event]);
  return value;
}

export function RegionBanner() {
  const [shown, setShown] = useState<RegionEvent | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const on = (r: RegionEvent) => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setShown(r);
      setLeaving(false);
      t1 = window.setTimeout(() => setLeaving(true), 2800);
      t2 = window.setTimeout(() => setShown(null), 3400);
    };
    gameEvents.on(GameEvent.Region, on);
    return () => {
      gameEvents.off(GameEvent.Region, on);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);
  if (!shown) return null;
  return (
    <div className={`region-banner ${leaving ? 'region-banner--out' : ''}`} key={shown.id} aria-live="polite">
      <span className="region-banner__name">{shown.name}</span>
      <span className="region-banner__tag">{shown.tagline}</span>
    </div>
  );
}

export function HintToast() {
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    let t = 0;
    const on = (h: string) => {
      window.clearTimeout(t);
      setHint(h);
      t = window.setTimeout(() => setHint(null), 5200);
    };
    gameEvents.on(GameEvent.Hint, on);
    return () => {
      gameEvents.off(GameEvent.Hint, on);
      window.clearTimeout(t);
    };
  }, []);
  if (!hint) return null;
  return (
    <div className="hint-toast" role="status">
      <PixelIcon name="heart" scale={2} />
      <span>{hint}</span>
    </div>
  );
}

const WEATHER_LABEL: Record<ClockEvent['weather'], string> = {
  clear: 'Clear',
  cloudy: 'Cloudy',
  rain: 'Rain',
  storm: 'Storm',
};

export function ClockWidget() {
  const clock = useGameEvent<ClockEvent | null>(GameEvent.Clock, null);
  if (!clock) return null;
  const label = clock.snow ? 'Snow' : WEATHER_LABEL[clock.weather];
  const night = clock.phase === 'night' || (clock.phase === 'dusk' && clock.hour > 20);
  const icon: PixelIconName =
    clock.weather === 'storm' ? 'storm' : clock.weather === 'rain' ? 'rain' : clock.weather === 'cloudy' ? 'cloud' : night ? 'moon' : 'sun';
  return (
    <div className="clock" title={`${label}, day ${clock.day}`}>
      <PixelIcon name={icon} scale={3} />
      <div className="clock__text">
        <span className="clock__time">{formatHour(clock.hour)}</span>
        <span className="clock__day">
          Day {clock.day} · {label}
        </span>
      </div>
    </div>
  );
}

// ---------------- minimap ----------------

const GROUND_COLOR: Record<number, string> = {
  [Ground.Grass]: '#7fb069',
  [Ground.Path]: '#d9b98a',
  [Ground.Water]: '#5aa9d6',
  [Ground.Soil]: '#9a6b48',
  [Ground.Cobble]: '#bdb2a6',
  [Ground.Dock]: '#a27650',
  [Ground.FlowerBed]: '#e38fb0',
  [Ground.Sea]: '#3d86c0',
  [Ground.Sand]: '#efd9a4',
  [Ground.Cliff]: '#8a7a6e',
  [Ground.Waterfall]: '#bfe6f6',
  [Ground.Bridge]: '#a27650',
  [Ground.Stone]: '#a9a39b',
  [Ground.CaveMouth]: '#3b2733',
};

function paintMinimap(canvas: HTMLCanvasElement, islandOpen: boolean): void {
  const map = getWorldMap();
  const W = map.overworld.width;
  const H = map.overworld.height;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const cache = new Map<string, [number, number, number]>();
  const rgb = (hex: string) => {
    let v = cache.get(hex);
    if (!v) {
      v = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
      cache.set(hex, v);
    }
    return v;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * map.width + x;
      let g = map.ground[i];
      const region = map.region[i];
      if (!islandOpen && (region === Region.Island || map.lockedBridge[i])) g = Ground.Sea;
      let c = rgb(GROUND_COLOR[g] ?? '#7fb069');
      if (g === Ground.Grass && region === Region.Forest) c = [76, 130, 76];
      if (g === Ground.Grass && region === Region.Garden) c = [124, 182, 110];
      const o = (y * W + x) * 4;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    }
  }
  // objects as darker specks (trees, buildings)
  for (const ob of map.objects) {
    const tx = Math.floor(ob.x / map.tile);
    const ty = Math.floor((ob.y - 4) / map.tile);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
    if (!islandOpen && map.region[ty * map.width + tx] === Region.Island) continue;
    const o = (ty * W + tx) * 4;
    img.data[o] = Math.round(img.data[o] * 0.62);
    img.data[o + 1] = Math.round(img.data[o + 1] * 0.7);
    img.data[o + 2] = Math.round(img.data[o + 2] * 0.62);
  }
  ctx.putImageData(img, 0, 0);
}

const INSIDE: Record<string, string> = {
  house: REGIONS[Region.HouseInside].name,
  cave: REGIONS[Region.Cave].name,
};

export function Minimap() {
  const data = useGameEvent<MinimapEvent | null>(GameEvent.Minimap, null);
  const islandOpen = useGameEvent<boolean>(GameEvent.Island, false);
  const [big, setBig] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (ref.current) paintMinimap(ref.current, islandOpen);
  }, [islandOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === 'M') setBig((b) => !b);
      if (e.key === 'Escape') setBig(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const map = getWorldMap();
  const W = map.overworld.width * map.tile;
  const H = map.overworld.height * map.tile;
  const marker = (m: MinimapEvent['local'] | null, cls: string) => {
    if (!m || m.zone !== 'overworld' || (!m.online && cls !== 'me')) return null;
    return <span className={`minimap__dot minimap__dot--${cls}`} style={{ left: `${(m.x / W) * 100}%`, top: `${(m.y / H) * 100}%` }} />;
  };
  const inside = data && data.local.zone !== 'overworld' ? INSIDE[data.local.zone] : null;

  return (
    <div className={`minimap ${big ? 'minimap--big' : ''}`}>
      <button className="minimap__frame" onClick={() => setBig((b) => !b)} title="Map (M)" aria-label="Toggle the map">
        <canvas ref={ref} className="minimap__canvas pixel-canvas" />
        {marker(data?.local ?? null, 'me')}
        {marker(data?.partner ?? null, 'partner')}
        {big &&
          (Object.entries(REGIONS) as Array<[string, (typeof REGIONS)[RegionId]]>).map(([id, r]) =>
            r.label && (Number(id) !== Region.Island || islandOpen) ? (
              <span
                key={id}
                className="minimap__label"
                style={{ left: `${(r.label[0] / map.overworld.width) * 100}%`, top: `${(r.label[1] / map.overworld.height) * 100}%` }}
              >
                {r.name}
              </span>
            ) : null,
          )}
        {inside && <span className="minimap__inside">Inside: {inside}</span>}
      </button>
    </div>
  );
}

/** Where the partner currently is, for the status card. */
export function usePartnerPlace(): string | null {
  const data = useGameEvent<MinimapEvent | null>(GameEvent.Minimap, null);
  return data?.partnerPlace ?? null;
}
