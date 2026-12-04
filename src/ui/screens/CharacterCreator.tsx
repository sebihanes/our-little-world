import { useState, type FormEvent } from 'react';
import {
  ACCESSORIES,
  DEFAULT_APPEARANCE,
  HAIR_COLORS,
  HAIR_STYLES,
  normalizeAppearance,
  OUTFIT_COLORS,
  randomAppearance,
  SKIN_TONES,
  type Swatch,
} from '../../shared/appearance';
import { type Appearance, type Direction, type PlayerProfile } from '../../shared/types';
import { CharacterPreview } from '../components/CharacterPreview';
import { Logo } from '../components/Logo';

interface Props {
  worldName: string;
  initial?: PlayerProfile;
  isNewWorld: boolean;
  onSave: (profile: PlayerProfile) => Promise<void>;
  onCancel: () => void;
}

const TURN_ORDER: Direction[] = ['down', 'left', 'up', 'right'];

function SwatchRow({
  label,
  swatches,
  value,
  onChange,
}: {
  label: string;
  swatches: readonly Swatch[];
  value: number;
  onChange: (i: number) => void;
}) {
  return (
    <div className="option">
      <span className="option__label">{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {swatches.map((s, i) => (
          <button
            key={s.name}
            type="button"
            role="radio"
            aria-checked={value === i}
            title={s.name}
            className={`swatch ${value === i ? 'swatch--active' : ''}`}
            style={{ background: s.color }}
            onClick={() => onChange(i)}
          />
        ))}
      </div>
    </div>
  );
}

function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: number;
  onChange: (i: number) => void;
}) {
  const step = (d: number) => onChange((value + d + options.length) % options.length);
  return (
    <div className="option">
      <span className="option__label">{label}</span>
      <div className="stepper">
        <button type="button" className="stepper__btn" onClick={() => step(-1)} aria-label={`Previous ${label}`}>
          ‹
        </button>
        <span className="stepper__value">{options[value]}</span>
        <button type="button" className="stepper__btn" onClick={() => step(1)} aria-label={`Next ${label}`}>
          ›
        </button>
      </div>
    </div>
  );
}

export function CharacterCreator({ worldName, initial, isNewWorld, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [look, setLook] = useState<Appearance>(normalizeAppearance(initial?.appearance ?? DEFAULT_APPEARANCE));
  const [dir, setDir] = useState<Direction>('down');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (p: Partial<Appearance>) => setLook((l) => ({ ...l, ...p }));
  const turn = (d: number) => setDir((cur) => TURN_ORDER[(TURN_ORDER.indexOf(cur) + d + 4) % 4]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Pick a name your partner will see above your head.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ name, appearance: look });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <div className="screen screen--center">
      <div className="sky-decor" aria-hidden />
      <form className="card creator" onSubmit={submit}>
        <header className="creator__header">
          <Logo small />
          <p className="muted">
            {initial ? 'Change your look' : isNewWorld ? 'Your world is ready. Now, who are you?' : `Welcome to ${worldName}!`}
          </p>
        </header>

        <div className="creator__body">
          <div className="creator__stage">
            <div className="creator__pedestal">
              <CharacterPreview appearance={look} dir={dir} walking scale={7} />
            </div>
            <div className="creator__turn">
              <button type="button" className="icon-btn" onClick={() => turn(-1)} aria-label="Turn left">
                ⟲
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setLook(randomAppearance())}>
                Surprise me
              </button>
              <button type="button" className="icon-btn" onClick={() => turn(1)} aria-label="Turn right">
                ⟳
              </button>
            </div>
          </div>

          <div className="creator__options">
            <label className="field">
              <span className="field__label">Name</span>
              <input
                className="input"
                maxLength={16}
                autoFocus={!initial}
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <SwatchRow label="Skin" swatches={SKIN_TONES} value={look.skin} onChange={(skin) => patch({ skin })} />
            <SwatchRow label="Hair color" swatches={HAIR_COLORS} value={look.hair} onChange={(hair) => patch({ hair })} />
            <ChoiceRow label="Hairstyle" options={HAIR_STYLES} value={look.hairStyle} onChange={(hairStyle) => patch({ hairStyle })} />
            <SwatchRow label="Outfit" swatches={OUTFIT_COLORS} value={look.outfit} onChange={(outfit) => patch({ outfit })} />
            <ChoiceRow label="Accessory" options={ACCESSORIES} value={look.accessory} onChange={(accessory) => patch({ accessory })} />
          </div>
        </div>

        {error && <p className="notice notice--error small">{error}</p>}

        <footer className="btn-row">
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={saving}>
            {initial ? 'Cancel' : 'Back'}
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving…' : initial ? 'Save look' : 'Enter the world'}
          </button>
        </footer>
      </form>
    </div>
  );
}
