import { useEffect, useState } from 'react';
import type { PartnerInfo } from '../../shared/types';
import { usePartnerPlace } from './WorldHud';

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function timeAgo(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

interface Props {
  worldName: string;
  partner: PartnerInfo | null;
  onInvite: () => void;
}

export function PartnerStatus({ worldName, partner, onInvite }: Props) {
  const now = useNow(30_000);
  const place = usePartnerPlace();

  let status: JSX.Element;
  if (!partner) {
    status = (
      <button className="partner__invite" onClick={onInvite}>
        Waiting for your partner
      </button>
    );
  } else {
    const name = partner.name ?? 'Your partner';
    const detail = partner.online
      ? partner.name
        ? place
          ? `is at ${place}`
          : 'is here with you'
        : 'is creating their character'
      : partner.lastSeen
        ? `last seen ${timeAgo(partner.lastSeen, now)}`
        : 'is away';
    status = (
      <span className="partner__line">
        <span className={`dot ${partner.online ? 'dot--online' : 'dot--offline'}`} aria-hidden />
        <strong>{name}</strong>&nbsp;
        <span className="muted">{detail}</span>
      </span>
    );
  }

  return (
    <div className="partner" aria-live="polite">
      <span className="partner__world">{worldName}</span>
      {status}
    </div>
  );
}
