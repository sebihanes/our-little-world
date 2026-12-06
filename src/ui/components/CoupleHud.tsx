import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { play, unlockAudio } from '../../game/audio/sfx';
import { itemName } from '../../game/economy/catalog';
import {
  ALBUM,
  ALBUM_GROUPS,
  ALBUM_MILESTONES,
  BOND_MAX_LEVEL,
  BOND_PERKS,
  bondLevelForXp,
  bondProgress,
  LETTER_MAX,
  type Couple,
  type Letter,
} from '../../game/economy/Couple';
import type { Economy } from '../../game/economy/Economy';
import {
  GameEvent,
  gameEvents,
  type CelebrateEvent,
  type CompassEvent,
  type PanelEvent,
  type PhotoEvent,
  type StarEvent,
} from '../../game/events';
import { bagItems, Icon, itemIcon, Tabs, useEconomy } from './FarmHud';

// ------------------------------------------------------------------ helpers

export function useCouple(c: Couple): number {
  return useSyncExternalStore(
    (fn) => c.subscribe(fn),
    () => c.getVersion(),
  );
}

/** Keeps typing in a text box from also walking the character (Phaser listens on window). */
const keepKeys = (e: ReactKeyboardEvent) => e.stopPropagation();
const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatWhen(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === today.toDateString() ? `today, ${time}` : `${formatDate(ms)}, ${time}`;
}

// ------------------------------------------------------------------ badge & buttons

export function CoupleBadge({ couple }: { couple: Couple }) {
  useCouple(couple);
  const level = couple.bondLevel;
  const progress = bondProgress(couple.bondXp);
  const days = couple.daysTogether;
  return (
    <button
      className="couple-badge"
      onPointerDown={stop}
      onClick={() => gameEvents.emit(GameEvent.OpenPanel, { panel: 'us', tab: 'bond' } satisfies PanelEvent)}
      title="Your bond: grows when you spend time together"
    >
      <span className="couple-badge__heart">♥</span>
      <span className="couple-badge__lvl">Bond {level}</span>
      <span className="couple-badge__bar">
        <span style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
      {days > 0 && <span className="couple-badge__days">{days === 1 ? '1 day together' : `${days} days together`}</span>}
    </button>
  );
}

export function UsButtons({ couple }: { couple: Couple }) {
  useCouple(couple);
  const unread = couple.unreadCount;
  return (
    <>
      <button
        className="hud-btn hud-btn--icon"
        title="Letters, album and your bond (L)"
        onPointerDown={stop}
        onClick={() => gameEvents.emit(GameEvent.OpenPanel, { panel: 'us', tab: 'letters' } satisfies PanelEvent)}
      >
        💌{unread > 0 && <span className="hud-btn__badge">{unread}</span>}
      </button>
      <button className="hud-btn hud-btn--icon" title="Take a photo (P)" onPointerDown={stop} onClick={() => gameEvents.emit(GameEvent.Snapshot)}>
        📷
      </button>
    </>
  );
}

// ------------------------------------------------------------------ banners

const BANNER_ICON: Record<CelebrateEvent['kind'], string> = {
  gift: '🎁',
  bond: '💞',
  letter: '💌',
  anniversary: '🎉',
  festival: '✨',
  wish: '🌠',
  call: '📣',
};

/** Big moments, one after another. */
export function CelebrationBanner() {
  const [queue, setQueue] = useState<CelebrateEvent[]>([]);
  useEffect(() => {
    const on = (e: CelebrateEvent) => setQueue((q) => (q.some((x) => x.title === e.title) ? q : [...q, e].slice(-6)));
    gameEvents.on(GameEvent.Celebrate, on);
    return () => {
      gameEvents.off(GameEvent.Celebrate, on);
    };
  }, []);
  const cur = queue[0];
  useEffect(() => {
    if (!cur) return;
    play(cur.kind === 'letter' ? 'letter' : cur.kind === 'bond' || cur.kind === 'anniversary' ? 'upgrade' : 'open');
    const t = window.setTimeout(() => setQueue((q) => q.slice(1)), cur.kind === 'call' ? 4500 : 7000);
    return () => window.clearTimeout(t);
  }, [cur]);
  if (!cur) return null;
  return (
    <div className={`celebrate celebrate--${cur.kind}`} onPointerDown={stop} onClick={() => setQueue((q) => q.slice(1))} role="status">
      <div className="celebrate__icon">{BANNER_ICON[cur.kind]}</div>
      <div className="celebrate__title">{cur.title}</div>
      {cur.lines?.length ? (
        <ul>
          {cur.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : null}
      <div className="celebrate__hint">tap to close</div>
    </div>
  );
}

// ------------------------------------------------------------------ compass & star

export function PartnerCompass() {
  const [c, setC] = useState<CompassEvent | null>(null);
  useEffect(() => {
    gameEvents.on(GameEvent.Compass, setC);
    return () => {
      gameEvents.off(GameEvent.Compass, setC);
    };
  }, []);
  if (!c) return null;
  if (c.elsewhere) {
    return (
      <div className="compass compass--away" aria-live="polite">
        <span className="compass__heart">♥</span> {c.name} is {c.elsewhere}
      </div>
    );
  }
  // place the arrow on an ellipse inside the screen edge
  const rx = 46;
  const ry = 40;
  const left = 50 + Math.cos(c.angle) * rx;
  const top = 50 + Math.sin(c.angle) * ry;
  return (
    <div className="compass" style={{ left: `${left}%`, top: `${top}%` }} title={`${c.name} is this way`}>
      <span className="compass__arrow" style={{ transform: `rotate(${c.angle}rad)` }}>
        ➤
      </span>
      <span className="compass__label">
        {c.name} · {c.tiles}m
      </span>
    </div>
  );
}

export function StarButton() {
  const [s, setS] = useState<StarEvent | null>(null);
  useEffect(() => {
    gameEvents.on(GameEvent.Star, setS);
    return () => {
      gameEvents.off(GameEvent.Star, setS);
    };
  }, []);
  if (!s || s.wished) return null;
  return (
    <button
      className="star-btn"
      onPointerDown={stop}
      onClick={() => {
        unlockAudio();
        gameEvents.emit(GameEvent.Wish);
      }}
    >
      🌠 Make a wish <kbd>E</kbd>
    </button>
  );
}

// ------------------------------------------------------------------ the "Us" panel

type UsTab = 'letters' | 'album' | 'bond';

export function UsPanel({ couple, economy, partnerName }: { couple: Couple; economy: Economy; partnerName: string | null }) {
  const [tab, setTab] = useState<UsTab | null>(null);
  useEffect(() => {
    const on = (p: PanelEvent) => {
      if (p.panel !== 'us') return;
      setTab((cur) => (cur && !p.tab ? null : p.tab ?? 'letters'));
    };
    gameEvents.on(GameEvent.OpenPanel, on);
    return () => {
      gameEvents.off(GameEvent.OpenPanel, on);
    };
  }, []);
  useEffect(() => {
    gameEvents.emit(GameEvent.UiBusy, !!tab);
    if (!tab) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
      if (e.key === 'Escape' || (!typing && (e.key === 'l' || e.key === 'L'))) {
        e.preventDefault();
        setTab(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);
  if (!tab) return null;
  const close = () => {
    play('click');
    setTab(null);
  };
  return (
    <div className="panel-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="panel panel--us" role="dialog" aria-label="Us" onPointerDown={stop}>
        <div className="panel__head">
          <h2>Us ♥</h2>
          <Tabs<UsTab>
            value={tab}
            options={[
              ['letters', `Letters${couple.unreadCount ? ` (${couple.unreadCount})` : ''}`],
              ['album', 'Album'],
              ['bond', 'Bond'],
            ]}
            onChange={setTab}
          />
          <button className="panel__close" onClick={close} aria-label="Close">
            ×
          </button>
        </div>
        {tab === 'letters' && <LettersTab couple={couple} economy={economy} partnerName={partnerName} />}
        {tab === 'album' && <AlbumTab couple={couple} />}
        {tab === 'bond' && <BondTab couple={couple} />}
      </div>
    </div>
  );
}

function LettersTab({ couple, economy, partnerName }: { couple: Couple; economy: Economy; partnerName: string | null }) {
  useCouple(couple);
  useEconomy(economy);
  const [text, setText] = useState('');
  const [gift, setGift] = useState('');
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'inbox' | 'sent'>('inbox');
  const inbox = couple.inbox;
  const sent = couple.sent;
  const giftable = bagItems(economy);
  const maxQty = gift ? economy.count(gift) : 0;

  // reading the inbox marks the letters as read (once each)
  const marked = useRef(new Set<string>());
  useEffect(() => {
    if (view !== 'inbox') return;
    for (const [id, l] of inbox) {
      if (l.read || marked.current.has(id)) continue;
      marked.current.add(id);
      void couple.markRead(id);
    }
  });

  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    const ok = await couple.sendLetter(text, gift ? { item: gift, n: Math.max(1, Math.min(qty, maxQty)) } : undefined);
    setBusy(false);
    if (ok) {
      play('letter');
      setText('');
      setGift('');
      setQty(1);
      setView('sent');
    }
  };

  const list = view === 'inbox' ? inbox : sent;
  return (
    <div className="letters">
      <div className="letter-compose">
        <textarea
          className="input letter-compose__text"
          placeholder={partnerName ? `Dear ${partnerName}...` : 'Write a little note...'}
          maxLength={LETTER_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={keepKeys}
          onKeyUp={keepKeys}
          rows={3}
        />
        <div className="letter-compose__row">
          <select className="input letter-compose__gift" value={gift} onChange={(e) => setGift(e.target.value)} onKeyDown={keepKeys}>
            <option value="">No gift</option>
            {giftable.map(([id, n]) => (
              <option key={id} value={id}>
                🎁 {itemName(id)} ({n})
              </option>
            ))}
          </select>
          {gift && (
            <input
              className="input letter-compose__qty"
              type="number"
              min={1}
              max={maxQty}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(maxQty, Number(e.target.value) || 1)))}
              onKeyDown={keepKeys}
              onKeyUp={keepKeys}
            />
          )}
          <span className="letter-compose__count">
            {text.length}/{LETTER_MAX}
          </span>
          <button className="btn btn--primary btn--small" disabled={busy || !text.trim()} onClick={send}>
            {busy ? 'Sending…' : 'Send 💌'}
          </button>
        </div>
      </div>

      <Tabs<'inbox' | 'sent'>
        value={view}
        options={[
          ['inbox', `Received (${inbox.length})`],
          ['sent', `Sent (${sent.length})`],
        ]}
        onChange={setView}
      />
      <div className="letter-list">
        {list.length === 0 && (
          <p className="panel__empty">
            {view === 'inbox' ? 'No letters yet. Maybe write the first one?' : 'You haven’t sent a letter yet. Your partner will find it next time they come by.'}
          </p>
        )}
        {list.map(([id, l]) => (
          <LetterCard key={id} id={id} letter={l} couple={couple} incoming={view === 'inbox'} partnerName={partnerName} />
        ))}
      </div>
    </div>
  );
}

function LetterCard({
  id,
  letter,
  couple,
  incoming,
  partnerName,
}: {
  id: string;
  letter: Letter;
  couple: Couple;
  incoming: boolean;
  partnerName: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const hasGift = !!letter.item;
  const run = async (fn: () => Promise<boolean>, sound: Parameters<typeof play>[0]) => {
    if (busy) return;
    setBusy(true);
    if (await fn()) play(sound);
    setBusy(false);
  };
  return (
    <article className={`letter${incoming && !letter.read ? ' letter--new' : ''}`}>
      <header className="letter__head">
        <span>{incoming ? `From ${partnerName ?? 'your partner'}` : `To ${partnerName ?? 'your partner'}`}</span>
        <time>{formatWhen(letter.at)}</time>
      </header>
      <p className="letter__text">{letter.text}</p>
      {hasGift && (
        <div className="letter__gift">
          <Icon src={itemIcon(letter.item!)} size={24} />
          <span>
            {letter.n ?? 1} × {itemName(letter.item!)}
          </span>
          {incoming && !letter.claimed && (
            <button className="btn btn--secondary btn--small" disabled={busy} onClick={() => run(() => couple.claimGift(id), 'harvest')}>
              Unwrap 🎁
            </button>
          )}
          {letter.claimed && <span className="muted small">{incoming ? 'unwrapped' : 'they unwrapped it ♥'}</span>}
          {!incoming && !letter.claimed && <span className="muted small">waiting in the envelope</span>}
        </div>
      )}
      {incoming && (!hasGift || letter.claimed) && (
        <button className="letter__remove" disabled={busy} onClick={() => run(() => couple.removeLetter(id), 'click')} title="Throw away">
          ×
        </button>
      )}
    </article>
  );
}

function AlbumTab({ couple }: { couple: Couple }) {
  useCouple(couple);
  const [busy, setBusy] = useState(false);
  const found = couple.albumCount;
  const me = couple.net.localUid;
  const groups = useMemo(() => ALBUM_GROUPS.map((g) => [g, ALBUM.filter((e) => e.group === g)] as const), []);
  return (
    <div className="album">
      <div className="album__summary">
        <div>
          <strong>
            {found} / {ALBUM.length}
          </strong>{' '}
          memories found together
        </div>
        <div className="album__bar">
          <span style={{ width: `${(found / ALBUM.length) * 100}%` }} />
        </div>
        <div className="album__milestones">
          {ALBUM_MILESTONES.map((m) => {
            const claimed = !!couple.albumClaims[`m${m.n}`];
            const ready = found >= m.n && !claimed;
            return (
              <button
                key={m.n}
                className={`milestone${claimed ? ' milestone--done' : ''}${ready ? ' milestone--ready' : ''}`}
                disabled={!ready || busy}
                title={`${m.n} finds: ${m.coins} coins, ${m.xp} XP`}
                onClick={async () => {
                  setBusy(true);
                  if (await couple.claimMilestone(m.n)) play('coin');
                  setBusy(false);
                }}
              >
                {claimed ? '✓' : ready ? 'Claim!' : m.n}
              </button>
            );
          })}
        </div>
      </div>
      <div className="album__pages">
        {groups.map(([group, entries]) => (
          <section key={group} className="album__group">
            <h3>
              {group} <span className="muted small">{entries.filter((e) => couple.album[e.id]).length}/{entries.length}</span>
            </h3>
            <div className="album__grid">
              {entries.map((e) => {
                const a = couple.album[e.id];
                return (
                  <div
                    key={e.id}
                    className={`album__cell${a ? '' : ' album__cell--unknown'}`}
                    title={a ? `${itemName(e.id)}: found by ${a.by === me ? 'you' : 'your partner'} on ${formatDate(a.at)}` : '??? Not found yet'}
                  >
                    <Icon src={itemIcon(e.id)} size={32} />
                    {a && <span className={`album__who${a.by === me ? '' : ' album__who--partner'}`} />}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function BondTab({ couple }: { couple: Couple }) {
  useCouple(couple);
  const level = bondLevelForXp(couple.bondXp);
  const progress = bondProgress(couple.bondXp);
  return (
    <div className="bond">
      <div className="bond__hero">
        <div className="bond__heart">
          ♥<span>{level}</span>
        </div>
        <div>
          <div className="bond__title">Bond level {level}</div>
          <div className="album__bar">
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="panel__lead">
            {level >= BOND_MAX_LEVEL ? 'As close as two hearts can be.' : 'Grows while you play side by side, share hugs, letters and wishes.'}
          </p>
        </div>
      </div>
      <div className="bond__stats">
        <div>
          <strong>{couple.daysTogether}</strong>
          <span>days together</span>
        </div>
        <div>
          <strong>{couple.streak}</strong>
          <span>day streak</span>
        </div>
        <div>
          <strong>{couple.daysPlayed}</strong>
          <span>days you played</span>
        </div>
      </div>
      <ul className="bond__perks">
        {BOND_PERKS.map((p) => (
          <li key={p.id} className={level >= p.level ? 'perk perk--on' : 'perk'}>
            <span className="perk__lvl">{level >= p.level ? '♥' : `Lv ${p.level}`}</span>
            <span>
              <strong>
                {p.name}
                {p.key && <kbd>{p.key}</kbd>}
              </strong>
              <br />
              <span className="small muted">{p.description}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="panel__foot">Tip: press G to call your partner to you. A heart arrow shows them the way.</p>
    </div>
  );
}

// ------------------------------------------------------------------ photo mode

export function PhotoMode({ worldName, names, couple }: { worldName: string; names: string; couple: Couple }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const busy = useRef(false);
  const uiBusy = useRef(false);

  useEffect(() => {
    const onBusy = (b: boolean) => (uiBusy.current = b);
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement;
      if ((e.key === 'p' || e.key === 'P') && !typing && !uiBusy.current) gameEvents.emit(GameEvent.Snapshot);
    };
    const onShot = (p: PhotoEvent | null) => {
      if (!p || busy.current) return;
      busy.current = true;
      play('shutter');
      void compose(p, worldName, names, couple.daysTogether).then((url) => {
        busy.current = false;
        setPhoto(url);
      });
    };
    gameEvents.on(GameEvent.UiBusy, onBusy);
    gameEvents.on(GameEvent.SnapshotReady, onShot);
    window.addEventListener('keydown', onKey);
    return () => {
      gameEvents.off(GameEvent.UiBusy, onBusy);
      gameEvents.off(GameEvent.SnapshotReady, onShot);
      window.removeEventListener('keydown', onKey);
    };
  }, [worldName, names, couple]);

  useEffect(() => {
    gameEvents.emit(GameEvent.UiBusy, !!photo);
  }, [photo]);

  if (!photo) return null;
  const file = `our-little-world-${new Date().toISOString().slice(0, 10)}.png`;
  const share = async () => {
    try {
      const blob = await (await fetch(photo)).blob();
      const f = new File([blob], file, { type: 'image/png' });
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: worldName });
    } catch {
      // share sheet dismissed
    }
  };
  return (
    <div className="panel-backdrop photo-backdrop" onPointerDown={(e) => e.target === e.currentTarget && setPhoto(null)}>
      <div className="photo" onPointerDown={stop}>
        <img src={photo} alt="Your photo" className="photo__img" />
        <div className="btn-row">
          <button className="btn btn--ghost" onClick={() => setPhoto(null)}>
            Close
          </button>
          {typeof navigator.share === 'function' && (
            <button className="btn btn--secondary" onClick={share}>
              Share…
            </button>
          )}
          <a className="btn btn--primary" href={photo} download={file}>
            Save photo
          </a>
        </div>
      </div>
    </div>
  );
}

/** Lays the snapshot into a polaroid with a handwritten-style caption. */
async function compose(p: PhotoEvent, worldName: string, names: string, days: number): Promise<string> {
  const src = p.image;
  const sw = src.width;
  const sh = src.height;
  // crop the middle to 4:3
  const ratio = 4 / 3;
  let cw = sw;
  let ch = Math.round(sw / ratio);
  if (ch > sh) {
    ch = sh;
    cw = Math.round(sh * ratio);
  }
  const W = 1200;
  const pad = 48;
  const photoW = W - pad * 2;
  const photoH = Math.round(photoW / ratio);
  const H = pad + photoH + 220;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffaf2';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, pad, pad, photoW, photoH);
  ctx.strokeStyle = 'rgba(74,51,64,0.15)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, photoW, photoH);
  try {
    await document.fonts.load('48px "Pixelify Sans"');
  } catch {
    // fallback font
  }
  ctx.fillStyle = '#4a3340';
  ctx.textAlign = 'center';
  ctx.font = '600 52px "Pixelify Sans", monospace';
  ctx.fillText(names, W / 2, pad + photoH + 84);
  ctx.fillStyle = '#8a7180';
  ctx.font = '700 30px Nunito, sans-serif';
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  ctx.fillText(`${p.place} · ${worldName} · ${date}`, W / 2, pad + photoH + 136);
  if (days > 0) {
    ctx.fillStyle = '#e8506a';
    ctx.font = '700 28px Nunito, sans-serif';
    ctx.fillText(`♥ day ${days} together ♥`, W / 2, pad + photoH + 182);
  }
  return canvas.toDataURL('image/png');
}
