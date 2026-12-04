import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { isFirebaseConfigured } from './firebase/app';
import { ensureSignedIn } from './firebase/auth';
import { getPlayer, saveProfile } from './services/playerService';
import {
  createWorld,
  getWorldMetaIfMember,
  joinWorld,
  readUrlParams,
  setUrlWorld,
  type InviteParams,
} from './services/worldService';
import type { PlayerProfile, PlayerRecord } from './shared/types';
import { CharacterCreator } from './ui/screens/CharacterCreator';
import { GameScreen } from './ui/screens/GameScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { LoadingScreen } from './ui/screens/LoadingScreen';
import { SetupScreen } from './ui/screens/SetupScreen';

type Route =
  | { name: 'loading'; message: string }
  | { name: 'setup' }
  | { name: 'fatal'; message: string }
  | { name: 'home'; notice?: string }
  | { name: 'creator'; worldId: string; worldName: string; existing: PlayerRecord | null; isNew: boolean }
  | { name: 'game'; worldId: string; worldName: string; player: PlayerRecord };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [route, setRoute] = useState<Route>(
    isFirebaseConfigured ? { name: 'loading', message: 'Waking up the world…' } : { name: 'setup' },
  );

  const goHome = useCallback((notice?: string) => {
    setUrlWorld(null);
    setRoute({ name: 'home', notice });
  }, []);

  const enterWorld = useCallback(
    async (uid: string, worldId: string, isNew = false) => {
      setRoute({ name: 'loading', message: 'Opening your world…' });
      const meta = await getWorldMetaIfMember(worldId);
      if (!meta) {
        goHome('That world could not be opened. Ask your partner for a fresh invite link.');
        return;
      }
      setUrlWorld(worldId);
      const player = await getPlayer(worldId, uid);
      if (player) setRoute({ name: 'game', worldId, worldName: meta.name, player });
      else setRoute({ name: 'creator', worldId, worldName: meta.name, existing: null, isNew });
    },
    [goHome],
  );

  const join = useCallback(
    async (uid: string, invite: InviteParams) => {
      setRoute({ name: 'loading', message: 'Joining your partner…' });
      await joinWorld(uid, invite.worldId, invite.token);
      await enterWorld(uid, invite.worldId);
    },
    [enterWorld],
  );

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let cancelled = false;
    let signedIn = false;
    (async () => {
      try {
        const u = await ensureSignedIn();
        if (cancelled) return;
        signedIn = true;
        setUser(u);
        const { worldId, invite } = readUrlParams();
        if (invite) await join(u.uid, invite);
        else if (worldId) await enterWorld(u.uid, worldId);
        else setRoute({ name: 'home' });
      } catch (err) {
        if (cancelled) return;
        if (signedIn) goHome(errorMessage(err));
        else setRoute({ name: 'fatal', message: errorMessage(err) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enterWorld, goHome, join]);

  const withErrors = (fn: () => Promise<void>) => async () => {
    try {
      await fn();
    } catch (err) {
      goHome(errorMessage(err));
    }
  };

  switch (route.name) {
    case 'setup':
      return <SetupScreen />;
    case 'loading':
      return <LoadingScreen message={route.message} />;
    case 'fatal':
      return <LoadingScreen message="Could not connect" error={route.message} onRetry={() => window.location.reload()} />;
    case 'home':
      return (
        <HomeScreen
          uid={user!.uid}
          notice={route.notice}
          onCreate={(name) =>
            withErrors(async () => {
              setRoute({ name: 'loading', message: 'Planting your little world…' });
              const id = await createWorld(user!.uid, name);
              await enterWorld(user!.uid, id, true);
            })()
          }
          onJoin={(invite) => withErrors(() => join(user!.uid, invite))()}
          onOpen={(worldId) => withErrors(() => enterWorld(user!.uid, worldId))()}
        />
      );
    case 'creator':
      return (
        <CharacterCreator
          worldName={route.worldName}
          initial={route.existing ?? undefined}
          isNewWorld={route.isNew}
          onCancel={
            route.existing
              ? () => setRoute({ name: 'game', worldId: route.worldId, worldName: route.worldName, player: route.existing! })
              : () => goHome()
          }
          onSave={async (profile: PlayerProfile) => {
            await saveProfile(route.worldId, user!.uid, profile);
            const player = await getPlayer(route.worldId, user!.uid);
            if (player) setRoute({ name: 'game', worldId: route.worldId, worldName: route.worldName, player });
          }}
        />
      );
    case 'game':
      return (
        <GameScreen
          key={`${route.worldId}:${route.player.name}:${JSON.stringify(route.player.appearance)}`}
          uid={user!.uid}
          worldId={route.worldId}
          worldName={route.worldName}
          player={route.player}
          onLeave={() => goHome()}
          onEditCharacter={async () => {
            const latest = (await getPlayer(route.worldId, user!.uid)) ?? route.player;
            setRoute({ name: 'creator', worldId: route.worldId, worldName: route.worldName, existing: latest, isNew: false });
          }}
        />
      );
  }
}
