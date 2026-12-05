/**
 * End-to-end check of the security rules and realtime behaviour against the Firebase
 * emulators, using three real anonymous clients (owner, partner, stranger).
 *
 *   npm run test:rules
 *
 * Needs Java (for the Database emulator). No Firebase login or real project is required.
 */
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  goOffline,
  onDisconnect,
  onValue,
  push,
  ref,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';

const PROJECT = 'demo-our-little-world';
let failures = 0;

async function client(label) {
  const app = initializeApp(
    {
      apiKey: 'demo-api-key',
      projectId: PROJECT,
      authDomain: `${PROJECT}.firebaseapp.com`,
      databaseURL: `https://${PROJECT}-default-rtdb.firebaseio.com`,
    },
    label,
  );
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getDatabase(app);
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  const { user } = await signInAnonymously(auth);
  return { label, db, uid: user.uid };
}

async function expectOk(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures++;
    console.log(`  ✗ ${name}\n      ${err.message}`);
  }
}

async function expectDenied(name, fn) {
  try {
    await fn();
    failures++;
    console.log(`  ✗ ${name}\n      expected PERMISSION_DENIED but it succeeded`);
  } catch (err) {
    if (/permission/i.test(`${err.code} ${err.message}`)) console.log(`  ✓ ${name}`);
    else {
      failures++;
      console.log(`  ✗ ${name}\n      unexpected error: ${err.message}`);
    }
  }
}

function waitFor(db, path, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(new Error(`timed out waiting on ${path}`));
    }, timeoutMs);
    const off = onValue(ref(db, path), (snap) => {
      if (predicate(snap.val())) {
        clearTimeout(timer);
        off();
        resolve(snap.val());
      }
    });
  });
}

const player = (name, x, y) => ({
  name,
  appearance: { skin: 1, hair: 2, hairStyle: 0, outfit: 3, accessory: 1 },
  x,
  y,
  dir: 'down',
  moving: false,
  updatedAt: serverTimestamp(),
});

const owner = await client('owner');
const partner = await client('partner');
const stranger = await client('stranger');
const TOKEN = 'abcdefghijkmnpqrstuvwxyzAB';

const worldRef = push(ref(owner.db, 'worlds'));
const W = worldRef.key;
const path = (p) => `worlds/${W}/${p}`;

console.log('\nWorld creation');
await expectOk('owner creates a world', () =>
  set(worldRef, {
    meta: { name: 'Test World', createdAt: serverTimestamp(), createdBy: owner.uid },
    invite: { token: TOKEN },
    slots: { owner: { uid: owner.uid, joinedAt: serverTimestamp() } },
  }),
);
await expectOk('owner indexes the world under users/', () =>
  set(ref(owner.db, `users/${owner.uid}/worlds/${W}`), { name: 'Test World', joinedAt: serverTimestamp() }),
);
await expectDenied('stranger cannot overwrite an existing world', () =>
  set(ref(stranger.db, `worlds/${W}`), {
    meta: { name: 'Mine', createdAt: serverTimestamp(), createdBy: stranger.uid },
    invite: { token: TOKEN },
    slots: { owner: { uid: stranger.uid, joinedAt: serverTimestamp() } },
  }),
);
await expectDenied('cannot create a world that already has a partner', () =>
  set(push(ref(stranger.db, 'worlds')), {
    meta: { name: 'X', createdAt: serverTimestamp(), createdBy: stranger.uid },
    invite: { token: TOKEN },
    slots: {
      owner: { uid: stranger.uid, joinedAt: serverTimestamp() },
      partner: { uid: 'someone', token: TOKEN, joinedAt: serverTimestamp() },
    },
  }),
);
await expectDenied('nobody can list all worlds', () => get(ref(stranger.db, 'worlds')));
await expectDenied("users cannot read someone else's world index", () => get(ref(stranger.db, `users/${owner.uid}`)));

console.log('\nJoining');
await expectDenied('partner cannot read the world before joining', () => get(ref(partner.db, path('meta'))));
await expectDenied('partner cannot join with a wrong token', () =>
  set(ref(partner.db, path('slots/partner')), { uid: partner.uid, token: 'wrongwrongwrongwrongwrong', joinedAt: serverTimestamp() }),
);
await expectDenied('partner cannot claim the slot for another uid', () =>
  set(ref(partner.db, path('slots/partner')), { uid: stranger.uid, token: TOKEN, joinedAt: serverTimestamp() }),
);
await expectDenied('owner cannot also take the partner slot', () =>
  set(ref(owner.db, path('slots/partner')), { uid: owner.uid, token: TOKEN, joinedAt: serverTimestamp() }),
);
await expectOk('partner joins with the invite token', () =>
  set(ref(partner.db, path('slots/partner')), { uid: partner.uid, token: TOKEN, joinedAt: serverTimestamp() }),
);
await expectOk('partner can now read the world', () => get(ref(partner.db, path('meta'))));
await expectOk('partner indexes the world under users/', () =>
  set(ref(partner.db, `users/${partner.uid}/worlds/${W}`), { name: 'Test World', joinedAt: serverTimestamp() }),
);
await expectOk('partner reads the slots (spawn point choice)', async () => {
  const slots = (await get(ref(partner.db, path('slots')))).val();
  if (slots?.partner?.uid !== partner.uid || slots?.owner?.uid !== owner.uid) throw new Error('unexpected slots');
});
await expectOk('partner re-opening the invite link is treated as already joined', () =>
  get(ref(partner.db, path('meta'))),
);
await expectOk('owner reads the invite token (invite dialog)', async () => {
  const token = (await get(ref(owner.db, path('invite/token')))).val();
  if (token !== TOKEN) throw new Error(`got ${token}`);
});
await expectDenied('stranger cannot read the invite token', () => get(ref(stranger.db, path('invite/token'))));
await expectDenied('invite token cannot be rotated to lock the partner out', () =>
  set(ref(owner.db, path('invite/token')), 'zzzzzzzzzzzzzzzzzzzzzzzzzz'),
);
await expectDenied('a third person cannot join, even with the token (world is full)', () =>
  set(ref(stranger.db, path('slots/partner')), { uid: stranger.uid, token: TOKEN, joinedAt: serverTimestamp() }),
);
await expectDenied('stranger still cannot read the world', () => get(ref(stranger.db, path('meta'))));
await expectDenied('owner slot cannot be reassigned', () =>
  set(ref(partner.db, path('slots/owner')), { uid: partner.uid, joinedAt: serverTimestamp() }),
);

console.log('\nPlayers');
await expectOk('owner creates their character', () => set(ref(owner.db, path(`players/${owner.uid}`)), player('Ana', 434, 222)));
await expectOk('partner creates their character', () =>
  set(ref(partner.db, path(`players/${partner.uid}`)), player('Mihai', 462, 222)),
);
await expectDenied("partner cannot move the owner's character", () =>
  update(ref(partner.db, path(`players/${owner.uid}`)), { x: 10 }),
);
await expectDenied('stranger cannot write a character into the world', () =>
  set(ref(stranger.db, path(`players/${stranger.uid}`)), player('Eve', 10, 10)),
);
await expectDenied('invalid direction is rejected', () => update(ref(owner.db, path(`players/${owner.uid}`)), { dir: 'sideways' }));
await expectDenied('non-numeric position is rejected', () => update(ref(owner.db, path(`players/${owner.uid}`)), { x: 'far' }));
await expectDenied('unknown fields are rejected', () => update(ref(owner.db, path(`players/${owner.uid}`)), { admin: true }));
await expectDenied('overlong names are rejected', () =>
  update(ref(owner.db, path(`players/${owner.uid}`)), { name: 'x'.repeat(40) }),
);
await expectOk('emotes are accepted', () =>
  update(ref(owner.db, path(`players/${owner.uid}`)), { emote: { type: 'heart', at: serverTimestamp() } }),
);
await expectOk('partner can rename the world', () => update(ref(partner.db, path('meta')), { name: 'Our Place' }));
await expectDenied('createdBy cannot be changed', () => update(ref(partner.db, path('meta')), { createdBy: partner.uid }));

await expectOk('partner reads all players in the world', async () => {
  const players = (await get(ref(partner.db, path('players')))).val();
  if (!players?.[owner.uid] || !players?.[partner.uid]) throw new Error('missing a player');
});
await expectOk('character edit (name + look) is accepted', () =>
  update(ref(partner.db, path(`players/${partner.uid}`)), {
    name: 'Mihai2',
    appearance: { skin: 0, hair: 0, hairStyle: 1, outfit: 0, accessory: 0 },
  }),
);
await expectOk('leaving the world saves position and lastSeen', () =>
  Promise.all([
    update(ref(owner.db, path(`players/${owner.uid}`)), { x: 440, y: 230, dir: 'up', moving: false, updatedAt: serverTimestamp() }),
    set(ref(owner.db, path(`presence/${owner.uid}/lastSeen`)), serverTimestamp()),
  ]),
);

console.log('\nShared world state (Heart Island)');
await expectDenied('stranger cannot unlock Heart Island', () =>
  update(ref(stranger.db, path('state/island')), { unlocked: true, by: stranger.uid, updatedAt: serverTimestamp() }),
);
await expectDenied('stranger cannot read the shared world state', () => get(ref(stranger.db, path('state/island'))));
await expectOk('owner sees the island unlock made by the partner, in realtime', async () => {
  const seen = waitFor(owner.db, path('state/island'), (v) => v?.unlocked === true && typeof v.updatedAt === 'number');
  await update(ref(partner.db, path('state/island')), { unlocked: true, by: partner.uid, updatedAt: serverTimestamp() });
  await seen;
});
await expectOk('players inside the cottage/cave (interior coordinates) can be saved', () =>
  update(ref(owner.db, path(`players/${owner.uid}`)), { x: 2856, y: 266, dir: 'up', moving: false, updatedAt: serverTimestamp() }),
);

console.log('\nRealtime sync');
await expectOk("owner receives partner's movement in realtime", async () => {
  const seen = waitFor(owner.db, path(`players/${partner.uid}`), (v) => v?.x === 500 && v?.moving === true);
  await update(ref(partner.db, path(`players/${partner.uid}`)), { x: 500, y: 230, dir: 'right', moving: true, updatedAt: serverTimestamp() });
  await seen;
});
await expectOk('partner receives the emote in realtime', async () => {
  const seen = waitFor(partner.db, path(`players/${owner.uid}/emote/type`), (v) => v === 'music');
  await update(ref(owner.db, path(`players/${owner.uid}`)), { emote: { type: 'music', at: serverTimestamp() } });
  await seen;
});

console.log('\nPresence');
await expectOk('partner goes online and the owner sees it', async () => {
  const conn = push(ref(partner.db, path(`presence/${partner.uid}/connections`)));
  await onDisconnect(conn).remove();
  await onDisconnect(ref(partner.db, path(`presence/${partner.uid}/lastSeen`))).set(serverTimestamp());
  await onDisconnect(ref(partner.db, path(`players/${partner.uid}/moving`))).set(false);
  const seen = waitFor(owner.db, path(`presence/${partner.uid}/connections`), (v) => v && Object.keys(v).length === 1);
  await set(conn, true);
  await seen;
});
await expectDenied("owner cannot fake the partner's presence", () =>
  set(push(ref(owner.db, path(`presence/${partner.uid}/connections`))), true),
);
await expectOk('partner drops offline: server clears presence, stamps lastSeen, stops walking', async () => {
  const gone = waitFor(owner.db, path(`presence/${partner.uid}`), (v) => v && !v.connections && typeof v.lastSeen === 'number');
  const stopped = waitFor(owner.db, path(`players/${partner.uid}/moving`), (v) => v === false);
  goOffline(partner.db);
  await Promise.all([gone, stopped]);
});

console.log(failures ? `\n${failures} check(s) failed.\n` : '\nAll checks passed.\n');
process.exit(failures ? 1 : 0);
