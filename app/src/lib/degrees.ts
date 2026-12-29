// Hearing scale degrees after a cadence: bass notes, chords and progressions, also with a modulation.
// Pure: builds the questions as MIDI chords (bass first) and checks the answers.
import { cadence } from './cadence';
import type { Key } from './keys';
import { needOf, share, type Need } from './need';

export type DegreeKind = 'bass' | 'chord' | 'progression';
export interface DegreeSettings {
  /** model = Satzmodelle, see models.ts, speed = the same against the clock; where = a passage stops, see where.ts; phrase = passages like in a concerto, see phrases.ts */
  kind: DegreeKind | 'model' | 'speed' | 'phrase' | 'where';
  /** degrees in play, 1–7 */
  degrees: number[];
  mode: 'major' | 'minor' | 'both';
  /** a new key for every question, else one key per round */
  newKey: boolean;
  /** chords: also first inversions */
  inversions: boolean;
  /** chords in a progression */
  length: number;
  /** progressions: some of them modulate */
  modulation: boolean;
}

export interface Question {
  kind: DegreeKind;
  key: Key;
  chords: number[][];
  /** accepted degrees per chord; the first is the one shown. After a modulation: in the new key. In a progression they are those of the bass note. */
  accepted: number[][];
  /** progressions: the degrees of the chords themselves, for the solution */
  chordDegrees?: { degrees: number[]; sixth: boolean }[];
  /** degree of the home key that becomes the new tonic; 0 = no modulation */
  target: number;
  /** index of the first chord counted in the new key */
  newFrom?: number;
}

export const DEFAULT_DEGREES: DegreeSettings = {
  kind: 'bass', degrees: [1, 4, 5], mode: 'major', newKey: false, inversions: false, length: 4, modulation: false,
};
export const ROUND = 10;
/** In this order further degrees are suggested. */
const ORDER = [1, 5, 4, 6, 2, 3, 7];
export const nextDegree = (have: number[]) => ORDER.find((d) => !have.includes(d));

export const MIN_MODULATING = 5;
export const TARGETS = { major: [2, 3, 4, 5, 6], minor: [3, 4, 5, 6] };
export const targets = (k: Key) => (k.minor ? TARGETS.minor : TARGETS.major);

export type Random = () => number;
const pick = <T>(list: T[], r: Random): T => list[Math.floor(r() * list.length)];
const mod12 = (n: number) => ((n % 12) + 12) % 12;

/* ---- degrees. Minor is harmonic: 7 is the leading note, V is major; only III keeps the natural seventh. */
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 11] };
const scale = (k: Key) => (k.minor ? SCALE.minor : SCALE.major);
export const degreePc = (k: Key, degree: number) => mod12(k.pc + scale(k)[degree - 1]);

/** Pitch classes of the triad: root, third, fifth. */
export function triad(k: Key, degree: number): number[] {
  const pcs = [0, 2, 4].map((i) => degreePc(k, ((degree - 1 + i) % 7) + 1));
  if (k.minor && degree === 3) pcs[2] = mod12(k.pc + 10);
  return pcs;
}

/** The key on a degree of the home key, major or minor as its triad there (V of a minor key: minor). */
export function targetKey(k: Key, degree: number): Key {
  const [root, third] = triad(k, degree);
  return { pc: root, minor: (k.minor && degree === 5) || mod12(third - root) === 3 };
}

/** Chords that belong to both keys: [degree at home, degree in the new key]. They lead on to the new dominant. */
export function pivots(home: Key, to: Key): [number, number][] {
  const same = (a: number[], b: number[]) => a.every((x) => b.includes(x));
  const find = (degrees: number[]) => degrees.flatMap((n) =>
    [1, 2, 3, 4, 5, 6, 7].filter((h) => same(triad(home, h), triad(to, n))).map((h): [number, number] => [h, n]));
  const strong = find([2, 4, 6]);
  return strong.length ? strong : find([3]);
}

/* ---- voicing */
const LOW = 41, HIGH = 59; // bass F2–B3
const bassNotes = (pc: number) => [pc + 36, pc + 48].filter((m) => m >= LOW && m <= HIGH);
const nearest = (list: number[], to: number) => list.reduce((a, b) => (Math.abs(b - to) < Math.abs(a - to) ? b : a));

/** A chord to be voiced: its key, degree and the pitch class in the bass if that is not the root. */
interface Step { key: Key; degree: number; bass?: number }
const DIM = 6;

/** Every complete chord of bass and three upper voices without a doubled leading note, with what speaks against it. */
function voicings({ key, degree, bass }: Step): { v: number[]; cost: number }[] {
  const pcs = triad(key, degree), leading = degreePc(key, 7), low = bass ?? pcs[0], out: { v: number[]; cost: number }[] = [];
  const notes = Array.from({ length: 25 }, (_, i) => 55 + i).filter((m) => pcs.includes(mod12(m)));
  const soft = mod12(pcs[2] - pcs[0]) === DIM; // a diminished chord likes its third doubled
  for (const b of bassNotes(low)) for (const x of notes) for (const y of notes) for (const z of notes) {
    if (x > y || y > z || z - x > 12 || x <= b) continue;
    const v = [b, x, y, z], have = v.map(mod12), times = (p: number) => have.filter((q) => q === p).length;
    if (!pcs.every((p) => have.includes(p)) || times(leading) > 1) continue;
    const third = times(pcs[1]) > 1;
    out.push({ v, cost: (soft ? (third ? 0 : 4) : third ? (low === pcs[1] ? 10 : 3) : 0) + Math.max(0, x - b - 16) + (x === y || y === z ? 4 : 0) });
  }
  return out;
}

/** What speaks against going from one chord to the next. */
function motion(p: number[], v: number[], from: Step, to: Step): number {
  let s = Math.abs(v[0] - p[0]) * 0.3;
  const bass = Math.abs(v[0] - p[0]);
  if (bass > 7) s += bass === 12 ? 3 : 12;
  if (bass === 6) s += 3;
  const leading = degreePc(from.key, 7), sixth = [from.key, to.key].filter((k) => k.minor).map((k) => degreePc(k, 6));
  // the leading note of a dominant goes up
  const leads = (from.degree === 5 || from.degree === 7) && [leading, mod12(leading + 1)].some((x) => triad(to.key, to.degree).includes(x));
  for (let i = 0; i < 4; i++) {
    const step = v[i] - p[i], size = Math.abs(step);
    if (leads && mod12(p[i]) === leading && step !== 1 && step !== 0) s += 80;
    // no augmented second between the sixth and seventh of a minor key
    if (size === 3 && sixth.some((x) => (mod12(p[i]) === x && mod12(v[i]) === mod12(x + 3)) || (mod12(v[i]) === x && mod12(p[i]) === mod12(x + 3)))) s += 80;
    if (i) {
      s += size + (size > 7 ? 12 : size === 6 ? 10 : size > 4 ? 2 : 0);
      if (v[i] < p[i - 1] || (i < 3 && v[i] > p[i + 1])) s += 5;
    }
    for (let j = i + 1; j < 4; j++) {
      const now = mod12(v[j] - v[i]);
      if (now !== 0 && now !== 7) continue;
      if (step && v[j] !== p[j] && now === mod12(p[j] - p[i])) s += 80;
      // hidden ones between the outer voices
      else if (i === 0 && j === 3 && step * (v[3] - p[3]) > 0 && Math.abs(v[3] - p[3]) > 2) s += 8;
    }
  }
  return s;
}

/** The smoothest way through all chords, from the last chord of the cadence on. */
function voiceAll(list: Step[], start?: number[]): number[][] {
  const home: Step = { key: list[0].key, degree: 1 };
  let ways: { v: number[]; cost: number; before?: (typeof ways)[number] }[] = start ? [{ v: start, cost: 0 }] : [];
  list.forEach((to, i) => {
    const from = i ? list[i - 1] : home;
    ways = voicings(to).map(({ v, cost }) => {
      if (!ways.length) return { v, cost: cost + Math.abs(v[3] - 72) };
      let best = ways[0], least = Infinity;
      for (const w of ways) {
        if (w.cost >= least) continue;
        const c = w.cost + motion(w.v, v, from, to);
        if (c < least) [best, least] = [w, c];
      }
      return { v, cost: least + cost, before: best };
    });
  });
  const out: number[][] = [];
  for (let w: (typeof ways)[number] | undefined = ways.reduce((a, b) => (b.cost < a.cost ? b : a)); w && out.length < list.length; w = w.before) out.unshift(w.v);
  return out;
}

/* ---- progressions */
const NEXT: Record<number, number[]> = { 1: [4, 5, 6, 2, 3, 7], 2: [5, 5, 7], 3: [6, 4], 4: [5, 5, 1, 2, 7], 5: [1, 1, 6], 6: [2, 4, 5], 7: [1] };

/** Degrees of a progression: usual steps, within the chosen degrees, ending on I or V where possible. */
export function progression(degrees: number[], length: number, r: Random): number[] {
  const steps = (d: number) => {
    const usual = NEXT[d].filter((x) => degrees.includes(x));
    return usual.length ? usual : degrees.filter((x) => x !== d);
  };
  const ends = [1, 5].filter((d) => degrees.includes(d));
  let out: number[] = [];
  for (let tries = 0; tries < 60; tries++) {
    out = [degrees.includes(1) && r() < 0.7 ? 1 : pick(degrees, r)];
    while (out.length < length) out.push(pick(steps(out.at(-1)!), r));
    if (!ends.length || ends.includes(out.at(-1)!)) break;
  }
  return out;
}

/** All usual ways of `length` degrees that start on I and lead to `to`. */
function walks(length: number, to: number): number[][] {
  let list = [[1]];
  while (list[0].length < length) list = list.flatMap((w) => NEXT[w.at(-1)!].filter((d) => d !== 7 && d !== 3).map((d) => [...w, d]));
  const fit = list.filter((w) => w.at(-1) !== to && NEXT[w.at(-1)!].includes(to));
  return fit.length ? fit : list.filter((w) => w.at(-1) !== to);
}

function modulating(key: Key, s: DegreeSettings, r: Random): Question {
  const target = pick(targets(key), r), to = targetKey(key, target);
  const all = pivots(key, to);
  const chosen = all.filter(([h, n]) => s.degrees.includes(h) || s.degrees.includes(n));
  const [h, n] = pick(chosen.length ? chosen : all, r);
  // usual steps from I to the common chord, then the cadence in the new key
  const start = pick(walks(Math.max(MIN_MODULATING, s.length) - 3, h), r);
  const list = [...start.map((degree) => ({ key, degree })), { key, degree: h }, { key: to, degree: 5 }, { key: to, degree: 1 }];
  const accepted = [...start.map((d) => [d]), [...new Set([h, n])], [5], [1]];
  return {
    kind: 'progression', key, target, chords: voiceAll(list, cadence(key).at(-1)),
    accepted, chordDegrees: accepted.map((degrees) => ({ degrees, sixth: false })), newFrom: start.length + 1,
  };
}

/** The bass of a chord as a degree: its root, or its third in a first inversion. */
const bassOf = (degree: number, sixth: boolean) => (sixth ? ((degree + 1) % 7) + 1 : degree);
/** Degrees that can be in the bass of a progression without modulation. */
export const bassDegrees = (s: DegreeSettings) => [...new Set(s.degrees.flatMap((d) => (s.inversions ? [d, bassOf(d, true)] : [d])))].sort((a, b) => a - b);

/** Where a first inversion fits: not at the end, and a dominant with its leading note in the bass only before I. */
const sixthFits = (list: number[], i: number) => i < list.length - 1 && (list[i] !== 5 || list[i + 1] === 1);

/* ---- questions */
export const playsMinor = (s: DegreeSettings, r: Random) => s.mode === 'minor' || (s.mode === 'both' && r() < 0.5);

export function shuffle<T>(list: T[], r: Random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The same degree again, in another octave, position or key. */
export function again(q: Question, s: DegreeSettings, r: Random = Math.random): Question {
  const degree = q.accepted[0][0], key = s.newKey ? { pc: Math.floor(r() * 12), minor: q.key.minor } : q.key;
  return { ...q, key, chords: [q.kind === 'bass' ? [pick(bassNotes(degreePc(key, degree)), r)] : chordOn(key, degree, s.inversions && r() < 0.5)] };
}

/** With `need`, weak degrees come more often. */
export function makeRound(s: DegreeSettings, r: Random = Math.random, n = ROUND, need?: Need): Question[] {
  const degrees = s.degrees.length ? s.degrees : DEFAULT_DEGREES.degrees;
  const newKey = (): Key => ({ pc: Math.floor(r() * 12), minor: playsMinor(s, r) });
  // every degree about equally often, in random order
  const bag: number[] = [];
  while (bag.length < n) bag.push(...shuffle(degrees, r));
  const order = shuffle(need ? share(degrees, n, need, r) : bag.slice(0, n), r);
  /** the one of three with the most weak degrees */
  const useful = <T>(make: () => T, of: (x: T) => number[]): T => {
    const all = need ? [make(), make(), make()] : [make()], worth = all.map((x) => of(x).reduce((a, d) => a + needOf(need, d), 0) / of(x).length);
    return all[worth.indexOf(Math.max(...worth))];
  };
  const modulates = shuffle(order.map((_, i) => i % 2 === 0), r);
  let key = newKey();
  return order.map((degree, i) => {
    if (i && s.newKey) key = newKey();
    if (s.kind === 'bass') {
      const chords = [[pick(bassNotes(degreePc(key, degree)), r)]];
      return { kind: s.kind, key, target: 0, chords, accepted: [[degree]] };
    }
    if (s.kind !== 'progression') return { kind: 'chord', key, target: 0, chords: [chordOn(key, degree, s.inversions && r() < 0.5)], accepted: [[degree]] };
    if (s.modulation && modulates[i]) return useful(() => modulating(key, s, r), (x) => x.accepted.map(([d]) => d));
    const list = useful(() => progression(degrees, s.modulation ? Math.max(MIN_MODULATING, s.length) : s.length, r).map((d, i, all) => ({ d, sixth: s.inversions && sixthFits(all, i) && r() < 0.5 }))
      // the leading note in the bass leads to the root
      .map((x, i, all) => ({ ...x, sixth: x.sixth && !(i && x.d === 1 && bassOf(all[i - 1].d, all[i - 1].sixth) === 7) })),
      (x) => x.map(({ d, sixth }) => bassOf(d, sixth)));
    return {
      kind: s.kind, key, target: 0, accepted: list.map(({ d, sixth }) => [bassOf(d, sixth)]), chordDegrees: list.map(({ d, sixth }) => ({ degrees: [d], sixth })),
      chords: voiceAll(list.map(({ d, sixth }) => ({ key, degree: d, bass: sixth ? triad(key, d)[1] : undefined })), cadence(key).at(-1)),
    };
  });
}

/** One chord as it is heard after the cadence. */
export function chordOn(key: Key, degree: number, inverted = false): number[] {
  return voiceAll([{ key, degree, bass: triad(key, degree)[inverted ? 1 : 0] }], cadence(key).at(-1))[0];
}

/** A degree to compare with, played like the question. */
export function example(q: Question, degree: number): number[] {
  if (q.kind !== 'bass') return chordOn(q.key, degree);
  return [nearest(bassNotes(degreePc(q.key, degree)), q.chords[0][0])];
}

export interface Answer { degrees: (number | null)[]; target: number | null }
export const emptyAnswer = (q: Question): Answer => ({ degrees: q.accepted.map(() => null), target: null });

export function check(q: Question, a: Answer, modulation: boolean) {
  const degrees = q.accepted.map((ok, i) => a.degrees[i] !== null && ok.includes(a.degrees[i]!));
  const target = !modulation || a.target === q.target;
  return { degrees, target, all: target && degrees.every(Boolean) };
}
