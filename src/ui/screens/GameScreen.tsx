import { useEffect, useState } from 'react';
import { PhaserGame } from '../../game/PhaserGame';
import { WorldSession } from '../../services/WorldSession';
import type { PartnerInfo, PlayerRecord } from '../../shared/types';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { EmoteBar } from '../components/EmoteBar';
import { InviteDialog } from '../components/InviteDialog';
import { PartnerStatus } from '../components/PartnerStatus';
import { VirtualJoystick } from '../components/VirtualJoystick';
import { ClockWidget, HintToast, Minimap, RegionBanner } from '../components/WorldHud';

interface Props {
  uid: string;
  worldId: string;
  worldName: string;
  player: PlayerRecord;
  onLeave: () => void;
  onEditCharacter: () => void;
}

export function GameScreen({ uid, worldId, worldName, player, onLeave, onEditCharacter }: Props) {
  const [session, setSession] = useState<WorldSession | null>(null);
  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [connected, setConnected] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);

  useEffect(() => {
    const s = new WorldSession(worldId, worldName, uid, player);
    setSession(s);
    const offPartner = s.subscribePartner(setPartner);
    const offConn = s.subscribeConnection(setConnected);
    return () => {
      offPartner();
      offConn();
      void s.dispose();
    };
  }, [uid, worldId, worldName, player]);

  return (
    <div className="game-screen">
      {session && <PhaserGame network={session} />}
      <div className="vignette" aria-hidden />

      <div className="hud hud--top">
        <PartnerStatus worldName={worldName} partner={partner} onInvite={() => setInviteOpen(true)} />
        <div className="hud__menu">
          {!partner && (
            <button className="hud-btn hud-btn--accent" onClick={() => setInviteOpen(true)}>
              Invite
            </button>
          )}
          <button className="hud-btn" onClick={onEditCharacter} title="Change your look">
            Look
          </button>
          <button className="hud-btn" onClick={onLeave} title="Back to the main menu">
            Leave
          </button>
        </div>
      </div>

      <div className="hud hud--side">
        <ClockWidget />
        <Minimap />
      </div>
      <RegionBanner />
      <HintToast />

      <ConnectionBanner connected={connected} />
      <EmoteBar />
      <VirtualJoystick />

      {inviteOpen && <InviteDialog worldId={worldId} onClose={() => setInviteOpen(false)} />}
    </div>
  );
}
