import { GameEvent, gameEvents } from '../events';
import type { GameNetwork } from '../network';
import type { WorldVariant } from '../world/worldMap';
import {
  CAN_CAPACITY,
  chestName,
  CLASSIC_START,
  CROP_LEVELS,
  ROD,
  WILD_START,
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
  TOOL_LEVEL_NAMES,
  TOOL_NAMES,
  TOOL_UPGRADES,
  WATER_MS,
  type ChestId,
  type NodeKind,
  type ToolId,
} from './catalog';
import { ANIMALS, ANIMALS_PER_BUILDING, BUILDABLE_BY_ID, FISH, SAPLING_PRICES, type AnimalKind, type Skill } from './content';
import { growMs, growthAt, parsePlotKey, plotKey, stageOf, type PlotState } from './growth';
import { HOUSE_EXTENSION, levelForXp, MAX_XP_STEP, QUEST_BY_ID, skillLevelForXp, type QuestState } from './progression';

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

/** Something the couple built: worlds/{id}/state/build/b_{tx}_{ty} (tx, ty = top-left tile). */
export interface BuildState {
  /** Buildable item id. */
  o: string;
  /** Rotation 0–3 (fences turn, others mirror on odd values). */
  r?: number;
  by: string;
  at: number;
}

export interface AnimalState {
  k: AnimalKind;
  /** Build id of its coop/barn. */
  h: string;
  at: number;
  /** Product last collected at. */
  c: number;
  /** Last petted at. */
  p?: number;
}

export interface ProgressState {
  world?: { xp: number };
  players?: Record<string, { skills?: Partial<Record<Skill, number>>; seen?: Record<string, boolean> }>;
}

export interface WorldInfo {
  start?: WorldVariant;
  /** 1 = starter cabin, 2 = extended cottage. */
  house?: number;
}

export function buildKey(tx: number, ty: number): string {
  return `b_${tx}_${ty}`;
}
export function parseBuildKey(id: string): [number, number] {
  const [, a, c] = id.split('_');
  return [Number(a), Number(c)];
}

/** Tiles covered by a build (top-left anchor). */
export function buildFootprint(id: string, b: BuildState): { x: number; y: number; w: number; h: number } {
  const [x, y] = parseBuildKey(id);
  const def = BUILDABLE_BY_ID[b.o];
  return { x, y, w: def?.w ?? 1, h: def?.h ?? 1 };
}

export type ToastKind = 'good' | 'bad' | 'info' | 'coin';

export interface ToastEvent {
  text: string;
  kind: ToastKind;
  icon?: string;
}

export type HotbarSelection = { kind: 'tool'; tool: ToolId } | { kind: 'item'; item: string } | { kind: 'empty' };

export const HOTBAR_ITEM_SLOTS = 5;
/** Tool slots of the hotbar (keys 1–5); the rod slot stays empty until one is bought. */
export const HOTBAR_TOOLS: ToolId[] = ['hoe', 'can', 'axe', 'pick', 'rod'];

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
  cleared: Record<string, boolean> = {};
  builds: Record<string, BuildState> = {};
  animals: Record<string, AnimalState> = {};
  quests: Record<string, QuestState> = {};
  progress: ProgressState = {};
  world: WorldInfo = {};
  loaded = false;
  private pendingXp: Partial<Record<Skill, number>> = {};
  private pendingWorldXp = 0;
  private xpTimer = 0;
  private lastLevel = 0;
  private lastSkillLevels: Partial<Record<Skill, number>> = {};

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

  constructor(
    readonly net: GameNetwork,
    readonly variant: WorldVariant = 'classic',
  ) {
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
      net.subscribeWorldState('cleared', (v) => {
        this.cleared = (v as Record<string, boolean> | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('build', (v) => {
        this.builds = (v as Record<string, BuildState> | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('animals', (v) => {
        this.animals = (v as Record<string, AnimalState> | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('quests', (v) => {
        this.quests = (v as Record<string, QuestState> | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('world', (v) => {
        this.world = (v as WorldInfo | null) ?? {};
        this.changed();
      }),
      net.subscribeWorldState('progress', (v) => {
        this.progress = (v as ProgressState | null) ?? {};
        this.checkLevelUps();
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
        .transactWorldState<WalletState>('wallet', (cur) => (cur && typeof cur.coins === 'number' ? undefined : { coins: this.startKit.coins, since: now }))
        .catch((e) => console.warn('[economy] wallet init failed', e));
    }
    if (!this.inventory.started) {
      const res = await this.net
        .transactWorldState<InventoryState>(this.invKey, (cur) => {
          if (cur?.started) return undefined;
          const items = { ...(cur?.items ?? {}) };
          for (const [id, n] of Object.entries(this.startKit.items)) items[id] = Math.min(STACK_MAX, (items[id] ?? 0) + n);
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
        this.toast(
          this.variant === 'wild'
            ? 'Welcome home! A little cabin, basic tools and 10 seeds. Everything else, you build together.'
            : 'Welcome to the farm! Basic tools and a few seeds are in your bag.',
          'good',
        );
      }
    }
    if (!this.energyAt) this.energyAt = now;
    this.lastLevel = this.worldLevel;
    this.loaded = true;
    this.cleanupNodes();
    this.changed();
  }

  private get startKit() {
    return this.variant === 'wild' ? WILD_START : CLASSIC_START;
  }

  dispose(): void {
    this.flushPersist();
    void this.flushXp();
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
    if (this.nearGreenhouse(tx, ty)) return true;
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
    if (this.slot < HOTBAR_TOOLS.length) {
      const tool = HOTBAR_TOOLS[this.slot];
      return tool === 'rod' && !this.hasRod ? { kind: 'empty' } : { kind: 'tool', tool };
    }
    const item = this.itemSlots[this.slot - HOTBAR_TOOLS.length];
    return item && this.count(item) > 0 ? { kind: 'item', item } : { kind: 'empty' };
  }

  select(slot: number): void {
    this.slot = Math.max(0, Math.min(HOTBAR_TOOLS.length + HOTBAR_ITEM_SLOTS - 1, slot));
    this.changed();
  }

  /** Puts a usable item into the hotbar (the selected item slot, or the first free one). */
  equip(item: string): void {
    if (!this.isUsable(item)) return;
    const existing = this.itemSlots.indexOf(item);
    if (existing >= 0) {
      this.slot = HOTBAR_TOOLS.length + existing;
    } else {
      let i = this.slot >= HOTBAR_TOOLS.length ? this.slot - HOTBAR_TOOLS.length : this.itemSlots.findIndex((s) => !s || this.count(s) === 0);
      if (i < 0) i = 0;
      this.itemSlots[i] = item;
      this.slot = HOTBAR_TOOLS.length + i;
      this.saveHotbar();
    }
    this.changed();
  }

  isUsable(item: string): boolean {
    const def = ITEMS[item];
    if (!def) return false;
    if (def.kind === 'placeable') return item === 'fertilizer' || item === 'sprinkler';
    return def.kind === 'seed' || !!def.energy;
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

  /** Pays a reward into the shared wallet, in steps the database rules accept. */
  async addCoins(n: number): Promise<boolean> {
    for (let left = Math.floor(n); left > 0; left -= MAX_WALLET_STEP) {
      if (!(await this.txWallet(Math.min(left, MAX_WALLET_STEP)))) return false;
    }
    return true;
  }

  /** Shared XP for the world (and a skill), e.g. for couple activities. */
  rewardXp(skill: Skill, amount: number): void {
    this.gainXp(skill, amount);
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
    const crop = CROP_BY_ID[cropId];
    if ((crop.level ?? 1) > this.worldLevel) {
      this.toast(`${crop.name} needs world level ${crop.level}.`, 'bad');
      return false;
    }
    const [ptx, pty] = parsePlotKey(key);
    if (crop.greenhouse && !this.nearGreenhouse(ptx, pty)) {
      this.toast(`${crop.name} only grows on the soil around a greenhouse.`, 'bad');
      return false;
    }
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
    this.gainXp('farming', 1);
    void this.progressQuest('plant');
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
    let amount = rand(crop.yield[0], crop.yield[1]);
    // a green thumb: higher farming levels sometimes give one more
    if (Math.random() < Math.min(0.3, this.skillLevel('farming') * 0.01)) amount++;
    await this.give({ [cropId]: amount });
    this.gainXp('farming', Math.ceil(crop.growMin * 0.8) + 1);
    void this.progressQuest('harvest');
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
    const level = def.tool === 'any' ? 1 : this.toolLevel(def.tool);
    const drops: Record<string, number> = {};
    for (const d of def.drops) {
      if (d.chance !== undefined && Math.random() > d.chance + (level - 1) * 0.04) continue;
      const n = rand(d.min, d.max) + (d.item === 'wood' || d.item === 'stone' ? level - 1 : 0);
      drops[d.item] = (drops[d.item] ?? 0) + n;
    }
    await this.give(drops);
    this.afterGather(kind, drops);
    return drops;
  }

  private afterGather(kind: NodeKind, drops: Record<string, number>): void {
    const def = NODES[kind];
    this.gainXp(def.skill, def.xp);
    if (drops.wood) void this.progressQuest('wood', drops.wood);
    if (drops.copper) void this.progressQuest('mine', drops.copper);
  }

  /**
   * Clears a weed, rock or tree on the couple's own land for good (it does not grow back).
   * The claim is a transaction, so only one player gets the drops.
   */
  async clear(clearKey: string, kind: NodeKind): Promise<Record<string, number> | null> {
    const def = NODES[kind];
    const r = await this.net.transactWorldState<boolean>(`cleared/${clearKey}`, (cur) => (cur ? undefined : true)).catch(() => ({ committed: false }));
    if (!r.committed) return null;
    const level = def.tool === 'any' ? 1 : this.toolLevel(def.tool);
    const drops: Record<string, number> = {};
    for (const d of def.drops) {
      if (d.chance !== undefined && Math.random() > d.chance) continue;
      const n = rand(d.min, d.max) + (d.item === 'wood' || d.item === 'stone' ? level - 1 : 0);
      drops[d.item] = (drops[d.item] ?? 0) + n;
    }
    // weeds hide a random starter seed now and then
    if (drops.seed_turnip) {
      const seeds = ['seed_turnip', 'seed_carrot', 'seed_potato'];
      const pick = seeds[Math.floor(Math.random() * seeds.length)];
      delete drops.seed_turnip;
      drops[pick] = 1;
    }
    await this.give(drops);
    this.afterGather(kind, drops);
    void this.progressQuest('clear');
    return drops;
  }

  // ---------------------------------------------------------------- fishing

  /** Called when the fishing minigame succeeds. */
  async catchFish(fishId: string): Promise<boolean> {
    const f = FISH.find((x) => x.id === fishId);
    if (!f) return false;
    if (!(await this.give({ [fishId]: 1 }))) return false;
    this.gainXp('fishing', f.xp);
    void this.progressQuest('fish');
    return true;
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
    if ((crop.level ?? 1) > this.worldLevel) {
      this.toast(`Unlocks at world level ${crop.level}.`, 'bad');
      return false;
    }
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
    if (def.kind === 'produce' || def.kind === 'food' || def.kind === 'fish' || def.kind === 'animal') void this.progressQuest('sell');
    this.gainXp('farming', Math.min(MAX_XP_STEP, Math.floor(earned / 60)));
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

  /** Why a recipe can't be made yet (null = unlocked). */
  recipeLock(recipeId: string): string | null {
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r) return 'Unknown recipe';
    if (r.level > this.worldLevel) return `World level ${r.level}`;
    if (r.quest && !this.quests[r.quest]?.done) return `Objective: ${QUEST_BY_ID[r.quest]?.title ?? r.quest}`;
    return null;
  }

  canCraft(recipeId: string): boolean {
    const r = RECIPES.find((x) => x.id === recipeId);
    return (
      !!r &&
      !this.recipeLock(recipeId) &&
      Object.entries(r.needs).every(([id, n]) => this.count(id) >= n) &&
      this.coins >= (r.coins ?? 0)
    );
  }

  async craft(recipeId: string): Promise<boolean> {
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r) return false;
    const lock = this.recipeLock(recipeId);
    if (lock) {
      this.toast(`Locked: ${lock}`, 'bad');
      return false;
    }
    if (r.coins && !(await this.txWallet(-r.coins))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    const ok = await this.txInventory(
      (inv) => Object.entries(r.needs).every(([id, n]) => addTo(inv.items!, id, -n)) && addTo(inv.items!, r.makes, r.count),
    );
    if (!ok) {
      if (r.coins) await this.txWallet(r.coins);
      this.toast('Missing ingredients.', 'bad');
      return false;
    }
    this.toast(`${r.skill === 'cooking' ? 'Cooked' : 'Crafted'} ${r.count > 1 ? `${r.count} ` : ''}${itemName(r.makes)}!`, 'good', r.makes);
    this.gainXp(r.skill, r.xp);
    if (r.skill === 'cooking') void this.progressQuest('cook');
    return true;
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
      this.toast(`${chestName(chest)} is full for that item.`, 'bad');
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

  // ---------------------------------------------------------------- progress

  get worldXp(): number {
    return this.progress.world?.xp ?? 0;
  }

  get worldLevel(): number {
    return levelForXp(this.worldXp);
  }

  skillXp(skill: Skill, uid = this.net.localUid): number {
    return this.progress.players?.[uid]?.skills?.[skill] ?? 0;
  }

  skillLevel(skill: Skill, uid = this.net.localUid): number {
    return skillLevelForXp(this.skillXp(skill, uid));
  }

  /** XP is batched and saved every couple of seconds (world XP is shared by both players). */
  gainXp(skill: Skill, amount: number): void {
    if (amount <= 0) return;
    this.pendingXp[skill] = (this.pendingXp[skill] ?? 0) + amount;
    this.pendingWorldXp += amount;
    window.clearTimeout(this.xpTimer);
    this.xpTimer = window.setTimeout(() => void this.flushXp(), 1500);
  }

  private async flushXp(): Promise<void> {
    window.clearTimeout(this.xpTimer);
    const world = this.pendingWorldXp;
    const skills = this.pendingXp;
    this.pendingWorldXp = 0;
    this.pendingXp = {};
    try {
      for (let left = world; left > 0; left -= MAX_XP_STEP) {
        const step = Math.min(left, MAX_XP_STEP);
        await this.net.transactWorldState<{ xp: number }>('progress/world', (cur) => ({ xp: (cur?.xp ?? 0) + step }));
      }
      for (const [skill, amount] of Object.entries(skills)) {
        for (let left = amount ?? 0; left > 0; left -= MAX_XP_STEP) {
          const step = Math.min(left, MAX_XP_STEP);
          await this.net.transactWorldState<number>(`progress/players/${this.net.localUid}/skills/${skill}`, (cur) => (cur ?? 0) + step);
        }
      }
    } catch (e) {
      console.warn('[economy] could not save progress', e);
    }
  }

  private checkLevelUps(): void {
    if (!this.loaded) return;
    const level = this.worldLevel;
    if (level > this.lastLevel) {
      for (let l = this.lastLevel + 1; l <= level; l++) gameEvents.emit(GameEvent.LevelUp, { level: l });
      this.lastLevel = level;
    }
    for (const sk of Object.keys(this.progress.players?.[this.net.localUid]?.skills ?? {}) as Skill[]) {
      const lv = this.skillLevel(sk);
      const before = this.lastSkillLevels[sk];
      if (before !== undefined && lv > before) this.toast(`${sk[0].toUpperCase()}${sk.slice(1)} level ${lv}!`, 'good');
      this.lastSkillLevels[sk] = lv;
    }
  }

  /** First visit of a place gives exploring XP (once per player). */
  async visitRegion(region: string): Promise<void> {
    if (!this.loaded || this.progress.players?.[this.net.localUid]?.seen?.[region]) return;
    const r = await this.net
      .transactWorldState<boolean>(`progress/players/${this.net.localUid}/seen/${region}`, (cur) => (cur ? undefined : true))
      .catch(() => ({ committed: false }));
    if (!r.committed) return;
    this.gainXp('exploring', 40);
    void this.progressQuest('explore');
  }

  // ---------------------------------------------------------------- objectives

  async progressQuest(id: string, inc = 1): Promise<void> {
    const q = QUEST_BY_ID[id];
    if (!q || this.quests[id]?.done || !this.loaded) return;
    let finished = false;
    const r = await this.net
      .transactWorldState<QuestState>(`quests/${id}`, (cur) => {
        finished = false;
        if (cur?.done) return undefined;
        const n = Math.min(q.target, (cur?.n ?? 0) + inc);
        finished = n >= q.target;
        return { ...(cur ?? {}), n, done: finished };
      })
      .catch(() => ({ committed: false }));
    if (r.committed && finished) {
      gameEvents.emit(GameEvent.QuestDone, { id });
      this.toast(`Objective complete: ${q.title}! Claim the reward in the journal (J).`, 'good');
    }
  }

  /** Rewards are claimed once per couple: the first claim wins the transaction. */
  async claimQuest(id: string): Promise<boolean> {
    const q = QUEST_BY_ID[id];
    if (!q) return false;
    const r = await this.net
      .transactWorldState<QuestState>(`quests/${id}`, (cur) => (cur?.done && !cur.claimed ? { ...cur, claimed: true } : undefined))
      .catch(() => ({ committed: false }));
    if (!r.committed) return false;
    await this.txWallet(q.coins);
    this.pendingWorldXp += q.xp;
    this.pendingXp.exploring = this.pendingXp.exploring ?? 0;
    void this.flushXp();
    this.toast(`Reward: ${q.coins} coins and ${q.xp} XP`, 'coin');
    return true;
  }

  // ---------------------------------------------------------------- building

  buildAt(tx: number, ty: number): string | null {
    for (const [id, b] of Object.entries(this.builds)) {
      const f = buildFootprint(id, b);
      if (tx >= f.x && tx < f.x + f.w && ty >= f.y && ty < f.y + f.h) return id;
    }
    return null;
  }

  private overlaps(all: Record<string, BuildState>, x: number, y: number, w: number, h: number): boolean {
    for (const [id, b] of Object.entries(all)) {
      const f = buildFootprint(id, b);
      if (x < f.x + f.w && x + w > f.x && y < f.y + f.h && y + h > f.y) return true;
    }
    return false;
  }

  /** Soil within 3 tiles of a greenhouse is always watered and grows rare crops. */
  nearGreenhouse(tx: number, ty: number): boolean {
    for (const [id, b] of Object.entries(this.builds)) {
      if (b.o !== 'greenhouse') continue;
      const f = buildFootprint(id, b);
      if (tx >= f.x - 3 && tx < f.x + f.w + 3 && ty >= f.y - 2 && ty < f.y + f.h + 3) return true;
    }
    return false;
  }

  buildLock(item: string): string | null {
    const def = BUILDABLE_BY_ID[item];
    if (!def) return 'Not buildable';
    if (def.level > this.worldLevel) return `World level ${def.level}`;
    return null;
  }

  /** Places a buildable from the bag at tile (tx, ty) (top-left of its footprint). */
  async placeBuild(item: string, tx: number, ty: number, rot: number, indoors: boolean): Promise<boolean> {
    const def = BUILDABLE_BY_ID[item];
    if (!def || this.count(item) < 1) return false;
    const lock = this.buildLock(item);
    if (lock) {
      this.toast(`Locked: ${lock}`, 'bad');
      return false;
    }
    if (!(await this.take({ [item]: 1 }))) return false;
    const id = buildKey(tx, ty);
    const now = this.net.serverNow();
    const r = await this.net
      .transactWorldState<Record<string, BuildState>>('build', (cur) => {
        const all = { ...(cur ?? {}) };
        if (all[id] || this.overlaps(all, tx, ty, def.w, def.h)) return undefined;
        all[id] = { o: item, r: rot % 4, by: this.net.localUid, at: now };
        return all;
      })
      .catch((e) => {
        console.warn('[economy] build failed', e);
        return { committed: false };
      });
    if (!r.committed) {
      await this.give({ [item]: 1 });
      this.toast('Something is already there.', 'bad');
      return false;
    }
    this.gainXp('crafting', Math.max(2, Math.round(def.level / 2)));
    if (item === 'chest') void this.progressQuest('chest');
    if (indoors && def.cat === 'furniture') void this.progressQuest('decorate');
    return true;
  }

  /** Picks a build back up into the bag (chests must be empty, homes without animals). */
  async pickupBuild(id: string): Promise<boolean> {
    const b = this.builds[id];
    if (!b) return false;
    if (b.o === 'chest' && Object.values(this.chests[id] ?? {}).some((n) => n > 0)) {
      this.toast('Empty the chest first.', 'bad');
      return false;
    }
    if (Object.values(this.animals).some((a) => a.h === id)) {
      this.toast('Animals live here!', 'bad');
      return false;
    }
    if (this.count(b.o) >= STACK_MAX) return false;
    let item = '';
    const r = await this.net
      .transactWorldState<Record<string, BuildState>>('build', (cur) => {
        if (!cur?.[id]) return undefined;
        item = cur[id].o;
        const all = { ...cur };
        delete all[id];
        return all;
      })
      .catch(() => ({ committed: false }));
    if (!r.committed || !item) return false;
    await this.give({ [item]: 1 });
    return true;
  }

  // ---------------------------------------------------------------- animals

  animalsIn(buildId: string): string[] {
    return Object.keys(this.animals).filter((id) => this.animals[id].h === buildId);
  }

  /** A home with room for one more of this kind, or null. */
  freeHomeFor(kind: AnimalKind): string | null {
    const def = ANIMALS[kind];
    for (const [id, b] of Object.entries(this.builds)) {
      if (b.o === def.home && this.animalsIn(id).length < ANIMALS_PER_BUILDING) return id;
    }
    return null;
  }

  animalLock(kind: AnimalKind): string | null {
    const def = ANIMALS[kind];
    if (def.level > this.worldLevel) return `World level ${def.level}`;
    if (!this.freeHomeFor(kind)) return def.home === 'coop' ? 'Needs a Chicken Coop with room' : 'Needs a Barn with room';
    return null;
  }

  async buyAnimal(kind: AnimalKind): Promise<boolean> {
    const def = ANIMALS[kind];
    const lock = this.animalLock(kind);
    if (lock) {
      this.toast(lock, 'bad');
      return false;
    }
    const home = this.freeHomeFor(kind)!;
    if (!(await this.txWallet(-def.price))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    const now = this.net.serverNow();
    const id = `a${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    const r = await this.net
      .transactWorldState<AnimalState>(`animals/${id}`, (cur) => (cur ? undefined : { k: kind, h: home, at: now, c: now }))
      .catch((e) => {
        console.warn('[economy] animal failed', e);
        return { committed: false };
      });
    if (!r.committed) {
      await this.txWallet(def.price);
      return false;
    }
    this.toast(`Welcome home, little ${def.name.toLowerCase()}!`, 'good');
    this.gainXp('farming', 20);
    void this.progressQuest('animal');
    return true;
  }

  animalReady(id: string, now = this.net.serverNow()): boolean {
    const a = this.animals[id];
    return !!a && now - a.c >= ANIMALS[a.k].everyMin * 60_000;
  }

  /** Collects the animal's product if it's ready, otherwise pets it. */
  async tendAnimal(id: string): Promise<{ collected?: string; petted?: boolean } | null> {
    const a = this.animals[id];
    if (!a) return null;
    const def = ANIMALS[a.k];
    const now = this.net.serverNow();
    if (this.animalReady(id, now)) {
      const r = await this.net
        .transactWorldState<AnimalState>(`animals/${id}`, (cur) => (cur && now - cur.c >= def.everyMin * 60_000 ? { ...cur, c: now } : undefined))
        .catch(() => ({ committed: false }));
      if (!r.committed) return null;
      await this.give({ [def.produce]: 1 });
      this.gainXp('farming', 5);
      return { collected: def.produce };
    }
    if (a.p && now - a.p < 5 * 60_000) return { petted: false };
    const r = await this.net
      .transactWorldState<AnimalState>(`animals/${id}`, (cur) => (cur && (!cur.p || now - cur.p >= 5 * 60_000) ? { ...cur, p: now } : undefined))
      .catch(() => ({ committed: false }));
    if (r.committed) this.gainXp('farming', 2);
    return { petted: r.committed };
  }

  // ---------------------------------------------------------------- other purchases

  get hasRod(): boolean {
    return (this.inventory.tools?.rod ?? 0) > 0;
  }

  async buyRod(): Promise<boolean> {
    if (this.hasRod) return false;
    if (this.worldLevel < ROD.level) {
      this.toast(`Unlocks at world level ${ROD.level}.`, 'bad');
      return false;
    }
    if (!(await this.txWallet(-ROD.coins))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    const ok = await this.txInventory((inv) => {
      if (inv.tools?.rod) return false;
      inv.tools = { ...(inv.tools ?? {}), rod: 1 };
      return true;
    });
    if (!ok) {
      await this.txWallet(ROD.coins);
      return false;
    }
    this.toast('A fishing rod! Face water and press Space.', 'good');
    return true;
  }

  async buySapling(id: string): Promise<boolean> {
    const price = SAPLING_PRICES[id];
    const def = BUILDABLE_BY_ID[id];
    if (!price || !def) return false;
    if (def.level > this.worldLevel) {
      this.toast(`Unlocks at world level ${def.level}.`, 'bad');
      return false;
    }
    if (!(await this.txWallet(-price))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    if (!(await this.give({ [id]: 1 }))) {
      await this.txWallet(price);
      return false;
    }
    this.toast(`Bought a ${def.name}. Press B to plant it.`, 'coin', id);
    return true;
  }

  get houseLevel(): number {
    return this.variant === 'wild' ? (this.world.house ?? 1) : 2;
  }

  houseLock(): string | null {
    if (this.houseLevel >= 2) return 'Already extended';
    if (this.worldLevel < HOUSE_EXTENSION.level) return `World level ${HOUSE_EXTENSION.level}`;
    return null;
  }

  async extendHouse(): Promise<boolean> {
    const lock = this.houseLock();
    if (lock) {
      this.toast(lock, 'bad');
      return false;
    }
    const cost = HOUSE_EXTENSION;
    if (Object.entries(cost.items).some(([id, n]) => this.count(id) < n)) {
      this.toast('You need more materials.', 'bad');
      return false;
    }
    if (!(await this.txWallet(-cost.coins))) {
      this.toast('Not enough coins.', 'bad');
      return false;
    }
    if (!(await this.take(cost.items))) {
      await this.txWallet(cost.coins);
      return false;
    }
    const r = await this.net
      .transactWorldState<WorldInfo>('world', (cur) => ((cur?.house ?? 1) >= 2 ? undefined : { ...(cur ?? {}), house: 2 }))
      .catch(() => ({ committed: false }));
    if (!r.committed) {
      await this.give(cost.items);
      await this.txWallet(cost.coins);
      return false;
    }
    this.gainXp('crafting', 150);
    this.toast('Your home grew! The cabin is now a real cottage.', 'good');
    return true;
  }

  /** Level needed for crop `id` (for UI). */
  cropLevel(id: string): number {
    return CROP_LEVELS[id] ?? 1;
  }
}
