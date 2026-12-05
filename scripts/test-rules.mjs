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
  runTransaction,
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

console.log('\nFarm economy: shared wallet');
// the same transaction wrapper the game uses (WorldSession.transactWorldState): "no change" is
// written back as the current value so the server always gets the final say
async function tx(db, p, fn) {
  let applied = false;
  const r = await runTransaction(ref(db, p), (cur) => {
    const next = fn(cur ?? null);
    applied = next !== undefined;
    return next === undefined ? (cur ?? null) : next;
  });
  return { committed: r.committed && applied, snapshot: r.snapshot };
}
// like the game, both clients keep the shared state subscribed
const keepSynced = [owner, partner].map((c) => onValue(ref(c.db, path('state')), () => {}));
const later = () => Date.now() + 10 * 60 * 1000;
await expectDenied('a new wallet cannot start with more than 500 coins', () => set(ref(partner.db, path('state/wallet')), { coins: 100000 }));
await expectDenied('stranger cannot create the wallet', () => set(ref(stranger.db, path('state/wallet')), { coins: 500 }));
await expectOk('the couple starts with exactly 500 coins (transaction)', async () => {
  const r = await runTransaction(ref(owner.db, path('state/wallet')), (cur) => (cur ? undefined : { coins: 500, since: Date.now() }));
  if (!r.committed || r.snapshot.val().coins !== 500) throw new Error('wallet not created');
});
await expectDenied('coins cannot jump by more than 50,000 in one write', () => set(ref(owner.db, path('state/wallet/coins')), 60500));
await expectDenied('coins cannot go negative', () => set(ref(owner.db, path('state/wallet/coins')), -1));
await expectDenied('coins must be whole numbers', () => set(ref(owner.db, path('state/wallet/coins')), 500.5));
await expectDenied('the wallet cannot be deleted (which would reset it)', () => set(ref(partner.db, path('state/wallet')), null));
await expectDenied('stranger cannot touch the wallet', () => set(ref(stranger.db, path('state/wallet/coins')), 499));
await expectOk('selling adds coins and the partner sees it', async () => {
  const seen = waitFor(owner.db, path('state/wallet/coins'), (v) => v === 700);
  await runTransaction(ref(partner.db, path('state/wallet')), (cur) => (cur ? { ...cur, coins: cur.coins + 200 } : cur));
  await seen;
});
await expectOk('two simultaneous 400-coin purchases from 700: exactly one goes through', async () => {
  const buy = (db) =>
    tx(db, path('state/wallet'), (cur) => {
      if (!cur) return undefined;
      if (cur.coins < 400) return undefined;
      return { ...cur, coins: cur.coins - 400 };
    });
  const [a, b] = await Promise.all([buy(owner.db), buy(partner.db)]);
  const coins = (await get(ref(owner.db, path('state/wallet/coins')))).val();
  if ([a, b].filter((r) => r.committed).length !== 1 || coins !== 300) throw new Error(`commits ${a.committed}/${b.committed}, coins ${coins}`);
});

console.log('\nFarm economy: personal inventories');
const inv = (c) => path(`state/inventories/${c.uid}`);
await expectOk('each player writes their own inventory (starter kit)', () =>
  set(ref(owner.db, inv(owner)), {
    started: true,
    items: { seed_turnip: 10, seed_carrot: 5 },
    tools: { hoe: 1, can: 1, axe: 1, pick: 1 },
    energy: { v: 100, at: Date.now() },
    water: 20,
  }),
);
await expectDenied("the partner cannot change the owner's inventory", () => set(ref(partner.db, `${inv(owner)}/items/seed_turnip`), 999));
await expectDenied("the partner cannot delete the owner's inventory", () => set(ref(partner.db, inv(owner)), null));
await expectOk("the partner can see the owner's inventory", async () => {
  if ((await get(ref(partner.db, inv(owner)))).val()?.items?.seed_turnip !== 10) throw new Error('not readable');
});
await expectDenied('item counts cannot be negative', () => set(ref(owner.db, `${inv(owner)}/items/wood`), -3));
await expectDenied('item counts must be whole numbers', () => set(ref(owner.db, `${inv(owner)}/items/wood`), 1.5));
await expectDenied('a stack cannot hold more than 999', () => set(ref(owner.db, `${inv(owner)}/items/wood`), 1000));
await expectDenied('item ids must be well-formed', () => set(ref(owner.db, `${inv(owner)}/items/Bad-Id!`), 1));
await expectDenied('tools cannot skip upgrade levels', () => set(ref(owner.db, `${inv(owner)}/tools/hoe`), 3));
await expectDenied('tools cannot go beyond the gold level', () => set(ref(owner.db, `${inv(owner)}/tools/pick`), 5));
await expectDenied('unknown tools are rejected', () => set(ref(owner.db, `${inv(owner)}/tools/sword`), 1));
await expectOk('a tool upgrade goes up one level at a time', () => set(ref(owner.db, `${inv(owner)}/tools/hoe`), 2));
await expectDenied('a tool cannot be downgraded', () => set(ref(owner.db, `${inv(owner)}/tools/hoe`), 1));
await expectDenied('energy cannot exceed the maximum', () => set(ref(owner.db, `${inv(owner)}/energy`), { v: 500, at: Date.now() }));
await expectDenied('the watering can cannot hold more than 100', () => set(ref(owner.db, `${inv(owner)}/water`), 150));
await expectDenied('unknown inventory fields are rejected', () => set(ref(owner.db, `${inv(owner)}/coins`), 99999));
await expectOk('crafting is one atomic transaction on the inventory', async () => {
  await set(ref(owner.db, `${inv(owner)}/items/wood`), 1);
  await set(ref(owner.db, `${inv(owner)}/items/stone`), 2);
  const r = await tx(owner.db, inv(owner), (cur) => {
    if (!cur || (cur.items?.wood ?? 0) < 1 || (cur.items?.stone ?? 0) < 2) return undefined;
    const items = { ...cur.items, fertilizer: (cur.items.fertilizer ?? 0) + 2 };
    delete items.wood;
    delete items.stone;
    return { ...cur, items };
  });
  const items = r.snapshot.val().items;
  if (!r.committed || items.fertilizer !== 2 || items.wood || items.stone) throw new Error(JSON.stringify(items));
});

console.log('\nFarm economy: the shared farm');
const plot = (k) => path(`state/farm/plots/${k}`);
await expectOk('either player can till and plant a plot', async () => {
  await set(ref(partner.db, plot('70_72')), { t: Date.now() });
  await update(ref(owner.db, plot('70_72')), { c: 'turnip', p: Date.now(), g: 0, u: Date.now(), h: 0, w: Date.now() + 24 * 60 * 1000 });
});
await expectDenied('stranger cannot touch the farm', () => set(ref(stranger.db, plot('70_73')), { t: Date.now() }));
await expectDenied('plot keys must be tile coordinates', () => set(ref(owner.db, plot('wallet')), { t: Date.now() }));
await expectDenied('crop ids must be well-formed', () => update(ref(owner.db, plot('70_72')), { c: 'Turnip<script>' }));
await expectDenied('plant time cannot be in the future (instant crops)', () => update(ref(owner.db, plot('70_72')), { p: later() }));
await expectDenied('soil cannot stay watered for days', () => update(ref(owner.db, plot('70_72')), { w: Date.now() + 3 * 24 * 3600 * 1000 }));
await expectDenied('a plot needs its till time', () => set(ref(owner.db, plot('71_72')), { c: 'turnip' }));
await expectDenied('unknown plot fields are rejected', () => update(ref(owner.db, plot('70_72')), { gold: 5 }));
await expectOk('both players harvest the same crop at once: only one gets it', async () => {
  await set(ref(owner.db, plot('70_72')), { t: Date.now(), c: 'turnip', p: Date.now() - 600000, g: 600000, u: Date.now(), h: 0 });
  const harvest = (db) => tx(db, plot('70_72'), (cur) => (cur?.c ? { t: cur.t } : undefined));
  const [a, b] = await Promise.all([harvest(owner.db), harvest(partner.db)]);
  const wins = [a, b].filter((r) => r.committed).length;
  const left = (await get(ref(owner.db, plot('70_72')))).val();
  if (wins !== 1 || left.c) throw new Error(`winners: ${wins}, plot: ${JSON.stringify(left)}`);
});
await expectOk('an empty plot can be filled back in', () => set(ref(owner.db, plot('70_72')), null));

console.log('\nFarm economy: chests and resources');
await expectOk('either player can store items in a shared chest', () => set(ref(partner.db, path('state/chests/farm/wood')), 12));
await expectDenied('only the home and farm chests exist', () => set(ref(owner.db, path('state/chests/secret/wood')), 1));
await expectDenied('chest counts cannot be negative', () => set(ref(owner.db, path('state/chests/farm/stone')), -2));
await expectOk('two players taking the last 12 wood at once: only one succeeds', async () => {
  const take = (db) =>
    tx(db, path('state/chests/farm'), (cur) => {
      if (!cur || (cur.wood ?? 0) < 12) return undefined;
      const next = { ...cur };
      delete next.wood;
      return next;
    });
  const [a, b] = await Promise.all([take(owner.db), take(partner.db)]);
  if ([a, b].filter((r) => r.committed).length !== 1) throw new Error('both took the wood');
});
await expectOk('a chopped tree is claimed once and respawns later', async () => {
  const chop = (db) =>
    tx(db, path('state/nodes/t_40_50'), (cur) => (cur && cur.until > Date.now() ? undefined : { until: Date.now() + 3600000 }));
  const [a, b] = await Promise.all([chop(owner.db), chop(partner.db)]);
  if ([a, b].filter((r) => r.committed).length !== 1) throw new Error('both got the wood');
});
await expectDenied('resource ids must be well-formed', () => set(ref(owner.db, path('state/nodes/x_1_1')), { until: Date.now() }));
await expectDenied('a resource cannot be blocked for days', () => set(ref(owner.db, path('state/nodes/r_1_1')), { until: Date.now() + 5 * 24 * 3600000 }));
await expectDenied('unknown state sections are rejected', () => set(ref(owner.db, path('state/cheats')), { coins: 1e9 }));
await expectDenied('stranger cannot read inventories', () => get(ref(stranger.db, inv(owner))));
keepSynced.forEach((off) => off());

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
