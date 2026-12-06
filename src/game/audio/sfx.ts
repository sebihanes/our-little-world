/**
 * Small synthesized sound effects (Web Audio, no audio files). Everything is generated from
 * oscillators and filtered noise, so it stays original and weighs nothing.
 */

export type Sfx =
  | 'hoe'
  | 'water'
  | 'refill'
  | 'plant'
  | 'harvest'
  | 'chop'
  | 'treeFall'
  | 'mine'
  | 'rockBreak'
  | 'coin'
  | 'click'
  | 'error'
  | 'craft'
  | 'upgrade'
  | 'eat'
  | 'open'
  | 'pop'
  | 'star'
  | 'wish'
  | 'boom'
  | 'letter'
  | 'shutter';

const KEY = 'olw-sound-muted';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();
const muteListeners = new Set<(m: boolean) => void>();

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Browsers only allow audio after a user gesture; call this from input handlers. */
export function unlockAudio(): void {
  if (!muted) audio();
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? '1' : '0');
  } catch {
    // ignore
  }
  muteListeners.forEach((l) => l(m));
}

export function onMuteChange(fn: (m: boolean) => void): () => void {
  muteListeners.add(fn);
  return () => muteListeners.delete(fn);
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, at = 0, slideTo?: number): void {
  const a = ctx!;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, freq: number, q: number, vol: number, at = 0, type: BiquadFilterType = 'bandpass'): void {
  const a = ctx!;
  const t = a.currentTime + at;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t);
  src.stop(t + dur + 0.02);
}

const notes = (base: number, steps: number[]) => steps.map((s) => base * Math.pow(2, s / 12));

export function play(name: Sfx): void {
  if (muted || !audio()) return;
  const v = 0.9 + Math.random() * 0.2;
  switch (name) {
    case 'hoe':
      noise(0.12, 380 * v, 1.2, 0.6);
      tone(110 * v, 0.1, 'triangle', 0.3);
      break;
    case 'water':
      noise(0.35, 1800, 0.8, 0.25);
      noise(0.25, 900, 2, 0.15, 0.05);
      break;
    case 'refill':
      for (let i = 0; i < 5; i++) tone(500 + i * 90, 0.08, 'sine', 0.12, i * 0.05);
      noise(0.4, 1200, 1, 0.18);
      break;
    case 'plant':
      noise(0.08, 600, 1, 0.3);
      tone(520 * v, 0.08, 'sine', 0.15, 0.04);
      break;
    case 'harvest':
      tone(660, 0.09, 'square', 0.12);
      tone(990, 0.14, 'square', 0.1, 0.07);
      noise(0.1, 2500, 2, 0.12);
      break;
    case 'pop':
      tone(420, 0.08, 'sine', 0.2, 0, 900);
      break;
    case 'chop':
      tone(180 * v, 0.07, 'square', 0.18);
      noise(0.09, 1200 * v, 3, 0.45);
      break;
    case 'treeFall':
      noise(0.6, 300, 0.7, 0.5);
      tone(90, 0.4, 'triangle', 0.3, 0.1, 50);
      break;
    case 'mine':
      tone(1400 * v, 0.06, 'square', 0.1);
      tone(2100 * v, 0.05, 'sine', 0.08, 0.01);
      noise(0.07, 3000, 4, 0.3);
      break;
    case 'rockBreak':
      noise(0.3, 700, 0.8, 0.5);
      tone(140, 0.2, 'triangle', 0.25);
      break;
    case 'coin':
      tone(988, 0.08, 'square', 0.1);
      tone(1319, 0.22, 'square', 0.1, 0.08);
      break;
    case 'click':
      tone(800, 0.03, 'square', 0.06);
      break;
    case 'error':
      tone(220, 0.12, 'square', 0.1);
      tone(180, 0.16, 'square', 0.1, 0.1);
      break;
    case 'craft':
      notes(523, [0, 4, 7]).forEach((f, i) => tone(f, 0.12, 'triangle', 0.16, i * 0.07));
      break;
    case 'upgrade':
      notes(523, [0, 4, 7, 12, 16]).forEach((f, i) => tone(f, 0.16, 'square', 0.09, i * 0.08));
      break;
    case 'eat':
      for (let i = 0; i < 3; i++) noise(0.06, 900, 2, 0.3, i * 0.11);
      break;
    case 'open':
      tone(330, 0.08, 'triangle', 0.15);
      tone(494, 0.1, 'triangle', 0.13, 0.06);
      break;
    case 'star':
      // a soft descending glissando, like a star falling
      tone(2093, 0.9, 'sine', 0.05, 0, 1046);
      tone(3136, 0.6, 'sine', 0.03, 0.05, 1568);
      break;
    case 'wish':
      notes(784, [0, 4, 7, 11, 14]).forEach((f, i) => tone(f, 0.5, 'sine', 0.08, i * 0.09));
      break;
    case 'boom':
      noise(0.5, 220, 0.6, 0.35);
      noise(0.3, 1600, 1.2, 0.12, 0.05);
      break;
    case 'letter':
      noise(0.18, 3200, 1.5, 0.12);
      tone(880, 0.12, 'triangle', 0.1, 0.12);
      tone(1175, 0.16, 'triangle', 0.1, 0.2);
      break;
    case 'shutter':
      noise(0.05, 4000, 2, 0.35);
      noise(0.07, 2200, 2, 0.25, 0.08);
      break;
  }
}
