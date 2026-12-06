import Phaser from 'phaser';

/** Bridge between React UI and Phaser scenes. */
export const gameEvents = new Phaser.Events.EventEmitter();

export const GameEvent = {
  /** UI → game: play an emote (payload: EmoteType). */
  Emote: 'emote',
  /** game → UI: the world scene finished building. */
  Ready: 'ready',
  /** game → UI: entered a new region (payload: RegionEvent). */
  Region: 'region',
  /** game → UI: a short contextual hint (payload: string). */
  Hint: 'hint',
  /** game → UI: positions for the minimap, ~5×/s (payload: MinimapEvent). */
  Minimap: 'minimap',
  /** game → UI: clock and weather, ~1×/s (payload: ClockEvent). */
  Clock: 'clock',
  /** game → UI: Heart Island unlocked state (payload: boolean). */
  Island: 'island',
  /** game → UI: a notification (payload: ToastEvent). */
  Toast: 'toast',
  /** game → UI: what the interact key would do here (payload: PromptEvent | null). */
  Prompt: 'prompt',
  /** game → UI: open a panel (payload: PanelEvent). */
  OpenPanel: 'open-panel',
  /** UI → game: the on-screen "use tool" / "interact" buttons (no payload). */
  UseTool: 'use-tool',
  Interact: 'interact',
  /** economy → UI: the world reached a new level (payload: { level }). */
  LevelUp: 'level-up',
  /** economy → UI: an objective was completed (payload: { id }). */
  QuestDone: 'quest-done',
  /** game ↔ UI: build mode state (payload: BuildModeEvent | null). */
  BuildMode: 'build-mode',
  /** UI → game: build mode buttons (payload: 'rotate' | 'place' | 'pickup' | 'stop'). */
  BuildAction: 'build-action',
  /** UI → game: start build mode with this item (payload: string | null). */
  StartBuild: 'start-build',
  /** game → UI: fishing state (payload: FishingEvent | null). */
  Fishing: 'fishing',
  /** UI → game: a panel is open, so keyboard input should not move the player (payload: boolean). */
  UiBusy: 'ui-busy',
  /** anything → UI: a big moment worth a banner (payload: CelebrateEvent). */
  Celebrate: 'celebrate',
  /** UI → game: take a photo (no payload). game → UI: SnapshotReady (payload: PhotoEvent | null). */
  Snapshot: 'snapshot',
  SnapshotReady: 'snapshot-ready',
  /** game → UI: where the partner is relative to the screen (payload: CompassEvent | null). */
  Compass: 'compass',
  /** game → UI: a shooting star is in the sky right now (payload: StarEvent | null). */
  Star: 'star',
  /** UI → game: make a wish on the current star (no payload). */
  Wish: 'wish',
} as const;

export type CelebrateKind = 'gift' | 'bond' | 'letter' | 'anniversary' | 'festival' | 'wish' | 'call';

export interface CelebrateEvent {
  kind: CelebrateKind;
  title: string;
  lines?: string[];
}

export interface PhotoEvent {
  image: HTMLImageElement | HTMLCanvasElement;
  /** Region shown in the photo, for the caption. */
  place: string;
}

export interface CompassEvent {
  /** Angle from the screen centre to the partner, radians (0 = right). */
  angle: number;
  /** Distance in tiles. */
  tiles: number;
  name: string;
  /** Partner is in another zone (inside a house or cave). */
  elsewhere: string | null;
}

export interface StarEvent {
  slot: number;
  shower: boolean;
  wished: boolean;
}

export interface PromptEvent {
  label: string;
}

export interface BuildModeEvent {
  item: string | null;
  valid: boolean;
  reason?: string;
  /** Picking a placed build back up is possible here. */
  pickup?: string | null;
  rotatable: boolean;
  /** How many of the item are left in the bag. */
  count: number;
}

export interface FishingEvent {
  state: 'waiting' | 'bite' | 'caught' | 'missed';
}

export type PanelEvent =
  | { panel: 'inventory' }
  | { panel: 'journal' }
  | { panel: 'house' }
  | { panel: 'build' }
  | { panel: 'progress' }
  | { panel: 'shop'; shop: 'general' | 'flowers' }
  | { panel: 'chest'; chest: string }
  | { panel: 'ship' }
  | { panel: 'us'; tab?: 'letters' | 'album' | 'bond' };

export interface MinimapMarker {
  x: number;
  y: number;
  zone: 'overworld' | 'house' | 'cave';
  online: boolean;
  name: string;
}

export interface MinimapEvent {
  local: MinimapMarker;
  partner: MinimapMarker | null;
  /** Region name the partner is in, for the HUD. */
  partnerPlace: string | null;
}

export interface ClockEvent {
  hour: number;
  day: number;
  weather: 'clear' | 'cloudy' | 'rain' | 'storm';
  phase: 'dawn' | 'day' | 'dusk' | 'night';
  /** Winter: rain and grey skies fall as snow. */
  snow?: boolean;
}
