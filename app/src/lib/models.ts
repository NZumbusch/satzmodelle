// Hearing Satzmodelle: a model from the tonic with a cadence at its end. Asked are its name and the bass.
// Pure: the models as steps of the scale, the questions, the lines to play and the answers.
import type { Room } from './room';
import type { Continuo, Role, Player } from './ensemble';
import type { Key } from './keys';
import type { Phrase } from './phrases';
import { leadIn, type Step } from './leadin';
import { share, shuffle, type Need, type Random } from './need';
import { NATURAL, SCALES, type SpelledKey } from './sequences';

/** From simple to hard; in this order further models are suggested. */
export const MODELS = ['fifths7', 'parallel', 'fauxbourdon', 'up56', 'fifths65', 'down76', 'monte', 'parallelSus', 'fifths2'] as const;
export type ModelId = (typeof MODELS)[number];
export const TEMPI = { slow: 1.3, medium: 0.85, fast: 0.55 } as const;
export type Tempo = keyof typeof TEMPI;

/** Steps count from the tonic in the bass (0), 7 = an octave higher; .5 = the semitone between two steps: a raised step in the bass, a lowered one (the seventh of an applied dominant) above it. */
interface Chord { bass: number; upper: number[]; /** the dominant: leading note in minor */ dominant?: boolean }
const c = (bass: number, ...upper: number[]): Chord => ({ bass, upper });
const V = (bass: number, ...upper: number[]): Chord => ({ bass, upper, dominant: true });
/** II6 – V – I after a chord on step 2 */
const CLOSE = [c(3, 12, 15), V(4, 13, 15), c(0, 14, 16)];
/** II6/5 – V – I after a low tonic chord, with a third upper voice */
const CLOSE_LOW = [c(3, 7, 8, 12), V(4, 6, 8, 11), c(0, 7, 9, 11)];

const CHORDS: Record<ModelId, Chord[]> = {
  // descending fifths, guide notes in the upper voices
  fifths7: [c(7, 11, 16), c(3, 12, 16), c(6, 12, 15), c(2, 11, 15), c(5, 11, 14), c(1, 10, 14), V(4, 10, 13), c(0, 9, 14)],
  fifths65: [c(7, 11, 16), c(5, 10, 16), c(6, 10, 15), c(4, 9, 15), c(5, 9, 14), c(3, 8, 14), V(4, 8, 13), c(0, 9, 14)],
  // each bass note becomes the seventh and resolves down
  fifths2: [c(7, 14, 16), c(7, 15, 17), c(6, 15, 18), c(6, 14, 16), c(5, 14, 17), c(5, 13, 15), c(4, 13, 16), c(4, 12, 14), c(3, 12, 15), c(3, 11, 13), c(2, 11, 14), ...CLOSE],
  fauxbourdon: [c(7, 14, 18), c(6, 15, 18), c(5, 14, 17), c(4, 13, 16), c(3, 12, 15), c(2, 11, 14), ...CLOSE],
  down76: [c(7, 14, 18), c(7, 16, 19), c(6, 15, 19), c(6, 15, 18), c(5, 14, 18), c(5, 14, 17), c(4, 13, 17), c(4, 13, 16), c(3, 12, 16), c(3, 12, 15), c(2, 11, 15), c(2, 11, 14), ...CLOSE],
  up56: [c(0, 9, 11), c(0, 9, 12), c(1, 10, 12), c(1, 10, 13), c(2, 11, 13), c(2, 11, 14), c(3, 12, 14), c(3, 12, 15), c(4, 13, 15), c(4, 13, 16), c(5, 14, 16), ...CLOSE],
  // two rising steps, each with its own leading note in the bass
  monte: [c(0, 11, 14, 16), c(2, 11, 12.5, 14), c(3, 10, 12, 14), c(3.5, 8, 12, 14), c(4, 8, 11, 13), c(0, 9, 11, 14), c(3, 10, 12, 14), V(4, 8, 11, 13), c(0, 9, 11, 14)],
  parallel: [c(7, 11, 14, 16), c(4, 11, 13, 15), c(5, 9, 12, 14), c(2, 9, 11, 13), c(3, 7, 10, 12), c(0, 7, 9, 11), ...CLOSE_LOW],
  parallelSus: [c(7, 11, 14, 16), c(4, 11, 14, 15), c(4, 11, 13, 15), c(5, 9, 12, 15), c(5, 9, 12, 14), c(2, 9, 12, 13), c(2, 9, 11, 13), c(3, 7, 10, 13), c(3, 7, 10, 12), c(0, 7, 10, 11), c(0, 7, 9, 11), ...CLOSE_LOW],
};
/** In minor its chromatic steps would mean something else. */
const MAJOR_ONLY: ModelId[] = ['monte'];

/** The letter of a step. */
function letter(key: Key, step: number, bass: boolean): number {
  const k = spelled(key), tonic = midi(key, 0);
  return k.l + 7 * Math.round((tonic - NATURAL[k.l]) / 12) + (bass ? Math.floor(step) : Math.ceil(step));
}

function midi(key: Key, step: number, dominant = false): number {
  const whole = Math.floor(step), n = ((whole % 7) + 7) % 7;
  const tonic = 39 + ((key.pc - 3 + 12) % 12); // E flat 2 to D 3
  return tonic + 12 * Math.floor(whole / 7) + SCALES[key.minor ? 'minor' : 'major'][n] + (step > whole ? 1 : 0) + (dominant && key.minor && n === 6 ? 1 : 0);
}

/** A held note; start and length in bass notes. */
export interface LineNote { midi: number; /** letter, see Pitch in sequences.ts */ l: number; start: number; dur: number; role: Role; /** loudness, 1 if left out */ level?: number; /** sounding part of the written length */ gate?: number; /** bound to the note before it, without a new stroke */ slur?: boolean; /** semitones from this note to the one it is bound to */ bound?: number; /** played so many dB more strongly than usual: its level has that already, but loud notes are brighter too */ force?: number; /** the last notes ring on */ ring?: boolean; /** ensemble: what the right hand of the keyboard plays with it, instead of doubling the voices */ hand?: { notes: number[]; dur: number; level?: number; /** clearly broken */ broken?: boolean }; /** who plays the bass in the ensemble */ by?: Continuo; /** semitones it sounds higher than written */ shift?: number; /** the hall and the seats of this passage */ room?: Room; /** ensemble: who leads instead of the flute; in the bass, who joins the cello */ player?: Player; /** trill with this note above */ trill?: number; /** one of the quick notes of such a trill, as it is played; the score writes them as one */ quick?: { midi: number; trill: number } }

/** Tonic letters of the usual spellings, by pitch class. */
const LETTERS = { major: [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6], minor: [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6] };
export const spelled = (key: Key): SpelledKey => ({ l: LETTERS[key.minor ? 'minor' : 'major'][key.pc], pc: key.pc, minor: key.minor });

/** What sounds between two times, from 0 on. */
export const slice = (lines: LineNote[], a: number, b: number): LineNote[] =>
  lines.filter((n) => n.start < b - 1e-6 && n.start + n.dur > a + 1e-6)
    .map((n) => { const start = Math.max(n.start, a); return { ...n, start: start - a, dur: Math.min(n.start + n.dur, b) - start }; });


export interface ModelQuestion {
  model: ModelId;
  key: Key;
  /** degrees of the bass; 4.5 = raised fourth */
  bass: number[];
  lines: LineNote[];
  /** the passage it is hidden in, see hidden.ts */
  phrase?: Phrase;
  /** chords before the model, each as long as one of its bass notes; the time at which it begins */
  lead?: number;
}

const degreeOf = (step: number) => (step % 7) + 1;
const roleOf = (voice: number, voices: number): Role =>
  voice === 0 ? 'bass' : voice === voices - 1 ? 'top' : voice === voices - 2 ? 'alto' : 'tenor';

export function modelQuestion(model: ModelId, key: Key, lead: Step[] = []): ModelQuestion {
  const chords: Chord[] = [...lead, ...CHORDS[model]];
  const bass: number[] = [];
  const lines: LineNote[] = [];
  const last: LineNote[] = [];
  let at = 0;
  chords.forEach((ch, i) => {
    const first = i === 0 || chords[i - 1].bass !== ch.bass;
    if (first && i >= lead.length) bass.push(degreeOf(ch.bass));
    const shared = !first || chords[i + 1]?.bass === ch.bass;
    const dur = shared ? 0.5 : i === chords.length - 1 ? 2 : 1;
    const steps = [ch.bass, ...ch.upper];
    steps.forEach((step, v) => {
      const m = midi(key, step, ch.dominant);
      // a voice that stays is held: that is how a suspension is prepared
      if (last[v]?.midi === m) last[v].dur += dur;
      else lines.push((last[v] = { midi: m, l: letter(key, step, v === 0), start: at, dur, role: roleOf(v, steps.length) }));
    });
    at += dur;
  });
  return { model, key, bass, lines, ...(lead.length ? { lead: lead.length } : {}) };
}
/** The same with other chords before it. */
export const withLead = (model: ModelId, key: Key, r: Random = Math.random) => modelQuestion(model, key, leadIn(model, CHORDS[model][0], key.minor, r));

/** What sounds over one bass note, from 0 on. */
export function overBass(q: ModelQuestion, index: number): LineNote[] {
  const b = q.lines.filter((n) => n.role === 'bass')[index + (q.lead ?? 0)];
  return slice(q.lines, b.start, b.start + b.dur);
}

export interface ModelSettings { models: ModelId[]; bass: boolean; tempo: Tempo; /** ordinary chords may come before the model */ lead?: boolean; /** hidden in a passage with figures; then only the name is asked */ hidden?: boolean }
export const DEFAULT_MODELS: ModelSettings = { models: ['fifths7', 'parallel', 'fauxbourdon'], bass: true, tempo: 'medium' };
export const nextModel = (have: ModelId[]) => MODELS.find((m) => !have.includes(m));

/** Every chosen model about equally often, or with `need` the weak ones more. */
export function modelRound(s: ModelSettings, mode: 'major' | 'minor' | 'both', newKey: boolean, r: Random = Math.random, n = 10, need?: Need): ModelQuestion[] {
  const models = s.models.length ? s.models : DEFAULT_MODELS.models;
  const bag: ModelId[] = [];
  while (bag.length < n) bag.push(...shuffle(models, r));
  const make = (): Key => ({ pc: Math.floor(r() * 12), minor: mode === 'minor' || (mode === 'both' && r() < 0.5) });
  let key = make();
  return shuffle(need ? share(models, n, need, r) : bag.slice(0, n), r).map((model, i) => {
    if (i && newKey) key = make();
    const k = MAJOR_ONLY.includes(model) ? { ...key, minor: false } : key;
    return s.lead ? withLead(model, k, r) : modelQuestion(model, k);
  });
}

export interface ModelAnswer { model: ModelId | null; bass: (number | null)[] }
export function checkModel(q: ModelQuestion, a: ModelAnswer, withBass: boolean) {
  const model = a.model === q.model;
  const bass = q.bass.map((d, i) => a.bass[i] === d);
  return { model, bass, all: model && (!withBass || bass.every(Boolean)) };
}
