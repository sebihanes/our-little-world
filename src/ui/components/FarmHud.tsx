import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { drawItemIcon, drawToolIcon } from "../../game/art/cropArt";
import {
  isMuted,
  onMuteChange,
  play,
  setMuted,
  unlockAudio,
} from "../../game/audio/sfx";
import {
  chestName,
  CROP_BY_ID,
  ITEMS,
  itemName,
  MAX_ENERGY,
  MAX_TOOL_LEVEL,
  RECIPES,
  ROD,
  SHOPS,
  TOOL_LEVEL_NAMES,
  TOOL_NAMES,
  TOOL_UPGRADES,
  TOOLS,
  type ChestId,
  type RecipeCategory,
  type ShopId,
  type ToolId,
} from "../../game/economy/catalog";
import {
  HOTBAR_ITEM_SLOTS,
  HOTBAR_TOOLS,
  type Economy,
  type ToastEvent,
} from "../../game/economy/Economy";
import {
  GameEvent,
  gameEvents,
  type PanelEvent,
  type PromptEvent,
} from "../../game/events";
import {
  ANIMALS,
  BUILDABLE_BY_ID,
  SAPLING_PRICES,
  type AnimalKind,
} from "../../game/economy/content";
import { QUEST_BY_ID } from "../../game/economy/progression";
import {
  BuildModeBar,
  BuildPanel,
  FishingIndicator,
  HousePanel,
  JournalPanel,
  LevelUpBanner,
  ProgressPanel,
  QuestTracker,
  WorldBadge,
} from "./ProgressHud";

// ------------------------------------------------------------------ helpers

const urlCache = new Map<string, string>();
export function itemIcon(id: string): string {
  let u = urlCache.get(id);
  if (!u) urlCache.set(id, (u = drawItemIcon(id).toDataURL()));
  return u;
}
function toolIcon(tool: ToolId, level: number): string {
  const k = `t-${tool}-${level}`;
  let u = urlCache.get(k);
  if (!u) urlCache.set(k, (u = drawToolIcon(tool, level).toDataURL()));
  return u;
}

/** Re-renders whenever the economy changes, plus once a second for energy regeneration. */
export function useEconomy(eco: Economy): number {
  const v = useSyncExternalStore(
    (cb) => eco.subscribe(cb),
    () => eco.getVersion(),
  );
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  return v * 100000 + tick;
}

export function Icon({ src, size = 32 }: { src: string; size?: number }) {
  return (
    <img
      src={src}
      alt=""
      className="pixel-img"
      width={size}
      height={size}
      draggable={false}
    />
  );
}

export function Coins({ n }: { n: number }) {
  return (
    <span className="coins">
      <span className="coin-dot" aria-hidden />
      {n.toLocaleString("en-US")}
    </span>
  );
}

export const stop = (e: React.PointerEvent) => e.stopPropagation();

// ------------------------------------------------------------------ status bar

export function FarmStatus({ economy }: { economy: Economy }) {
  useEconomy(economy);
  const [muted, setM] = useState(isMuted());
  useEffect(() => onMuteChange(setM), []);
  const energy = economy.energy();
  const pct = Math.round((energy / MAX_ENERGY) * 100);
  const water = economy.water;
  const cap = economy.canCapacity;
  return (
    <div className="farm-status" onPointerDown={stop}>
      <Coins n={economy.coins} />
      <div className="meter" title={`Energy ${energy}/${MAX_ENERGY}`}>
        <span className="meter__label">⚡</span>
        <div className="meter__bar">
          <div
            className={`meter__fill meter__fill--energy${pct < 20 ? " meter__fill--low" : ""}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="meter__num">{energy}</span>
      </div>
      <div className="meter" title={`Water ${water}/${cap}`}>
        <span className="meter__label">💧</span>
        <div className="meter__bar">
          <div
            className="meter__fill meter__fill--water"
            style={{ width: `${Math.round((water / cap) * 100)}%` }}
          />
        </div>
      </div>
      <div className="farm-status__buttons">
        <button
          className="icon-btn"
          title="Bag & crafting (I)"
          onClick={() =>
            gameEvents.emit(GameEvent.OpenPanel, {
              panel: "inventory",
            } satisfies PanelEvent)
          }
        >
          🎒
        </button>
        <button
          className="icon-btn"
          title="Build (B)"
          onClick={() =>
            gameEvents.emit(GameEvent.OpenPanel, {
              panel: "build",
            } satisfies PanelEvent)
          }
        >
          🔨
        </button>
        <button
          className="icon-btn"
          title="Journal (J)"
          onClick={() =>
            gameEvents.emit(GameEvent.OpenPanel, {
              panel: "journal",
            } satisfies PanelEvent)
          }
        >
          📖
        </button>
        <button
          className="icon-btn"
          title={muted ? "Sound on" : "Sound off"}
          onClick={() => setMuted(!muted)}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ hotbar & actions

export function Hotbar({ economy }: { economy: Economy }) {
  useEconomy(economy);
  const slots = [
    ...HOTBAR_TOOLS.map((t) =>
      t === "rod" && !economy.hasRod
        ? { key: t, icon: "", label: "Fishing rod (buy one at world level 2)", count: 0 }
        : {
            key: t,
            icon: toolIcon(t, t === "rod" ? 1 : economy.toolLevel(t)),
            label:
              t === "rod"
                ? TOOL_NAMES.rod
                : `${TOOL_LEVEL_NAMES[economy.toolLevel(t)]} ${TOOL_NAMES[t]}`,
            count: 0,
          },
    ),
    ...economy.itemSlots.slice(0, HOTBAR_ITEM_SLOTS).map((id, i) => {
      const n = id ? economy.count(id) : 0;
      return {
        key: `i${i}`,
        icon: id && n > 0 ? itemIcon(id) : "",
        label: id && n > 0 ? itemName(id) : "Empty",
        count: n,
      };
    }),
  ];
  return (
    <div
      className="hotbar"
      role="toolbar"
      aria-label="Hotbar"
      onPointerDown={stop}
    >
      {slots.map((s, i) => (
        <button
          key={s.key}
          className={`hotbar__slot${economy.slot === i ? " hotbar__slot--active" : ""}`}
          title={`${s.label} (${(i + 1) % 10})`}
          onClick={() => {
            unlockAudio();
            play("click");
            economy.select(i);
          }}
        >
          {s.icon && <Icon src={s.icon} />}
          {s.count > 0 && <span className="hotbar__count">{s.count}</span>}
          <kbd className="hotbar__key">{(i + 1) % 10}</kbd>
        </button>
      ))}
    </div>
  );
}

export function ActionButtons() {
  const [prompt, setPrompt] = useState<string | null>(null);
  useEffect(() => {
    const on = (p: PromptEvent | null) => setPrompt(p?.label ?? null);
    gameEvents.on(GameEvent.Prompt, on);
    return () => {
      gameEvents.off(GameEvent.Prompt, on);
    };
  }, []);
  return (
    <>
      {prompt && (
        <div className="interact-prompt" onPointerDown={stop}>
          <kbd>E</kbd> {prompt}
        </div>
      )}
      <div className="action-buttons" onPointerDown={stop}>
        <button
          className="action-btn action-btn--use"
          onClick={() => gameEvents.emit(GameEvent.UseTool)}
          aria-label="Use tool"
        >
          ⛏
        </button>
        <button
          className="action-btn"
          onClick={() => gameEvents.emit(GameEvent.Interact)}
          aria-label="Interact"
        >
          ✋
        </button>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ toasts

interface ToastItem extends ToastEvent {
  id: number;
}

export function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    let id = 0;
    const on = (t: ToastEvent) => {
      const item = { ...t, id: ++id };
      if (t.kind === "coin") play("coin");
      else if (t.kind === "bad") play("error");
      setItems((l) => [...l.slice(-3), item]);
      window.setTimeout(
        () => setItems((l) => l.filter((x) => x.id !== item.id)),
        3600,
      );
    };
    gameEvents.on(GameEvent.Toast, on);
    return () => {
      gameEvents.off(GameEvent.Toast, on);
    };
  }, []);
  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast--${t.kind}`}>
          {t.icon && ITEMS[t.icon] && <Icon src={itemIcon(t.icon)} size={24} />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ panels

const TOGGLE_PANELS = new Set<string>(["inventory", "journal", "build"]);

export function FarmPanels({ economy }: { economy: Economy }) {
  const [panel, setPanel] = useState<PanelEvent | null>(null);
  useEffect(() => {
    const on = (p: PanelEvent) =>
      // the "Us" panel (letters, album, bond) lives in CoupleHud
      p.panel !== "us" &&
      setPanel((cur) =>
        cur && cur.panel === p.panel && TOGGLE_PANELS.has(p.panel) ? null : p,
      );
    gameEvents.on(GameEvent.OpenPanel, on);
    return () => {
      gameEvents.off(GameEvent.OpenPanel, on);
    };
  }, []);
  useEffect(() => {
    gameEvents.emit(GameEvent.UiBusy, !!panel);
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" ||
        (panel.panel === "inventory" &&
          (e.key === "i" || e.key === "I" || e.key === "Tab")) ||
        (panel.panel === "journal" && (e.key === "j" || e.key === "J")) ||
        (panel.panel === "build" && (e.key === "b" || e.key === "B"))
      ) {
        e.preventDefault();
        setPanel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);
  useEffect(() => () => void gameEvents.emit(GameEvent.UiBusy, false), []);
  if (!panel) return null;
  const close = () => {
    play("click");
    setPanel(null);
  };
  return (
    <div
      className="panel-backdrop"
      onPointerDown={(e) => e.target === e.currentTarget && close()}
    >
      <div className="panel" role="dialog" onPointerDown={stop}>
        {panel.panel === "inventory" && (
          <InventoryPanel economy={economy} onClose={close} />
        )}
        {panel.panel === "shop" && (
          <ShopPanel economy={economy} shop={panel.shop} onClose={close} />
        )}
        {panel.panel === "ship" && (
          <ShipPanel economy={economy} onClose={close} />
        )}
        {panel.panel === "chest" && (
          <ChestPanel economy={economy} chest={panel.chest} onClose={close} />
        )}
        {panel.panel === "journal" && (
          <JournalPanel economy={economy} onClose={close} />
        )}
        {panel.panel === "progress" && (
          <ProgressPanel economy={economy} onClose={close} />
        )}
        {panel.panel === "build" && (
          <BuildPanel economy={economy} onClose={close} />
        )}
        {panel.panel === "house" && (
          <HousePanel economy={economy} onClose={close} />
        )}
      </div>
    </div>
  );
}

export function PanelHeader({
  title,
  onClose,
  economy,
  tabs,
}: {
  title: string;
  onClose: () => void;
  economy: Economy;
  tabs?: React.ReactNode;
}) {
  return (
    <div className="panel__head">
      <h2>{title}</h2>
      {tabs}
      <Coins n={economy.coins} />
      <button className="panel__close" onClick={onClose} aria-label="Close">
        ×
      </button>
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<[T, string]>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="tabs">
      {options.map(([v, label]) => (
        <button
          key={v}
          className={`tab${v === value ? " tab--active" : ""}`}
          onClick={() => {
            play("click");
            onChange(v);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function bagItems(economy: Economy): Array<[string, number]> {
  const order = Object.keys(ITEMS);
  return Object.entries(economy.inventory.items ?? {})
    .filter(([id, n]) => n > 0 && ITEMS[id])
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
}

/** Runs an async economy action once at a time and plays a sound on success. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = (
    fn: () => Promise<boolean>,
    sound: Parameters<typeof play>[0] = "click",
  ) => {
    if (busy) return;
    setBusy(true);
    void fn()
      .then((ok) => ok && play(sound))
      .finally(() => setBusy(false));
  };
  return { busy, run };
}

function InventoryPanel({
  economy,
  onClose,
}: {
  economy: Economy;
  onClose: () => void;
}) {
  useEconomy(economy);
  const [tab, setTab] = useState<"bag" | "craft">("bag");
  const { busy } = useAction();
  const items = bagItems(economy);
  return (
    <>
      <PanelHeader
        title="Bag"
        onClose={onClose}
        economy={economy}
        tabs={
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              ["bag", "Items"],
              ["craft", "Crafting"],
            ]}
          />
        }
      />
      {tab === "bag" ? (
        <>
          <div className="tools-row">
            {TOOLS.map((t) => (
              <div
                key={t}
                className="tool-chip"
                title={`${TOOL_LEVEL_NAMES[economy.toolLevel(t)]} ${TOOL_NAMES[t]}`}
              >
                <Icon src={toolIcon(t, economy.toolLevel(t))} />
                <span>{TOOL_LEVEL_NAMES[economy.toolLevel(t)]}</span>
              </div>
            ))}
            {economy.hasRod && (
              <div className="tool-chip" title={TOOL_NAMES.rod}>
                <Icon src={toolIcon("rod", 1)} />
                <span>Rod</span>
              </div>
            )}
          </div>
          {items.length === 0 ? (
            <p className="panel__empty">Your bag is empty.</p>
          ) : (
            <div className="item-grid">
              {items.map(([id, n]) => {
                const def = ITEMS[id];
                const usable = economy.isUsable(id);
                const buildable = !!BUILDABLE_BY_ID[id];
                return (
                  <button
                    key={id}
                    className="item-cell"
                    disabled={busy}
                    title={`${def.name}: ${def.description}${def.sell ? ` (sells for ${def.sell})` : ""}`}
                    onClick={() => {
                      if (usable) {
                        economy.equip(id);
                        play("click");
                      } else if (buildable) {
                        onClose();
                        gameEvents.emit(GameEvent.StartBuild, id);
                      }
                    }}
                  >
                    <Icon src={itemIcon(id)} />
                    <span className="item-cell__count">{n}</span>
                    <span className="item-cell__name">{def.name}</span>
                    {(usable || buildable) && (
                      <span className="item-cell__hint">
                        {buildable ? "place" : def.kind === "food" ? "eat" : "equip"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <p className="panel__foot">
            Tap a seed, food or sprinkler to put it in your hotbar (food is
            eaten with the use button). Tap furniture or a building to place it.
          </p>
        </>
      ) : (
        <CraftList economy={economy} />
      )}
    </>
  );
}

const CRAFT_TABS: Array<[RecipeCategory | "all", string]> = [
  ["basics", "Basics"],
  ["farm", "Farm"],
  ["furniture", "Furniture"],
  ["decor", "Decor"],
  ["buildings", "Buildings"],
  ["cooking", "Cooking"],
  ["gifts", "Gifts"],
];

function CraftList({ economy }: { economy: Economy }) {
  const [cat, setCat] = useState<RecipeCategory | "all">("basics");
  const { busy, run } = useAction();
  const list = RECIPES.filter((r) => r.cat === cat).sort(
    (a, b) => a.level - b.level,
  );
  return (
    <>
      <div className="subtabs">
        <Tabs value={cat} onChange={setCat} options={CRAFT_TABS} />
      </div>
      <div className="recipe-list">
        {list.map((r) => {
          const lock = economy.recipeLock(r.id);
          const ok = economy.canCraft(r.id);
          return (
            <div
              key={r.id}
              className={`recipe${ok ? "" : " recipe--locked"}${lock ? " recipe--sealed" : ""}`}
            >
              <span className={lock ? "preview preview--locked" : "preview"}>
                <Icon src={itemIcon(r.makes)} />
              </span>
              <div className="recipe__body">
                <strong>
                  {itemName(r.makes)}
                  {r.count > 1 ? ` ×${r.count}` : ""}
                  {lock && <span className="lock-tag">🔒 {lock}</span>}
                </strong>
                <span className="recipe__desc">
                  {ITEMS[r.makes].description}
                  {r.quest && !economy.quests[r.quest]?.done
                    ? ` Objective first: “${QUEST_BY_ID[r.quest]?.title}”.`
                    : ""}
                </span>
                <div className="recipe__needs">
                  {Object.entries(r.needs).map(([id, n]) => (
                    <span
                      key={id}
                      className={
                        economy.count(id) >= n ? "need need--ok" : "need"
                      }
                    >
                      <Icon src={itemIcon(id)} size={16} />{" "}
                      {economy.count(id)}/{n}
                    </span>
                  ))}
                  {r.coins ? (
                    <span
                      className={
                        economy.coins >= r.coins ? "need need--ok" : "need"
                      }
                    >
                      <Coins n={r.coins} />
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                className="btn-small"
                disabled={!ok || busy}
                onClick={() => run(() => economy.craft(r.id), "craft")}
              >
                {r.skill === "cooking" ? "Cook" : "Craft"}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

function SellList({ economy }: { economy: Economy }) {
  const { busy, run } = useAction();
  const items = bagItems(economy).filter(([id]) => ITEMS[id].sell > 0);
  const produce = items.filter(([id]) => ITEMS[id].kind === "produce");
  const produceTotal = produce.reduce(
    (s, [id, n]) => s + ITEMS[id].sell * n,
    0,
  );
  if (!items.length)
    return (
      <p className="panel__empty">Nothing to sell yet. Harvest some crops!</p>
    );
  return (
    <>
      {produce.length > 0 && (
        <button
          className="btn-wide"
          disabled={busy}
          onClick={() =>
            run(async () => {
              let ok = true;
              for (const [id, n] of produce)
                ok = (await economy.sell(id, n)) && ok;
              return ok;
            }, "coin")
          }
        >
          Ship all produce · <Coins n={produceTotal} />
        </button>
      )}
      <div className="trade-list">
        {items.map(([id, n]) => (
          <div key={id} className="trade-row">
            <Icon src={itemIcon(id)} />
            <span className="trade-row__name">
              {ITEMS[id].name} <em>×{n}</em>
            </span>
            <Coins n={ITEMS[id].sell} />
            <button
              className="btn-small"
              disabled={busy}
              onClick={() => run(() => economy.sell(id, 1), "coin")}
            >
              Sell 1
            </button>
            <button
              className="btn-small"
              disabled={busy || n < 2}
              onClick={() => run(() => economy.sell(id, n), "coin")}
            >
              All
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

function ShipPanel({
  economy,
  onClose,
}: {
  economy: Economy;
  onClose: () => void;
}) {
  useEconomy(economy);
  return (
    <>
      <PanelHeader title="Shipping Bin" onClose={onClose} economy={economy} />
      <p className="panel__lead">Coins go straight into your shared wallet.</p>
      <SellList economy={economy} />
    </>
  );
}

type ShopTab = "buy" | "saplings" | "animals" | "sell" | "upgrade";

function ShopPanel({
  economy,
  shop,
  onClose,
}: {
  economy: Economy;
  shop: ShopId;
  onClose: () => void;
}) {
  useEconomy(economy);
  const def = SHOPS[shop];
  const [tab, setTab] = useState<ShopTab>("buy");
  const [qty, setQty] = useState<Record<string, number>>({});
  const { busy, run } = useAction();
  const level = economy.worldLevel;
  const options: Array<[ShopTab, string]> = [["buy", "Seeds"]];
  if (def.saplings.length) options.push(["saplings", "Saplings"]);
  if (def.animals) options.push(["animals", "Animals"]);
  options.push(["sell", "Sell"]);
  if (def.upgrades) options.push(["upgrade", "Tools"]);
  // the shop grows with the world: show what's on sale now and the next few unlocks
  const seeds = def.seeds
    .map((id) => CROP_BY_ID[id])
    .sort((a, b) => (a.level ?? 1) - (b.level ?? 1));
  const open = seeds.filter((c) => (c.level ?? 1) <= level);
  const nextLevels = [...new Set(seeds.map((c) => c.level ?? 1).filter((l) => l > level))].slice(0, 2);
  const soon = seeds.filter((c) => nextLevels.includes(c.level ?? 1));
  const hidden = seeds.length - open.length - soon.length;
  return (
    <>
      <PanelHeader
        title={def.name}
        onClose={onClose}
        economy={economy}
        tabs={<Tabs value={tab} onChange={setTab} options={options} />}
      />
      {tab === "buy" && (
        <div className="trade-list">
          {open.map((c) => {
            const seed = `seed_${c.id}`;
            const q = qty[seed] ?? 1;
            const cost = c.seedPrice * q;
            const regrow = c.regrowMin ? ` · regrows every ${c.regrowMin} min` : "";
            return (
              <div key={c.id} className="trade-row">
                <Icon src={itemIcon(seed)} />
                <span className="trade-row__name">
                  {c.name}
                  <small>
                    {c.growMin} min{regrow} · sells {c.sellPrice}
                    {c.yield[1] > 1 ? ` ×${c.yield[0]}–${c.yield[1]}` : ""}
                    {c.greenhouse ? " · greenhouse only" : ""}
                  </small>
                </span>
                <div className="qty">
                  <button onClick={() => setQty({ ...qty, [seed]: Math.max(1, q - (q > 5 ? 5 : 1)) })}>−</button>
                  <span>{q}</span>
                  <button onClick={() => setQty({ ...qty, [seed]: Math.min(99, q + (q >= 5 ? 5 : 1)) })}>+</button>
                </div>
                <button
                  className="btn-small"
                  disabled={busy || economy.coins < cost}
                  onClick={() => run(() => economy.buy(seed, q), "coin")}
                >
                  <Coins n={cost} />
                </button>
              </div>
            );
          })}
          {soon.map((c) => (
            <LockedRow
              key={c.id}
              icon={itemIcon(c.id)}
              name={`${c.name} seeds`}
              detail={`${c.growMin} min · sells ${c.sellPrice}${c.greenhouse ? " · greenhouse only" : ""}`}
              lock={`World level ${c.level}`}
              price={c.seedPrice}
            />
          ))}
          {hidden > 0 && (
            <p className="panel__foot">
              {hidden} more kinds of seeds arrive as your world grows.
            </p>
          )}
        </div>
      )}
      {tab === "saplings" && (
        <div className="trade-list">
          {def.saplings.map((id) => {
            const b = BUILDABLE_BY_ID[id];
            const price = SAPLING_PRICES[id];
            if (b.level > level)
              return (
                <LockedRow key={id} icon={itemIcon(id)} name={b.name} detail={b.description} lock={`World level ${b.level}`} price={price} />
              );
            return (
              <div key={id} className="trade-row">
                <Icon src={itemIcon(id)} />
                <span className="trade-row__name">
                  {b.name}
                  <small>{b.description} Plant it with build mode (B).</small>
                </span>
                <button className="btn-small" disabled={busy || economy.coins < price} onClick={() => run(() => economy.buySapling(id), "coin")}>
                  <Coins n={price} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {tab === "animals" && (
        <div className="trade-list">
          {(Object.keys(ANIMALS) as AnimalKind[]).map((k) => {
            const a = ANIMALS[k];
            const lock = economy.animalLock(k);
            const home = a.home === "coop" ? "Chicken Coop" : "Barn";
            if (lock)
              return (
                <LockedRow
                  key={k}
                  icon={itemIcon(a.produce)}
                  name={a.name}
                  detail={`Lives in a ${home}. Gives ${itemName(a.produce).toLowerCase()} every ${a.everyMin} min.`}
                  lock={lock}
                  price={a.price}
                />
              );
            return (
              <div key={k} className="trade-row">
                <Icon src={itemIcon(a.produce)} />
                <span className="trade-row__name">
                  {a.name}
                  <small>
                    Moves into your {home}. Gives {itemName(a.produce).toLowerCase()} every {a.everyMin} min.
                  </small>
                </span>
                <button className="btn-small" disabled={busy || economy.coins < a.price} onClick={() => run(() => economy.buyAnimal(k), "coin")}>
                  <Coins n={a.price} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {tab === "sell" && <SellList economy={economy} />}
      {tab === "upgrade" && (
        <div className="trade-list">
          {economy.hasRod ? null : level < ROD.level ? (
            <LockedRow icon={toolIcon("rod", 1)} name={TOOL_NAMES.rod} detail="Catch fish in the lake, rivers, the sea and ponds." lock={`World level ${ROD.level}`} price={ROD.coins} />
          ) : (
            <div className="trade-row">
              <Icon src={toolIcon("rod", 1)} />
              <span className="trade-row__name">
                {TOOL_NAMES.rod}
                <small>Catch fish in the lake, rivers, the sea and ponds.</small>
              </span>
              <button className="btn-small" disabled={busy || economy.coins < ROD.coins} onClick={() => run(() => economy.buyRod(), "upgrade")}>
                <Coins n={ROD.coins} />
              </button>
            </div>
          )}
          {TOOLS.map((t) => {
            const lv = economy.toolLevel(t);
            if (lv >= MAX_TOOL_LEVEL) {
              return (
                <div key={t} className="trade-row">
                  <Icon src={toolIcon(t, lv)} />
                  <span className="trade-row__name">
                    {TOOL_LEVEL_NAMES[lv]} {TOOL_NAMES[t]}
                    <small>Fully upgraded!</small>
                  </span>
                </div>
              );
            }
            const cost = TOOL_UPGRADES[lv + 1];
            const hasItems = Object.entries(cost.items).every(([id, n]) => economy.count(id) >= n);
            return (
              <div key={t} className="trade-row">
                <Icon src={toolIcon(t, lv + 1)} />
                <span className="trade-row__name">
                  {TOOL_LEVEL_NAMES[lv + 1]} {TOOL_NAMES[t]}
                  <small>{upgradePerk(t, lv + 1)}</small>
                  <span className="recipe__needs">
                    {Object.entries(cost.items).map(([id, n]) => (
                      <span key={id} className={economy.count(id) >= n ? "need need--ok" : "need"}>
                        <Icon src={itemIcon(id)} size={16} /> {economy.count(id)}/{n}
                      </span>
                    ))}
                  </span>
                </span>
                <button
                  className="btn-small"
                  disabled={busy || !hasItems || economy.coins < cost.coins}
                  onClick={() => run(() => economy.upgrade(t), "upgrade")}
                >
                  <Coins n={cost.coins} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Something not for sale yet: what it is, what it will cost and what unlocks it. */
export function LockedRow({
  icon,
  name,
  detail,
  lock,
  price,
}: {
  icon: string;
  name: string;
  detail: string;
  lock: string;
  price?: number;
}) {
  return (
    <div className="trade-row trade-row--locked">
      <span className="preview preview--locked">
        <Icon src={icon} />
      </span>
      <span className="trade-row__name">
        {name}
        <small>{detail}</small>
        <span className="lock-tag">🔒 {lock}</span>
      </span>
      {price !== undefined && <Coins n={price} />}
    </div>
  );
}

function upgradePerk(tool: ToolId, level: number): string {
  const area = ["", "1 tile", "3 tiles in a row", "3×3 area", "3×5 area"][
    level
  ];
  if (tool === "hoe") return `Digs a ${area}, less energy`;
  if (tool === "can") return `Waters a ${area}, holds more water`;
  if (tool === "axe") return "Fewer chops per tree, more wood";
  return level >= 3
    ? "Mines gold ore, fewer hits"
    : "Mines iron ore, fewer hits";
}

function ChestPanel({
  economy,
  chest,
  onClose,
}: {
  economy: Economy;
  chest: ChestId;
  onClose: () => void;
}) {
  useEconomy(economy);
  const { busy, run } = useAction();
  const bag = bagItems(economy);
  const stored = useMemo(
    () =>
      Object.entries(economy.chests[chest] ?? {})
        .filter(([id, n]) => n > 0 && ITEMS[id])
        .sort((a, b) => a[0].localeCompare(b[0])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [economy.chests, chest, economy.getVersion()],
  );
  return (
    <>
      <PanelHeader title={chestName(chest)} onClose={onClose} economy={economy} />
      <p className="panel__lead">
        Shared by both of you. Tap an item to move it.
      </p>
      <div className="chest-cols">
        <div>
          <h3>Your bag</h3>
          <div className="item-grid item-grid--small">
            {bag.map(([id, n]) => (
              <button
                key={id}
                className="item-cell"
                disabled={busy}
                title={`Store ${ITEMS[id].name} (all)`}
                onClick={() => run(() => economy.deposit(chest, id, n), "pop")}
              >
                <Icon src={itemIcon(id)} />
                <span className="item-cell__count">{n}</span>
              </button>
            ))}
            {!bag.length && <p className="panel__empty">Empty</p>}
          </div>
        </div>
        <div>
          <h3>Chest</h3>
          <div className="item-grid item-grid--small">
            {stored.map(([id, n]) => (
              <button
                key={id}
                className="item-cell"
                disabled={busy}
                title={`Take ${ITEMS[id].name} (all)`}
                onClick={() => run(() => economy.withdraw(chest, id, n), "pop")}
              >
                <Icon src={itemIcon(id)} />
                <span className="item-cell__count">{n}</span>
              </button>
            ))}
            {!stored.length && <p className="panel__empty">Empty</p>}
          </div>
        </div>
      </div>
    </>
  );
}

/** Everything the farm adds to the game screen. */
export function FarmHud({ economy }: { economy: Economy }) {
  return (
    <>
      <FarmStatus economy={economy} />
      <WorldBadge economy={economy} />
      <QuestTracker economy={economy} />
      <Hotbar economy={economy} />
      <BuildModeBar />
      <FishingIndicator />
      <LevelUpBanner />
      <ActionButtons />
      <Toasts />
      <FarmPanels economy={economy} />
    </>
  );
}
