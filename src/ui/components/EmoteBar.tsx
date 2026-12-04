import { useMemo } from 'react';
import { drawEmoteBubble } from '../../game/art/fxArt';
import { GameEvent, gameEvents } from '../../game/events';
import { EMOTES, type EmoteType } from '../../shared/types';

const LABELS: Record<EmoteType, string> = {
  heart: 'Love',
  happy: 'Yay',
  music: 'Sing',
  flower: 'Flower',
};

export function EmoteBar() {
  const icons = useMemo(() => Object.fromEntries(EMOTES.map((e) => [e, drawEmoteBubble(e).toDataURL()])), []);

  return (
    <div className="emote-bar" role="toolbar" aria-label="Emotes">
      {EMOTES.map((e, i) => (
        <button
          key={e}
          className="emote-btn"
          title={`${LABELS[e]} (${i + 1})`}
          aria-label={LABELS[e]}
          onPointerDown={(ev) => ev.stopPropagation()}
          onClick={() => gameEvents.emit(GameEvent.Emote, e)}
        >
          <img src={icons[e]} alt="" className="pixel-img" />
          <kbd className="emote-btn__key">{i + 1}</kbd>
        </button>
      ))}
    </div>
  );
}
