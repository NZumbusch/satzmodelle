// Plays notes with recorded instruments (public/samples), live or into an offline render, always with real short
// strokes and with the small differences of people playing together. If samples cannot be loaded, a synthesiser plays.
import { chordal, orchestrate, playedInRole, strings, type Continuo, type Played, type Player, type Role } from './ensemble';
import { SAMPLES, SHORT, type SampleSet } from './sampledata';
import { getSound } from './db';
import { roomForSamples } from './quality';
import { roomOf } from './room';
import { hallReady, hasHall, loadHall, type Stage } from './stage';

/** what the user chooses; strings and the ensemble combine several sample sets */
export type Voice = 'piano' | 'organ' | 'strings' | 'harpsichord' | 'ensemble';
export const VOICES: Voice[] = ['piano', 'organ', 'strings', 'harpsichord', 'ensemble'];
const SECTIONS: SampleSet[] = ['cello', 'viola', 'violin2', 'violin1', 'violone'];
/** What a cadence needs, before anything is known about the music. */
const setsOf = (v: Voice): SampleSet[] => (v === 'strings' ? SECTIONS : v === 'ensemble' ? [...SECTIONS, 'harpsichord', 'flute'] : [v]);

interface Sample { midi: number; buffer: AudioBuffer; loop?: [number, number] }
/** null = synthesised */
interface Part { set: SampleSet; /** the piano sound it was loaded for */ own?: string; /** seconds in which its notes end, if not the usual */ release?: number; /** tuned unevenly, like the old instruments */ uneven?: boolean; /** recordings of softer strokes, each for notes below a strength, softest first */ softer?: { below: number; samples: Sample[] }[]; samples: Sample[] | null; /** short strokes */ short?: Sample[] }
export interface Instrument { voice: Voice; parts: Partial<Record<SampleSet, Part>> }

const BOWED = [0, 1, 0.6, 0.4, 0.25, 0.15, 0.1];
const HARMONICS: Record<SampleSet, number[]> = {
  piano: [0, 1, 0.45, 0.22, 0.12, 0.06, 0.03],
  harpsichord: [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1],
  lute: [0, 1, 0.5, 0.3, 0.15, 0.08],
  organ: [0, 1, 0.6, 0.15, 0.3, 0.05, 0.12],
  violin1: BOWED, violin2: BOWED, viola: BOWED, cello: BOWED, violone: BOWED, solo: BOWED, solocello: BOWED,
  recorder: [0, 1, 0.15, 0.1, 0.02], italian: [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.22, 0.15, 0.1], positive: [0, 1, 0.5, 0.15, 0.25],
  flute: [0, 1, 0.3, 0.1, 0.04],
  bassoon: [0, 0.6, 1, 0.8, 0.5, 0.3, 0.15],
};
/** Makes all instruments about as loud to the ear (measured with the weighting of ITU-R BS.1770), the keyboards a little softer; seconds a note takes to end. */
const GAIN: Record<SampleSet, number> = { piano: 1.7, organ: 0.8, harpsichord: 1.2, lute: 1.2, flute: 2, bassoon: 1.5, violin1: 1.4, violin2: 1.35, viola: 1.4, cello: 1.4, violone: 1.4, solo: 1.45, solocello: 1.7, recorder: 3.3, italian: 1.2, positive: 1.6 };
/** The short notes, compared with the long ones. */
const STRUCK: Partial<Record<SampleSet, number>> = { solo: 1, solocello: 1, recorder: 0.95, flute: 1.5, bassoon: 1.5 };
const RELEASE: Record<SampleSet, number> = { piano: 0.09, organ: 0.06, harpsichord: 0.05, lute: 0.12, flute: 0.08, bassoon: 0.08, violin1: 0.18, violin2: 0.18, viola: 0.18, cello: 0.18, violone: 0.2, solo: 0.1, solocello: 0.1, recorder: 0.06, italian: 0.05, positive: 0.07 };

/** What is loaded; the instruments played last are at the end. */
const loading = new Map<SampleSet, Promise<Part>>(), loaded = new Map<SampleSet, Part>();
const bytes = (p: Part) => [...(p.samples ?? []), ...(p.softer ?? []).flatMap((x) => x.samples), ...(p.short ?? [])].reduce((n, x) => n + x.buffer.length * x.buffer.numberOfChannels * 4, 0);
/** The piano sound: '' = the one of the app, otherwise one the user imported (sounds.ts). */
let piano = '';
export const pianoSound = () => piano;
/** `again`: its recordings may have changed. */
export function choosePiano(id: string, again = false) {
  if (id === piano && !again) return;
  piano = id;
  loading.delete('piano');
  loaded.delete('piano');
}
const current = (p: Part) => p.set !== 'piano' || p.own === piano;
/** Lets go of instruments that have not played for a while. */
function tidy(needed: SampleSet[]) {
  let sum = 0;
  for (const [set, part] of [...loaded].reverse()) {
    sum += bytes(part);
    if (sum > roomForSamples() && !needed.includes(set)) {
      loaded.delete(set);
      loading.delete(set);
    }
  }
}

function assembled(voice: Voice, sets: SampleSet[]): Instrument | null {
  const parts = sets.map((set) => loaded.get(set));
  if (!parts.every((p) => !!p)) return null;
  for (const p of parts) { loaded.delete(p.set); loaded.set(p.set, p); }
  return { voice, parts: Object.fromEntries(parts.map((p) => [p.set, p])) };
}

/** The instrument if it is ready. */
export const readyInstrument = (voice: Voice, ctx: BaseAudioContext, sets = setsOf(voice), room = roomOf()) => (hasHall(voice) && !hallReady(ctx, room.hall) ? null : assembled(voice, sets));

/** Loads what an instrument needs; `sets`: only the players of some music, see `playersOf` in clips.ts. */
export async function loadInstrument(voice: Voice, ctx: BaseAudioContext, sets = setsOf(voice), room = roomOf()): Promise<Instrument> {
  const parts = await Promise.all([...sets.map((set) => {
    let p = loading.get(set);
    if (!p) loading.set(set, (p = load(set, ctx)));
    return p;
  }), ...(hasHall(voice) ? [loadHall(ctx, room.hall)] : [])]);
  const mine = parts.slice(0, sets.length) as Part[], inst: Instrument = { voice, parts: Object.fromEntries(mine.map((p) => [p.set, p])) };
  // another piano sound may have been chosen meanwhile
  for (const p of mine) if (current(p)) { loaded.delete(p.set); loaded.set(p.set, p); loading.set(p.set, Promise.resolve(p)); }
  tidy(sets);
  return inst;
}

async function load(set: SampleSet, ctx: BaseAudioContext): Promise<Part> {
  const own = set === 'piano' ? piano : undefined;
  if (own) {
    try {
      const sound = await getSound(own), notes = sound?.notes ?? [];
      const decoded = await Promise.all(notes.map(async ({ midi, blob, soft = 0 }) => ({ soft, midi, buffer: await ctx.decodeAudioData(await blob.arrayBuffer()) })));
      const stroke = (soft: number): Sample[] => decoded.filter((x) => x.soft === soft).map(({ midi, buffer }) => ({ midi, buffer }));
      if (notes.length) return { set, own, softer: sound!.touch?.map((below, i) => ({ below, samples: stroke(i + 1) })), release: sound!.release, uneven: sound!.tuning === 'vallotti', samples: stroke(0) };
    } catch (e) {
      console.warn('piano sound not readable, using the one of the app', e);
    }
  }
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
    return { set, own, samples, short };
  } catch (e) {
    console.warn('samples missing, using the synthesiser', set, e);
    // the next passage tries again
    setTimeout(() => { loading.delete(set); loaded.delete(set); }, 0);
    return { set, own, samples: null };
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

/** What a player does with a note, see LineNote; `seat`: sits with these players. */
export interface How { slur?: boolean; bound?: number; force?: number; ring?: boolean; seat?: SampleSet }
/** One note of an instrument with a single sample set; level 1 = a single melody note. */
function playNote(ctx: BaseAudioContext, out: Stage, inst: Instrument, midi: number, at: number, seconds: number, level = 1, how: How = {}) {
  const part = inst.parts[inst.voice as SampleSet];
  if (part) playPart(ctx, out, part, midi, at, seconds, level, how);
}

/** Notes given to several instruments. */
export function playEnsemble(ctx: BaseAudioContext, out: Stage, inst: Instrument, played: Played[], at: number, seconds: number, level = 1, how: How = {}) {
  for (const p of played) {
    const part = inst.parts[p.set];
    if (part) playPart(ctx, out, part, p.midi, at + p.delay, seconds - p.delay, level * p.level, { ...how, seat: p.seat });
  }
}

/** One note of a written voice. */
export function playInRole(ctx: BaseAudioContext, out: Stage, inst: Instrument, midi: number, role: Role, at: number, seconds: number, level = 1, by?: Continuo, hand?: { notes: number[]; seconds: number; level: number; broken?: boolean }, player?: Player, how: How = {}) {
  if (inst.voice === 'strings' || inst.voice === 'ensemble') playEnsemble(ctx, out, inst, playedInRole(midi, role, inst.voice, by, !hand, player), at, seconds, level, how);
  else playNote(ctx, out, inst, midi, at, seconds, level, how);
  if (inst.voice === 'ensemble' && hand) playEnsemble(ctx, out, inst, chordal(hand.notes, by ?? 'harpsichord', hand.broken), at, hand.seconds, hand.level);
}

/** How loud a note is when the bass is to stand out. */
const inFront = (midi: number, notes: number[]) => (midi === Math.min(...notes) ? 1.4 : 0.35);

/** A chord; `front`: the bass stands out; `hand` is what this returned for the chord before (the ensemble's harpsichord moves little). */
export function playChord(ctx: BaseAudioContext, out: Stage, inst: Instrument, notes: number[], at: number, seconds: number, hand: number[] = [], front = false): number[] {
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
/** Cents for each note from C on, with a at its usual height: the tuning of Vallotti, in which the thirds of the common keys are purer than on a modern piano. */
const VALLOTTI = [5.9, 0, 2, 3.9, -2, 7.8, -2, 3.9, 2, 0, 5.9, -3.9];
/** The modern keyboards alone are tuned evenly; an imported fortepiano may be tuned like the old instruments. */
const tuned = (set: SampleSet, midi: number, uneven = false) => (!uneven && (set === 'piano' || set === 'organ') ? 0 : VALLOTTI[((midi % 12) + 12) % 12]);
/** Seconds that an instrument is early or late, share of the level, cents. */
const FREE = { at: 0.008, level: 0.07, cents: 6 };
/** A group is several players who are never quite together: so many desks, each up to so many seconds late. */
const DESKS: Partial<Record<SampleSet, number>> = { violin1: 3, violin2: 3, viola: 2, cello: 2 }, LATE = 0.022;
/** Cents by which a held note wanders, and a soloist's vibrato, which only comes to longer notes after a while. */
const WANDER = 7, VIBRATO = { sets: ['solo', 'solocello'] as SampleSet[], cents: 9, hertz: 5.4, from: 0.6, after: 0.3 };
function wander(set: SampleSet, seconds: number, by: (i: number) => number): Float32Array {
  const rate = 40, c = new Float32Array(Math.max(3, Math.ceil(seconds * rate))), sings = VIBRATO.sets.includes(set) && seconds > VIBRATO.from;
  let from = 0, to = 0;
  for (let i = 0; i < c.length; i++) {
    const step = i % 3, t = i / rate;
    if (!step) { from = to; to = to * 0.7 + by(30 + i) * 0.7; }
    c[i] = WANDER * (from + ((to - from) * step) / 3) + (sings ? VIBRATO.cents * Math.min(1, Math.max(0, (t - VIBRATO.after) / 0.4)) * Math.sin(2 * Math.PI * VIBRATO.hertz * (1 + by(7) * 0.08) * t) : 0);
  }
  return c;
}
/** Share by which the strength of a stroke varies. */
const TOUCH = 0.08;
/** Fixed pitch: only strings and winds are never quite in tune. */
const KEYS: SampleSet[] = ['piano', 'organ', 'harpsichord', 'italian', 'positive', 'lute'];

const before = new WeakMap<BaseAudioContext, Map<SampleSet, Sample[]>>();
/** One of the short takes for a note, none of the last two again: the nearest, if there are at least three, otherwise neighbours too. */
export function another<T extends { midi: number }>(samples: T[], midi: number, last: T[], r: number): T {
  const nearest = closest(samples, midi).midi, own = samples.filter((s) => s.midi === nearest);
  const near = own.length > 2 ? own : samples.filter((s) => s.midi === nearest || Math.abs(s.midi - midi) <= 2);
  const fresh = near.filter((s) => !last.slice(near.length > 2 ? -2 : -1).includes(s));
  return fresh[Math.min(fresh.length - 1, Math.floor(r * fresh.length))] ?? own[0];
}

/** A short stroke; seconds until it gives way to a longer sound. */
function stroke(ctx: BaseAudioContext, out: AudioNode, set: SampleSet, short: Sample[], midi: number, cents: number, at: number, seconds: number, loud: number, release: number) {
  let last = before.get(ctx);
  if (!last) before.set(ctx, (last = new Map()));
  const s = another(short, midi, last.get(set) ?? [], (chance(set, midi, at)(5) + 1) / 2);
  last.set(set, [...(last.get(set) ?? []), s].slice(-2));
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
const STROKE: Partial<Record<SampleSet, number>> = { solo: 0.17, solocello: 0.24, recorder: 0.17, flute: 0.14, bassoon: 0.27, violone: 0.35 };
/** Seconds a stroke begins before the beat, because it takes a moment to sound. */
const EARLY: Partial<Record<SampleSet, number>> = { violone: 0.045 };

/** Strings and winds get brighter when they are played louder: above 2 kHz about half a dB more for each dB, in recordings from pp to ff (University of Iowa: violin, cello, flute). */
const BRIGHTER = 0.55;
/** Each stroke bites and then relaxes: so many dB brighter at its beginning and darker after it, in so many seconds; bound notes hardly. In recordings the edge of the sound comes and goes with the notes, in samples it stays. */
const BITE = { from: 8, to: -3.2, seconds: 0.07, bound: 0.25 };
function coloured(ctx: BaseAudioContext, seat: AudioNode, force: number, at: number, slur = false): AudioNode {
  const f = ctx.createBiquadFilter(), usual = force * BRIGHTER, much = slur ? BITE.bound : 1;
  f.type = 'highshelf';
  f.frequency.value = 1800;
  // once for 128 samples is fine enough, and much less work
  f.gain.automationRate = 'k-rate';
  f.gain.setValueAtTime(usual + BITE.from * much, Math.max(0, at - 0.02));
  f.gain.setTargetAtTime(usual + BITE.to * much, at + 0.03, BITE.seconds);
  f.connect(seat);
  return f;
}
/**
 * The noise of bow and breath. The samples have been cleaned of it, and without it the overtones stand still like those
 * of an organ. Share of the level, set by comparison with the eleven recordings: strongest between so many hertz (higher
 * for the violins), and twice as strong when a stroke begins.
 */
const NOISE = { from: 360, to: 2000, violins: 1.5, start: 2, group: 0.003, soloists: { solo: 0.011, solocello: 0.007, recorder: 0.0045, flute: 0.005, bassoon: 0.005 } as Partial<Record<SampleSet, number>> };
const noises = new Map<string, AudioBuffer>();
/** Three seconds of it, the same every time. */
function noise(ctx: BaseAudioContext, higher: number): AudioBuffer {
  const id = `${ctx.sampleRate} ${higher}`, known = noises.get(id);
  if (known) return known;
  const hiss = ctx.createBuffer(1, 3 * ctx.sampleRate, ctx.sampleRate);
  const x = hiss.getChannelData(0), part = (hertz: number) => 1 - Math.exp((-2 * Math.PI * hertz * higher) / ctx.sampleRate), high = part(NOISE.to), low = part(NOISE.from);
  let seed = 1, a = 0, b = 0, c = 0, power = 0;
  for (let i = 0; i < x.length; i++) {
    seed = (seed * 16807) % 2147483647;
    a += high * (seed / 1073741823.5 - 1 - a);
    b += high * (a - b);
    c += low * (b - c);
    x[i] = b - c;
    power += x[i] ** 2;
  }
  const loud = Math.sqrt(power / x.length);
  for (let i = 0; i < x.length; i++) x[i] /= loud;
  noises.set(id, hiss);
  return hiss;
}
function rustle(ctx: BaseAudioContext, seat: AudioNode, at: number, seconds: number, loud: number, slur: boolean, by: (i: number) => number, violin: boolean) {
  const n = ctx.createBufferSource(), g = ctx.createGain();
  n.buffer = noise(ctx, violin ? NOISE.violins : 1);
  n.loop = true;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(loud * (slur ? 1 : NOISE.start), at + 0.015);
  g.gain.setTargetAtTime(loud, at + 0.02, 0.05);
  g.gain.setTargetAtTime(0, at + Math.max(0.05, seconds) - 0.02, 0.05);
  n.connect(g).connect(seat);
  n.start(at, (by(11) + 1) * 1.4);
  n.stop(at + seconds + 0.35);
}
/** Notes up to so many seconds are single strokes: by this share they become softer, the low instruments more, so that the bass stays clear in the hall. */
const STROKES = 0.9, EASE = { low: 0.6, others: 0.45, seconds: 0.18 }, LOW: SampleSet[] = ['cello', 'solocello', 'violone', 'bassoon'];
/** A bound note begins this much on the way back to the one before, and arrives after so many seconds. */
const SLIDE = { share: 0.4, seconds: 0.03 };
/** Long notes grow by so much towards their middle and give it back; the last ones take so many seconds to end. */
const SWELL = 0.16, RING = 0.4;

function playPart(ctx: BaseAudioContext, out: Stage, part: Part, midi: number, at: number, seconds: number, level: number, how: How = {}) {
  if (level < 5e-4) return;
  const places = Array.from({ length: DESKS[part.set] ?? 1 }, (_, desk) => out(how.seat ?? part.set, desk)).filter((x) => !!x);
  places.forEach((place, desk) => playDesk(ctx, place, part, midi, at, seconds, level / Math.sqrt(places.length), how, desk, places.length));
}

function playDesk(ctx: BaseAudioContext, place: AudioNode, { set, samples: usual, short, release: dies, uneven, softer }: Part, midi: number, at: number, seconds: number, level: number, { slur, bound = 0, force = 0, ring }: How, desk: number, desks: number) {
  const keys = KEYS.includes(set), own = chance(set, midi, at), by = (i: number) => own(i + desk * 211), cents = tuned(set, midi, uneven) + (keys ? 0 : by(4) * FREE.cents);
  at = Math.max(0, at + by(1) * FREE.at + (desk ? Math.abs(by(9)) * LATE : 0));
  level *= 1 + by(2) * FREE.level;
  // a softly struck string has a rounder tone; no two strokes are quite the same
  const strength = (level / 0.65) * (1 + by(5) * TOUCH), samples = softer?.find((x) => strength < x.below)?.samples ?? usual;
  const seat = keys || !samples ? place : coloured(ctx, place, force, at, slur);
  // one for the whole group
  if (samples && !keys && !desk) rustle(ctx, seat, at, seconds, level * Math.sqrt(desks) * GAIN[set] * (NOISE.soloists[set] ?? NOISE.group), !!slur, by, set === 'solo' || set === 'violin1' || set === 'violin2');
  const end = at + Math.max(0.05, seconds), bowed = !!SHORT[set], struck = !slur && !!short?.some((s) => Math.abs(s.midi - midi) <= 3);
  if (struck) {
    const most = STROKE[set] ?? 0.3, brief = seconds <= most;
    stroke(ctx, seat, set, short!, midi, cents, Math.max(0, at - (EARLY[set] ?? 0.02)), brief ? seconds : most / 3, level * GAIN[set] * (STRUCK[set] ?? 0.85), brief ? Math.max(0.04, seconds * 0.35) : 0.07);
    if (brief) return;
  }
  const g = ctx.createGain();
  g.connect(seat);
  if (samples) {
    // quick notes also borrow the recording next to theirs, so that repeated ones differ
    const nearest = closest(samples, midi), other = (desk % 2 || (seconds < 0.4 && by(3) > 0)) && samples.length > 2 ? closest(samples.filter((x) => x !== nearest), midi) : nearest;
    const s = Math.abs(other.midi - midi) <= 3 ? other : nearest;
    const n = ctx.createBufferSource();
    n.buffer = s.buffer;
    n.playbackRate.value = 2 ** ((midi - s.midi + cents / 100) / 12);
    if (s.loop) { n.loop = true; [n.loopStart, n.loopEnd] = s.loop; }
    const loud = level * GAIN[set], slow = bowed;
    // short notes of the strings and the bassoon start inside the sample, with an attack of their own
    const skip = slow ? onset(s.buffer) * (struck || slur ? 1 : Math.min(1, Math.max(0, (1.2 - seconds) / 0.6))) : 0;
    if (struck) {
      // silent from its very beginning: a gain is 1 until its first change
      g.gain.setValueAtTime(0, at);
      g.gain.setValueAtTime(0, at + 0.03);
      g.gain.linearRampToValueAtTime(loud, at + 0.03 + (STROKE[set] ?? 0.3) * 0.43);
    } else if (slur) {
      // the bow or the breath goes on: no attack, and the note before fades below it
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud, at + 0.035);
    } else if (skip) {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * 1.15, at + 0.02);
      g.gain.setTargetAtTime(loud, at + 0.02, 0.04);
    } else g.gain.setValueAtTime(loud, at);
    // a stroke of middle length speaks and then lets go
    if (!keys && !slur && seconds > 0.17 && seconds <= STROKES) g.gain.setTargetAtTime(loud * (1 - (LOW.includes(set) ? EASE.low : EASE.others)), at + 0.03 + (struck ? (STROKE[set] ?? 0.3) * 0.43 : 0.03), EASE.seconds);
    if (bowed && seconds > STROKES) {
      const calm = at + 0.3;
      g.gain.setTargetAtTime(loud * (1 + SWELL), calm, seconds * 0.18);
      g.gain.setTargetAtTime(loud * (1 - SWELL / 2), at + seconds * 0.6, seconds * 0.18);
    }
    const release = ring && !keys ? RING : bowed ? Math.min(RELEASE[set] * (seconds > STROKES ? 1 : 0.5), Math.max(0.04, seconds * 0.35)) : dies ?? RELEASE[set];
    g.gain.setTargetAtTime(0, end - 0.02, release);
    const usual = n.playbackRate.value, slide = slur && !keys && bound ? SLIDE.seconds : 0;
    if (slide) {
      n.playbackRate.setValueAtTime(usual * 2 ** ((bound * SLIDE.share) / 12), at);
      n.playbackRate.linearRampToValueAtTime(usual, at + slide);
    }
    if (!keys && seconds > 0.2) n.playbackRate.setValueCurveAtTime(wander(set, seconds + 0.3, by).map((c) => usual * 2 ** (c / 1200)), at + slide, seconds + 0.3);
    n.connect(g);
    n.start(at, skip);
    n.stop(end + Math.min(Math.max(1.2, 6 * release), 8 * release));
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
