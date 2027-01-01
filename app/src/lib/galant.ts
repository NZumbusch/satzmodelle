// Satzmodelle of the classical style by ear: the schemata that Gjerdingen describes, each in a place where it belongs, as piano
// music. Pure: the models as steps of the scale, the excerpts around them, the questions. The dress is made in classic.ts.
import { linesOf, METRES, scaleOf, setPiano, type Dress, type Metre, type Piece, type Stage } from './classic';
import type { Key } from './keys';
import { spelled, type LineNote } from './models';
import { pickBy, share, shuffle, type Need, type Random } from './need';
import { NATURAL, SCALES, mod, type Pitch, type SpelledKey } from './sequences';

/** What they do, and the models that do it. */
export const ROLES = {
  opens: ['romanesca', 'doremi', 'meyer', 'solfami'],
  continues: ['prinner', 'fonte', 'monte', 'fenaroli'],
  waits: ['ponte', 'indugio'],
  closes: ['quiescenza'],
} as const;
export type GalantRole = keyof typeof ROLES;
type SchemaId = (typeof ROLES)[GalantRole][number];
/** Chords that stand out. `augmented` is any of the three sixth chords. */
export const SPECIAL = ['neapolitan', 'augmented', 'italian', 'german', 'french', 'diminished', 'applied', 'minorfour'] as const;
export type SpecialId = (typeof SPECIAL)[number];
/** What can be asked as piano music: a model or a special chord. */
export type GalantId = SchemaId | SpecialId;
export const isSpecial = (x: string): x is SpecialId => (SPECIAL as readonly string[]).includes(x);
export const ROLE_IDS = Object.keys(ROLES) as GalantRole[];
export const GALANT: SchemaId[] = ROLE_IDS.flatMap((x) => [...ROLES[x]]);
export const isGalant = (x: string): x is GalantId => (GALANT as string[]).includes(x) || isSpecial(x);
export const roleOfModel = (m: GalantId) => ROLE_IDS.find((x) => (ROLES[x] as readonly string[]).includes(m));

/** A step of the scale from the tonic (7 = an octave higher) with its alteration. */
type S = number | [number, number];
interface Plan { bass: S; top: S; /** steps of the chord */ chord: S[]; /** other notes of the scale that change here */ alter?: Record<number, number>; /** how many times as long */ long?: number; trill?: boolean; close?: boolean; whole?: boolean }
const p = (bass: S, top: S, chord: S[], more: Partial<Plan> = {}): Plan => ({ bass, top, chord, ...more });
const I: S[] = [0, 2, 4], II: S[] = [1, 3, 5], IV: S[] = [3, 5, 0], V: S[] = [4, 6, 1], V7: S[] = [4, 6, 1, 3], VI: S[] = [5, 0, 2];
/** the dominants of II, IV and V */
const TO2: S[] = [5, [0, 1], 2, 4], TO4: S[] = [0, 2, 4, [6, -1]], TO5: S[] = [1, [3, 1], 5, 0];
const D2 = { 0: 1, 6: -1 }, D4 = { 6: -1 }, D5 = { 3: 1 };

/** Every model with one or more melodies; the bass is what makes it. */
const PLANS: Record<SchemaId, Plan[][]> = {
  romanesca: [
    [p(0, 7, I), p(-1, 11, V), p(-2, 7, VI), p(-5, 7, I)],
    [p(0, 9, I), p(-1, 8, V), p(-2, 7, VI), p(-5, 4, I)],
  ],
  doremi: [[p(0, 7, I), p(-1, 8, V7), p(0, 9, I, { long: 2 })]],
  meyer: [[p(0, 7, I), p(1, 6, V7), p(-1, 10, V7), p(0, 9, I)]],
  solfami: [[p(0, 11, I), p(1, 10, II), p(-1, 10, V7), p(0, 9, I)]],
  prinner: [[p(3, 12, IV), p(2, 11, I), p(1, 10, [6, 1, 3]), p(0, 9, I)]],
  fonte: [[p([0, 1], 11, TO2, { alter: D2 }), p(1, 10, II, { alter: D2 }), p(-1, 10, V7), p(0, 9, I)]],
  monte: [[p(2, [6, -1], TO4, { alter: D4 }), p(3, 5, IV, { alter: D4 }), p([3, 1], 7, TO5, { alter: D5 }), p(4, 6, V, { alter: D5 })]],
  fenaroli: [[p(-1, 10, V7), p(0, 9, I), p(1, 6, V7), p(2, 7, I)]],
  ponte: [[p(-3, 4, V), p(-3, 6, V7), p(-3, 8, V7), p(-3, 10, V7)], [p(-3, 8, V), p(-3, 10, V7), p(-3, 8, V), p(-3, 10, V7)]],
  indugio: [[p(3, 8, [1, 3, 5, 0]), p(3, 10, [1, 3, 5, 0]), p(3, 12, [1, 3, 5, 0]), p([3, 1], 7, [[3, 1], 5, 0, 2], { alter: D5 }), p(4, 6, V, { alter: D5 })]],
  quiescenza: [[p(0, [13, -1], TO4, { alter: D4 }), p(0, 12, IV, { alter: D4 }), p(0, 13, [6, 1, 3]), p(0, 14, I)]],
};
/**
 * A special chord between the chord before it and its resolution. Where they stand and how often is taken from the Annotated Mozart
 * Sonatas: the augmented sixth mostly after the subdominant with the sixth in the bass and always before the dominant; German and
 * Italian equally often, the French one rarely; the Neapolitan as a sixth chord.
 */
function special(id: SpecialId, minor: boolean, r: Random): Plan[] {
  /** the steps as they are in minor, and as they are in major */
  const low = (s: number): S => (minor ? s : [s, -1]), high = (s: number): S => (minor ? [s, 1] : s), up = (...list: number[]) => Object.fromEntries(list.filter(() => minor).map((s) => [s, 1])), down = (...list: number[]) => Object.fromEntries(list.filter(() => !minor).map((s) => [s, -1]));
  const six: S[] = [4, 0, 2];
  if (id === 'augmented') return special(pickBy(['german', 'italian', 'french'] as const, (x) => ({ german: 62, italian: 56, french: 7 })[x], r), minor, r);
  if (id === 'german' || id === 'italian' || id === 'french') {
    const chord: S[] = [low(5), 0, [3, 1], ...(id === 'german' ? [low(2)] : id === 'french' ? [1] : [])], alter = { 3: 1, ...down(5, ...(id === 'german' ? [2] : [])) };
    return pick([
      [p(-2, 10, IV), p(low(-2), [10, 1], chord, { alter }), p(-3, 11, V)],
      [p(0, 7, I), p(low(-2), 7, chord, { alter }), p(-3, 6, V)],
      ...(id === 'german' ? [[p(0, 9, I), p(low(-2), low(9), chord, { alter }), p(-3, 9, six), p(-3, 8, V7)]] : []),
    ], r);
  }
  if (id === 'neapolitan') {
    const chord: S[] = [[1, -1], 3, low(5)], alter = { 1: -1, ...down(5) };
    return pick([
      [p(2, 7, I), p(3, [8, -1], chord, { alter }), p(4, 6, V)],
      [p(2, 7, I), p(3, [8, -1], chord, { alter }), p(4, 7, six), p(4, 6, V7)],
      [p(0, 9, I), p(3, low(12), chord, { alter }), p(4, 11, six), p(4, 10, V7)],
    ], r);
  }
  if (id === 'diminished') {
    const five: S[] = [[3, 1], high(5), 0, low(2)], own: S[] = [6, 1, 3, low(5)], a5 = { 3: 1, ...up(5), ...down(2) }, a1 = down(5);
    return pick([
      [p(3, 8, II), p([3, 1], 7, five, { alter: a5 }), p(4, 6, V)],
      [p(0, 9, I), p([3, 1], low(9), five, { alter: a5 }), p(4, 8, V)],
      [p(0, 11, I), p(-1, low(12), own, { alter: a1 }), p(0, 11, I)],
      [p(0, 9, I), p(-1, 10, own, { alter: a1 }), p(0, 9, I)],
      ...(minor ? [] : [[p(0, 11, I), p([0, 1], [13, -1], [[0, 1], 2, 4, [6, -1]], { alter: D2 }), p(1, 12, II)]]),
    ], r);
  }
  if (id === 'applied') return pick([
    [p(0, 9, I), p([3, 1], 7, [1, [3, 1], high(5), 0], { alter: { 3: 1, ...up(5) } }), p(4, 6, V)],
    ...(minor ? [] : [
      [p(0, 11, I), p([0, 1], 11, TO2, { alter: D2 }), p(1, 10, II)],
      [p(-3, 8, V), p([-3, 1], 8, [2, [4, 1], 6, 1], { alter: { 4: 1 } }), p(-2, 7, VI)],
      [p(0, 11, I), p(2, [13, -1], TO4, { alter: D4 }), p(3, 12, IV)],
    ]),
  ], r);
  const chord: S[] = [3, [5, -1], 0], alter = { 5: -1 };
  return pick([
    [p(3, 12, IV), p(3, [12, -1], chord, { alter }), p(0, 11, I)],
    [p(0, 11, I), p(3, [12, -1], chord, { alter }), p(4, 11, six), p(4, 10, V7)],
  ], r);
}
/** In minor their alterations would make another model. */
const MAJOR: GalantId[] = ['romanesca', 'fonte', 'monte', 'quiescenza', 'minorfour'];
export const onlyMajor = (m: GalantId) => MAJOR.includes(m);

/** Chords before and after; the last one of a half close is the dominant. */
const BEFORE: Plan[][] = [[p(0, 7, I), p(0, 9, I)], [p(0, 9, I), p(0, 11, I)], [p(0, 11, I), p(0, 9, I)]];
/** the bass rises to the dominant, or falls to it where it is low already */
const FULL: Plan[][] = [3, -4].flatMap((b) => ([[8, II], [12, IV]] as [number, S[]][]).map(([top, first]) => [p(b, top, first), p(b + 1, 9, I), p(b + 1, 8, V7, { trill: true }), p(0, 7, I, { close: true })]));
const HALF: Plan[][] = [[p(0, 9, I), p(3, 8, II), p(4, 6, V, { close: true })]];
const HOME: Plan[][] = [[p(0, 9, I), p(0, 7, I, { close: true })]];

const step = (x: S) => (typeof x === 'number' ? { s: x, a: 0 } : { s: x[0], a: x[1] });
function place(k: SpelledKey, tonic: number, x: S, leading: boolean): Pitch {
  const { s, a } = step(x), n = mod(s, 7);
  return { l: k.l + 7 * Math.round((tonic - NATURAL[k.l]) / 12) + s, m: tonic + 12 * Math.floor(s / 7) + SCALES[k.minor ? 'minor' : 'major'][n] + a + (k.minor && leading && n === 6 && !a ? 1 : 0) };
}

/** Usual keys of the sonatas, as pitch classes: major, minor. */
const KEYS = { major: [0, 2, 5, 7, 9, 10, 3], minor: [9, 0, 2, 4, 7] };

export interface Span { id: GalantId; /** stages from, to */ from: number; to: number }
export interface GalantQuestion {
  /** what is asked, in order */
  models: GalantId[]; key: Key; metre: Metre; spans: Span[]; piece: Piece;
  /** only the skeleton, over the same time */
  plain: Piece; stages: Stage[]; lines: LineNote[];
  /** degrees of melody and bass over each stage of a model, as in the books */
  degrees: { at: number; top: string; bass: string }[];
}
export interface GalantSettings { models: GalantId[]; dress: Exclude<Dress, 'plain'>; /** with chords before and after it */ context: boolean; /** several models in a row */ row?: boolean; /** seconds of a quarter */ quarter: number }

const pick = <T>(list: readonly T[], r: Random) => list[Math.floor(r() * list.length)];
/** As written in the books: a sharp or flat before the degree. */
const flat = (x: S) => step(x).s;
const degree = (x: S) => { const { s, a } = step(x); return `${a > 0 ? '♯' : a < 0 ? '♭' : ''}${mod(s, 7) + 1}`; };

/** What may stand where, for several models in a row: an opening, something that goes on, something that waits or closes. */
function rowOf(among: GalantId[], r: Random): GalantId[] {
  if (among.some(isSpecial)) return shuffle(among, r).slice(0, 2);
  const of = (x: GalantRole, not: GalantId[] = []) => { const own = among.filter((m) => roleOfModel(m) === x && !not.includes(m)); return own.length ? [pick(own, r)] : []; };
  const first = of('opens'), second = of('continues'), third = r() < 0.5 ? of('continues', second) : r() < 0.5 ? of('waits') : of('closes');
  return [...first, ...second, ...(third.length ? third : of('continues', second))];
}

export function galantQuestion(models: GalantId[], key: Key, s: Pick<GalantSettings, 'dress' | 'context'>, r: Random = Math.random, metre: Metre = pick(['4/4', '4/4', '3/4', '6/8'], r)): GalantQuestion {
  const k = spelled(key), plans: (Plan & { part?: boolean })[] = [], spans: Span[] = [];
  /** in the octave that lies nearest to what came before */
  const moved = (list: Plan[], of: 'top' | 'bass', low: number, high: number): Plan[] => {
    const prev = plans[plans.length - 1], own = list.map((x) => flat(x[of]));
    if (!prev) return list;
    const by = [-7, 0, 7].filter((d) => !d || (Math.min(...own) + d >= low && Math.max(...own) + d <= high)).sort((a, b) => Math.abs(own[0] + a - flat(prev[of])) - Math.abs(own[0] + b - flat(prev[of])))[0];
    return list.map((x) => { const v = x[of]; return { ...x, [of]: typeof v === 'number' ? v + by : [v[0] + by, v[1]] }; });
  };
  const add = (raw: Plan[], id?: GalantId) => { const list = moved(moved(raw, 'bass', -5, 4), 'top', 4, 14); if (id) spans.push({ id, from: plans.length, to: plans.length + list.length }); plans.push(...list.map((x, i) => (i ? x : { ...x, part: true }))); };
  /** the one that goes on where the melody is */
  const near = (list: Plan[][]) => { const { top, bass } = plans[plans.length - 1], gap = (x: Plan[]) => Math.abs(flat(x[0].top) - flat(top)) + Math.abs(flat(x[0].bass) - flat(bass)); const least = Math.min(...list.map(gap)); return pick(list.filter((x) => gap(x) <= least + 2), r); };
  models.forEach((m, i) => {
    if (isSpecial(m)) {
      // after an opening, in the richer style one of the models
      if (!i) add(pick(s.dress === 'rich' && r() < 0.5 ? (k.minor ? [...PLANS.doremi, ...PLANS.meyer, ...PLANS.solfami] : ROLES.opens.flatMap((x) => PLANS[x])) : BEFORE, r));
      add(special(m, k.minor, r).map((x, j) => (j === 1 ? { ...x, whole: true } : x)), m);
      return;
    }
    const role = roleOfModel(m), list = pick(PLANS[m], r);
    if (s.context && !i && role !== 'opens') add(m === 'ponte' ? pick(HALF, r).map((x) => ({ ...x, close: false, long: 1 })) : m === 'quiescenza' ? pick(FULL, r).map((x) => ({ ...x, long: 1, close: false })) : pick(BEFORE, r));
    else if (s.context && i && m === 'quiescenza') add(near(FULL).map((x) => ({ ...x, long: 1, close: false })));
    add(list, m);
    // those that stand on one chord are said twice
    if (m === 'quiescenza') { const at = spans.length - 1; plans.push(...plans.slice(spans[at].from)); spans[at].to = plans.length; }
  });
  const last = models[models.length - 1];
  /** a special chord that has led to the dominant only needs the tonic */
  const open = plans[plans.length - 1].chord.some((x) => flat(x) === 6);
  if (isSpecial(last)) add(near(open ? HOME : FULL));
  else if (s.context && last !== 'quiescenza' && last !== 'indugio') add(near(last === 'ponte' ? HOME : FULL));
  // the last chord is long
  const end = plans[plans.length - 1];
  plans[plans.length - 1] = { ...end, close: true };

  // a stage is half a bar or a bar; every section begins on a strong beat
  const bar = METRES[metre].bar, unit = metre === '4/4' && (s.dress === 'rich' ? r() < 0.55 : r() < 0.35) ? 2 : bar;
  let t = 0;
  const durs = plans.map((x, i) => {
    const next = plans[i + 1];
    let d = unit * (x.long ?? 1);
    // up to the bar line before a new section, and at the end
    if (!next || next.part) while ((t + d) % bar > 1e-6) d += unit;
    t += d;
    return d;
  });
  const middle = (low: number, list: number[], about: number) => { const mean = list.reduce((a, b) => a + b, 0) / list.length * (12 / 7); return low + 12 * Math.round((about - low - mean) / 12); };
  const pc = mod(key.pc, 12), tops = plans.map((x) => flat(x.top)), basses = plans.map((x) => flat(x.bass));
  let high = middle(pc, tops, 75), low = middle(pc, basses, 49);
  const semis = (x: number) => 12 * Math.floor(x / 7) + SCALES.major[mod(x, 7)];
  // room for the chords between the hands
  if (high + semis(Math.min(...tops)) < 64 && high + semis(Math.max(...tops)) < 76) high += 12;
  if (high + semis(Math.max(...tops)) > 88) high -= 12;
  if (high + semis(Math.min(...tops)) - low - semis(Math.max(...basses)) < 9 && low + semis(Math.min(...basses)) > 46) low -= 12;
  const stages: Stage[] = plans.map((x, i) => {
    const leading = x.chord.some((c) => flat(c) === 6);
    const tones = x.chord.map((c) => { const q = place(k, 60 + key.pc, c, leading); return { l: mod(q.l, 7), pc: mod(q.m, 12) }; });
    return { bass: place(k, low, x.bass, leading), top: place(k, high, x.top, leading), tones, scale: scaleOf(k, { ...(k.minor && leading ? { 6: 1 } : {}), ...x.alter } as Record<number, number>), dur: durs[i], part: x.part, close: x.close, trill: x.trill, whole: x.whole, lone: x.chord.filter((c) => step(c).a > 0).map((c) => mod(place(k, 60 + key.pc, c, leading).m, 12)) };
  });
  const piece = setPiano(stages, metre, s.dress, r), plain = setPiano(stages, metre, 'plain', r);
  const degrees = spans.flatMap((x) => plans.slice(x.from, x.to).map((y, i) => ({ at: piece.starts[x.from + i], top: degree(y.top), bass: degree(y.bass) })));
  return { models, key, metre, spans, piece, plain, stages, lines: linesOf(piece), degrees };
}

/** A round: every model about equally often, or the weak ones more. */
export function galantRound(s: GalantSettings, mode: 'major' | 'minor' | 'both', newKey: boolean, r: Random = Math.random, n = 10, need?: Need): GalantQuestion[] {
  const make = (minor: boolean): Key => ({ pc: pick(KEYS[minor ? 'minor' : 'major'], r), minor });
  const first = make(false), ids: GalantId[] = [];
  if (need) ids.push(...share([...s.models], n, need, r)); else while (ids.length < n) ids.push(...shuffle([...s.models], r));
  return shuffle(ids.slice(0, n), r).map((id) => {
    const models = s.row ? rowOf(s.models, r) : [id];
    const minor = mode !== 'major' && !models.some(onlyMajor) && r() < (mode === 'minor' ? 1 : models.some(isSpecial) ? 0.5 : 0.35);
    return galantQuestion(models, minor || newKey ? make(minor) : first, s, r);
  });
}

/** Seconds of a half note, as the sound wants it. In 6/8 an eighth is shorter than in the other metres. */
export const beatOfGalant = (q: Pick<GalantQuestion, 'metre'>, quarter: number) => 2 * quarter * (q.metre === '6/8' ? 0.8 : 1);
