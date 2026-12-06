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

console.log('\nProgression: levels, objectives and unlocks');
const xpPath = path('state/progress/world');
const addXp = (db, n) => tx(db, xpPath, (cur) => ({ xp: (cur?.xp ?? 0) + n }));
await expectDenied('a level-2 crop cannot be planted at world level 1', async () => {
  await set(ref(owner.db, plot('60_80')), { t: Date.now() });
  await update(ref(owner.db, plot('60_80')), { c: 'radish', p: Date.now(), g: 0, u: Date.now(), h: 0 });
});
await expectDenied('the fishing rod needs world level 2', () => set(ref(owner.db, `${inv(owner)}/tools/rod`), 1));
await expectOk('world XP grows through small transactions', async () => {
  const r = await addXp(partner.db, 250);
  if (!r.committed || r.snapshot.val().xp !== 250) throw new Error(JSON.stringify(r.snapshot.val()));
});
await expectDenied('world XP cannot jump by more than 300 at once', () => set(ref(owner.db, `${xpPath}/xp`), 900));
await expectDenied('world XP cannot go down', () => set(ref(owner.db, `${xpPath}/xp`), 10));
await expectDenied('stranger cannot add world XP', () => set(ref(stranger.db, `${xpPath}/xp`), 300));
await expectOk('at world level 2 the radish can be planted', () =>
  update(ref(owner.db, plot('60_80')), { c: 'radish', p: Date.now(), g: 0, u: Date.now(), h: 0 }),
);
await expectOk('at world level 2 the fishing rod can be bought', () => set(ref(owner.db, `${inv(owner)}/tools/rod`), 1));
await expectDenied('there is only one kind of rod', () => set(ref(owner.db, `${inv(owner)}/tools/rod`), 2));
await expectOk('each player levels their own skills', () => set(ref(owner.db, path(`state/progress/players/${owner.uid}/skills/farming`)), 120));
await expectDenied("a player cannot write the partner's skills", () =>
  set(ref(owner.db, path(`state/progress/players/${partner.uid}/skills/farming`)), 100),
);
await expectDenied('unknown skills are rejected', () => set(ref(owner.db, path(`state/progress/players/${owner.uid}/skills/hacking`)), 10));
await expectDenied('skill XP cannot jump either', () => set(ref(owner.db, path(`state/progress/players/${owner.uid}/skills/farming`)), 2000));
await expectOk('visited places are remembered per player', () => set(ref(owner.db, path(`state/progress/players/${owner.uid}/seen/4`)), true));
await expectOk('camel-case items (crafted buildings) fit in the bag', () => set(ref(owner.db, `${inv(owner)}/items/shippingBin`), 1));

const quest = (q) => path(`state/quests/${q}`);
await expectOk('objective progress is shared', () => tx(partner.db, quest('wood'), (cur) => ({ ...(cur ?? {}), n: 10, done: true })));
await expectDenied('a reward cannot be claimed before the objective is done', () => set(ref(owner.db, quest('fish')), { n: 1, done: false, claimed: true }));
await expectDenied('a finished objective cannot be undone', () => set(ref(owner.db, quest('wood')), { n: 10, done: false }));
await expectDenied('objective progress cannot go backwards', () => update(ref(owner.db, quest('wood')), { n: 2 }));
await expectOk('both claim the same reward at once: only one gets it', async () => {
  const claim = (db) => tx(db, quest('wood'), (cur) => (cur?.done && !cur.claimed ? { ...cur, claimed: true } : undefined));
  const [a, b] = await Promise.all([claim(owner.db), claim(partner.db)]);
  if ([a, b].filter((r) => r.committed).length !== 1) throw new Error('reward claimed twice');
});
await expectDenied('a claimed reward cannot be reset to claim it again', () => update(ref(owner.db, quest('wood')), { claimed: false }));

const builds = path('state/build');
const place = (db, id, o, by) => tx(db, builds, (cur) => (cur?.[id] ? undefined : { ...(cur ?? {}), [id]: { o, r: 0, by, at: Date.now() } }));
await expectOk('a chest can be built at world level 1', async () => {
  const r = await place(owner.db, 'b_66_74', 'chest', owner.uid);
  if (!r.committed) throw new Error('not placed');
});
await expectOk('both build on the same tile at once: only one build lands', async () => {
  const [a, b] = await Promise.all([place(owner.db, 'b_60_70', 'fence', owner.uid), place(partner.db, 'b_60_70', 'woodPath', partner.uid)]);
  if ([a, b].filter((r) => r.committed).length !== 1) throw new Error('two builds on one tile');
});
await expectDenied('a table needs world level 3', () => set(ref(owner.db, `${builds}/b_62_70`), { o: 'table', r: 0, by: owner.uid, at: Date.now() }));
await expectDenied('unknown objects cannot be built', () => set(ref(owner.db, `${builds}/b_62_70`), { o: 'castle', r: 0, by: owner.uid, at: Date.now() }));
await expectDenied("a build cannot be signed with the partner's name", () =>
  set(ref(owner.db, `${builds}/b_62_70`), { o: 'chest', r: 0, by: partner.uid, at: Date.now() }),
);
await expectDenied('build ids must be tile coordinates', () => set(ref(owner.db, `${builds}/home`), { o: 'chest', r: 0, by: owner.uid, at: Date.now() }));
await expectOk('a built chest gets its own shared storage', () => set(ref(partner.db, path('state/chests/b_66_74/wood')), 4));
await expectOk('world level 5 after a few more XP writes', async () => {
  await addXp(owner.db, 300);
  await addXp(partner.db, 300);
  const xp = (await get(ref(owner.db, `${xpPath}/xp`))).val();
  if (xp < 760) throw new Error(`xp ${xp}`);
});
await expectDenied('the coop also needs the "first chest" objective', () =>
  set(ref(owner.db, `${builds}/b_70_60`), { o: 'coop', r: 0, by: owner.uid, at: Date.now() }),
);
await expectOk('with the objective done the coop can be built', async () => {
  await set(ref(owner.db, quest('chest')), { n: 1, done: true });
  await set(ref(owner.db, `${builds}/b_70_60`), { o: 'coop', r: 0, by: owner.uid, at: Date.now() });
});
await expectOk('a chicken moves into the coop at world level 5', () =>
  set(ref(partner.db, path('state/animals/achick1')), { k: 'chicken', h: 'b_70_60', at: Date.now(), c: Date.now() }),
);
await expectDenied('a cow needs world level 8 (and a barn)', () =>
  set(ref(partner.db, path('state/animals/acow01')), { k: 'cow', h: 'b_70_60', at: Date.now(), c: Date.now() }),
);
await expectDenied('a chicken cannot live in a chest', () =>
  set(ref(partner.db, path('state/animals/achick2')), { k: 'chicken', h: 'b_66_74', at: Date.now(), c: Date.now() }),
);
await expectDenied('an animal cannot change kind', () => update(ref(owner.db, path('state/animals/achick1')), { k: 'cow' }));
await expectDenied('animals cannot be deleted', () => set(ref(owner.db, path('state/animals/achick1')), null));
await expectOk('collecting an egg is claimed once', async () => {
  // a moment later than the chicken's arrival, even on a very fast machine
  const t = Date.now() + 1000;
  const collect = (db) => tx(db, path('state/animals/achick1'), (cur) => (cur && cur.c < t ? { ...cur, c: t } : undefined));
  const [a, b] = await Promise.all([collect(owner.db), collect(partner.db)]);
  if ([a, b].filter((r) => r.committed).length !== 1) throw new Error('egg collected twice');
});
await expectOk('clearing a weed on our land is claimed once and stays cleared', async () => {
  const clear = (db) => tx(db, path('state/cleared/w_66_73'), (cur) => (cur ? undefined : true));
  const [a, b] = await Promise.all([clear(owner.db), clear(partner.db)]);
  if ([a, b].filter((r) => r.committed).length !== 1) throw new Error('weed cleared twice');
});
await expectDenied('cleared land cannot be un-cleared', () => set(ref(owner.db, path('state/cleared/w_66_73')), null));
await expectDenied('cleared keys must be tiles', () => set(ref(owner.db, path('state/cleared/anything')), true));
await expectOk('forage spots (berry bushes) respawn like trees', () => set(ref(owner.db, path('state/nodes/f_30_40')), { until: Date.now() + 1800000 }));

console.log('\nStart from scratch (new worlds)');
const wildRef = push(ref(owner.db, 'worlds'));
const WW = wildRef.key;
const wpath = (p) => `worlds/${WW}/${p}`;
await expectOk('a new world is created and marked as a fresh (wild) start', async () => {
  await set(wildRef, {
    meta: { name: 'Wild', createdAt: serverTimestamp(), createdBy: owner.uid },
    invite: { token: TOKEN },
    slots: { owner: { uid: owner.uid, joinedAt: serverTimestamp() } },
  });
  await set(ref(owner.db, wpath('state/world')), { start: 'wild', house: 1, at: serverTimestamp() });
});
await expectDenied('the start type cannot be changed afterwards', () => set(ref(owner.db, wpath('state/world/start')), 'classic'));
await expectDenied('stranger cannot mark a world', () => set(ref(stranger.db, wpath('state/world/house')), 2));
await expectDenied('a fresh world does not get 500 coins', () => set(ref(owner.db, wpath('state/wallet')), { coins: 500 }));
await expectOk('a fresh world starts with exactly 100 coins', () => set(ref(owner.db, wpath('state/wallet')), { coins: 100, since: Date.now() }));
await expectDenied('the house cannot be extended before world level 10', () => set(ref(owner.db, wpath('state/world/house')), 2));
await expectDenied('Heart Island stays closed before world level 25', () =>
  set(ref(owner.db, wpath('state/island')), { unlocked: true, by: owner.uid, updatedAt: serverTimestamp() }),
);
await expectOk('at world level 10 the house extension is allowed', async () => {
  const keep = onValue(ref(owner.db, wpath('state')), () => {});
  for (let i = 0; i < 11; i++) await tx(owner.db, wpath('state/progress/world'), (cur) => ({ xp: (cur?.xp ?? 0) + 300 }));
  const r = await tx(owner.db, wpath('state/world'), (cur) => ({ ...cur, house: 2 }));
  keep();
  if (!r.committed || r.snapshot.val().house !== 2) throw new Error(JSON.stringify(r.snapshot.val()));
});
await expectDenied('an extended house cannot shrink back', () => set(ref(owner.db, wpath('state/world/house')), 1));

console.log('\nCouple: days together, bond, letters, wishes, album');
const today = new Date().toISOString().slice(0, 10);
await expectOk('each player marks the day they played (claims the daily gift)', async () => {
  const r = await tx(owner.db, path(`state/days/${today}/${owner.uid}`), (cur) => (cur ? undefined : true));
  if (!r.committed) throw new Error('not committed');
});
await expectOk('claiming again is a harmless no-op (the gift is not given twice)', async () => {
  const r = await tx(owner.db, path(`state/days/${today}/${owner.uid}`), (cur) => (cur ? undefined : true));
  if (r.committed) throw new Error('claimed twice');
});
await expectDenied('you cannot mark a day for your partner', () => set(ref(owner.db, path(`state/days/${today}/${partner.uid}`)), true));
await expectDenied('day keys must be dates', () => set(ref(owner.db, path(`state/days/yesterday/${owner.uid}`)), true));
await expectDenied('played days cannot be erased', () => set(ref(owner.db, path(`state/days/${today}/${owner.uid}`)), null));
await expectDenied('stranger cannot mark days', () => set(ref(stranger.db, path(`state/days/${today}/${stranger.uid}`)), true));

const bond = path('state/bond');
await expectOk('bond XP grows in small steps', async () => {
  const r = await tx(partner.db, bond, (cur) => ({ xp: (cur?.xp ?? 0) + 60 }));
  if (!r.committed) throw new Error('not committed');
});
await expectDenied('bond XP cannot jump by more than 60', () => set(ref(owner.db, bond), { xp: 200 }));
await expectDenied('bond XP never goes down', () => set(ref(owner.db, bond), { xp: 10 }));
await expectDenied('the bond cannot be deleted', () => set(ref(owner.db, bond), null));
await expectDenied('stranger cannot touch the bond', () => set(ref(stranger.db, bond), { xp: 61 }));

const letter = (id) => path(`state/letters/${id}`);
const L1 = 'lmail000001';
const L2 = 'lmail000002';
await expectOk('owner sends a letter with a gift; the partner receives it in realtime', async () => {
  const seen = waitFor(partner.db, letter(L1), (v) => v?.text === 'I love you');
  await set(ref(owner.db, letter(L1)), { from: owner.uid, to: partner.uid, text: 'I love you', at: Date.now(), item: 'tulip', n: 3 });
  await seen;
});
await expectOk('a plain letter without a gift', () =>
  set(ref(owner.db, letter(L2)), { from: owner.uid, to: partner.uid, text: 'See you tonight', at: Date.now() }),
);
await expectDenied('nobody can write a letter to themselves', () =>
  set(ref(owner.db, letter('lmail000003')), { from: owner.uid, to: owner.uid, text: 'hi', at: Date.now() }),
);
await expectDenied('letters only go to the other member', () =>
  set(ref(owner.db, letter('lmail000004')), { from: owner.uid, to: stranger.uid, text: 'hi', at: Date.now() }),
);
await expectDenied('you cannot sign a letter with the partner name', () =>
  set(ref(owner.db, letter('lmail000005')), { from: partner.uid, to: owner.uid, text: 'hi', at: Date.now() }),
);
await expectDenied('letters are at most 280 characters', () =>
  set(ref(owner.db, letter('lmail000006')), { from: owner.uid, to: partner.uid, text: 'x'.repeat(281), at: Date.now() }),
);
await expectDenied('stranger cannot write letters', () =>
  set(ref(stranger.db, letter('lmail000007')), { from: stranger.uid, to: owner.uid, text: 'hi', at: Date.now() }),
);
await expectDenied('a sent letter cannot be rewritten by the sender', () => set(ref(owner.db, `${letter(L1)}/text`), 'never mind'));
await expectDenied('the sender cannot take the gift back out', () => set(ref(owner.db, `${letter(L1)}/claimed`), true));
await expectDenied('the sender cannot delete a sent letter', () => set(ref(owner.db, letter(L1)), null));
await expectDenied('the recipient cannot change what the letter says', () => set(ref(partner.db, `${letter(L1)}/text`), 'edited'));
await expectDenied('the recipient cannot add a gift to an empty envelope', () => update(ref(partner.db, letter(L2)), { item: 'gold', n: 99 }));
await expectDenied('the recipient cannot throw away a gift letter before unwrapping it', () => set(ref(partner.db, letter(L1)), null));
await expectOk('the recipient marks a letter as read', () => set(ref(partner.db, `${letter(L2)}/read`), true));
await expectOk('the recipient unwraps the gift exactly once (transaction)', async () => {
  const claim = () => tx(partner.db, letter(L1), (cur) => (cur && !cur.claimed ? { ...cur, claimed: true, read: true } : undefined));
  const a = await claim();
  const b = await claim();
  if (!a.committed || b.committed) throw new Error(`commits ${a.committed}/${b.committed}`);
});
await expectDenied('an unwrapped gift cannot be wrapped again', () => set(ref(partner.db, `${letter(L1)}/claimed`), false));
await expectOk('the recipient can throw away an unwrapped letter', () => set(ref(partner.db, letter(L1)), null));

await expectOk('couple moves are valid emotes', () =>
  update(ref(owner.db, path(`players/${owner.uid}`)), { emote: { type: 'hug', at: serverTimestamp() } }),
);
await expectDenied('unknown emotes are rejected', () =>
  update(ref(owner.db, path(`players/${owner.uid}`)), { emote: { type: 'slap', at: serverTimestamp() } }),
);

const slot = Math.floor(Date.now() / 1000);
await expectOk('a wish on a shooting star is recorded once', async () => {
  const a = await tx(owner.db, path(`state/wishes/${owner.uid}/${slot}`), (cur) => (cur ? undefined : true));
  const b = await tx(owner.db, path(`state/wishes/${owner.uid}/${slot}`), (cur) => (cur ? undefined : true));
  if (!a.committed || b.committed) throw new Error(`commits ${a.committed}/${b.committed}`);
});
await expectDenied('you cannot wish for your partner', () => set(ref(owner.db, path(`state/wishes/${partner.uid}/${slot}`)), true));
await expectDenied('wish slots are star times', () => set(ref(owner.db, path(`state/wishes/${owner.uid}/abc`)), true));
await expectOk('old wishes can be tidied up by their owner', () => set(ref(owner.db, path(`state/wishes/${owner.uid}/${slot}`)), null));

await expectOk('the first finder is remembered in the album', async () => {
  const r = await tx(owner.db, path('state/album/carrot'), (cur) => (cur ? undefined : { by: owner.uid, at: Date.now() }));
  if (!r.committed) throw new Error('not committed');
});
await expectOk('finding it again changes nothing (no-op rewrite is allowed)', async () => {
  const r = await tx(partner.db, path('state/album/carrot'), (cur) => (cur ? undefined : { by: partner.uid, at: Date.now() }));
  if (r.committed || r.snapshot.val().by !== owner.uid) throw new Error(JSON.stringify(r.snapshot.val()));
});
await expectDenied('an album entry cannot be stolen', () => set(ref(partner.db, path('state/album/carrot/by')), partner.uid));
await expectDenied('you cannot credit a find to someone else', () =>
  set(ref(owner.db, path('state/album/salmon')), { by: partner.uid, at: Date.now() }),
);
await expectDenied('stranger cannot write the album', () => set(ref(stranger.db, path('state/album/koi')), { by: stranger.uid, at: Date.now() }));
await expectOk('an album milestone is claimed once', async () => {
  const a = await tx(owner.db, path('state/albumClaims/m5'), (cur) => (cur ? undefined : true));
  const b = await tx(partner.db, path('state/albumClaims/m5'), (cur) => (cur ? undefined : true));
  if (!a.committed || b.committed) throw new Error(`commits ${a.committed}/${b.committed}`);
});
await expectDenied('a claimed milestone cannot be reset', () => set(ref(owner.db, path('state/albumClaims/m5')), null));
await expectDenied('milestone keys are checked', () => set(ref(owner.db, path('state/albumClaims/5')), true));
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
