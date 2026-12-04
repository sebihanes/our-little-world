import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { listMyWorlds, parseInvite, type InviteParams } from '../../services/worldService';
import { randomAppearance } from '../../shared/appearance';
import type { WorldSummary } from '../../shared/types';
import { CharacterPreview } from '../components/CharacterPreview';
import { Logo, PixelHeart } from '../components/Logo';

interface Props {
  uid: string;
  notice?: string;
  onCreate: (name: string) => void;
  onJoin: (invite: InviteParams) => void;
  onOpen: (worldId: string) => void;
}

type Panel = 'none' | 'create' | 'join';

export function HomeScreen({ uid, notice, onCreate, onJoin, onOpen }: Props) {
  const [panel, setPanel] = useState<Panel>('none');
  const [worldName, setWorldName] = useState('');
  const [inviteText, setInviteText] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [worlds, setWorlds] = useState<WorldSummary[] | null>(null);
  const couple = useMemo(() => [randomAppearance(), randomAppearance()], []);

  useEffect(() => {
    let alive = true;
    listMyWorlds(uid)
      .then((w) => alive && setWorlds(w))
      .catch(() => alive && setWorlds([]));
    return () => {
      alive = false;
    };
  }, [uid]);

  const submitCreate = (e: FormEvent) => {
    e.preventDefault();
    onCreate(worldName);
  };

  const submitJoin = (e: FormEvent) => {
    e.preventDefault();
    const invite = parseInvite(inviteText);
    if (!invite) {
      setJoinError('That does not look like an invite link. Paste the whole link your partner sent you.');
      return;
    }
    onJoin(invite);
  };

  return (
    <div className="screen screen--center">
      <div className="sky-decor" aria-hidden />
      <main className="home">
        <div className="home__hero">
          <Logo />
          <p className="home__tagline">A cozy corner of the internet, built together.</p>
          <div className="home__couple" aria-hidden>
            <CharacterPreview appearance={couple[0]} dir="right" scale={5} />
            <span className="home__couple-heart">
              <PixelHeart size={22} />
            </span>
            <CharacterPreview appearance={couple[1]} dir="left" scale={5} />
          </div>
        </div>

        {notice && <p className="notice notice--error">{notice}</p>}

        <div className="card home__actions">
          {panel === 'none' && (
            <div className="btn-stack">
              <button className="btn btn--primary btn--large" onClick={() => setPanel('create')}>
                Create World
              </button>
              <button className="btn btn--secondary btn--large" onClick={() => setPanel('join')}>
                Join World
              </button>
            </div>
          )}

          {panel === 'create' && (
            <form className="form" onSubmit={submitCreate}>
              <label className="field">
                <span className="field__label">Name your world</span>
                <input
                  className="input"
                  autoFocus
                  maxLength={32}
                  placeholder="Our Little World"
                  value={worldName}
                  onChange={(e) => setWorldName(e.target.value)}
                />
              </label>
              <p className="muted small">You will get a private invite link to send to your partner.</p>
              <div className="btn-row">
                <button type="button" className="btn btn--ghost" onClick={() => setPanel('none')}>
                  Back
                </button>
                <button type="submit" className="btn btn--primary">
                  Create
                </button>
              </div>
            </form>
          )}

          {panel === 'join' && (
            <form className="form" onSubmit={submitJoin}>
              <label className="field">
                <span className="field__label">Invite link</span>
                <input
                  className="input"
                  autoFocus
                  placeholder="https://…?world=…&invite=…"
                  value={inviteText}
                  onChange={(e) => {
                    setInviteText(e.target.value);
                    setJoinError(null);
                  }}
                />
              </label>
              {joinError && <p className="notice notice--error small">{joinError}</p>}
              <div className="btn-row">
                <button type="button" className="btn btn--ghost" onClick={() => setPanel('none')}>
                  Back
                </button>
                <button type="submit" className="btn btn--primary" disabled={!inviteText.trim()}>
                  Join
                </button>
              </div>
            </form>
          )}
        </div>

        {worlds && worlds.length > 0 && (
          <section className="card worlds">
            <h3 className="card__subtitle">Your worlds</h3>
            <ul className="worlds__list">
              {worlds.map((w) => (
                <li key={w.id}>
                  <button className="world-row" onClick={() => onOpen(w.id)}>
                    <span className="world-row__icon">
                      <PixelHeart size={14} />
                    </span>
                    <span className="world-row__name">{w.name}</span>
                    <span className="world-row__go">Continue →</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="home__footnote">
          No account needed. This browser remembers you, so come back on the same device and browser.
        </p>
      </main>
    </div>
  );
}
