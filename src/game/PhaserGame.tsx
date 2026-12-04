import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import { createGame } from './createGame';
import type { GameNetwork } from './network';

/** Mounts a Phaser game for the given network session and tears it down on unmount. */
export function PhaserGame({ network }: { network: GameNetwork }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let game: Phaser.Game | null = null;
    let cancelled = false;
    void createGame(host, network).then((g) => {
      if (cancelled) g.destroy(true);
      else game = g;
    });
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, [network]);

  return <div ref={hostRef} className="game-host" />;
}
