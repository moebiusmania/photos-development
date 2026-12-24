/** Piccoli suoni sintetizzati: nessun file da scaricare. Partono solo dopo un gesto di chi gioca. */
const MUTE_KEY = 'acchiappaluce-muto';

let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  // Senza memoria il suono resta acceso.
}

let context: AudioContext | undefined;
let noise: AudioBuffer | undefined;

function audio(): AudioContext | undefined {
  if (muted || typeof AudioContext === 'undefined') return undefined;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function hiss({ at = 0, length = 0.05, volume = 0.3, frequency = 2000, q = 0.8 }) {
  const ctx = audio();
  if (!ctx) return;
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const start = ctx.currentTime + at;
  const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
  const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency, Q: q });
  const gain = new GainNode(ctx, { gain: 0 });
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
  source.stop(start + length);
}

interface Note { at?: number; length?: number; volume?: number; from: number; to?: number; type?: OscillatorType }

function note({ at = 0, length = 0.2, volume = 0.12, from, to = from, type = 'sine' }: Note) {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + at;
  const oscillator = new OscillatorNode(ctx, { type, frequency: from });
  const gain = new GainNode(ctx, { gain: 0 });
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + length);
}

export const sound = {
  pop: () => note({ from: 320, to: 720, length: 0.09 }),
  tick: () => hiss({ length: 0.025, volume: 0.18, frequency: 3600 }),
  shutter() {
    hiss({ length: 0.05, volume: 0.5, frequency: 1500 });
    hiss({ at: 0.09, length: 0.07, volume: 0.45, frequency: 900 });
  },
  success() {
    note({ from: 660, length: 0.16 });
    note({ at: 0.11, from: 880, length: 0.16 });
    note({ at: 0.22, from: 1320, length: 0.4 });
  },
  oops: () => note({ from: 300, to: 130, length: 0.35, type: 'triangle' }),
  splash() {
    hiss({ length: 0.45, volume: 0.22, frequency: 700, q: 0.5 });
    hiss({ at: 0.12, length: 0.5, volume: 0.14, frequency: 1300, q: 0.6 });
  },
  motor(seconds = 1.4) {
    for (let at = 0; at < seconds; at += 0.045) {
      note({ at, from: 118, to: 96, length: 0.05, volume: 0.09, type: 'sawtooth' });
    }
  },
};

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Vedi sopra.
  }
}
