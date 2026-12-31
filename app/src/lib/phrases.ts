// Passages like those of a Vivaldi concerto: an opening, a sequence or ordinary chords, a cadence (tutti), a whole
// ritornello with up to two sequences, or a
// modulation through one or two sequences (solo). The upper voices are found by searching for the smoothest
// way through all chords; a sequence only enters where its dissonances are prepared. Pure.
import { decorate, type Decoration, type Memo } from './diminution';
import { likeness } from './critic';
import { chooseMetre, measureOf, type Metre } from './metre';
import { needOf, pickBy, type Need } from './need';
import { violaLine, violaNotes } from './viola';
import { slice, type LineNote, type Tempo } from './models';
import { NATURAL, SEQUENCES, WEIGHT, mod, pitch, sequence, startsOf, up, type Chord, type Pitch, type SequenceId, type SpelledKey } from './sequences';

export type Random = () => number;
/** Seconds of a minim. A Vivaldi allegro takes about one; semiquavers need more time than held chords. */
export const PACE: Record<Tempo, number> = { slow: 1.3, medium: 1, fast: 0.75 };
export type Form = 'tutti' | 'solo';
export interface PhraseSettings { form: Form | 'both'; models: SequenceId[]; decoration: Decoration; /** some tuttis without any sequence */ ordinary: boolean; /** tuttis are whole ritornellos */ whole?: boolean; /** a viola as fourth voice */ four?: boolean; /** "Where am I?" also stops on notes outside the key */ foreign?: boolean; /** weak sequences come more often; never stored */ need?: Need }
export const DEFAULT_PHRASES: PhraseSettings = {
  form: 'tutti', models: ['fifths7', 'risingFifths', 'up56chrom', 'thirds65'], decoration: 'none', ordinary: true,
};

type OpeningId = 'pendulum' | 'pedal' | 'prolongation';
type PartId = OpeningId | SequenceId | 'chords' | 'half' | 'cadence' | 'confirm';
export interface Part { id: PartId; key: SpelledKey; /** chords from, to (exclusive) */ from: number; to: number; /** the same notes as the part before */ again?: boolean }
/** A harmony with its voices: bass, alto, top. */
export interface Harmony extends Chord { key: SpelledKey; voices: [Pitch, Pitch, Pitch]; /** the fourth voice, if there is one */ viola?: Pitch | null; at: number }
export interface Phrase { form: Form; metre: Metre; /** minims in a harmony of length 1; two bars of 3/8 can belong to one */ long: number; key: SpelledKey; end: SpelledKey; parts: Part[]; harmonies: Harmony[]; plain: LineNote[]; lines: LineNote[]; beats: number }

const pick = <T>(l: readonly T[], r: Random): T => l[Math.floor(r() * l.length)];

/* ---- keys */
const HOMES: Record<'major' | 'minor', [number, number][]> = {
  major: [[0, 0], [4, 7], [1, 2], [5, 9], [3, 5], [6, 10], [2, 3], [2, 4]],
  minor: [[5, 9], [2, 4], [1, 2], [6, 11], [4, 7], [0, 0], [3, 5], [3, 6]],
};
export const homeKey = (minor: boolean, r: Random): SpelledKey => { const [l, pc] = pick(HOMES[minor ? 'minor' : 'major'], r); return { l, pc, minor }; };
/** The key itself if concertos are written in it, else one that is easier to read. */
export const usualKey = (k: SpelledKey, r: Random): SpelledKey => (HOMES[k.minor ? 'minor' : 'major'].some(([l, pc]) => l === k.l && pc === k.pc) ? k : homeKey(k.minor, r));
/** The related keys a solo leads to, and how often: per cent of the changes between these keys in 227 fast
 * movements. They are about 80 % of all changes there; the rest mostly goes between major and minor of one tonic. */
const GOALS: Record<'major' | 'minor', [number, number][]> = { major: [[4, 34], [1, 24], [5, 22], [3, 10], [2, 10]], minor: [[2, 33], [4, 30], [5, 19], [3, 12], [6, 6]] };
/** Name of a modulation in the statistics: from major or minor, to which degree. */
export const goalId = (minor: boolean, step: number) => `${minor ? 'minor' : 'major'}-${step + 1}`;
/** The keys a passage can be in, as steps of the home key (0 = home): neighbours in the circle of fifths, major above, their relative minors below. */
export const NEIGHBOURS = { major: [[3, 0, 4], [1, 5, 2]], minor: [[5, 2, 6], [3, 0, 4]] };
export function relatedKey(k: SpelledKey, step: number): SpelledKey {
  const t = pitch(k, step), third = pitch(k, step + 2);
  return { l: mod(t.l, 7), pc: mod(t.m, 12), minor: third.m - t.m === 3 };
}
const SHARP = ['', 'is', 'isis'];
/** German name: h, b, as, es, fis … */
export function noteName(l: number, alter: number): string {
  const base = 'cdefgah'[l];
  if (alter >= 0) return base + SHARP[alter];
  if (l === 6) return alter === -1 ? 'b' : 'heses';
  return (l === 2 || l === 5 ? base + 's' : base + 'es') + (alter === -2 ? 'es' : '');
}
export function spelledKeyName(k: SpelledKey): string {
  const alter = mod(k.pc - NATURAL[k.l] + 6, 12) - 6, n = noteName(k.l, alter);
  return k.minor ? `${n}-Moll` : `${n[0].toUpperCase()}${n.slice(1)}-Dur`;
}

/* ---- ordinary chords */
export type Shape = 'root' | 'sixth' | 'seventh' | 'sixfive' | 'second';
function chord(k: SpelledKey, degree: number, shape: Shape, dur: number, natural = false): Chord {
  const lead = !natural && k.minor && (degree === 4 || degree === 6) ? 1 : 0;
  const n = (s: number) => pitch(k, s, mod(s, 7) === 6 ? lead : 0);
  const [a, b, c, d] = [0, 2, 4, 6].map((i) => n(degree + i));
  const base = { dur, root: degree, dominant: degree === 4 && !natural };
  if (shape === 'sixth') return { ...base, bass: b, pairs: [[a, c]] };
  if (shape === 'seventh') return { ...base, bass: a, pairs: [[b, d]] };
  if (shape === 'second') return { ...base, bass: d, pairs: [[c, b], [a, b]], bassDissonant: true };
  if (shape === 'sixfive') return { ...base, bass: b, pairs: [[d, c], [d, a]] };
  return { ...base, bass: a, pairs: [[b, c], [b, a]] };
}

/** The diminished seventh on the leading note, for the dominant in minor. */
const diminished = (k: SpelledKey, dur: number): Chord => ({ bass: pitch(k, 6, 1), pairs: [[pitch(k, 3), pitch(k, 5)], [pitch(k, 1), pitch(k, 5)]], dur, root: 6, dominant: true });

function opening(id: OpeningId, k: SpelledKey, r: Random, quick = false): Chord[] {
  const I = (dur = 2) => chord(k, 0, 'root', dur), seven = pitch(k, 6, k.minor ? 1 : 0), n = (s: number) => pitch(k, s);
  if (id === 'pendulum') {
    const V = (dur: number) => k.minor && r() < 0.25 ? diminished(k, dur) : chord(k, 4, r() < 0.5 ? 'root' : 'sixth', dur), IV = () => chord(k, 3, r() < 0.7 ? 'root' : 'sixth', 1);
    // most tuttis go to and fro several times, to the dominant or to the fourth degree
    const swing = pick([() => [I(), V(2), I()], () => [I(1), V(1), I(1), V(1), I()], () => [I(1), IV(), I(1), V(1), I()], () => [I(1), IV(), I(1), IV(), I()]], r)();
    return quick && swing.length === 5 && r() < QUICK ? swing.map((c) => (c.dur === 1 ? { ...c, dur: 0.5 } : c)) : swing;
  }
  if (id === 'pedal') {
    const over = (a: Pitch, b: Pitch, root: number): Chord => ({ bass: n(0), pairs: [[a, b]], dur: 1, root, pedal: true });
    return [I(), over(n(3), n(5), 3), over(seven, n(3), 4), I()];
  }
  const held = pick([
    () => [I(), chord(k, 4, 'sixfive', 1), I(1)],
    () => [I(), chord(k, 0, 'sixth', 1), chord(k, 4, 'sixth', 1), I()],
    () => [I(3), chord(k, 4, 'root', 1), I()],
    () => [I(), chord(k, 3, 'root', 1), chord(k, 4, 'root', 1), I()],
    () => [I(), chord(k, 4, 'second', 1), chord(k, 0, 'sixth', 1), k.minor && r() < 0.5 ? diminished(k, 1) : chord(k, 4, 'sixfive', 1), I(1)],
    // the bass climbs to the third and comes back over the leading note
    (): Chord[] => [I(), { bass: n(1), pairs: [[seven, n(3)]], dur: 1, root: 6, dominant: true }, chord(k, 0, 'sixth', 1), chord(k, 4, 'sixfive', 1), I(1)],
  ], r)();
  // the first tonic and what follows share a bar
  return quick && held.length === 4 && held[3].dur === 2 && held[1].dur === 1 && held[2].dur === 1 && r() < QUICK ? [{ ...held[0], dur: 1 }, { ...held[1], dur: 0.5 }, { ...held[2], dur: 0.5 }, held[3]] : held;
}

const NEXT: Record<number, number[]> = { 0: [3, 4, 5, 1], 1: [4], 3: [4, 1, 0, 0], 4: [0, 0, 5], 5: [3, 1, 4] };
/** Seldom enough to be a change: chords that are not a sequence move in crotchets, as in about every fifth bar of Vivaldi's common time. Only with figures, so not at the easy level. */
const QUICK = 0.7;
function ordinary(k: SpelledKey, r: Random, quick = false): Chord[] {
  const out: number[] = [];
  let at = 0;
  const fast = quick && r() < QUICK ? 4 : 0, length = 4 + Math.floor(r() * 3) + fast / 2;
  while (out.length < length) out.push((at = pick(NEXT[at], r)));
  // the cadence follows best after I, IV or VI
  while (![0, 3, 5].includes(out.at(-1)!)) out.push((at = pick(NEXT[at], r)));
  return out.map((d, i) => chord(k, d, d !== 5 && r() < 0.35 ? (d === 4 && r() < 0.5 ? 'sixfive' : 'sixth') : 'root', i < fast ? 0.5 : 1));
}

/** The way from the last root (a step of `k`) through the dominant to the tonic; null if it would step back. */
function cadence(k: SpelledKey, last: number, r: Random, sixth = false, fast = false): Chord[] | null {
  // now and then a major key borrows the chords before the dominant from its minor
  const m = { ...k, minor: k.minor || r() < 0.15 };
  const n = (s: number, a = 0) => pitch(k, s, a), seven = n(6, k.minor ? 1 : 0);
  const pre = pick<() => Chord>([() => chord(m, 3, 'root', 1), () => chord(m, 1, 'sixth', 1),
    () => ({ bass: n(3), pairs: [[n(1), n(0)]], dur: 1, root: 1 })], r);
  const V = (): Chord[] => {
    const x = r();
    // half of the fourths resolve over the lower octave of the bass, as in the figured basses of opp. 1, 2 and 8
    if (x < 0.3) return [{ bass: n(4), pairs: [[n(0), n(1)]], dur: 0.5, root: 4 }, { bass: n(4), pairs: [[seven, n(1)]], dur: 0.5, root: 4, dominant: true, falls: r() < 0.5 }];
    return [chord(k, 4, x < 0.6 ? 'seventh' : 'root', 1)];
  };
  const I = chord(k, 0, 'root', 2);
  // 3 – 4 – 5 – 1 in the bass, the usual close of a ritornello
  const quick = (): Chord[] => [chord(k, 0, 'sixth', 0.5), pick([chord(m, 3, 'root', 0.5), chord(m, 1, 'sixth', 0.5)], r)];
  // 4 – 1 – 5 – 1 in the bass
  if ([0, 5].includes(last) && r() < (fast ? 0.5 : 0.25)) return [chord(m, 3, 'root', 0.5), chord(k, 0, 'root', 0.5), ...V(), I];
  // the Neapolitan sixth goes straight to the leading note
  if (k.minor && [0, 5].includes(last) && r() < 0.15) return [{ bass: n(3), pairs: [[n(5), n(1, -1)]], dur: 1, root: 1 }, { bass: n(4), pairs: [[n(4), seven]], dur: 1, root: 4, dominant: true }, I];
  if (((last === 4 && !sixth) || last === 5) && r() < (fast ? 0.6 : 0.35)) return [...quick(), ...V(), I];
  if (last === 4 && !sixth) return [chord(k, 0, r() < 0.5 ? 'sixth' : 'root', 1), pre(), ...V(), I];
  if ([1, 3].includes(last)) return [...(r() < 0.3 && last === 3 ? [chord(m, 1, 'sixth', 1)] : []), ...V(), I];
  if ([0, 5].includes(last)) return [pre(), ...V(), I];
  return null;
}

/** To the dominant, which fills a bar and waits there: the middle of a ritornello. `at`: where it begins. */
function halfClose(k: SpelledKey, last: number, at: number, r: Random): Chord[] | null {
  const off = mod(at, BAR), ii = () => chord(k, 1, 'sixth', 1), IV = () => chord(k, 3, 'root', 1), I = () => chord(k, 0, 'sixth', 1);
  const ways: Record<number, Chord[][]> = off === 1
    ? { 0: [[IV()], [ii()]], 5: [[IV()], [ii()]], 3: [[ii()]], 4: [[I()]], 6: [[I()]] }
    : off ? {} : { 0: [[IV(), ii()], [chord(k, 5, 'root', 1), IV()]], 5: [[IV(), ii()]], 4: [[I(), IV()], [I(), ii()]], 6: [[I(), IV()]], 1: [[]], 3: [[]] };
  return ways[last] ? [...pick(ways[last], r), chord(k, 4, 'root', BAR)] : null;
}

/** Closes that hurry at the end, with a harmony on each quaver, as in op. 8 no. 6. */
function hurried(chords: Chord[], k: SpelledKey, r: Random): Chord[] {
  const [pre, V, I] = chords.slice(-3), tonic = chord(k, 0, 'root', 0.25), IV = chord(k, 3, 'root', 0.25);
  if (r() < 0.7 || V?.root !== 4) return chords;
  if (V.dur === 2) return [...chords.slice(0, -2), { ...V, dur: 1 }, tonic, IV, { ...V, dur: 0.5 }, I];
  if (V.dur === 1 && pre.dur === 1 && pre.root === 3) return [...chords.slice(0, -3), { ...pre, dur: 0.5 }, chord(k, 4, 'sixth', 0.5), tonic, chord(k, 0, 'sixth', 0.25), IV, { ...V, dur: 0.25 }, I];
  return chords;
}

/** The dominant held in the bass with the tonic passing over it, as before the end of many solos. */
function dominantPedal(k: SpelledKey): Chord[] {
  const n = (s: number) => pitch(k, s), seven = pitch(k, 6, k.minor ? 1 : 0);
  return [
    { bass: n(4), pairs: [[seven, n(1)]], dur: 1, root: 4, dominant: true }, { bass: n(4), pairs: [[n(0), n(2)]], dur: 1, root: 0, pedal: true },
    { bass: n(4), pairs: [[seven, n(1)]], dur: 1, root: 4, dominant: true }, { bass: n(4), pairs: [[seven, n(3)]], dur: 1, root: 4, dominant: true }, chord(k, 0, 'root', 2),
  ];
}

/** What follows the cadence of a ritornello: the close once more, or the tonic held in the bass. */
function epilogue(k: SpelledKey, r: Random): Chord[] {
  const n = (s: number) => pitch(k, s), seven = pitch(k, 6, k.minor ? 1 : 0), I = chord(k, 0, 'root', 2);
  return pick([
    () => [chord(k, 0, 'sixth', 0.5), r() < 0.5 ? chord(k, 3, 'root', 0.5) : chord(k, 1, 'sixth', 0.5), chord(k, 4, 'root', 1), I],
    () => [chord(k, 3, 'root', 1), chord(k, 4, 'root', 1), I],
    (): Chord[] => [{ bass: n(0), pairs: [[n(3), n(5)]], dur: 1, root: 3, pedal: true }, { bass: n(0), pairs: [[seven, n(3)]], dur: 1, root: 4, pedal: true }, I],
    () => climb(k),
  ], r)();
}

/** The bass climbs from the tonic to the dominant, then the close: the rule of the octave as a cadence. */
function climb(k: SpelledKey): Chord[] {
  const n = (s: number) => pitch(k, s), seven = pitch(k, 6, k.minor ? 1 : 0);
  return [
    chord(k, 0, 'root', 0.5), { bass: n(1), pairs: [[seven, n(3)]], dur: 0.5, root: 6, dominant: true }, chord(k, 0, 'sixth', 0.5), chord(k, 1, 'sixth', 0.5),
    { bass: n(4), pairs: [[n(0), n(1)], [n(0), n(2)]], dur: 1, root: 4 }, { bass: n(4), pairs: [[seven, n(1)]], dur: 1, root: 4, dominant: true }, chord(k, 0, 'root', 2),
  ];
}

/** Half notes in a bar. */
export const BAR = 2;
/**
 * The final tonic comes on the first beat of a bar, counted from the beginning. Where it would come a half note
 * early or late, the dominant fills a whole bar, often with a suspended fourth. `at`: where the cadence begins.
 */
function land(chords: Chord[], at: number, r: Random): Chord[] | null {
  const tonic = chords.at(-1)!, first = chords.findIndex((_, i) => chords.slice(i, -1).every((c) => c.root === 4));
  const before = chords.slice(0, first), dominant = chords.slice(first, -1);
  const off = mod(at + [...before, ...dominant].reduce((n, c) => n + c.dur, 0), BAR);
  if (!off) return chords;
  if (off !== 1) return null;
  if (dominant.length === 1 && r() < 0.6) {
    // the third of the dominant is held back by the fourth
    const [x] = dominant, third = x.pairs![0][0], fourth = tonic.bass, fifth = up(x.bass, 4, 7);
    return [...before, { bass: x.bass, pairs: [[fourth, fifth]], dur: 1, root: 4 }, { bass: x.bass, pairs: [[third, fifth]], dur: 1, root: 4, dominant: true, falls: r() < 0.5 }, tonic];
  }
  return [...before, ...dominant.map((c) => ({ ...c, dur: c.dur * 2 })), tonic];
}

/* ---- voices: the smoothest way through all chords */
const ALTO = [53, 79], TOP = [60, 88];
/** Where the top voice lies, and how far it keeps from the middle one: a solo violin plays high above the others. */
const PLACE: Record<Form, { top: number; gap: number; widest: number }> = { tutti: { top: 74, gap: 3, widest: 16 }, solo: { top: 78, gap: 7, widest: 24 } };
const placed = ([a, t]: Pair, form: Form, lift = 0) => Math.abs(t.m - PLACE[form].top - lift) * (lift ? 0.3 : 0.12) + Math.max(0, PLACE[form].gap - (t.m - a.m)) * 0.3;
const dissonant = (a: Pitch, b: Pitch) => [1, 3, 6].includes(mod(b.l - a.l, 7)) || [6, 1, 2, 10, 11].includes(mod(b.m - a.m, 12));
/** a perfect interval: 7 or 12, else 0 */
const perfect = (a: Pitch, b: Pitch) => { const s = mod(b.m - a.m, 12), l = mod(b.l - a.l, 7); return s === 0 && l === 0 ? 12 : s === 7 && l === 4 ? 7 : 0; };
type Pair = [Pitch, Pitch];
interface Slot { chord: Chord; /** the viola can take a seventh that the violins would have to leap to */ four?: boolean; key: SpelledKey; bass: Pitch; pairs: { v: Pair; cost: number; variant: number }[]; block: number }

const octaves = (p: Pitch, [lo, hi]: number[]) => {
  const out: Pitch[] = [];
  for (let o = -4; o <= 5; o++) { const q = up(p, 7 * o, 12 * o); if (q.m >= lo && q.m <= hi) out.push(q); }
  return out;
};
/** A written pair in other octaves and with the voices exchanged. */
const VARIANTS: ((v: Pair) => Pair)[] = [-1, 0, 1].flatMap((o) => [
  ([a, t]: Pair): Pair => [up(a, 7 * o, 12 * o), up(t, 7 * o, 12 * o)],
  ([a, t]: Pair): Pair => [up(t, 7 * (o - 1), 12 * (o - 1)), up(a, 7 * o, 12 * o)],
  // further apart
  ([a, t]: Pair): Pair => [up(a, 7 * (o - 1), 12 * (o - 1)), up(t, 7 * o, 12 * o)],
]);
/** Where the bass lies, as in the scores; in a solo higher, often without the low instruments. */
const LOW: Record<Form, number> = { tutti: 50, solo: 53 };
const inRange = ([a, t]: Pair, bass: Pitch, form: Form) => a.m >= ALTO[0] && a.m <= ALTO[1] && t.m >= TOP[0] && t.m <= TOP[1] && a.m < t.m && t.m - a.m <= PLACE[form].widest && a.m > bass.m;

/** For practising leaps: another octave of the bass where that makes a sixth, a minor seventh or an octave; leading notes and basses of 4/2 chords keep their step. */
function thrown(options: Pitch[], near: Pitch, before: Slot | undefined, r: Random): Pitch {
  const rising = before?.chord.dominant && options.find((q) => q.m - before.bass.m === 1);
  if (rising) return rising;
  if (!before || before.chord.bassDissonant || r() < 0.35) return near;
  const far = options.filter((q) => [7, 8, 9, 10, 12].includes(Math.abs(q.m - before.bass.m)));
  return far.length ? pick(far, r) : near;
}

/** The top voice of a decorated passage rises and falls: semitones above or below its usual place for each chord. */
function arcs(count: number, r: Random): number[] {
  const at = [0, count - 1], height = [0, 0];
  for (let i = 1; i < count - 2; i += 3 + Math.floor(r() * 4)) { at.splice(-1, 0, i); height.splice(-1, 0, (r() < 0.55 ? 1 : -1) * (3 + r() * 5)); }
  return Array.from({ length: count }, (_, i) => { const j = Math.max(1, at.findIndex((t) => t >= i)), way = (i - at[j - 1]) / Math.max(1, at[j] - at[j - 1]); return height[j - 1] + (height[j] - height[j - 1]) * way; });
}

function slots(list: { chord: Chord; key: SpelledKey; block: number }[], form: Form, leaps?: Random, lifts?: number[]): Slot[] {
  // the bass stays near; a sequence keeps its own line and is moved as a whole
  const out: Slot[] = [];
  let last = LOW[form], shift = 0;
  list.forEach((x, i) => {
    const near = (p: Pitch) => [-1, 0, 1].map((o) => up(p, 7 * o, 12 * o)).filter((q) => q.m >= 36 && q.m <= 62);
    if (x.block < 0) {
      const options = near(x.chord.bass);
      const lower = x.chord.falls && out.at(-1)!.bass.m >= 48 && up(out.at(-1)!.bass, -7, -12);
      const next = lower || options.reduce((p, q) => (Math.abs(q.m - last) + Math.abs(q.m - LOW[form]) * 0.3 < Math.abs(p.m - last) + Math.abs(p.m - LOW[form]) * 0.3 ? q : p));
      const b = leaps && !lower ? thrown(options, next, out.at(-1), leaps) : next;
      out.push({ ...x, bass: b, pairs: free(x.chord, b, form, lifts?.[i]) });
      last = b.m;
      return;
    }
    if (!i || list[i - 1].block !== x.block) {
      const own = list.filter((y) => y.block === x.block).map((y) => y.chord.bass.m);
      const fits = [-1, 0, 1].filter((o) => Math.min(...own) + 12 * o >= 35 && Math.max(...own) + 12 * o <= 64);
      shift = fits.length ? fits.reduce((a, b) => (Math.abs(x.chord.bass.m + 12 * b - last) < Math.abs(x.chord.bass.m + 12 * a - last) ? b : a)) : 0;
    }
    const b = up(x.chord.bass, 7 * shift, 12 * shift);
    const u = x.chord.upper;
    out.push({ ...x, bass: b, pairs: u ? VARIANTS.map((f, variant) => ({ v: f(u), cost: placed(f(u), form, lifts?.[i]), variant })).filter((c) => inRange(c.v, b, form)) : free(x.chord, b, form, lifts?.[i]) });
    last = b.m;
  });
  return out;
}
function free(c: Chord, bass: Pitch, form: Form, lift?: number): Slot['pairs'] {
  const out: Slot['pairs'] = [];
  (c.pairs ?? []).forEach((pair, rank) => {
    for (const [x, y] of [pair, [pair[1], pair[0]] as Pair]) for (const a of octaves(x, ALTO)) for (const t of octaves(y, TOP)) {
      if (!inRange([a, t], bass, form)) continue;
      // thirds and sixths between the outer voices sound best inside a phrase
      out.push({ v: [a, t], cost: rank * 2 + (perfect(bass, t) ? 1.5 : 0) + placed([a, t], form, lift), variant: -1 });
    }
  });
  return out;
}

/** Cost of a step between two chords, Infinity where a rule is broken. */
function step(p: Slot, pv: Pair, n: Slot, nv: Pair, inside: boolean, lively: boolean): number {
  const A = [p.bass, ...pv], B = [n.bass, ...nv];
  let cost = 0;
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    const now = perfect(B[i], B[j]);
    if (!now || A[i].m === B[i].m || A[j].m === B[j].m) continue;
    if (perfect(A[i], A[j]) === now) return Infinity;
    // direct fifths and octaves of the outer voices only with a step above
    if (i === 0 && j === 2 && Math.sign(B[0].m - A[0].m) === Math.sign(B[2].m - A[2].m) && Math.abs(B[2].l - A[2].l) > 1) { if (!inside) return Infinity; cost += 3; }
  }
  // the fifth of a diminished triad falls, unless a sequence moves on
  for (let i = 1; i < 3; i++) {
    const from = A[i], to = B[i], move = to.m - from.m, letters = to.l - from.l;
    if (!inside) {
      const bad = p.chord.pedal || p.chord.bassDissonant ? false : dissonantVoice(A, i);
      if (bad && !(move === 0 || (letters === -1 && move < 0))) return Infinity;
      if (!n.chord.dominant && !n.chord.pedal && !n.chord.bassDissonant && dissonantVoice(B, i) && move !== 0) return Infinity;
      if (n.chord.dominant && dissonantVoice(B, i) && Math.abs(letters) > 2) return Infinity;
      if (n.four && n.chord.dominant && move !== 0 && dissonantVoice(B, i)) cost += 5;
      if (letters !== 0 && Math.abs(move) > 2 && Math.abs(letters) === 1) return Infinity; // augmented second
      if (Math.abs(letters) > 1 && [6, 10, 11].includes(Math.abs(move))) return Infinity;
      if (Math.abs(move) > 9) return Infinity;
      // the leading note of a dominant rises; an inner one may fall a third
      const k = p.key, lead = mod(k.pc + 11, 12);
      if ((p.chord.root === 4 || p.chord.root === 6) && mod(from.m, 12) === lead && n.chord.root === 0 && n.key === k && !(letters === 1 && move === 1) && !(i === 1 && letters === -2)) return Infinity;
    }
    // a melody moves on rather than repeating its note, and may leap
    cost += lively && i === 2 ? (move === 0 ? 2.5 : Math.abs(move) * 0.4) : Math.abs(move) + (Math.abs(letters) > 2 ? 3 : 0);
  }
  // outer voices in contrary motion where nothing else decides
  if (!inside && (B[0].m - A[0].m) * (B[2].m - A[2].m) > 0) cost += 1;
  if (!inside && n.chord.bassDissonant && !n.chord.dominant && p.bass.m !== n.bass.m) return Infinity;
  if (!inside && p.chord.bassDissonant && !(n.bass.l === p.bass.l - 1)) return Infinity;
  return cost;
}
/** Is an upper voice (1, 2) the dissonance that has to fall? */
function dissonantVoice(v: Pitch[], i: number): boolean {
  if (dissonant(v[0], v[i])) return true;
  const other = v[3 - i], [low, high] = v[i].m < other.m ? [v[i], other] : [other, v[i]];
  const gap = mod(high.l - low.l, 7);
  return (gap === 1 && low === v[i]) || (gap === 6 && high === v[i]);
}

function search(list: Slot[], bent = false, lively = false): Pair[] | null {
  let front = list[0].pairs.map((p) => ({ p, cost: p.cost, way: [p.v] }));
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i], inside = a.block >= 0 && a.block === b.block && !!a.chord.upper && !!b.chord.upper;
    front = b.pairs.flatMap((p) => {
      let best: (typeof front)[number] | null = null;
      for (const f of front) {
        if (inside && f.p.variant !== p.variant) continue;
        const way = step(a, f.p.v, b, p.v, inside, lively), c = f.cost + p.cost + (bent ? Math.min(way, 500) : way);
        if (c < Infinity && (!best || c < best.cost)) best = { p, cost: c, way: f.way };
      }
      return best ? [{ ...best, way: [...best.way, p.v] }] : [];
    });
    if (!front.length) return null;
  }
  // the phrase closes on its tonic
  const goal = list.at(-1)!;
  front = front.map((x) => (mod(x.p.v[1].l - goal.bass.l, 7) ? { ...x, cost: x.cost + 3 } : x));
  const end = front.reduce((x, y) => (y.cost < x.cost ? y : x));
  return bent || end.cost / list.length < 14 ? end.way : null;
}

/* ---- a whole phrase */
interface Draft { chord: Chord; key: SpelledKey; block: number }
/** Harmonic steps from the end of a sequence to a new key: the last chord belongs to both. */
function rootIn(k: SpelledKey, c: Chord, from: SpelledKey): number | null {
  const root = pitch(from, c.root, 0);
  const steps = [0, 1, 2, 3, 4, 5, 6].filter((s) => mod(pitch(k, s).l, 7) === mod(root.l, 7));
  const own = [...Array(7).keys()].map((s) => mod(pitch(k, s).m, 12) * 7 + mod(pitch(k, s).l, 7));
  const all = [c.bass, ...(c.upper ?? c.pairs![0])];
  return all.every((p) => own.includes(mod(p.m, 12) * 7 + mod(p.l, 7))) ? steps[0] : null;
}

function weighted(ids: SequenceId[], r: Random, need?: Need): SequenceId {
  return pickBy(ids, (id) => WEIGHT[id] * needOf(need, id), r);
}
/** In minor a dominant before the tonic has its leading note, also inside a sequence. */
function lead(list: Chord[], k: SpelledKey, tonicFollows: boolean): Chord[] {
  if (!k.minor) return list;
  const seventh = pitch(k, 6);
  const natural = (p: Pitch) => mod(p.l - seventh.l, 7) === 0 && mod(p.m - seventh.m, 12) === 0;
  const raise = (p: Pitch): Pitch => (natural(p) ? up(p, 0, 1) : p);
  return list.map((c, i) => {
    const after = list.slice(i + 1).find((x) => x.root !== c.root);
    // a seventh over the tonic needs the natural note before it
    if (c.root !== 4 || !c.upper || (after ? after.root !== 0 || after.upper?.some(natural) : !tonicFollows)) return c;
    return { ...c, bass: raise(c.bass), upper: [raise(c.upper[0]), raise(c.upper[1])] };
  });
}

/** The chord that prepares the first dissonance, where only one will do (in minor with the natural seventh). */
const LEAD_IN: Partial<Record<SequenceId, [number, Shape]>> = { parallelSus: [4, 'root'] };

function draft(form: Form, home: SpelledKey, id: SequenceId | null, second: SequenceId | null, r: Random, whole = false, aim?: number, free = false): { list: Draft[]; parts: Part[]; end: SpelledKey } | null {
  const list: Draft[] = [], parts: Part[] = [];
  const add = (p: PartId, key: SpelledKey, chords: Chord[], block = -1) => {
    parts.push({ id: p, key, from: list.length, to: list.length + chords.length });
    list.push(...chords.map((c) => ({ chord: c, key, block })));
  };
  let key = home, block = 0;
  const length = () => list.reduce((n, x) => n + x.chord.dur, 0);
  const run = (model: SequenceId, final: boolean): boolean => {
    const starts = startsOf(model, key.minor);
    if (!starts.length) return false;
    const seq = sequence(model, key, pick(starts, r), r, free);
    if (!seq) return false;
    // sometimes an ordinary chord leads in
    const last = list.at(-1)!.chord, tonic = pitch(key, 0);
    // a scale in the bass begins with the tonic it leaves
    const scale = model === 'lament' || model === 'octaveRule';
    const onTonic = mod(last.bass.m - tonic.m, 12) === 0 && !(last.upper ?? last.pairs![0]).some((p) => mod(p.l - tonic.l, 7) === 5);
    const fixed: [number, Shape] | undefined = model === 'lament' && !onTonic ? [0, 'root'] : LEAD_IN[model];
    if (fixed || (!(scale && onTonic) && r() < 0.45)) {
      const link = fixed ?? pick([[0, 'sixth'], [5, 'root'], [3, 'root']] as [number, Shape][], r);
      const p = parts.at(-1)!;
      list.push({ chord: chord(key, link[0], link[1], 1, !!fixed), key, block: -1 });
      p.to++;
    }
    add(model, key, lead(seq, key, final), block++);
    const [before, own] = parts.slice(-2);
    if (scale && (onTonic || model === 'lament') && before.to - before.from > 1) {
      before.to--;
      own.from--;
    }
    return true;
  };
  add(...((): [PartId, SpelledKey, Chord[]] => { const o = pick<OpeningId>(form === 'solo' ? ['prolongation', 'pendulum'] : ['pendulum', 'pedal', 'prolongation'], r); return [o, home, opening(o, home, r, free)]; })());
  if (form === 'tutti') {
    const go = (x: SequenceId | null, final: boolean) => { if (x) return run(x, final); add('chords', key, ordinary(key, r, free)); return true; };
    // about every fourth ritornello stops on the dominant; most go on at once with something new, some have one sequence only
    const x = whole ? r() : 1, stop = x < 0.25, more = x < 0.85;
    if (!go(id, !more)) return null;
    if (stop) {
      const half = halfClose(key, list.at(-1)!.chord.root, length(), r);
      if (!half) return null;
      add('half', key, half);
    }
    if (more && !go(second, true)) return null;
    const close = cadence(key, list.at(-1)!.chord.root, r, false, free), end = close && land(close, length(), r);
    if (!end) return null;
    add('cadence', key, hurried(end, key, r));
    if (r() < (whole ? 0.75 : 0.3)) add('confirm', key, epilogue(key, r));
    return { list, parts, end: key };
  }
  if (!id || !run(id, false)) return null;
  const last = list.at(-1)!.chord;
  const goals = GOALS[home.minor ? 'minor' : 'major'].filter(([g]) => aim === undefined || g === aim).map(([g]) => ({ g, k: relatedKey(home, g) }))
    .map((x) => ({ ...x, root: rootIn(x.k, last, home) })).filter((g) => g.root !== null && (second ? g.root === 0 || g.root === 5 || g.root === 3 : [0, 1, 3, 5].includes(g.root)));
  if (!goals.length) return null;
  const goal = pick(goals, r);
  key = goal.k;
  if (second && !run(second, true)) return null;
  const close = cadence(key, second ? list.at(-1)!.chord.root : goal.root!, r, false, free), end = close && land(close, length(), r);
  if (!end) return null;
  add('cadence', key, hurried(end, key, r));
  // the new key is confirmed
  const how = r();
  add('confirm', key, how < 0.35 ? dominantPedal(key) : how < 0.6 ? climb(key) : ((dur) => [chord(key, 4, 'sixfive', dur), chord(key, 0, 'root', dur), chord(key, 1, 'sixth', dur), chord(key, 4, 'root', dur), chord(key, 0, 'root', 2)])(free && r() < QUICK ? 0.5 : 1));
  return { list, parts, end: key };
}

/** A part is played twice with the same notes, as the head or the last bars of many ritornellos; all that follows comes later. Only whole bars that end on the tonic, and only where the voices can begin again. */
function repeated(p: Phrase, i: number): Phrase {
  const part = p.parts[i], size = part.to - part.from, from = p.harmonies[part.from].at, by = p.harmonies[part.to - 1].at + p.harmonies[part.to - 1].dur - from, to = from + by;
  const end = p.harmonies[part.to - 1], a = end.voices, b = p.harmonies[part.from].voices;
  const awkward = [1, 2].some((v) => Math.abs(b[v].m - a[v].m) > 7) || [[0, 1], [0, 2], [1, 2]].some(([v, w]) => a[v].m !== b[v].m && a[w].m !== b[w].m && perfect(a[v], a[w]) && perfect(a[v], a[w]) === perfect(b[v], b[w]));
  // the same for the figures, from the last note into the first
  const joint = (['bass', 'alto', 'top'] as const).map((role) => { const own = p.lines.filter((n) => n.role === role); return [own.find((n) => Math.abs(n.start + n.dur - to) < 1e-6), own.find((n) => Math.abs(n.start - from) < 1e-6)].map((n) => n && { l: n.l, m: n.midi }); });
  const parallel = [[0, 1], [0, 2], [1, 2]].some(([v, w]) => { const [[a0, a1], [b0, b1]] = [joint[v], joint[w]]; return a0 && a1 && b0 && b1 && a0.m !== a1.m && b0.m !== b1.m && perfect(a1, b1) && perfect(a1, b1) === perfect(a0, b0); });
  if (parallel || awkward || end.root !== 0 || mod(by, BAR * p.long)) return p;
  const late = <T extends { at: number }>(x: T): T => ({ ...x, at: x.at + by });
  const twice = (l: LineNote[]) => [
    ...slice(l, 0, to), ...slice(l, from, to).map((n) => ({ ...n, start: n.start + to })), ...slice(l, to, p.beats).map((n) => ({ ...n, start: n.start + to + by })),
  ];
  return {
    ...p, beats: p.beats + by, lines: twice(p.lines), plain: twice(p.plain),
    harmonies: [...p.harmonies.slice(0, part.to), ...p.harmonies.slice(part.from).map(late)],
    parts: [...p.parts.slice(0, i + 1), { ...part, from: part.to, to: part.to + size, again: true }, ...p.parts.slice(i + 1).map((x) => ({ ...x, from: x.from + size, to: x.to + size }))],
  };
}

/** A dominant with its seventh may also leave it to the viola. */
function withoutSeventh(c: Chord, k: SpelledKey): Chord {
  const n = (s: number, a = 0) => pitch(k, s, a), seven = n(6, k.minor ? 1 : 0), is = (p: Pitch, q: Pitch) => mod(p.l - q.l, 7) === 0;
  if (!c.pairs || c.root !== 4 || !c.dominant || c.bassDissonant || !c.pairs[0].some((p) => is(p, n(3)))) return c;
  const more: [Pitch, Pitch][] = is(c.bass, n(4)) ? [[seven, n(1)], [seven, n(4)]] : is(c.bass, seven) ? [[n(4), n(1)]] : [];
  return { ...c, pairs: [...c.pairs, ...more] };
}

/** Held notes of three voices. Equal notes in a sequence are tied, elsewhere struck again. */
function toLines(h: Harmony[]): LineNote[] {
  const out: LineNote[] = [];
  const last: (LineNote | null)[] = [null, null, null];
  h.forEach((x, i) => x.voices.forEach((p, v) => {
    const before = last[v];
    const tie = before && before.midi === p.m && (v > 0 || h[i - 1].root === x.root || x.bassDissonant);
    if (tie) before.dur += x.dur;
    else out.push((last[v] = { midi: p.m, l: p.l, start: x.at, dur: x.dur, role: (['bass', 'alto', 'top'] as const)[v] }));
  }));
  return out;
}

/** How often a cadence in 3/4 goes in groups of two crotchets before it closes. */
const HEMIOLA = 0.8;
/** The two bars before the last tonic of a cadence as three harmonies of two crotchets each: the dominant comes with its fourth and sixth first. */
function hemiola<T extends { list: Draft[]; parts: Part[] }>(d: T): T {
  const i = d.parts.findIndex((x) => x.id === 'cadence'), part = d.parts[i];
  if (!part || part.to - part.from < 3) return d;
  const [pre, V, I] = d.list.slice(part.to - 3, part.to), at = d.list.slice(0, part.to - 3).reduce((n, x) => n + x.chord.dur, 0);
  if (mod(at, BAR) || pre.chord.dur !== 1 || V.chord.dur !== 1 || pre.chord.root === 4 || V.chord.root !== 4 || V.chord.bassDissonant || mod(V.chord.bass.l - pitch(V.key, 4).l, 7)) return d;
  const n = (s: number) => pitch(V.key, s), dur = 2 / 3;
  const three: Draft[] = [{ ...pre, chord: { ...pre.chord, dur } }, { ...V, chord: { bass: V.chord.bass, pairs: [[n(0), n(2)]], dur, root: 4 } }, { ...V, chord: { ...V.chord, dur } }];
  return {
    ...d, list: [...d.list.slice(0, part.to - 3), ...three, I, ...d.list.slice(part.to)],
    parts: d.parts.map((x, j) => (j < i ? x : { ...x, from: x.from + (j > i ? 1 : 0), to: x.to + 1 })),
  };
}

/** So many versions are compared; tests that do not look at the figures take fewer. */
export const craft = { versions: 6 };
/** Voices, figures and viola for a row of chords; null where the rules allow no way. `bent`: better a broken rule than nothing. */
function compose(d: { list: Draft[]; parts: Part[]; end: SpelledKey }, form: Form, s: Pick<PhraseSettings, 'decoration' | 'four'> & { leaps?: boolean }, r: Random, bent = false): Phrase | null {
  // the figures tell the metre
  const { metre, long } = s.decoration === 'none' ? { metre: '4/4' as const, long: 1 } : chooseMetre(d.list.map((x) => x.chord.dur), r, d.list.some((x) => x.block >= 0 && x.chord.dur > 1));
  if (metre === '3/4' && r() < HEMIOLA) d = hemiola(d);
  const lively = s.decoration === 'upper' || s.decoration === 'both', lifts = lively ? arcs(d.list.length, r) : undefined;
  const list = s.four ? slots(d.list.map((x) => ({ ...x, chord: x.block < 0 ? withoutSeventh(x.chord, x.key) : x.chord })), form, s.leaps ? r : undefined, lifts).map((x) => ({ ...x, four: true })) : slots(d.list, form, s.leaps ? r : undefined, lifts);
  // two different chords in a row, and a playable bass
  if (!bent && list.some((x, i) => i && Math.abs(x.bass.m - list[i - 1].bass.m) > 12)) return null;
  if (!bent && list.some((x, i) => i && x.block !== list[i - 1].block && x.chord.root === list[i - 1].chord.root && x.key === list[i - 1].key && x.bass.l === list[i - 1].bass.l && !x.chord.bassDissonant)) return null;
  const way = search(list, bent, lively);
  if (!way) return null;
  let at = 0;
  const harmonies = list.map((x, i): Harmony => { const h = { ...x.chord, dur: metre === '3/4' && x.chord.dur === 0.5 ? (at % 1.5 ? 0.5 : 1) : x.chord.dur * long, key: x.key, voices: [x.bass, ...way[i]] as Harmony['voices'], at }; at += h.dur; return h; });
  const plain = toLines(harmonies);
  // several versions, and the one most like Vivaldi is played
  const memo: Memo = new Map();
  const versions = Array.from({ length: s.decoration === 'none' ? 0 : lively ? craft.versions : 1 }, () => decorate(harmonies, d.parts, s.decoration, form, metre, r, memo)!);
  const lines = versions.length < 2 ? versions[0] ?? plain : versions.map((x) => ({ x, like: likeness(x, form, metre) })).reduce((a, b) => (b.like > a.like ? b : a)).x;
  let phrase: Phrase = { form, metre, long, key: d.list[0].key, end: d.end, parts: d.parts, harmonies, plain, lines, beats: at };
  if (s.four) {
    const notes = violaNotes(harmonies, phrase.plain, phrase.lines);
    harmonies.forEach((h, i) => (h.viola = notes[i]));
    const same = phrase.lines === plain, slow = [...plain, ...violaLine(harmonies, notes, [])];
    phrase = { ...phrase, plain: slow, lines: same ? slow : [...phrase.lines, ...violaLine(harmonies, notes, phrase.lines)] };
  }
  return phrase;
}

/** A chord by its degree (0–6), its form and its length. */
export interface Step { key: SpelledKey; degree: number; shape: Shape; dur: number }
/** Any row of chords, set like a passage. */
export function setChords(steps: Step[], form: Form, s: Pick<PhraseSettings, 'decoration' | 'four'> & { /** the bass leaps to other octaves */ leaps?: boolean }, r: Random, bent = false): Phrase | null {
  const list = steps.map(({ key, degree, shape, dur }): Draft => {
    const c = { ...chord(key, degree, shape, dur), bare: true };
    // the diminished triads: no doubled leading note, and their tritone needs no preparation
    const soft = degree === 6 || (key.minor && degree === 1);
    return { key, block: -1, chord: soft ? { ...c, dominant: true, pairs: degree === 6 ? c.pairs!.slice(0, 1) : c.pairs } : c };
  });
  // no augmented second in the bass
  if (!bent && list.some((x, i) => { const y = list[i - 1]?.chord.bass; if (!y) return false; const l = mod(x.chord.bass.l - y.l, 7), m = mod(x.chord.bass.m - y.m, 12); return (l === 1 && m === 3) || (l === 6 && m === 9); })) return null;
  const phrase = compose({ list, parts: [{ id: 'chords', key: list[0].key, from: 0, to: list.length }], end: list.at(-1)!.key }, form, s, r, bent);
  // the leading note in the bass goes up
  const lost = phrase?.harmonies.some((h, i, all) => i && all[i - 1].dominant && mod(all[i - 1].bass.m + 1 - h.bass.m, 12) === 0 && h.voices[0].m !== all[i - 1].voices[0].m + 1);
  return lost && !bent ? null : phrase;
}

/** So many tries keep to the chosen key; with few sequences some keys cannot be reached. */
const AIMED = 200, KEPT = 50;
export function makePhrase(s: PhraseSettings, form: Form, minor: boolean, r: Random = Math.random, wanted?: SequenceId | null, home?: SpelledKey): Phrase | null {
  const usable = (ids: SequenceId[], m: boolean) => ids.filter((x) => startsOf(x, m).length);
  // the new key is chosen first: not every sequence leads everywhere, and that must not decide how often a key comes
  const aim = form === 'solo' ? pickBy(GOALS[minor ? 'minor' : 'major'], ([g, often]) => often * needOf(s.need, goalId(minor, g)), r)[0] : undefined;
  const whole = !!s.whole && form === 'tutti';
  let id: SequenceId | null = null, second: SequenceId | null = null;
  for (let tries = 0; tries < 400; tries++) {
    const key = home ?? homeKey(minor, r);
    const ids = usable(s.models, minor);
    // the lament ends on the dominant of its own key: it cannot lead away
    const own = form === 'solo' ? ids.filter((x) => x !== 'lament') : ids;
    // the sequences are kept for a while too: those that fit less easily would come too seldom
    if (tries % KEPT === 0) {
      id = wanted === null ? null : wanted ?? (own.length ? weighted(own, r, s.need) : 'fifths7');
      second = whole ? (ids.filter((x) => x !== id).length && r() < 0.8 ? weighted(ids.filter((x) => x !== id), r, s.need) : null) : form === 'solo' && s.models.length > 1 && r() < 0.5 ? weighted(s.models.filter((x) => x !== id), r, s.need) : null;
    }
    const d = draft(form, key, id, second, r, whole, tries < AIMED ? aim : undefined, s.decoration !== 'none');
    if (!d) continue;
    let phrase = compose(d, form, s, r);
    if (!phrase) continue;
    // the last bars come once more in nearly half of the ritornellos, the head in a third
    if (whole && d.parts.at(-1)!.id === 'confirm' && r() < 0.6) phrase = repeated(phrase, phrase.parts.length - 1);
    if (whole && r() < 0.35) phrase = repeated(phrase, 0);
    return phrase;
  }
  return null;
}

/** The bar lines, counted from a time in the passage. */
export const barLines = (p: Phrase, from: number): number[] => {
  const long = measureOf(p).bar;
  return Array.from({ length: Math.ceil(p.beats / long) + 1 }, (_, i) => i * long - from);
};

/** The lines between two chords, starting at 0. */
export function excerpt(p: Phrase, from: number, to: number, decorated: boolean): LineNote[] {
  const end = p.harmonies[to - 1];
  return slice(decorated ? p.lines : p.plain, p.harmonies[from].at, end.at + end.dur);
}

export const ROUND = 5;
export function phraseRound(s: PhraseSettings, mode: 'major' | 'minor' | 'both', r: Random = Math.random, n = ROUND): Phrase[] {
  const out: Phrase[] = [];
  const plainAt = s.ordinary ? Math.floor(r() * n) : -1;
  for (let i = 0; i < n; i++) {
    const form: Form = s.form === 'both' ? (i % 2 ? 'solo' : 'tutti') : s.form;
    const p = makePhrase(s, form, mode === 'minor' || (mode === 'both' && r() < 0.5), r, i === plainAt && form === 'tutti' ? null : undefined);
    if (p) out.push(p);
  }
  return out;
}
