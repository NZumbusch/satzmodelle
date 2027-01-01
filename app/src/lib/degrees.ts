// Hearing scale degrees after a cadence: bass notes, chords and progressions, also with a modulation.
// Pure: builds the questions as MIDI chords (bass first) and checks the answers. Progressions are set by the engine of the passages.
import { cadence } from './cadence';
import type { Key } from './keys';
import type { Decoration } from './diminution';
import { STRENGTH, needOf, pickBy, share, shuffle, type Need, type Random } from './need';
import { goalId, homeKey, relatedKey, setChords, type Phrase, type Shape } from './phrases';
import { pitch, type Pitch, type SpelledKey } from './sequences';

type DegreeKind = 'bass' | 'chord' | 'progression';
export interface DegreeSettings {
  /** model = Satzmodelle, see models.ts, speed = the same against the clock; where = a passage stops, see where.ts; goal = only the key a progression leads to; phrase = passages like in a concerto, see phrases.ts */
  kind: DegreeKind | 'model' | 'galant' | 'special' | 'speed' | 'phrase' | 'where' | 'goal';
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
  /** progressions: dominants and II also with their sevenths */
  sevenths?: boolean;
  /** progressions: diminutions in the voices */
  decoration?: Decoration;
  /** progressions: the bass leaps a lot, also to other octaves and to notes outside the key */
  leaps?: boolean;
}
/** Degrees with an accidental, as answers beside 1–7: raised 11–17, lowered 21–27. (8 was the raised fourth in a few saved rounds.) */
export const RAISED = 10, LOWERED = 20;
export const degreeName = (d: number) => (d === 8 || d === 4.5 ? '♯4' : d > LOWERED ? `♭${d - LOWERED}` : d > RAISED ? `♯${d - RAISED}` : String(d));
/** A note as a degree of the key, counted from its signature: in minor the leading note is ♯7. */
export function noteDegree(k: SpelledKey, p: Pitch): number {
  const step = mod7(p.l - k.l), alter = mod12(p.m - pitch(k, step).m + 6) - 6;
  return step + 1 + (alter > 0 ? RAISED : alter < 0 ? LOWERED : 0);
}

export interface Question {
  kind: DegreeKind;
  key: Key;
  chords: number[][];
  /** accepted degrees per chord; the first is the one shown. After a modulation: in the new key. In a progression they are those of the bass note. */
  accepted: number[][];
  /** progressions: the degrees of the chords themselves, for the solution */
  chordDegrees?: { degrees: number[]; shape: Shape; /** dominant of the next chord */ applied?: boolean; /** from the minor key on the same tonic */ borrowed?: boolean }[];
  /** progressions: the voices */
  phrase?: Phrase;
  /** degree of the home key that becomes the new tonic; 0 = no modulation */
  target: number;
  /** the new key is told: only the counting is practised */
  told?: boolean;
  /** index of the first chord counted in the new key */
  newFrom?: number;
  /** long progressions: a third key, its tonic also counted from the home key; 1 leads back home */
  second?: { target: number; newFrom: number };
  /** a second reading that is just as right: it closes on the dominant, or in the key of the dominant */
  also?: { target: number; newFrom: number; accepted: number[][] };
}

export const DEFAULT_DEGREES: DegreeSettings = {
  kind: 'bass', degrees: [1, 4, 5], mode: 'major', newKey: false, inversions: false, length: 4, modulation: false,
};
export const ROUND = 10;
/** In this order further degrees are suggested. */
const ORDER = [1, 5, 4, 6, 2, 3, 7];
export const nextDegree = (have: number[]) => ORDER.find((d) => !have.includes(d));

export const MIN_MODULATING = 5;
/** From this length on a progression can go through three keys. */
export const THREE_KEYS = 8;
const TARGETS = { major: [2, 3, 4, 5, 6], minor: [3, 4, 5, 6] };
export const targets = (k: Key) => (k.minor ? TARGETS.minor : TARGETS.major);

const pick = <T>(list: T[], r: Random): T => list[Math.floor(r() * list.length)];
const mod12 = (n: number) => ((n % 12) + 12) % 12, mod7 = (n: number) => ((n % 7) + 7) % 7;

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

/** Every complete chord of bass and three upper voices without a doubled leading note, with what speaks against it. */
function voicings(key: Key, pcs: number[], low: number): { v: number[]; cost: number }[] {
  const leading = degreePc(key, 7), out: { v: number[]; cost: number }[] = [];
  const notes = Array.from({ length: 25 }, (_, i) => 55 + i).filter((m) => pcs.includes(mod12(m)));
  for (const b of bassNotes(low)) for (const x of notes) for (const y of notes) for (const z of notes) {
    if (!(x < y && y < z) || z - x > 12 || x <= b) continue;
    const have = [b, x, y, z].map(mod12), times = (p: number) => have.filter((q) => q === p).length;
    if (!pcs.every((p) => have.includes(p)) || times(leading) > 1) continue;
    out.push({ v: [b, x, y, z], cost: (times(pcs[1]) > 1 ? 3 : 0) + Math.max(0, x - b - 16) });
  }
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

/** How it goes on in the new key: the dominant, which only fits there, comes at different places. Closes on I or V. */
const TAILS: Record<number, number[][]> = { 2: [[5, 1]], 3: [[5, 1, 5]], 4: [[5, 1, 5, 1], [5, 6, 5, 1], [5, 1, 4, 5], [5, 6, 4, 5], [5, 1, 2, 5]] };

/** From the dominant of a key over its tonic to the chord that leads on, in `length` chords. */
function middles(length: number, to: number): number[][] {
  if (length === 2) return to === 1 ? [[5, 1]] : [];
  return [[5, 1], [5, 6]].filter((x) => length > 3 || NEXT[x[1]].includes(to)).flatMap((x) => (length === 3 ? [[...x, to]] : NEXT[x[1]].filter((d) => ![3, 5, 7, to].includes(d) && NEXT[d].includes(to)).map((d) => [...x, d, to])));
}
const sameKey = (a: Key, b: Key) => a.pc === b.pc && a.minor === b.minor;
/** Three keys: to the common chord, over the dominant and tonic of the second key to the next common chord, and a close in the third. */
function threeKeys(home: SpelledKey, length: number, first: number, r: Random) {
  const one = relatedKey(home, first - 1), ways = [1, ...targets(home)].filter((d) => d !== first).filter((d) => targets(one).some((x) => sameKey(relatedKey(one, x - 1), relatedKey(home, d - 1))));
  for (let tries = 0; tries < 40 && ways.length; tries++) {
    // back home in about a third
    const target = ways.includes(1) && r() < 0.35 ? 1 : pick(ways, r), two = relatedKey(home, target - 1), a = pick(pivots(home, one), r), ends = pivots(one, two);
    const tail = pick(TAILS[2 + Math.floor(r() * 2)], r), middle = 2 + Math.floor(r() * 3), before = length - tail.length - middle - 1;
    if (!ends.length || before < ([1, 3].includes(a[0]) ? 2 : 1)) continue;
    const b = pick(ends, r), rows = middles(middle, b[0]);
    if (!rows.length) continue;
    const list = [...pick(walks(before, a[0]), r), a[0], ...pick(rows, r), ...tail], starts = before + 1;
    return { list, both: [a, b], starts, second: { target, newFrom: starts + middle } };
  }
}

/** The degree in the bass of a chord (1–7). */
const BASS: Record<Shape, number> = { root: 0, sixth: 2, seventh: 0, sixfive: 2, second: 6 };
const bassOf = (degree: number, shape: Shape) => ((degree - 1 + BASS[shape]) % 7) + 1;
/** Degrees that can be in the bass of a progression without modulation; with leaps any. */
export const bassDegrees = (s: DegreeSettings) =>
  s.leaps ? [1, 2, 3, 4, 5, 6, 7] : [...new Set(s.degrees.flatMap((d) => [d, ...(s.inversions ? [bassOf(d, 'sixth')] : []), ...(s.inversions && s.sevenths && d === 5 ? [4] : [])]))].sort((a, b) => a - b);

/** Root position, inversions and sevenths where they fit; `common`: the places of chords that belong to two keys. */
function shapes(list: number[], s: DegreeSettings, minor: (i: number) => boolean, r: Random, common: number[] = []): Shape[] {
  const out: Shape[] = [];
  list.forEach((d, i) => {
    const next = list[i + 1], before = out[i - 1], x = r();
    if (before === 'second') return out.push('sixth');
    // a progression ends in root position, and the leading note in the bass leads to the root
    if (next === undefined || (i && d === 1 && bassOf(list[i - 1], before) === 7)) return out.push('root');
    if (d === 5 && next === 1) {
      if (s.inversions && s.sevenths && x < 0.15 && i + 2 < list.length) return out.push('second');
      if (s.inversions && x < 0.4) return out.push(s.sevenths && r() < 0.6 ? 'sixfive' : 'sixth');
      return out.push(s.sevenths && r() < 0.5 ? 'seventh' : 'root');
    }
    if (s.inversions && s.sevenths && !common.includes(i) && d === 2 && next === 5 && x < 0.3) return out.push('sixfive');
    // diminished triads like the sixth chord best
    out.push(s.inversions && d !== 5 && x < (d === 7 || (d === 2 && minor(i)) ? 0.7 : 0.3) ? 'sixth' : 'root');
  });
  return out;
}

/** Seconds of a minim: held chords slower than figures. */
export const paceOf = (s: DegreeSettings) => (s.decoration && s.decoration !== 'none' ? 1 : 1.3);

/** One progression, set by the engine of the passages. */
export function progressionQuestion(home: SpelledKey, s: DegreeSettings, modulates: boolean, r: Random, need?: Need): Question {
  const degrees = s.degrees.length ? s.degrees : DEFAULT_DEGREES.degrees, length = s.modulation || modulates ? Math.max(MIN_MODULATING, s.length) : s.length;
  const rich = !!s.decoration && s.decoration !== 'none';
  for (let tries = 0; ; tries++) {
    let list = progression(degrees, modulates ? 0 : length, r), target = 0, to = home, both: number[][] = [], starts = 0, second: Question['second'];
    if (modulates) {
      target = pickBy(targets(home), (d) => needOf(need, goalId(home.minor, d - 1)), r);
      to = relatedKey(home, target - 1);
      const all = pivots(home, to), chosen = all.filter(([h, n]) => s.degrees.includes(h) || s.degrees.includes(n));
      both = [pick(chosen.length ? chosen : all, r)];
      // usual steps from I to the common chord, then on in the new key; where only the goal is asked it closes at once.
      // I and III need a chord before them: I is not repeated, and III can have its own dominant
      const common = both[0][0], most = Math.min(4, [1, 3].includes(common) ? length - 3 : length - 2), rest = s.kind === 'goal' ? 2 : 2 + Math.floor(r() * (most - 1)), tail = pick(TAILS[rest], r);
      list = [...pick(walks(length - rest - 1, common), r), common, ...tail];
      starts = length - rest;
      // long ones mostly go on to a third key
      const three = length >= THREE_KEYS && s.kind === 'progression' && r() < 0.6 ? threeKeys(home, length, target, r) : undefined;
      if (three) ({ list, both, starts, second } = three);
    }
    // where only the goal is asked, staying at home sounds just like leaving: from I to a cadence
    else if (s.kind === 'goal') list = [...pick(walks(length - 2, 5), r), 5, 1];
    const newFrom = modulates ? starts : undefined, keyAt = (i: number) => (second && i >= second.newFrom ? relatedKey(home, second.target - 1) : newFrom !== undefined && i >= newFrom ? to : home);
    const commons = [newFrom, second?.newFrom].map((x) => (x === undefined ? -1 : x - 1));
    const form = shapes(list, s, (i) => keyAt(i).minor, r, commons);
    // a chord on the way becomes the dominant of the next one, mostly with its leading note in the bass
    const applied = list.map(() => false);
    if (s.leaps) for (let i = (newFrom ?? list.length) - 2; i > 0; i--) {
      const [d, next] = [list[i], list[i + 1]];
      if (applied[i + 1] || next === 1 || next === 7 || (home.minor && next === 2) || ![(next + 3) % 7 + 1, next - 1].includes(d) || r() > (next === 5 ? 0.6 : 0.35)) continue;
      applied[i] = true;
      // in minor the dominant of III stands on the lowered leading note
      form[i] = home.minor && next === 3 ? 'root' : r() < 0.6 ? 'sixfive' : 'sixth';
      form[i + 1] = 'root';
    }
    // in major the minor IV⁶ before the dominant, with the lowered sixth degree in the bass
    const borrowed = list.map((d, i) => !!s.leaps && !home.minor && i > 0 && d === 4 && list[i + 1] === 5 && !applied[i - 1] && !applied[i] && i + 1 < (newFrom ?? list.length) && r() < 0.4);
    borrowed.forEach((x, i) => { if (x) [form[i], form[i + 1]] = ['sixth', 'root']; });
    // with figures the last chord comes on a strong beat
    const dur = (i: number) => (i === list.length - 1 || (rich && i === list.length - 2 && i % 2 === 0) ? 2 : 1);
    const phrase = setChords(list.map((d, i) => ({ key: applied[i] ? relatedKey(home, list[i + 1] - 1) : borrowed[i] ? { ...home, minor: true } : keyAt(i), degree: applied[i] ? 4 : d - 1, shape: form[i], dur: dur(i) })), rich && r() < 0.5 ? 'solo' : 'tutti', { decoration: s.decoration ?? 'none', four: true, leaps: s.leaps }, r, tries > 60);
    if (!phrase) continue;
    const chordDegrees = list.map((d, i) => ({ degrees: commons.includes(i) ? [...new Set(both[commons.indexOf(i)])] : [applied[i] ? 5 : d], shape: form[i], ...(applied[i] ? { applied: true } : borrowed[i] ? { borrowed: true } : {}) }));
    // with leaps the accidental counts too
    const accepted = chordDegrees.map((x, i) => s.leaps
        ? (x.degrees.length > 1 ? [keyAt(i), keyAt(i + 1)] : [keyAt(i)]).map((k) => noteDegree(k, phrase.harmonies[i].voices[0]))
        : x.degrees.map((d) => bassOf(d, x.shape)));
    // the dominant with its own dominant before it, at the very end: nothing decides against its key
    const close = list.length - 2, dominant = relatedKey(home, 4);
    return {
      kind: 'progression', key: home, target, newFrom, ...(second ? { second } : {}), phrase, chordDegrees, accepted,
      ...(s.modulation && !modulates && !home.minor && applied[close] && list.at(-1) === 5
        ? { also: { target: 5, newFrom: close, accepted: accepted.map((x, i) => (i < close ? x : [noteDegree(dominant, phrase.harmonies[i].voices[0])])) } } : {}),
      chords: phrase.harmonies.map((h) => [...h.voices, ...(h.viola ? [h.viola] : [])].map((p) => p.m).sort((a, b) => a - b)),
    };
  }
}

/** A third of the modulations missed. */
const OFTEN = 1 + STRENGTH * 0.33;

/* ---- questions */
const playsMinor = (s: DegreeSettings, r: Random) => s.mode === 'minor' || (s.mode === 'both' && r() < 0.5);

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
  // where modulations were missed, three of four progressions modulate instead of every other one
  const often = needOf(need, 'away') > OFTEN;
  const modulates = shuffle(order.map((_, i) => (s.kind === 'goal' ? i % 5 !== 4 : often ? i % 4 !== 3 : i % 2 === 0)), r);
  let key = newKey(), home = homeKey(key.minor, r);
  return order.map((degree, i) => {
    if (i && s.newKey) [key, home] = [newKey(), homeKey(playsMinor(s, r), r)];
    if (s.kind === 'bass') {
      const chords = [[pick(bassNotes(degreePc(key, degree)), r)]];
      return { kind: s.kind, key, target: 0, chords, accepted: [[degree]] };
    }
    if (s.kind === 'goal') return progressionQuestion(home, s, modulates[i], r, need);
    if (s.kind !== 'progression') return { kind: 'chord', key, target: 0, chords: [chordOn(key, degree, s.inversions && r() < 0.5)], accepted: [[degree]] };
    return useful(() => progressionQuestion(home, s, s.modulation && modulates[i], r, need), (x) => x.accepted.map(([d]) => d));
  });
}

/** One chord as it is heard after the cadence. */
export function chordOn(key: Key, degree: number, inverted = false): number[] {
  const pcs = triad(key, degree), before = cadence(key).at(-1)!;
  // near the last chord of the cadence
  const far = (x: { v: number[]; cost: number }) => x.cost + x.v.reduce((n, m, i) => n + Math.abs(m - before[i]), 0);
  return voicings(key, pcs, pcs[inverted ? 1 : 0]).reduce((a, b) => (far(b) < far(a) ? b : a)).v;
}

/** A degree to compare with, played like the question. */
export function example(q: Question, degree: number): number[] {
  if (q.kind !== 'bass') return chordOn(q.key, degree);
  return [nearest(bassNotes(degreePc(q.key, degree)), q.chords[0][0])];
}

/** The key in which it ends, as a step of the home key (0 = home). */
export const goalOf = (q: Question) => (q.target ? q.target - 1 : 0);
/** What tells the goal: is the last chord minor, and which note of the old key is in it, 1 or 7? In minor that is the seventh of the signature. */
export function lastChord(p: Phrase): { minor: boolean; old: 'home' | 'one' | 'seven' | 'neither' } {
  // the whole triad, also where a voice leaves out its fifth
  const pcs = [0, 2, 4].map((x) => mod12(pitch(p.end, x).m)), has = (step: number) => pcs.includes(mod12(pitch(p.key, step).m));
  return { minor: p.end.minor, old: p.end.pc === p.key.pc ? 'home' : has(0) ? 'one' : has(6) ? 'seven' : 'neither' };
}

/** `from`: the first chord counted in the new key; null: none; missing in rounds from before it was asked. `second`: another new key after it. */
export interface Answer { degrees: (number | null)[]; target: number | null; from?: number | null; second?: Mark | null }
/** A new key and the chord it begins with; its tonic is counted from the home key. */
export interface Mark { target: number | null; from: number }
export const emptyAnswer = (q: Question): Answer => ({ degrees: q.accepted.map(() => null), target: q.told ? q.target : null, from: null });
/** The new keys that were written. */
export const marksOf = (a: Answer): Mark[] => (a.from == null ? [] : [{ target: a.target, from: a.from }, ...(a.second ? [a.second] : [])]);
/** The new keys of a question. */
export const changesOf = (q: Question): { target: number; from: number }[] => (q.newFrom === undefined ? [] : [{ target: q.target, from: q.newFrom }, ...(q.second ? [{ target: q.second.target, from: q.second.newFrom }] : [])]);

/** The reading an answer is measured by: the one whose key was named. */
export const measured = (q: Question, a: Answer): Question => (q.also && a.target === q.also.target ? { ...q, ...q.also } : q);

/** The earliest chord from which one can count in the new key: from there on every chord belongs to it, and only the first ones to both. */
export function earliest(q: Question): number {
  const from = q.newFrom ?? q.accepted.length;
  if (!q.phrase || q.newFrom === undefined) return from;
  const to = relatedKey(q.phrase.key, q.target - 1), own = new Set([0, 1, 2, 3, 4, 5, 6].map((i) => mod12(pitch(to, i).m)));
  let first = from - 1;
  while (first > 1 && q.phrase.harmonies[first - 1].voices.every((v) => own.has(mod12(v.m)))) first--;
  return first;
}

const inNewKey = (q: Question, i: number) => noteDegree(relatedKey(q.phrase!.key, q.target - 1), q.phrase!.harmonies[i].voices[0]);

/** One or two changes of key as questions with one each: from home to the second key, and from there to the third. `at`: its first chord. */
export function partsOf(asked: Question, a: Answer): { q: Question; a: Answer; at: number }[] {
  const marks = marksOf(a), { second, ...q } = asked;
  const plain = (m: Mark | undefined, n: number): Answer => ({ degrees: a.degrees.slice(0, n), target: m?.target ?? 0, from: m?.from ?? null });
  if (!second || !q.phrase || q.newFrom === undefined) return [{ q: asked, a: a.second ? plain(marks.find((m) => m.target === asked.target) ?? marks[0], a.degrees.length) : a, at: 0 }];
  const at = q.newFrom, home = q.phrase.key, one = relatedKey(home, q.target - 1), phrase = q.phrase;
  /** a key counted from the second one */
  const from = (target: number) => mod7(relatedKey(home, target - 1).l - one.l) + 1;
  const cut = (k: number, to?: number) => ({ accepted: q.accepted.slice(k, to), chords: q.chords.slice(k, to), chordDegrees: q.chordDegrees?.slice(k, to) });
  // who only wrote the third key missed the second one
  const first = marks.find((m) => m.target === q.target) ?? (marks.length > 1 || marks[0]?.target !== second.target ? marks[0] : undefined);
  const next = first && marks.length > 1 ? marks[marks.indexOf(first) + 1] : marks.find((m) => m !== first);
  const known = first?.target === q.target;
  return [
    { at: 0, q: { ...q, ...cut(0, second.newFrom), phrase: { ...phrase, end: one, harmonies: phrase.harmonies.slice(0, second.newFrom) } }, a: plain(first, second.newFrom) },
    { at, q: { ...q, ...cut(at), key: one, target: from(second.target), newFrom: second.newFrom - at, phrase: { ...phrase, key: one, harmonies: phrase.harmonies.slice(at) } },
      a: { degrees: a.degrees.slice(at), target: known && next?.target ? from(next.target) : 0, from: known && next ? Math.max(0, next.from - at) : null } },
  ];
}

/** The solution with one number per chord, counted from where the answer begins the new key if that is a right place. */
export function solution(asked: Question, a: Answer, modulation: boolean): { changes: { target: number; from: number }[]; degrees: number[]; chords: Question['chordDegrees'] } {
  if (asked.second) {
    const [x, y] = partsOf(asked, a), [s, r] = [x, y].map((p) => solution(p.q, p.a, modulation));
    return { changes: [s.changes[0], { target: asked.second.target, from: r.changes[0].from + y.at }], degrees: [...s.degrees.slice(0, y.at), ...r.degrees], chords: [...s.chords!.slice(0, y.at), ...r.chords!] };
  }
  const q = measured(asked, a), n = q.accepted.length, r = check(asked, a, modulation);
  const own = modulation && q.newFrom !== undefined && r.target && r.place && a.from != null && !!q.phrase, from = own ? a.from! : q.newFrom ?? n;
  /** chords of both keys that were counted in the new one */
  const moved = (i: number) => i >= from && i < (q.newFrom ?? n);
  const degrees = q.accepted.map((ok, i) => (!moved(i) ? ok[0] : i === q.newFrom! - 1 ? ok.at(-1)! : ok[0] > 7 || inNewKey(q, i) < 8 ? inNewKey(q, i) : inNewKey(q, i) % 10));
  const chords = q.chordDegrees?.map((x, i) => ({ ...x, degrees: [moved(i) ? ((x.degrees[0] - q.target + 7) % 7) + 1 : x.degrees[0]] }));
  return { changes: q.target ? [{ target: q.target, from }] : [], degrees, chords };
}

export function check(asked: Question, a: Answer, modulation: boolean): { degrees: boolean[]; target: boolean; place: boolean; all: boolean } {
  if (asked.second || a.second) {
    const parts = partsOf(asked, a), list = parts.map((p) => check(p.q, p.a, modulation));
    const degrees = parts.flatMap((p, i) => list[i].degrees.slice(0, parts[i + 1] ? parts[i + 1].at - p.at : undefined));
    const target = !modulation || (marksOf(a).length === changesOf(measured(asked, a)).length && list.every((x) => x.target)), place = list.every((x) => x.place);
    return { degrees, target, place, all: target && place && degrees.every(Boolean) };
  }
  const q = measured(asked, a), n = q.accepted.length;
  const minorAt = (i: number) => (q.newFrom !== undefined && i >= q.newFrom ? targetKey(q.key, q.target).minor : q.key.minor);
  // in major nobody means another note by ♯7 than the leading note
  const meant = (d: number, i: number) => (d === RAISED + 7 && !minorAt(i) ? 7 : d);
  const target = !modulation || (a.target ?? 0) === q.target;
  // where the new key begins is only looked at when it is the right one
  const placed = modulation && target && q.newFrom !== undefined && a.from != null && !!q.phrase, first = placed ? earliest(q) : n;
  const place = !placed || (a.from! >= first && a.from! <= q.newFrom!);
  /** right on the line it was written on: the common chord has one number in the old key and one in the new key */
  const fits = (i: number) => {
    const ok = q.accepted[i];
    if (!placed || i >= q.newFrom!) return ok;
    if (i < a.from!) return [ok[0]];
    if (i === q.newFrom! - 1) return [ok.at(-1)!];
    const d = inNewKey(q, i);
    return i >= first ? [d, d % 10] : ok;
  };
  const degrees = q.accepted.map((_, i) => a.degrees[i] !== null && fits(i).includes(meant(a.degrees[i]!, i)));
  return { degrees, target, place, all: target && place && degrees.every(Boolean) };
}
