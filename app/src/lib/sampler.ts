// Plays notes with recorded instruments (public/samples), live or into an offline render.
// The harpsichord has no samples: it is synthesised, and so is everything if samples cannot be loaded.
import { SAMPLES } from './sampledata';

export type Voice = 'piano' | 'organ' | 'strings' | 'harpsichord';
export const VOICES: Voice[] = ['piano', 'organ', 'strings', 'harpsichord'];

interface Sample { midi: number; buffer: AudioBuffer; loop?: [number, number] }
/** null = synthesised */
export type Instrument = { voice: Voice; samples: Sample[] | null };

const HARMONICS: Record<Voice, number[]> = {
  piano: [0, 1, 0.45, 0.22, 0.12, 0.06, 0.03],
  harpsichord: [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1],
  organ: [0, 1, 0.6, 0.15, 0.3, 0.05, 0.12],
  strings: [0, 1, 0.6, 0.4, 0.25, 0.15, 0.1],
};
/** evens out how loud the instruments are; seconds a note takes to end */
const GAIN: Record<Voice, number> = { piano: 1.7, organ: 0.8, strings: 0.8, harpsichord: 0.35 };
const RELEASE: Record<Voice, number> = { piano: 0.09, organ: 0.06, strings: 0.12, harpsichord: 0.03 };

const loading = new Map<Voice, Promise<Instrument>>();
const loaded = new Map<Voice, Instrument>();

/** The instrument if it is ready. */
export const readyInstrument = (voice: Voice) => loaded.get(voice);

export function loadInstrument(voice: Voice, ctx: BaseAudioContext): Promise<Instrument> {
  let p = loading.get(voice);
  if (!p) {
    p = load(voice, ctx).then((i) => { loaded.set(voice, i); return i; });
    loading.set(voice, p);
  }
  return p;
}

async function load(voice: Voice, ctx: BaseAudioContext): Promise<Instrument> {
  if (voice === 'harpsichord') return { voice, samples: null };
  try {
    const samples = await Promise.all(SAMPLES[voice].map(async ([midi, from, to]): Promise<Sample> => {
      const r = await fetch(`samples/${voice}/${midi}.mp3`);
      if (!r.ok) throw new Error(`${r.status}`);
      return { midi, buffer: await ctx.decodeAudioData(await r.arrayBuffer()), ...(to ? { loop: [from!, to] as [number, number] } : {}) };
    }));
    return { voice, samples };
  } catch (e) {
    console.warn('samples missing, using the synthesiser', voice, e);
    return { voice, samples: null };
  }
}

/** The sample recorded closest to a note. */
export function closest<T extends { midi: number }>(samples: T[], midi: number): T {
  return samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
}

const waves = new WeakMap<BaseAudioContext, Map<Voice, PeriodicWave>>();
function wave(ctx: BaseAudioContext, voice: Voice) {
  let m = waves.get(ctx);
  if (!m) waves.set(ctx, (m = new Map()));
  let w = m.get(voice);
  if (!w) m.set(voice, (w = ctx.createPeriodicWave(new Float32Array(HARMONICS[voice]), new Float32Array(HARMONICS[voice].length))));
  return w;
}

/** One note from `at` for `seconds`; level 1 = a single melody note. */
export function playNote(ctx: BaseAudioContext, out: AudioNode, inst: Instrument, midi: number, at: number, seconds: number, level = 1) {
  const { voice, samples } = inst;
  const g = ctx.createGain();
  g.connect(out);
  const end = at + Math.max(0.05, seconds);
  if (samples) {
    const s = closest(samples, midi);
    const n = ctx.createBufferSource();
    n.buffer = s.buffer;
    n.playbackRate.value = 2 ** ((midi - s.midi) / 12);
    if (s.loop) { n.loop = true; [n.loopStart, n.loopEnd] = s.loop; }
    g.gain.setValueAtTime(level * GAIN[voice], at);
    g.gain.setTargetAtTime(0, end - 0.02, RELEASE[voice]);
    n.connect(g);
    n.start(at);
    n.stop(end + 1);
    return;
  }
  const o = ctx.createOscillator();
  const f = 440 * 2 ** ((midi - 69) / 12), peak = level * 0.35, held = voice === 'organ' || voice === 'strings';
  o.setPeriodicWave(wave(ctx, voice));
  o.frequency.value = f;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + (held ? 0.02 : 0.004));
  // piano-like decay, faster for high notes
  if (!held) g.gain.setTargetAtTime(peak * 0.25, at + 0.004, voice === 'harpsichord' ? 0.25 : 0.5 * (440 / Math.max(110, f)) ** 0.3);
  g.gain.setTargetAtTime(0, end - 0.02, RELEASE[voice]);
  o.connect(g);
  o.start(at);
  o.stop(end + 0.6);
}

/** Where notes go: a soft limiter, so that full chords do not clip. */
export function output(ctx: BaseAudioContext, volume = 0.9): { input: AudioNode; gain: GainNode } {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  comp.connect(gain).connect(ctx.destination);
  return { input: comp, gain };
}
