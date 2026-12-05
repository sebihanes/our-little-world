import { useEffect, useState } from "react";
import { play } from "../../game/audio/sfx";
import { itemName } from "../../game/economy/catalog";
import {
  BUILDABLE_BY_ID,
  SKILL_NAMES,
  SKILLS,
} from "../../game/economy/content";
import type { Economy } from "../../game/economy/Economy";
import {
  HOUSE_EXTENSION,
  levelProgress,
  MAX_LEVEL,
  MILESTONES,
  QUESTS,
  skillProgress,
  unlocksAt,
  xpForLevel,
} from "../../game/economy/progression";
import {
  GameEvent,
  gameEvents,
  type BuildModeEvent,
  type FishingEvent,
  type PanelEvent,
} from "../../game/events";
import {
  bagItems,
  Coins,
  Icon,
  itemIcon,
  LockedRow,
  PanelHeader,
  stop,
  Tabs,
  useAction,
  useEconomy,
} from "./FarmHud";

const openPanel = (p: PanelEvent) => {
  play("open");
  gameEvents.emit(GameEvent.OpenPanel, p);
};

// ------------------------------------------------------------------ HUD widgets

/** World level badge with its XP bar; tapping it opens the progress panel. */
export function WorldBadge({ economy }: { economy: Economy }) {
  useEconomy(economy);
  const level = economy.worldLevel;
  const pct = Math.round(levelProgress(economy.worldXp) * 100);
  return (
    <button
      className="world-badge"
      onPointerDown={stop}
      onClick={() => openPanel({ panel: "progress" })}
      title={`World level ${level} · ${economy.worldXp.toLocaleString("en-US")} XP`}
    >
      <span className="world-badge__lvl">{level}</span>
      <span className="world-badge__bar">
        <span style={{ width: `${pct}%` }} />
      </span>
    </button>
  );
}

/** The next tutorial objective, always visible until the first steps are done. */
export function QuestTracker({ economy }: { economy: Economy }) {
  useEconomy(economy);
  const [hidden, setHidden] = useState(false);
  if (!economy.loaded || hidden) return null;
  const claimable = QUESTS.filter(
    (q) => economy.quests[q.id]?.done && !economy.quests[q.id]?.claimed,
  ).length;
  const next = QUESTS.find(
    (q) => q.tutorial && !economy.quests[q.id]?.done,
  );
  if (!next && !claimable) return null;
  const n = next ? (economy.quests[next.id]?.n ?? 0) : 0;
  return (
    <div className="quest-tracker" onPointerDown={stop}>
      <button
        className="quest-tracker__main"
        onClick={() => openPanel({ panel: "journal" })}
      >
        {next ? (
          <>
            <span className="quest-tracker__title">
              ★ {next.title}
              {next.target > 1 ? ` (${n}/${next.target})` : ""}
            </span>
            <span className="quest-tracker__hint">{next.hint}</span>
          </>
        ) : null}
        {claimable > 0 && (
          <span className="quest-tracker__claim">
            🎁 {claimable} reward{claimable > 1 ? "s" : ""} to claim (J)
          </span>
        )}
      </button>
      <button
        className="quest-tracker__hide"
        aria-label="Hide"
        onClick={() => setHidden(true)}
      >
        ×
      </button>
    </div>
  );
}

export function BuildModeBar() {
  const [ev, setEv] = useState<BuildModeEvent | null>(null);
  useEffect(() => {
    gameEvents.on(GameEvent.BuildMode, setEv);
    return () => {
      gameEvents.off(GameEvent.BuildMode, setEv);
    };
  }, []);
  if (!ev) return null;
  const act = (a: "rotate" | "place" | "pickup" | "stop") =>
    gameEvents.emit(GameEvent.BuildAction, a);
  const def = ev.item ? BUILDABLE_BY_ID[ev.item] : null;
  return (
    <div className="build-bar" onPointerDown={stop}>
      <div className="build-bar__info">
        {def ? (
          <>
            <Icon src={itemIcon(def.id)} size={24} />
            <span>
              <strong>
                {def.name} ×{ev.count}
              </strong>
              <small className={ev.valid ? "ok" : "bad"}>
                {ev.valid ? "Fits here. Place it!" : (ev.reason ?? "Can't place here")}
              </small>
            </span>
          </>
        ) : (
          <span>
            <strong>Move things</strong>
            <small>{ev.pickup ? "Pick this up into your bag?" : "Point at something you built."}</small>
          </span>
        )}
      </div>
      <div className="build-bar__buttons">
        {def && (
          <button className="btn-small" onClick={() => act("rotate")}>
            ⟳ <kbd>R</kbd>
          </button>
        )}
        {def && (
          <button className="btn-small" disabled={!ev.valid} onClick={() => act("place")}>
            Place <kbd>Space</kbd>
          </button>
        )}
        <button className="btn-small" disabled={!ev.pickup} onClick={() => act("pickup")}>
          Pick up <kbd>Q</kbd>
        </button>
        <button className="btn-small" onClick={() => act("stop")}>
          Done <kbd>Esc</kbd>
        </button>
      </div>
    </div>
  );
}

export function FishingIndicator() {
  const [state, setState] = useState<FishingEvent["state"] | null>(null);
  useEffect(() => {
    const on = (e: FishingEvent | null) => setState(e?.state ?? null);
    gameEvents.on(GameEvent.Fishing, on);
    return () => {
      gameEvents.off(GameEvent.Fishing, on);
    };
  }, []);
  if (!state) return null;
  const text = {
    waiting: "Waiting for a bite…",
    bite: "!  Press Space / ⛏ now!",
    caught: "Caught!",
    missed: "It got away…",
  }[state];
  return <div className={`fishing fishing--${state}`}>{text}</div>;
}

export function LevelUpBanner() {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    let t = 0;
    const on = (e: { level: number }) => {
      setLevel(e.level);
      play("upgrade");
      window.clearTimeout(t);
      t = window.setTimeout(() => setLevel(null), 5200);
    };
    gameEvents.on(GameEvent.LevelUp, on);
    return () => {
      gameEvents.off(GameEvent.LevelUp, on);
      window.clearTimeout(t);
    };
  }, []);
  if (level === null) return null;
  const unlocks = unlocksAt(level);
  return (
    <div className="levelup" onPointerDown={stop} onClick={() => setLevel(null)}>
      <div className="levelup__title">Your world reached level {level}!</div>
      {unlocks.length > 0 ? (
        <ul>
          {unlocks.map((u) => (
            <li key={u}>✦ {u}</li>
          ))}
        </ul>
      ) : (
        <p>Keep going: new things unlock at level {MILESTONES.find((m) => m > level) ?? MAX_LEVEL}.</p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ panels

export function JournalPanel({
  economy,
  onClose,
}: {
  economy: Economy;
  onClose: () => void;
}) {
  useEconomy(economy);
  const { busy, run } = useAction();
  const [tab, setTab] = useState<"first" | "more">("first");
  const list = QUESTS.filter((q) => (tab === "first" ? q.tutorial : !q.tutorial));
  return (
    <>
      <PanelHeader
        title="Journal"
        onClose={onClose}
        economy={economy}
        tabs={
          <Tabs
            value={tab}
            onChange={setTab}
            options={[
              ["first", "First steps"],
              ["more", "Adventures"],
            ]}
          />
        }
      />
      <p className="panel__lead">
        Objectives you share. Either of you can finish them; the reward goes to
        your shared wallet and world.
      </p>
      <div className="quest-list">
        {list.map((q) => {
          const st = economy.quests[q.id] ?? {};
          const n = Math.min(q.target, st.n ?? 0);
          return (
            <div
              key={q.id}
              className={`quest${st.claimed ? " quest--claimed" : st.done ? " quest--done" : ""}`}
            >
              <span className="quest__check">{st.claimed ? "✔" : st.done ? "★" : "○"}</span>
              <div className="quest__body">
                <strong>{q.title}</strong>
                {!st.done && <span className="quest__hint">{q.hint}</span>}
                {q.level && q.level > economy.worldLevel && !st.done && (
                  <span className="lock-tag">Needs world level {q.level}</span>
                )}
                {q.target > 1 && !st.done && (
                  <span className="quest__bar">
                    <span style={{ width: `${(n / q.target) * 100}%` }} />
                    <em>
                      {n}/{q.target}
                    </em>
                  </span>
                )}
              </div>
              <div className="quest__reward">
                <Coins n={q.coins} />
                <small>+{q.xp} XP</small>
                {st.done && !st.claimed && (
                  <button className="btn-small" disabled={busy} onClick={() => run(() => economy.claimQuest(q.id), "coin")}>
                    Claim
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function ProgressPanel({
  economy,
  onClose,
}: {
  economy: Economy;
  onClose: () => void;
}) {
  useEconomy(economy);
  const level = economy.worldLevel;
  const xp = economy.worldXp;
  const nextXp = xpForLevel(level + 1);
  const upcoming = MILESTONES.filter((m) => m > level).slice(0, 5);
  return (
    <>
      <PanelHeader title="Our progress" onClose={onClose} economy={economy} />
      <div className="progress-world">
        <span className="progress-world__lvl">{level}</span>
        <div>
          <strong>World level {level}</strong>
          <span className="quest__bar">
            <span style={{ width: `${levelProgress(xp) * 100}%` }} />
            <em>
              {level >= MAX_LEVEL
                ? "Max level!"
                : `${xp.toLocaleString("en-US")} / ${nextXp.toLocaleString("en-US")} XP`}
            </em>
          </span>
          <small>Everything either of you does grows your world.</small>
        </div>
      </div>
      <h3>Your skills</h3>
      <div className="skills">
        {SKILLS.map((s) => (
          <div key={s} className="skill">
            <span className="skill__name">{SKILL_NAMES[s]}</span>
            <span className="skill__lvl">{economy.skillLevel(s)}</span>
            <span className="quest__bar quest__bar--thin">
              <span style={{ width: `${skillProgress(economy.skillXp(s)) * 100}%` }} />
            </span>
          </div>
        ))}
      </div>
      <h3>Coming up</h3>
      <div className="unlocks">
        {upcoming.map((m) => (
          <div key={m} className="unlock">
            <span className="unlock__lvl">Lv {m}</span>
            <ul>
              {unlocksAt(m).map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {economy.variant === "wild" && (
        <button className="btn-wide" onClick={() => openPanel({ panel: "house" })}>
          🏡 Our home {economy.houseLevel >= 2 ? "(extended)" : "· extension"}
        </button>
      )}
    </>
  );
}

export function HousePanel({
  economy,
  onClose,
}: {
  economy: Economy;
  onClose: () => void;
}) {
  useEconomy(economy);
  const { busy, run } = useAction();
  const cost = HOUSE_EXTENSION;
  const lock = economy.houseLock();
  const hasAll =
    Object.entries(cost.items).every(([id, n]) => economy.count(id) >= n) &&
    economy.coins >= cost.coins;
  return (
    <>
      <PanelHeader title="Our home" onClose={onClose} economy={economy} />
      {economy.houseLevel >= 2 ? (
        <p className="panel__lead">
          Your cabin grew into a cosy cottage with room for everything you
          craft. Decorate it with build mode (B) inside.
        </p>
      ) : (
        <>
          <p className="panel__lead">
            Turn the little cabin into a real cottage: a bigger room, the
            partition comes down and there is space for lots of furniture.
          </p>
          <div className="trade-list">
            {lock && lock !== "Already extended" ? (
              <LockedRow
                icon={itemIcon("wood")}
                name="House extension"
                detail={`Needs ${Object.entries(cost.items)
                  .map(([id, n]) => `${n} ${itemName(id)}`)
                  .join(", ")}.`}
                lock={lock}
                price={cost.coins}
              />
            ) : (
              <div className="trade-row">
                <Icon src={itemIcon("wood")} />
                <span className="trade-row__name">
                  House extension
                  <span className="recipe__needs">
                    {Object.entries(cost.items).map(([id, n]) => (
                      <span key={id} className={economy.count(id) >= n ? "need need--ok" : "need"}>
                        <Icon src={itemIcon(id)} size={16} /> {economy.count(id)}/{n}
                      </span>
                    ))}
                  </span>
                </span>
                <button className="btn-small" disabled={busy || !hasAll} onClick={() => run(() => economy.extendHouse(), "upgrade")}>
                  <Coins n={cost.coins} />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** Pick something from the bag to place (or move things around). */
export function BuildPanel({
  economy,
  onClose,
}: {
  economy: Economy;
  onClose: () => void;
}) {
  useEconomy(economy);
  const items = bagItems(economy).filter(([id]) => BUILDABLE_BY_ID[id]);
  const start = (id: string | null) => {
    onClose();
    gameEvents.emit(GameEvent.StartBuild, id);
  };
  return (
    <>
      <PanelHeader title="Build" onClose={onClose} economy={economy} />
      <p className="panel__lead">
        Craft furniture, fences and buildings in the bag (I → Crafting), then
        place them here. Outside, you build on your own land; furniture also
        goes inside your house.
      </p>
      {items.length === 0 ? (
        <p className="panel__empty">
          Nothing to place yet. Your first blueprint: a Chest (10 wood).
        </p>
      ) : (
        <div className="item-grid">
          {items.map(([id, n]) => {
            const def = BUILDABLE_BY_ID[id];
            const lock = economy.buildLock(id);
            return (
              <button
                key={id}
                className="item-cell"
                disabled={!!lock}
                title={`${def.name}: ${def.description}${lock ? ` (${lock})` : ""}`}
                onClick={() => start(id)}
              >
                <Icon src={itemIcon(id)} />
                <span className="item-cell__count">{n}</span>
                <span className="item-cell__name">{def.name}</span>
              </button>
            );
          })}
        </div>
      )}
      <button className="btn-wide" onClick={() => start(null)}>
        Move or pick up things
      </button>
    </>
  );
}
