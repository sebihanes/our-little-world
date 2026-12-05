import { useEffect, useState } from 'react';
import { Economy } from '../../game/economy/Economy';
import { setWorldVariant } from '../../game/world/worldMap';
import { PhaserGame } from '../../game/PhaserGame';
import { WorldSession } from '../../services/WorldSession';
import type { PartnerInfo, PlayerRecord } from '../../shared/types';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { EmoteBar } from '../components/EmoteBar';
import { FarmHud } from '../components/FarmHud';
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
  const [economy, setEconomy] = useState<Economy | null>(null);
  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [connected, setConnected] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);

  useEffect(() => {
    const s = new WorldSession(worldId, worldName, uid, player);
    let eco: Economy | null = null;
    let disposed = false;
    void s.loadVariant().then((variant) => {
      if (disposed) return;
      setWorldVariant(variant);
      eco = new Economy(s, variant);
      setSession(s);
      setEconomy(eco);
      void eco.start();
    });
    const offPartner = s.subscribePartner(setPartner);
    const offConn = s.subscribeConnection(setConnected);
    return () => {
      offPartner();
      offConn();
      disposed = true;
      eco?.dispose();
      void s.dispose();
    };
  }, [uid, worldId, worldName, player]);

  return (
    <div className="game-screen">
      {session && economy && <PhaserGame network={session} economy={economy} />}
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
        {/* the map depends on the world type, known once the session has loaded */}
        {economy && <Minimap />}
      </div>
      <RegionBanner />
      <HintToast />

      <ConnectionBanner connected={connected} />
      <EmoteBar />
      {economy && <FarmHud economy={economy} />}
      <VirtualJoystick />

      {inviteOpen && <InviteDialog worldId={worldId} onClose={() => setInviteOpen(false)} />}
    </div>
  );
}
