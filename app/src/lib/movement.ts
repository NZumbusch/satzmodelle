// A whole movement that is heard with tapping: a new key, a special chord, a cadence. Marks are compared with the annotations
// of the piece, with room for the time it takes to recognise something and to tap (pure, tested).
import type { Difficulty } from './levels';
import { ManifestError } from './library';
import { mod, type SpelledKey } from './sequences';

export const CHORDS = ['neapolitan', 'augmented', 'diminished'] as const;
export const CADENCES = ['full', 'half', 'deceptive'] as const;
type ChordKind = (typeof CHORDS)[number];
type CadenceKind = (typeof CADENCES)[number];
export const TOPICS = ['key', 'chord', 'cadence'] as const;
export type Topic = (typeof TOPICS)[number];
export type Focus = Record<Topic, boolean>;

/** analysis.json, see docs/library-format.md; all times in seconds of the recording */
export interface Analysis {
  length: number;
  /** the first one is the home key, from the start */
  keys: { at: number; key: SpelledKey }[];
  /** keys that are only touched, by an applied chord */
  touched: { at: number; end: number; key: SpelledKey }[];
  chords: { at: number; end: number; kind: ChordKind; label?: string }[];
  /** evaded: the expected end does not come; nobody has to tap it */
  cadences: { at: number; kind: CadenceKind | 'evaded' }[];
  bars: { at: number; n: string }[];
}

/** One tap. */
export type Mark = { id: string; at: number } & ({ topic: 'key'; key: SpelledKey } | { topic: 'chord'; kind: ChordKind } | { topic: 'cadence'; kind: CadenceKind });
type NewMark = Mark extends infer M ? (M extends Mark ? Omit<M, 'id' | 'at'> : never) : never;

/** plays (0 = no limit), and whether marks can be changed afterwards */
export type TapLevel = Exclude<Difficulty, 'own'>;
export const LEVELS: Record<TapLevel, { plays: number; edit: boolean }> = {
  easy: { plays: 0, edit: true }, medium: { plays: 4, edit: true }, hard: { plays: 2, edit: true }, expert: { plays: 1, edit: false },
};

export function parseAnalysis(json: unknown): Analysis {
  const o = json as Partial<Record<keyof Analysis, unknown>> | null;
  const list = <T>(x: unknown, ok: (e: T) => boolean): T[] => (Array.isArray(x) ? (x as T[]).filter((e) => e && typeof (e as { at?: unknown }).at === 'number' && ok(e)).sort((a, b) => (a as { at: number }).at - (b as { at: number }).at) : []);
  const isKey = (k?: SpelledKey) => !!k && Number.isInteger(k.l) && Number.isInteger(k.pc);
  const a: Analysis = {
    length: Number(o?.length), keys: list(o?.keys, (e) => isKey(e.key)), touched: list(o?.touched, (e) => isKey(e.key)),
    chords: list(o?.chords, (e) => CHORDS.includes(e.kind)), cadences: list(o?.cadences, (e) => e.kind === 'evaded' || CADENCES.includes(e.kind)), bars: list(o?.bars, () => true),
  };
  if (!(a.length > 0) || !a.keys.length) throw new ManifestError('analysis: length or keys are missing');
  return a;
}

export const sameKey = (a: SpelledKey, b: SpelledKey) => a.pc === b.pc && a.minor === b.minor;

/** The keys to choose from, in fifths from left to right, relative minors below. Six columns hold what occurs in most movements, twelve hold all. */
export function keyBoard(home: SpelledKey, all = false): SpelledKey[][] {
  // around the major key with the same signature
  const major = home.minor ? { l: mod(home.l + 2, 7), pc: mod(home.pc + 3, 12) } : home, first = all ? -5 : home.minor ? -1 : -3;
  const column = (i: number) => ({ l: mod(major.l + 4 * i, 7), pc: mod(major.pc + 7 * i, 12), minor: false });
  const row = Array.from({ length: all ? 12 : 6 }, (_, i) => plain(column(first + i)));
  return [row, row.map((k) => plain({ l: mod(k.l + 5, 7), pc: mod(k.pc + 9, 12), minor: true }))];
}
const NATURALS = [0, 2, 4, 5, 7, 9, 11];
/** no double flats or sharps */
function plain(k: SpelledKey): SpelledKey {
  const alter = mod(k.pc - NATURALS[k.l] + 6, 12) - 6;
  if (Math.abs(alter) < 2) return k;
  const l = mod(k.l + Math.sign(alter), 7);
  return { ...k, l };
}

/** The key that was set at a moment. */
export const keyAt = (home: SpelledKey, marks: Mark[], at: number) => marks.filter((m) => m.topic === 'key' && m.at <= at).sort((a, b) => a.at - b.at).reduce((k, m) => (m.topic === 'key' ? m.key : k), home);

/** Adds a mark. The key that already holds is no change; a second tap within a moment corrects the first one. */
export function addMark(marks: Mark[], m: NewMark, at: number, home: SpelledKey, id: string): Mark[] {
  const rest = marks.filter((x) => x.topic !== m.topic || Math.abs(x.at - at) > 1.2);
  const next = { ...m, id, at } as Mark;
  if (next.topic === 'key' && sameKey(keyAt(home, rest, at), next.key)) return rest;
  return [...rest, next].sort((a, b) => a.at - b.at);
}
/** Keys one after the other, without changes to the same key (after one was deleted or moved). */
export function segments(home: SpelledKey, marks: Mark[], length: number): { at: number; end: number; key: SpelledKey; id: string | null }[] {
  const out: { at: number; end: number; key: SpelledKey; id: string | null }[] = [{ at: 0, end: length, key: home, id: null }];
  for (const m of marks) if (m.topic === 'key') { out.at(-1)!.end = m.at; out.push({ at: m.at, end: length, key: m.key, id: m.id }); }
  return out;
}

/* ---- the comparison */
/** How much earlier or later than its time something may be tapped. */
const ROOM = { key: { before: 4, after: 2 }, chord: { before: 1, after: 3.5 }, cadence: { before: 2, after: 3.5 } };
/** a wrong key near a change is taken for it, for this long */
const NEAR = 20;
/** so much later, the change was there but found late */
export const LATE = 8;

/** right; mixed: something was noticed, but it was something else; missed; touched: the key was there, only for a moment;
 *  extra: nothing like it in the annotations; again: a second tap on the same */
type State = 'right' | 'mixed' | 'missed' | 'touched' | 'extra' | 'again';
export interface Finding { topic: Topic; state: State; /** where to listen */ at: number; end: number; /** the solution */ good?: SpelledKey | ChordKind | CadenceKind; given?: SpelledKey | ChordKind | CadenceKind; label?: string; /** seconds after the change */ late?: number; /** the tap */ mark?: string; /** the key was set before it came */ stayed?: boolean }

function compareKeys(a: Analysis, marks: Mark[]): Finding[] {
  const own = marks.filter((m) => m.topic === 'key'), used = new Set<string>(), home = a.keys[0].key, out: Finding[] = [];
  const spans = a.keys.map((k, i) => ({ ...k, end: a.keys[i + 1]?.at ?? a.length })).slice(1);
  const hits = spans.map((s) => {
    const m = own.find((m) => !used.has(m.id) && sameKey(m.key, s.key) && m.at >= s.at - ROOM.key.before && m.at <= s.end + ROOM.key.after);
    if (m) used.add(m.id);
    return m;
  });
  spans.forEach((s, i) => {
    const m = hits[i], where = { topic: 'key' as const, at: s.at, end: s.end, good: s.key };
    if (m) return out.push({ ...where, state: 'right', given: m.key, mark: m.id, late: Math.max(0, m.at - s.at) });
    // the key was already set: tapped too early, or never left
    if (sameKey(keyAt(home, own, s.at + 0.01), s.key)) return out.push({ ...where, state: own.some((m) => sameKey(m.key, s.key) && m.at < s.at && m.at >= (spans[i - 1]?.at ?? 0) - ROOM.key.before) ? 'right' : 'missed', stayed: true });
    const other = own.find((m) => !used.has(m.id) && m.at >= s.at - ROOM.key.before && m.at <= Math.min(s.end, s.at + NEAR) + ROOM.key.after);
    if (other) used.add(other.id);
    out.push({ ...where, state: other ? 'mixed' : 'missed', ...(other ? { given: other.key, mark: other.id } : {}) });
  });
  for (const m of own) {
    if (used.has(m.id)) continue;
    const real = a.keys.findLast((k) => k.at <= m.at)!.key, where = { topic: 'key' as const, at: m.at, end: m.at + 6, given: m.key, mark: m.id };
    // home again after a wrong turn
    if (sameKey(real, m.key)) continue;
    const t = a.touched.find((t) => sameKey(t.key, m.key) && m.at >= t.at - 2 && m.at <= t.end + 5);
    out.push({ ...where, state: t ? 'touched' : 'extra', ...(t ? { at: t.at, end: t.end } : {}), good: real });
  }
  return out;
}

function compareSpots(topic: 'chord' | 'cadence', spots: { at: number; end: number; kind: ChordKind | CadenceKind | 'evaded'; label?: string }[], marks: Mark[]): Finding[] {
  const own = marks.filter((m): m is Extract<Mark, { topic: 'chord' | 'cadence' }> => m.topic === topic), used = new Set<string>(), room = ROOM[topic];
  const near = (s: { at: number; end: number }, m: Mark) => m.at >= s.at - room.before && m.at <= s.end + room.after;
  // the nearest one in front: a tap comes after what was heard
  const find = (s: (typeof spots)[number], same: boolean) => {
    const m = own.filter((m) => !used.has(m.id) && near(s, m) && (m.kind === s.kind) === same).sort((x, y) => Math.abs(x.at - s.at - 1) - Math.abs(y.at - s.at - 1))[0];
    if (m) used.add(m.id);
    return m;
  };
  const real = spots.filter((s) => s.kind !== 'evaded'), hits = real.map((s) => find(s, true)), others = real.map((s, i) => (hits[i] ? undefined : find(s, false)));
  const out = real.map((s, i): Finding => {
    const m = hits[i] ?? others[i];
    return { topic, state: hits[i] ? 'right' : m ? 'mixed' : 'missed', at: s.at, end: s.end, good: s.kind as ChordKind, ...(s.label ? { label: s.label } : {}), ...(m ? { given: m.kind, mark: m.id } : {}) };
  });
  for (const m of own) {
    if (used.has(m.id) || spots.some((s) => s.kind === 'evaded' && near(s, m))) continue;
    out.push({ topic, state: real.some((s) => s.kind === m.kind && near(s, m)) ? 'again' : 'extra', at: m.at, end: m.at + 3, given: m.kind, mark: m.id });
  }
  return out;
}

export function compare(a: Analysis, marks: Mark[], focus: Focus): Finding[] {
  return [
    ...(focus.key ? compareKeys(a, marks) : []),
    ...(focus.chord ? compareSpots('chord', a.chords, marks) : []),
    ...(focus.cadence ? compareSpots('cadence', a.cadences.map((c) => ({ ...c, end: c.at })), marks) : []),
  ].sort((x, y) => x.at - y.at);
}

/** per topic: right, and how many there are */
export type Score = Partial<Record<Topic, [ok: number, n: number]>>;
export function scoreOf(found: Finding[], focus: Focus): Score {
  const out: Score = {};
  for (const t of TOPICS) {
    if (!focus[t]) continue;
    const real = found.filter((f) => f.topic === t && (f.state === 'right' || f.state === 'mixed' || f.state === 'missed'));
    out[t] = [real.filter((f) => f.state === 'right').length, real.length];
  }
  return out;
}

/** Taps on something that is not there. */
export const surplus = (found: Finding[], topic: Topic) => found.filter((f) => f.topic === topic && f.state === 'extra').length;

/** How much of the time the right key was set, 0 to 1. */
export function timeInKey(a: Analysis, marks: Mark[]): number {
  const cuts = [...new Set([0, a.length, ...a.keys.map((k) => k.at), ...marks.map((m) => m.at)])].filter((x) => x <= a.length).sort((x, y) => x - y);
  let good = 0;
  cuts.slice(1).forEach((end, i) => { const at = cuts[i]; if (sameKey(keyAt(a.keys[0].key, marks, at), a.keys.findLast((k) => k.at <= at)?.key ?? a.keys[0].key)) good += end - at; });
  return good / a.length;
}

/** How many there are to find, for the easy level. */
export const wanted = (a: Analysis): Record<Topic, number> => ({ key: a.keys.length - 1, chord: a.chords.length, cadence: a.cadences.filter((c) => c.kind !== 'evaded').length });

/** The bars that sound between two moments, as places in the list, with a little before. */
export function barsBetween(a: Analysis, from: number, to: number, most = 4): [number, number] {
  const first = Math.max(0, a.bars.findLastIndex((b) => b.at <= from + 0.05)), last = Math.max(first, a.bars.findLastIndex((b) => b.at < to - 0.05));
  return [first, Math.min(last, first + most - 1)];
}

/** How wide a second is on the magnified time line: two seconds are still wide enough for a name. */
const PER_SECOND = 6.5;
/** How many seconds the magnified part shows; a short movement fits as a whole. */
export const spanOf = (length: number, width: number) => (width ? Math.min(length, Math.max(20, width / PER_SECOND)) : length);
/** The part moved as little as needed so that a moment is well inside; while it plays, more of the past than of the future is seen. */
export function windowAt(from: number, span: number, length: number, at: number | null, follow = false): number {
  const room = span * 0.12;
  if (at !== null) from = follow ? at - span * 0.65 : at < from + room || at > from + span - room ? at - span / 2 : from;
  return Math.min(Math.max(0, length - span), Math.max(0, from));
}
