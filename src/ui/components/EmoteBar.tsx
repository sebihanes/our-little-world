import { useMemo, useState } from 'react';
import { drawEmoteBubble } from '../../game/art/fxArt';
import { perkLevel } from '../../game/economy/Couple';
import { GameEvent, gameEvents } from '../../game/events';
import { ALL_EMOTES, COUPLE_MOVES, EMOTES, type EmoteType } from '../../shared/types';

const LABELS: Record<EmoteType, string> = {
  heart: 'Love',
  happy: 'Yay',
  music: 'Sing',
  flower: 'Flower',
  hug: 'Hug',
  kiss: 'Kiss',
  dance: 'Dance',
  fireworks: 'Fireworks',
  call: 'Call your partner',
};

const KEYS: Record<EmoteType, string> = { heart: 'Z', happy: 'X', music: 'C', flower: 'V', hug: 'H', kiss: 'K', dance: 'N', fireworks: 'F', call: 'G' };

/** Everyday emotes, then the couple moves (locked until the bond is strong enough) and the call. */
export function EmoteBar({ bondLevel }: { bondLevel?: number }) {
  const icons = useMemo(() => Object.fromEntries(ALL_EMOTES.map((e) => [e, drawEmoteBubble(e).toDataURL()])), []);
  // on small screens the couple moves fold behind a heart button
  const [open, setOpen] = useState(false);

  const button = (e: EmoteType, locked = 0, couple = false) => (
    <button
      key={e}
      className={`emote-btn${locked ? ' emote-btn--locked' : ''}${couple ? ' emote-btn--couple' : ''}`}
      title={locked ? `${LABELS[e]}: unlocks at bond level ${locked}` : `${LABELS[e]} (${KEYS[e]})`}
      aria-label={LABELS[e]}
      onPointerDown={(ev) => ev.stopPropagation()}
      onClick={() => gameEvents.emit(GameEvent.Emote, e)}
    >
      <img src={icons[e]} alt="" className="pixel-img" />
      {locked ? <span className="emote-btn__lock">🔒</span> : <kbd className="emote-btn__key">{KEYS[e]}</kbd>}
    </button>
  );

  return (
    <div className={`emote-bar${open ? ' emote-bar--open' : ''}`} role="toolbar" aria-label="Emotes">
      {EMOTES.map((e) => button(e))}
      {bondLevel !== undefined && (
        <>
          <span className="emote-bar__sep" aria-hidden />
          <button
            className="emote-btn emote-btn--toggle"
            aria-label={open ? 'Hide couple moves' : 'Couple moves'}
            aria-expanded={open}
            onPointerDown={(ev) => ev.stopPropagation()}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? '×' : '♥'}
          </button>
          {COUPLE_MOVES.map((m) => button(m, bondLevel >= perkLevel(m) ? 0 : perkLevel(m), true))}
          {button('call', 0, true)}
        </>
      )}
    </div>
  );
}
