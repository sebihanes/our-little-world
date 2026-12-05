import { GameEvent, gameEvents } from '../events';
import type { GameNetwork } from '../network';
import {
  CAN_CAPACITY,
  CHESTS,
  CROP_BY_ID,
  ENERGY_REGEN_MS,
  ITEMS,
  itemName,
  MAX_ENERGY,
  MAX_TOOL_LEVEL,
  MAX_WALLET_STEP,
  NODES,
  RECIPES,
  seedId,
  STACK_MAX,
  START_COINS,
  STARTER_ITEMS,
  TOOL_LEVEL_NAMES,
  TOOL_NAMES,
  TOOL_UPGRADES,
  TOOLS,
  WATER_MS,
  type ChestId,
  type NodeKind,
  type ToolId,
} from './catalog';
import { growMs, growthAt, parsePlotKey, plotKey, stageOf, type PlotState } from './growth';

/**
 * The farm economy as seen by this device. Shared data lives under worlds/{id}/state:
 *
 *   wallet                 { coins, since }                 shared by the couple
 *   farm/plots/{tx_ty}     PlotState                        shared farm
 *   chests/{home|farm}     { item: count }                  shared chests
 *   nodes/{id}             { until }                        chopped trees, mined rocks
 *   inventories/{uid}      { started, items, tools, energy, water }   one per player
 *
 * Every change that could race with the partner (harvesting the same crop, spending the same
 * coins, taking the last item from a chest) is a Firebase transaction, so it either applies
 * once or not at all.
 */

export interface InventoryState {
  started?: boolean;
  items?: Record<string, number>;
  tools?: Partial<Record<ToolId, number>>;
  energy?: { v: number; at: number };
  water?: number;
}

export interface WalletState {
  coins: number;
  since?: number;
}

export interface NodeState {
  until: number;
}

export type ToastKind = 'good' | 'bad' | 'info' | 'coin';

export interface ToastEvent {
  text: string;
  kind: ToastKind;
  icon?: string;
}

export type HotbarSelection = { kind: 'tool'; tool: ToolId } | { kind: 'item'; item: string } | { kind: 'empty' };

export const HOTBAR_ITEM_SLOTS = 5;

type Listener = () => void;

function clone<T>(v: T): T {
  return v == null ? v : (JSON.parse(JSON.stringify(v)) as T);
}

function addTo(items: Record<string, number>, id: string, n: number): boolean {
  const next = (items[id] ?? 0) + n;
  if (next < 0) return false;
  if (next > STACK_MAX) return false;
  if (next === 0) delete items[id];
  else items[id] = next;
  return true;
}

function rand(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export class Economy {
  wallet: WalletState | null = null;
  inventory: InventoryState = {};
  plots: Record<string, PlotState> = {};
  chests: Partial<Record<ChestId, Record<string, number>>> = {};
  nodes: Record<string, NodeState> = {};
  loaded = false;

  /** Hotbar: 0–3 tools, 4–8 item slots. */
  slot = 0;
  itemSlots: Array<string | null> = Array(HOTBAR_ITEM_SLOTS).fill(null);

  private energyV = MAX_ENERGY;
  private energyAt = 0;
  private waterV = CAN_CAPACITY[1];
  private persistTimer = 0;
  private listeners = new Set<Listener>();
  private unsubs: Array<() => void> = [];
  private version = 0;
  private gotInventory = false;
  private gotWallet = false;
  private readonly invKey: string;
  private readonly hotbarKey: string;

  constructor(readonly net: GameNetwork) {
    this.invKey = `inventories/${net.localUid}`;
    this.hotbarKey = `olw-hotbar-${net.worldId}-${net.localUid}`;
    try {
      const saved = JSON.parse(localStorage.getItem(this.hotbarKey) ?? 'null') as Array<string | null> | null;
      if (Array.isArray(saved)) this.itemSlots = Array.from({ length: HOTBAR_ITEM_SLOTS }, (_, i) => saved[i] ?? null);
    } catch {
      // ignore broken local data
    }
    this.unsubs.push(
      net.subscribeWorldState('wallet', (v) => {
        this.wallet = (v as WalletState | null) ?? null;
        this.gotWallet = true;
        this.changed();
      }),
      net.subscribeWorldState('farm/plots', (v) => {
        this.plots = (v as Record<string, PlotState> | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('chests', (v) => {
        this.chests = (v as Economy['chests'] | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('nodes', (v) => {
        this.nodes = (v as Record<string, NodeState> | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState(this.invKey, (v) => {
        const inv = (v as InventoryState | null) ?? {};
        if (!this.gotInventory && inv.energy) {
          this.energyV = inv.energy.v;
          this.energyAt = inv.energy.at;
        }
        if (!this.gotInventory && typeof inv.water === 'number') this.waterV = inv.water;
        this.inventory = inv;
        this.gotInventory = true;
        this.fillHotbar();
        this.changed();
      }),
    );
  }

  // ---------------------------------------------------------------- lifecycle

  /** Grants the couple's wallet and this player's starter kit the first time. */
  async start(): Promise<void> {
    await this.waitFor(() => this.gotInventory && this.gotWallet);
    const now = this.net.serverNow();
    if (!this.wallet) {
      await this.net
        .transactWorldState<WalletState>('wallet', (cur) => (cur && typeof cur.coins === 'number' ? undefined : { coins: START_COINS, since: now }))
        .catch((e) => console.warn('[economy] wallet init failed', e));
    }
    if (!this.inventory.started) {
      const res = await this.net
        .transactWorldState<InventoryState>(this.invKey, (cur) => {
          if (cur?.started) return undefined;
          const items = { ...(cur?.items ?? {}) };
          for (const [id, n] of Object.entries(STARTER_ITEMS)) items[id] = Math.min(STACK_MAX, (items[id] ?? 0) + n);
          return {
            ...(cur ?? {}),
            started: true,
            items,
            tools: { hoe: 1, can: 1, axe: 1, pick: 1 },
            energy: { v: MAX_ENERGY, at: now },
            water: CAN_CAPACITY[1],
          };
        })
        .catch((e) => {
          console.warn('[economy] starter kit failed', e);
          return null;
        });
      if (res?.committed) {
        this.energyV = MAX_ENERGY;
        this.energyAt = now;
        this.waterV = CAN_CAPACITY[1];
        this.toast('Welcome to the farm! Basic tools and a few seeds are in your bag.', 'good');
      }
    }
    if (!this.energyAt) this.energyAt = now;
    this.loaded = true;
    this.cleanupNodes();
    this.changed();
  }

  dispose(): void {
    this.flushPersist();
    this.unsubs.forEach((u) => u());
    this.listeners.clear();
  }

  private waitFor(cond: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      if (cond()) return resolve();
      const check = () => {
        if (cond()) {
          this.listeners.delete(check);
          resolve();
        }
      };
      this.listeners.add(check);
    });
  }

  /** Expired node entries are deleted so the database stays tidy. */
  private cleanupNodes(): void {
    const now = this.net.serverNow();
    const updates: Record<string, null> = {};
    for (const [id, n] of Object.entries(this.nodes)) if (!n || n.until < now) updates[`nodes/${id}`] = null;
    if (Object.keys(updates).length) void this.net.updateWorldState(updates).catch(() => undefined);
  }

  // ---------------------------------------------------------------- observation

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getVersion(): number {
    return this.version;
  }

  private changed(): void {
    this.version++;
    for (const l of [...this.listeners]) l();
  }

  toast(text: string, kind: ToastKind = 'info', icon?: string): void {
    gameEvents.emit(GameEvent.Toast, { text, kind, icon } satisfies ToastEvent);
  }

  // ---------------------------------------------------------------- derived values

  get coins(): number {
    return this.wallet?.coins ?? 0;
  }

  count(item: string): number {
    return this.inventory.items?.[item] ?? 0;
  }

  toolLevel(tool: ToolId): number {
    return this.inventory.tools?.[tool] ?? 1;
  }

  energy(now = this.net.serverNow()): number {
    const regen = this.energyAt ? Math.floor(Math.max(0, now - this.energyAt) / ENERGY_REGEN_MS) : 0;
    return Math.min(MAX_ENERGY, this.energyV + regen);
  }

  get water(): number {
    return this.waterV;
  }

  get canCapacity(): number {
    return CAN_CAPACITY[this.toolLevel('can')];
  }

  isSprinkled(tx: number, ty: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && this.plots[plotKey(tx + dx, ty + dy)]?.s) return true;
      }
    }
    return false;
  }

  plotStage(key: string, now = this.net.serverNow()): number {
    const p = this.plots[key];
    if (!p?.c) return -1;
    const [tx, ty] = parsePlotKey(key);
    return stageOf(p, now, this.isSprinkled(tx, ty));
  }

  nodeDepleted(id: string, now = this.net.serverNow()): boolean {
    const n = this.nodes[id];
    return !!n && n.until > now;
  }

  // ---------------------------------------------------------------- hotbar

  selection(): HotbarSelection {
    if (this.slot < TOOLS.length) return { kind: 'tool', tool: TOOLS[this.slot] };
    const item = this.itemSlots[this.slot - TOOLS.length];
    return item && this.count(item) > 0 ? { kind: 'item', item } : { kind: 'empty' };
  }

  select(slot: number): void {
    this.slot = Math.max(0, Math.min(TOOLS.length + HOTBAR_ITEM_SLOTS - 1, slot));
    this.changed();
  }

  /** Puts a usable item into the hotbar (the selected item slot, or the first free one). */
  equip(item: string): void {
    if (!this.isUsable(item)) return;
    const existing = this.itemSlots.indexOf(item);
    if (existing >= 0) {
      this.slot = TOOLS.length + existing;
    } else {
      let i = this.slot >= TOOLS.length ? this.slot - TOOLS.length : this.itemSlots.findIndex((s) => !s || this.count(s) === 0);
      if (i < 0) i = 0;
      this.itemSlots[i] = item;
      this.slot = TOOLS.length + i;
      this.saveHotbar();
    }
    this.changed();
  }

  isUsable(item: string): boolean {
    const def = ITEMS[item];
    return !!def && (def.kind === 'seed' || def.kind === 'food' || def.kind === 'placeable');
  }

  /** New usable items flow into empty hotbar slots automatically. */
  private fillHotbar(): void {
    let changed = false;
    for (const id of Object.keys(this.inventory.items ?? {})) {
      if (!this.isUsable(id) || this.itemSlots.includes(id)) continue;
      const free = this.itemSlots.findIndex((s) => !s || this.count(s) === 0);
      if (free < 0) break;
      this.itemSlots[free] = id;
      changed = true;
    }
    if (changed) this.saveHotbar();
  }

  private saveHotbar(): void {
    try {
      localStorage.setItem(this.hotbarKey, JSON.stringify(this.itemSlots));
    } catch {
      // private mode
    }
  }

  // ---------------------------------------------------------------- energy & water

  /** Spends energy locally (persisted shortly after). False when too tired. */
  spendEnergy(n: number): boolean {
    const now = this.net.serverNow();
    const cur = this.energy(now);
    if (cur < n) {
      this.toast('Too tired... eat something or sleep in your bed.', 'bad');
      return false;
    }
    this.energyV = cur - n;
    this.energyAt = now;
    this.schedulePersist();
    this.changed();
    return true;
  }

  private restoreEnergy(n: number): void {
    const now = this.net.serverNow();
    this.energyV = Math.min(MAX_ENERGY, this.energy(now) + n);
    this.energyAt = now;
    this.schedulePersist();
    this.changed();
  }

  private schedulePersist(): void {
    window.clearTimeout(this.persistTimer);
    this.persistTimer = window.setTimeout(() => this.flushPersist(), 900);
  }

  private flushPersist(): void {
    window.clearTimeout(this.persistTimer);
    if (!this.loaded) return;
    void this.net
      .updateWorldState({
        [`${this.invKey}/energy`]: { v: Math.max(0, Math.round(this.energyV)), at: this.energyAt },
        [`${this.invKey}/water`]: Math.max(0, Math.round(this.waterV)),
      })
      .catch((e) => console.warn('[economy] could not save energy', e));
  }

  sleep(): void {
    this.restoreEnergy(MAX_ENERGY);
    this.toast('You feel rested. Energy fully restored!', 'good');
  }

  refill(): boolean {
    if (this.waterV >= this.canCapacity) return false;
    this.waterV = this.canCapacity;
    this.schedulePersist();
    this.changed();
    return true;
  }

  // ---------------------------------------------------------------- inventory transactions

  private async txInventory(mutate: (inv: InventoryState) => boolean): Promise<boolean> {
    try {
      const res = await this.net.transactWorldState<InventoryState>(this.invKey, (cur) => {
        const inv = clone(cur ?? {}) as InventoryState;
        inv.items = inv.items ?? {};
        if (!mutate(inv)) return undefined;
        // keep the locally tracked energy/water; they are saved separately
        if (this.energyAt) inv.energy = { v: Math.max(0, Math.round(this.energyV)), at: this.energyAt };
        inv.water = Math.max(0, Math.round(this.waterV));
        return inv;
      });
      return res.committed;
    } catch (e) {
      console.warn('[economy] inventory update failed', e);
      return false;
    }
  }

  /** Adds items to this player's bag. */
  async give(items: Record<string, number>): Promise<boolean> {
    const ok = await this.txInventory((inv) => Object.entries(items).every(([id, n]) => addTo(inv.items!, id, n)));
    if (!ok) this.toast('Your bag is full for that item.', 'bad');
    return ok;
  }

  async take(items: Record<string, number>): Promise<boolean> {
    return this.txInventory((inv) => Object.entries(items).every(([id, n]) => addTo(inv.items!, id, -n)));
  }

  private async txWallet(delta: number): Promise<boolean> {
    try {
      const res = await this.net.transactWorldState<WalletState>('wallet', (cur) => {
        if (!cur || typeof cur.coins !== 'number') return undefined;
        const coins = cur.coins + delta;
        if (coins < 0) return undefined;
        return { ...cur, coins };
      });
      return res.committed;
    } catch (e) {
      console.warn('[economy] wallet update failed', e);
      return false;
    }
  }

  // ---------------------------------------------------------------- farm actions

  /** Digs the given plot keys. Returns how many were tilled. */
  async till(keys: string[]): Promise<number> {
    const now = this.net.serverNow();
    const results = await Promise.all(
      keys.map((k) =>
        this.net
          .transactWorldState<PlotState>(`farm/plots/${k}`, (cur) => (cur ? undefined : { t: now }))
          .then((r) => r.committed)
          .catch(() => false),
      ),
    );
    return results.filter(Boolean).length;
  }

  /** Fills an empty tilled plot back in. */
  async untill(key: string): Promise<boolean> {
    const r = await this.net
      .transactWorldState<PlotState>(`farm/plots/${key}`, (cur) => (cur && !cur.c && !cur.s ? null : undefined))
      .catch(() => ({ committed: false }));
    return r.committed;
  }

  /** Waters plots, using one unit of water each. Returns how many were watered. */
  async waterPlots(keys: string[]): Promise<number> {
    const now = this.net.serverNow();
    const targets = keys.filter((k) => this.plots[k] && !this.plots[k].s && (this.plots[k].w ?? 0) < now + WATER_MS - 60_000);
    const usable = targets.slice(0, Math.floor(this.waterV));
    if (!usable.length) return 0;
    this.waterV -= usable.length;
    this.schedulePersist();
    this.changed();
    const results = await Promise.all(
      usable.map((k) =>
        this.net
          .transactWorldState<PlotState>(`farm/plots/${k}`, (cur) => {
            if (!cur || cur.s) return undefined;
            if (!cur.c) return { ...cur, w: now + WATER_MS };
            const [tx, ty] = parsePlotKey(k);
            return { ...cur, g: Math.round(growthAt(cur, now, this.isSprinkled(tx, ty))), u: now, w: now + WATER_MS };
          })
          .then((r) => r.committed)
          .catch(() => false),
      ),
    );
    return results.filter(Boolean).length;
  }

  async plant(key: string, cropId: string): Promise<boolean> {
    const seed = seedId(cropId);
    const plot = this.plots[key];
    if (!plot || plot.c || plot.s || this.count(seed) < 1) return false;
    if (!(await this.take({ [seed]: 1 }))) return false;
    const now = this.net.serverNow();
    const r = await this.net
      .transactWorldState<PlotState>(`farm/plots/${key}`, (cur) => {
        if (!cur || cur.c || cur.s) return undefined;
        return { ...cur, c: cropId, p: now, g: 0, u: now, h: 0 };
      })
      .catch(() => ({ committed: false }));
    if (!r.committed) {
      // the partner planted here a moment earlier: give the seed back
      await this.give({ [seed]: 1 });
      return false;
    }
    return true;
  }

  /**
   * Harvests a ready crop. Only one player can win the transaction, so a crop can never be
   * collected twice. Returns the produce gained (0 when nothing happened).
   */
  async harvest(key: string): Promise<{ crop: string; amount: number } | null> {
    const now = this.net.serverNow();
    const [tx, ty] = parsePlotKey(key);
    const sprinkled = this.isSprinkled(tx, ty);
    let cropId = '';
    const r = await this.net
      .transactWorldState<PlotState>(`farm/plots/${key}`, (cur) => {
        if (!cur?.c) return undefined;
        const crop = CROP_BY_ID[cur.c];
        if (!crop || stageOf(cur, now, sprinkled) < 4) return undefined;
        cropId = cur.c;
        if (crop.regrowMin) {
          return { ...cur, g: Math.max(0, growMs(crop) - crop.regrowMin * 60_000), u: now, h: (cur.h ?? 0) + 1 };
        }
        const next: PlotState = { t: cur.t };
        if (cur.w && cur.w > now) next.w = cur.w;
        return next;
      })
      .catch(() => ({ committed: false }));
    if (!r.committed || !cropId) return null;
    const crop = CROP_BY_ID[cropId];
    const amount = rand(crop.yield[0], crop.yield[1]);
    await this.give({ [cropId]: amount });
    return { crop: cropId, amount };
  }

  async fertilize(key: string): Promise<boolean> {
    const p = this.plots[key];
    if (!p || p.f || p.s || this.count('fertilizer') < 1) return false;
    if (!(await this.take({ fertilizer: 1 }))) return false;
    const now = this.net.serverNow();
    const [tx, ty] = parsePlotKey(key);
    const r = await this.net
      .transactWorldState<PlotState>(`farm/plots/${key}`, (cur) => {
        if (!cur || cur.f || cur.s) return undefined;
        return cur.c ? { ...cur, g: Math.round(growthAt(cur, now, this.isSprinkled(tx, ty))), u: now, f: true } : { ...cur, f: true };
      })
      .catch(() => ({ committed: false }));
    if (!r.committed) await this.give({ fertilizer: 1 });
    return r.committed;
  }

  async placeSprinkler(key: string): Promise<boolean> {
    const p = this.plots[key];
    if (!p || p.c || p.s || this.count('sprinkler') < 1) return false;
    if (!(await this.take({ sprinkler: 1 }))) return false;
    const r = await this.net
      .transactWorldState<PlotState>(`farm/plots/${key}`, (cur) => (cur && !cur.c && !cur.s ? { t: cur.t, s: true } : undefined))
      .catch(() => ({ committed: false }));
    if (!r.committed) await this.give({ sprinkler: 1 });
    return r.committed;
  }

  async removeSprinkler(key: string): Promise<boolean> {
    const r = await this.net
      .transactWorldState<PlotState>(`farm/plots/${key}`, (cur) => (cur?.s ? { t: cur.t } : undefined))
      .catch(() => ({ committed: false }));
    if (r.committed) await this.give({ sprinkler: 1 });
    return r.committed;
  }

  // ---------------------------------------------------------------- gathering

  /** Called on the final hit: claims the node so only one player gets its drops. */
  async gather(nodeId: string, kind: NodeKind): Promise<Record<string, number> | null> {
    const def = NODES[kind];
    const now = this.net.serverNow();
    const r = await this.net
      .transactWorldState<NodeState>(`nodes/${nodeId}`, (cur) => (cur && cur.until > now ? undefined : { until: now + def.respawnMin * 60_000 }))
      .catch(() => ({ committed: false }));
    if (!r.committed) return null;
    const level = this.toolLevel(def.tool);
    const drops: Record<string, number> = {};
    for (const d of def.drops) {
      if (d.chance !== undefined && Math.random() > d.chance + (level - 1) * 0.04) continue;
      const n = rand(d.min, d.max) + (d.item === 'wood' || d.item === 'stone' ? level - 1 : 0);
      drops[d.item] = (drops[d.item] ?? 0) + n;
    }
    await this.give(drops);
    return drops;
  }

  // ---------------------------------------------------------------- eating

  async eat(item: string): Promise<boolean> {
    const def = ITEMS[item];
    if (!def?.energy) return false;
    if (this.energy() >= MAX_ENERGY) {
      this.toast("You're not hungry right now.", 'info');
      return false;
    }
    if (!(await this.take({ [item]: 1 }))) return false;
    this.restoreEnergy(def.energy);
    this.toast(`Yum! +${def.energy} energy`, 'good', item);
    return true;
  }

  // ---------------------------------------------------------------- shop

  async buy(seed: string, qty: number): Promise<boolean> {
    const crop = CROP_BY_ID[seed.replace(/^seed_/, '')];
    if (!crop || qty < 1) return false;
    if (this.count(seed) + qty > STACK_MAX) {
      this.toast('You can’t carry that many.', 'bad');
      return false;
    }
    const cost = crop.seedPrice * qty;
    if (!(await this.txWallet(-cost))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    if (!(await this.give({ [seed]: qty }))) {
      await this.txWallet(cost);
      return false;
    }
    this.toast(`Bought ${qty} ${itemName(seed)} for ${cost}`, 'coin', seed);
    return true;
  }

  async sell(item: string, qty: number): Promise<boolean> {
    const def = ITEMS[item];
    if (!def?.sell || qty < 1 || this.count(item) < qty) return false;
    if (!(await this.take({ [item]: qty }))) return false;
    let total = def.sell * qty;
    const earned = total;
    while (total > 0) {
      const step = Math.min(total, MAX_WALLET_STEP);
      if (!(await this.txWallet(step))) {
        // could not pay out: give back what wasn't paid for
        const unpaid = Math.ceil(total / def.sell);
        await this.give({ [item]: unpaid });
        this.toast('The sale could not be completed. Check your connection.', 'bad');
        return false;
      }
      total -= step;
    }
    this.toast(`Sold ${qty} ${def.name} for ${earned}`, 'coin', item);
    return true;
  }

  async upgrade(tool: ToolId): Promise<boolean> {
    const level = this.toolLevel(tool);
    if (level >= MAX_TOOL_LEVEL) return false;
    const cost = TOOL_UPGRADES[level + 1];
    if (Object.entries(cost.items).some(([id, n]) => this.count(id) < n)) {
      this.toast('You need more materials for that upgrade.', 'bad');
      return false;
    }
    if (!(await this.txWallet(-cost.coins))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    const ok = await this.txInventory((inv) => {
      if ((inv.tools?.[tool] ?? 1) !== level) return false;
      if (!Object.entries(cost.items).every(([id, n]) => addTo(inv.items!, id, -n))) return false;
      inv.tools = { ...(inv.tools ?? {}), [tool]: level + 1 };
      return true;
    });
    if (!ok) {
      await this.txWallet(cost.coins);
      return false;
    }
    if (tool === 'can') {
      this.waterV = CAN_CAPACITY[level + 1];
      this.schedulePersist();
    }
    this.toast(`${TOOL_LEVEL_NAMES[level + 1]} ${TOOL_NAMES[tool]}! It works better than ever.`, 'good');
    return true;
  }

  // ---------------------------------------------------------------- crafting

  canCraft(recipeId: string): boolean {
    const r = RECIPES.find((x) => x.id === recipeId);
    return !!r && Object.entries(r.needs).every(([id, n]) => this.count(id) >= n);
  }

  async craft(recipeId: string): Promise<boolean> {
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r) return false;
    const ok = await this.txInventory(
      (inv) => Object.entries(r.needs).every(([id, n]) => addTo(inv.items!, id, -n)) && addTo(inv.items!, r.makes, r.count),
    );
    if (ok) this.toast(`Crafted ${r.count > 1 ? `${r.count} ` : ''}${itemName(r.makes)}!`, 'good', r.makes);
    else this.toast('Missing ingredients.', 'bad');
    return ok;
  }

  // ---------------------------------------------------------------- chests

  chestCount(chest: ChestId, item: string): number {
    return this.chests[chest]?.[item] ?? 0;
  }

  async deposit(chest: ChestId, item: string, qty: number): Promise<boolean> {
    if (qty < 1 || this.count(item) < qty) return false;
    if (!(await this.take({ [item]: qty }))) return false;
    const r = await this.net
      .transactWorldState<Record<string, number>>(`chests/${chest}`, (cur) => {
        const c = { ...(cur ?? {}) };
        return addTo(c, item, qty) ? c : undefined;
      })
      .catch(() => ({ committed: false }));
    if (!r.committed) {
      await this.give({ [item]: qty });
      this.toast(`${CHESTS[chest]} is full for that item.`, 'bad');
      return false;
    }
    return true;
  }

  async withdraw(chest: ChestId, item: string, qty: number): Promise<boolean> {
    if (qty < 1) return false;
    if (this.count(item) + qty > STACK_MAX) {
      this.toast('You can’t carry that many.', 'bad');
      return false;
    }
    const r = await this.net
      .transactWorldState<Record<string, number>>(`chests/${chest}`, (cur) => {
        const c = { ...(cur ?? {}) };
        return addTo(c, item, -qty) ? c : undefined;
      })
      .catch(() => ({ committed: false }));
    if (!r.committed) {
      this.toast('Someone else just took that.', 'info');
      return false;
    }
    if (!(await this.give({ [item]: qty }))) {
      await this.net.transactWorldState<Record<string, number>>(`chests/${chest}`, (cur) => {
        const c = { ...(cur ?? {}) };
        return addTo(c, item, qty) ? c : undefined;
      });
      return false;
    }
    return true;
  }
}
