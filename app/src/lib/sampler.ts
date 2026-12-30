// Plays notes with recorded instruments (public/samples), live or into an offline render.
// If samples cannot be loaded, a simple synthesiser plays.
import { chordal, orchestrate, playedInRole, strings, type Continuo, type Played, type Player, type Role } from './ensemble';
import { SAMPLES, SHORT, type SampleSet } from './sampledata';

/** what the user chooses; strings and the ensemble combine several sample sets */
export type Voice = 'piano' | 'organ' | 'strings' | 'harpsichord' | 'ensemble';
export const VOICES: Voice[] = ['piano', 'organ', 'strings', 'harpsichord', 'ensemble'];
const SECTIONS: SampleSet[] = ['cello', 'viola', 'violin2', 'violin1'];
const setsOf = (v: Voice): SampleSet[] => (v === 'strings' ? SECTIONS : v === 'ensemble' ? [...SECTIONS, 'harpsichord', 'lute', 'flute', 'bassoon'] : [v]);
/** More colours for the ensemble. They load afterwards; until then the other instrument plays. */
const STAND_IN: Partial<Record<SampleSet, SampleSet>> = { solo: 'violin1', solocello: 'cello', recorder: 'flute', italian: 'harpsichord', positive: 'harpsichord' };

interface Sample { midi: number; buffer: AudioBuffer; loop?: [number, number] }
/** null = synthesised */
interface Part { set: SampleSet; samples: Sample[] | null; /** short strokes */ short?: Sample[] }
export interface Instrument { voice: Voice; parts: Partial<Record<SampleSet, Part>> }

const BOWED = [0, 1, 0.6, 0.4, 0.25, 0.15, 0.1];
const HARMONICS: Record<SampleSet, number[]> = {
  piano: [0, 1, 0.45, 0.22, 0.12, 0.06, 0.03],
  harpsichord: [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1],
  lute: [0, 1, 0.5, 0.3, 0.15, 0.08],
  organ: [0, 1, 0.6, 0.15, 0.3, 0.05, 0.12],
  violin1: BOWED, violin2: BOWED, viola: BOWED, cello: BOWED, solo: BOWED, solocello: BOWED,
  recorder: [0, 1, 0.15, 0.1, 0.02], italian: [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1], positive: [0, 1, 0.5, 0.15, 0.25],
  flute: [0, 1, 0.3, 0.1, 0.04],
  bassoon: [0, 0.6, 1, 0.8, 0.5, 0.3, 0.15],
};
/** Makes all instruments about as loud to the ear (measured with the weighting of ITU-R BS.1770), the keyboards a little softer; seconds a note takes to end. */
const GAIN: Record<SampleSet, number> = { piano: 1.7, organ: 0.8, harpsichord: 1.2, lute: 1.2, flute: 2, bassoon: 1.5, violin1: 1.4, violin2: 1.35, viola: 1.4, cello: 1.4, solo: 1.45, solocello: 1.7, recorder: 3.3, italian: 1.2, positive: 1.6 };
/** The short notes, compared with the long ones. */
const STRUCK: Partial<Record<SampleSet, number>> = { solo: 1, solocello: 1, recorder: 0.95, flute: 1.5, bassoon: 1.5 };
const RELEASE: Record<SampleSet, number> = { piano: 0.09, organ: 0.06, harpsichord: 0.05, lute: 0.12, flute: 0.08, bassoon: 0.08, violin1: 0.18, violin2: 0.18, viola: 0.18, cello: 0.18, solo: 0.1, solocello: 0.1, recorder: 0.06, italian: 0.05, positive: 0.07 };

const loading = new Map<SampleSet, Promise<Part>>();
const loaded = new Map<Voice, Instrument>();

/** The instrument if it is ready. */
export const readyInstrument = (voice: Voice) => loaded.get(voice);

export async function loadInstrument(voice: Voice, ctx: BaseAudioContext): Promise<Instrument> {
  const have = loaded.get(voice);
  if (have) return have;
  const get = (set: SampleSet) => {
    let p = loading.get(set);
    if (!p) loading.set(set, (p = load(set, ctx)));
    return p;
  };
  const parts = await Promise.all(setsOf(voice).map(get));
  const inst: Instrument = { voice, parts: Object.fromEntries(parts.map((p) => [p.set, p])) };
  loaded.set(voice, inst);
  if (voice === 'ensemble') void (async () => {
    for (const set of Object.keys(STAND_IN) as SampleSet[]) { const p = await get(set); if (p.samples) inst.parts[set] = p; }
  })();
  return inst;
}

async function load(set: SampleSet, ctx: BaseAudioContext): Promise<Part> {
  try {
    const recording = async (folder: string, midi: number, take = '') => {
      const r = await fetch(`samples/${folder}/${midi}${take}.mp3`);
      if (!r.ok) throw new Error(`${r.status}`);
      return { midi, buffer: await ctx.decodeAudioData(await r.arrayBuffer()) };
    };
    const [samples, short] = await Promise.all([
      Promise.all(SAMPLES[set].map(async ([midi, from, to]): Promise<Sample> => ({ ...(await recording(set, midi)), ...(to ? { loop: [from!, to] as [number, number] } : {}) }))),
      Promise.all((SHORT[set] ?? []).flatMap(([midi, takes]) => [...'abcd'].slice(0, takes).map((take) => recording(`short-${set}`, midi, take)))),
    ]);
    return { set, samples, short };
  } catch (e) {
    console.warn('samples missing, using the synthesiser', set, e);
    return { set, samples: null };
  }
}

/** The sample recorded closest to a note. */
export function closest<T extends { midi: number }>(samples: T[], midi: number): T {
  return samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
}

const waves = new WeakMap<BaseAudioContext, Map<SampleSet, PeriodicWave>>();
function wave(ctx: BaseAudioContext, set: SampleSet) {
  let m = waves.get(ctx);
  if (!m) waves.set(ctx, (m = new Map()));
  let w = m.get(set);
  if (!w) m.set(set, (w = ctx.createPeriodicWave(new Float32Array(HARMONICS[set]), new Float32Array(HARMONICS[set].length))));
  return w;
}

/** One note of an instrument with a single sample set; level 1 = a single melody note. */
export function playNote(ctx: BaseAudioContext, out: AudioNode, inst: Instrument, midi: number, at: number, seconds: number, level = 1, free = false) {
  const part = inst.parts[inst.voice as SampleSet];
  if (part) playPart(ctx, out, part, midi, at, seconds, level, free);
}

/** Notes given to several instruments. */
export function playEnsemble(ctx: BaseAudioContext, out: AudioNode, inst: Instrument, played: Played[], at: number, seconds: number, level = 1, free = false) {
  for (const p of played) {
    const part = inst.parts[p.set] ?? inst.parts[STAND_IN[p.set]!];
    if (part) playPart(ctx, out, part, p.midi, at + p.delay, seconds - p.delay, level * p.level, free);
  }
}

/** One note of a written voice; `free`: with the small differences of people playing together. */
export function playInRole(ctx: BaseAudioContext, out: AudioNode, inst: Instrument, midi: number, role: Role, at: number, seconds: number, level = 1, by?: Continuo, hand?: { notes: number[]; seconds: number; level: number }, player?: Player, free = false) {
  if (inst.voice === 'strings' || inst.voice === 'ensemble') playEnsemble(ctx, out, inst, playedInRole(midi, role, inst.voice, by, !hand, player), at, seconds, level, free);
  else playNote(ctx, out, inst, midi, at, seconds, level, free);
  if (inst.voice === 'ensemble' && hand) playEnsemble(ctx, out, inst, chordal(hand.notes, by ?? 'harpsichord'), at, hand.seconds, hand.level, free);
}

/** How loud a note is when the bass is to stand out. */
export const inFront = (midi: number, notes: number[]) => (midi === Math.min(...notes) ? 1.4 : 0.35);

/** A chord; `front`: the bass stands out; `hand` is what this returned for the chord before (the ensemble's harpsichord moves little). */
export function playChord(ctx: BaseAudioContext, out: AudioNode, inst: Instrument, notes: number[], at: number, seconds: number, hand: number[] = [], front = false): number[] {
  const weighed = (list: Played[]) => (front ? list.map((p) => ({ ...p, level: p.level * inFront(p.midi, notes) })) : list);
  if (inst.voice === 'strings') {
    playEnsemble(ctx, out, inst, weighed(strings(notes)), at, seconds, notes.length > 1 ? 0.65 : 1);
    return hand;
  }
  if (inst.voice !== 'ensemble') {
    for (const midi of notes) playNote(ctx, out, inst, midi, at, seconds, (notes.length > 1 ? 0.65 : 1) * (front ? inFront(midi, notes) : 1));
    return hand;
  }
  const o = orchestrate(notes, hand);
  playEnsemble(ctx, out, inst, weighed(o.played), at, seconds, notes.length > 1 ? 0.65 : 1);
  return o.hand;
}

const voiced = new WeakMap<AudioBuffer, number>();
/** Seconds until a bowed sample has its full sound; long notes swell, but quick ones would be over before that. */
function onset(buffer: AudioBuffer): number {
  const known = voiced.get(buffer);
  if (known !== undefined) return known;
  const x = buffer.getChannelData(0), size = Math.round(buffer.sampleRate / 50), power: number[] = [];
  for (let i = 0; i + size <= Math.min(x.length, buffer.sampleRate * 1.5); i += size) power.push(x.subarray(i, i + size).reduce((n, y) => n + y * y, 0));
  // 70 % of the loudest moment
  const at = Math.max(0, power.findIndex((p) => p >= 0.49 * Math.max(...power))) / 50;
  voiced.set(buffer, at);
  return at;
}

/** Differences between -1 and 1 for one note of an instrument, the same every time. */
export function chance(set: SampleSet, midi: number, at: number): (i: number) => number {
  const seed = midi * 7919 + set.length * 104729 + set.charCodeAt(set.length - 1) * 1299709 + Math.round(at * 1000) * 15485863;
  return (i) => { const x = Math.sin((seed % 1e6) + i * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
}
/** Seconds that an instrument is early or late, share of the level, cents. */
const FREE = { at: 0.006, level: 0.07, cents: 4 };

const before = new WeakMap<BaseAudioContext, Map<SampleSet, Sample>>();
/** One of the short takes for a note, never the same one twice in a row: the nearest, if there are several, otherwise neighbours. */
export function another<T extends { midi: number }>(samples: T[], midi: number, last: T | undefined, r: number): T {
  const nearest = closest(samples, midi).midi, own = samples.filter((s) => s.midi === nearest);
  const near = own.length > 1 ? own : samples.filter((s) => Math.abs(s.midi - midi) <= 2);
  const fresh = near.filter((s) => s !== last);
  return fresh[Math.min(fresh.length - 1, Math.floor(r * fresh.length))] ?? own[0];
}

/** A short stroke; seconds until it gives way to a longer sound. */
function stroke(ctx: BaseAudioContext, out: AudioNode, set: SampleSet, short: Sample[], midi: number, cents: number, at: number, seconds: number, loud: number, release: number) {
  let last = before.get(ctx);
  if (!last) before.set(ctx, (last = new Map()));
  const s = another(short, midi, last.get(set), (chance(set, midi, at)(5) + 1) / 2);
  last.set(set, s);
  const n = ctx.createBufferSource(), g = ctx.createGain();
  n.buffer = s.buffer;
  n.playbackRate.value = 2 ** ((midi - s.midi + cents / 100) / 12);
  g.gain.setValueAtTime(loud, at);
  g.gain.setTargetAtTime(0, at + seconds, release);
  n.connect(g).connect(out);
  n.start(at);
  n.stop(at + seconds + 8 * release);
}
/** Notes up to this length are a single short one; longer ones only begin with it. */
const STROKE: Partial<Record<SampleSet, number>> = { solo: 0.17, solocello: 0.24, recorder: 0.17, flute: 0.14, bassoon: 0.27 };

function playPart(ctx: BaseAudioContext, out: AudioNode, { set, samples, short }: Part, midi: number, at: number, seconds: number, level: number, free = false) {
  if (level < 5e-4) return;
  const by = free ? chance(set, midi, at) : () => 0;
  at = Math.max(0, at + by(1) * FREE.at);
  level *= 1 + by(2) * FREE.level;
  const end = at + Math.max(0.05, seconds), bowed = !!SHORT[set], struck = free && !!short?.some((s) => Math.abs(s.midi - midi) <= 3);
  if (struck) {
    const most = STROKE[set] ?? 0.3, brief = seconds <= most;
    // a little earlier, because the strokes take a moment to sound
    stroke(ctx, out, set, short!, midi, by(4) * FREE.cents, Math.max(0, at - 0.02), brief ? seconds : most / 3, level * GAIN[set] * (STRUCK[set] ?? 0.85), brief ? Math.max(0.04, seconds * 0.35) : 0.07);
    if (brief) return;
  }
  const g = ctx.createGain();
  g.connect(out);
  if (samples) {
    // quick notes also borrow the recording next to theirs, so that repeated ones differ
    const own = closest(samples, midi), other = free && seconds < 0.4 && by(3) > 0 && samples.length > 2 ? closest(samples.filter((x) => x !== own), midi) : own;
    const s = Math.abs(other.midi - midi) <= 3 ? other : own;
    const n = ctx.createBufferSource();
    n.buffer = s.buffer;
    n.playbackRate.value = 2 ** ((midi - s.midi + (by(4) * FREE.cents) / 100) / 12);
    if (s.loop) { n.loop = true; [n.loopStart, n.loopEnd] = s.loop; }
    const loud = level * GAIN[set], slow = bowed;
    // short notes of the strings and the bassoon start inside the sample, with an attack of their own
    const skip = slow ? onset(s.buffer) * (struck ? 1 : Math.min(1, Math.max(0, (1.2 - seconds) / 0.6))) : 0;
    if (struck) {
      // silent from its very beginning: a gain is 1 until its first change
      g.gain.setValueAtTime(0, at);
      g.gain.setValueAtTime(0, at + 0.03);
      g.gain.linearRampToValueAtTime(loud, at + 0.03 + (STROKE[set] ?? 0.3) * 0.43);
    } else if (skip) {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * 1.15, at + 0.02);
      g.gain.setTargetAtTime(loud, at + 0.02, 0.04);
    } else g.gain.setValueAtTime(loud, at);
    const release = bowed ? Math.min(RELEASE[set], Math.max(0.04, seconds * 0.35)) : RELEASE[set];
    g.gain.setTargetAtTime(0, end - 0.02, release);
    n.connect(g);
    n.start(at, skip);
    n.stop(end + Math.min(1.2, 8 * release));
    return;
  }
  const o = ctx.createOscillator();
  const f = 440 * 2 ** ((midi - 69) / 12), peak = level * 0.35, held = !['piano', 'harpsichord', 'lute'].includes(set);
  o.setPeriodicWave(wave(ctx, set));
  o.frequency.value = f;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + (held ? 0.02 : 0.004));
  // piano-like decay, faster for high notes
  if (!held) g.gain.setTargetAtTime(peak * 0.25, at + 0.004, set === 'harpsichord' ? 0.25 : 0.5 * (440 / Math.max(110, f)) ** 0.3);
  g.gain.setTargetAtTime(0, end - 0.02, RELEASE[set]);
  o.connect(g);
  o.start(at);
  o.stop(end + 0.6);
}

/** Where notes go: a soft limiter, so that full chords do not clip. */
const HALL = 1.3;
/** A small hall: fading noise, darker towards the end. The same one every time. */
const halls = new Map<number, AudioBuffer>();
function hall(ctx: BaseAudioContext): AudioBuffer {
  const have = halls.get(ctx.sampleRate);
  if (have) return have;
  const b = ctx.createBuffer(2, Math.round(HALL * ctx.sampleRate), ctx.sampleRate);
  let seed = 1;
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c);
    let soft = 0;
    for (let i = 0; i < x.length; i++) {
      seed = (seed * 16807) % 2147483647;
      const t = i / x.length;
      soft += (seed / 1073741823.5 - 1 - soft) * (0.5 - 0.35 * t);
      x[i] = i < 0.012 * ctx.sampleRate ? 0 : soft * 10 ** (-3 * t);
    }
  }
  halls.set(ctx.sampleRate, b);
  return b;
}

/** The strings and the ensemble play in a small hall. */
export function inHall(ctx: BaseAudioContext, out: AudioNode, voice?: Voice): AudioNode {
  if (voice !== 'strings' && voice !== 'ensemble') return out;
  const input = ctx.createGain(), room = ctx.createConvolver(), clear = ctx.createBiquadFilter(), wet = ctx.createGain();
  room.buffer = hall(ctx);
  // the hall leaves the bass alone
  clear.type = 'highpass';
  clear.frequency.value = 220;
  wet.gain.value = 0.3;
  input.connect(out);
  input.connect(clear).connect(room).connect(wet).connect(out);
  return input;
}

/** Everything goes through here. */
export function output(ctx: BaseAudioContext, volume = 0.9, voice?: Voice): { input: AudioNode; gain: GainNode } {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  comp.connect(gain).connect(ctx.destination);
  return { input: inHall(ctx, comp, voice), gain };
}
