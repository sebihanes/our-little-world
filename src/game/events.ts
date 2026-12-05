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
  /** UI → game: a panel is open, so keyboard input should not move the player (payload: boolean). */
  UiBusy: 'ui-busy',
} as const;

export interface PromptEvent {
  label: string;
}

export type PanelEvent =
  | { panel: 'inventory' }
  | { panel: 'shop'; shop: 'general' | 'flowers' }
  | { panel: 'chest'; chest: 'home' | 'farm' }
  | { panel: 'ship' };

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
}
