import { useEffect, useState } from 'react';
import { buildInviteLink, getInviteToken } from '../../services/worldService';
import { PixelHeart } from './Logo';

interface Props {
  worldId: string;
  onClose: () => void;
}

export function InviteDialog({ worldId, onClose }: Props) {
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getInviteToken(worldId)
      .then((token) => (token ? setLink(buildInviteLink(worldId, token)) : setError('No invite found for this world.')))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [worldId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const input = document.getElementById('invite-link') as HTMLInputElement | null;
      input?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const share = async () => {
    if (!link) return;
    try {
      await navigator.share({ title: 'Our Little World', text: 'Come build our little world with me', url: link });
    } catch {
      // Share sheet dismissed.
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal" role="dialog" aria-modal="true" aria-label="Invite" onClick={(e) => e.stopPropagation()}>
        <h2 className="card__title">
          Invite your partner <PixelHeart size={18} />
        </h2>
        <p className="muted">
          Send this private link to the one person you want here. A world holds exactly two players; once they join,
          the link stops working for anyone else.
        </p>
        {error && <p className="notice notice--error small">{error}</p>}
        {!error && (
          <input
            id="invite-link"
            className="input input--mono"
            readOnly
            value={link ?? 'Preparing your link…'}
            onFocus={(e) => e.target.select()}
          />
        )}
        <div className="btn-row">
          <button className="btn btn--ghost" onClick={onClose}>
            Close
          </button>
          {typeof navigator.share === 'function' && (
            <button className="btn btn--secondary" onClick={share} disabled={!link}>
              Share…
            </button>
          )}
          <button className="btn btn--primary" onClick={copy} disabled={!link}>
            {copied ? 'Copied!' : 'Copy link'}
          </button>
        </div>
      </div>
    </div>
  );
}
