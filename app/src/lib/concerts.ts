// Concerts: a recording in sections for dictation on paper, with a limited number of plays (pure, tested).
import { ManifestError, cleanRel } from './library';
import type { Focus, Mark, Score, TapLevel } from './movement';

interface ConcertPart { label: string; file: string }

/** concert.json, see docs/library-format.md */
interface ConcertManifest {
  schema: number;
  id: string;
  title: string;
  composer?: string;
  /** the whole movement */
  full: string;
  parts: ConcertPart[];
  /** pictures shown after finishing */
  solution: string[];
  /** keys, chords and cadences with their times: a whole movement to tap along instead of a dictation */
  analysis?: string;
  /** baroque or classic; if missing it follows from the kind of piece, see style.ts */
  style?: string;
  /** MusicXML of it, for the solution */
  score?: string;
}

export interface StoredConcert extends ConcertManifest { dir: string; pack: string }

/** Plays allowed for the whole and for each section; 0 = no limit. */
export interface DictationLimits { full: number; part: number }

/** One dictation, from "start" to "finished". */
export interface Dictation {
  id: string;
  concertId: string;
  title: string;
  startedAt: string;
  endedAt?: string;
  /** ended without seeing the solution */
  aborted?: boolean;
  limits: DictationLimits;
  /** deleted by the person; kept without its plays so that other devices delete it too */
  deleted?: boolean;
  /** plays started, by file */
  plays: Record<string, number>;
  /** counted by the person while comparing; missing = not noted */
  mistakes?: Mistakes;
  /** a whole movement: what to listen for, the taps, and how many were right */
  tapping?: { level: TapLevel; focus: Focus; marks: Mark[]; score?: Score };
  updatedAt: string;
}

export const MISTAKES = ['model', 'key', 'bass'] as const;
export type Mistakes = Record<(typeof MISTAKES)[number], number>;

export function parseConcert(json: unknown, dir: string): Omit<StoredConcert, 'pack'> {
  const o = json as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') throw new ManifestError('not an object');
  for (const k of ['id', 'title', 'full'] as const) if (typeof o[k] !== 'string' || !o[k]) throw new ManifestError(`"${k}" is missing`);
  const parts = (Array.isArray(o.parts) ? o.parts : [])
    .filter((p): p is ConcertPart => typeof p?.label === 'string' && typeof p?.file === 'string')
    .map((p) => ({ label: p.label, file: cleanRel(p.file) }));
  return {
    schema: typeof o.schema === 'number' ? o.schema : 1,
    id: o.id as string, title: o.title as string,
    ...(typeof o.composer === 'string' ? { composer: o.composer } : {}),
    full: cleanRel(o.full as string), parts,
    solution: (Array.isArray(o.solution) ? o.solution : []).filter((s): s is string => typeof s === 'string').map(cleanRel),
    ...(typeof o.style === 'string' ? { style: o.style } : {}),
    ...(typeof o.analysis === 'string' ? { analysis: cleanRel(o.analysis) } : {}),
    ...(typeof o.score === 'string' ? { score: cleanRel(o.score) } : {}),
    dir,
  };
}

export const compareConcerts = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id, 'en', { numeric: true });

export function newDictation(c: ConcertManifest, limits: DictationLimits, id: string, now = new Date()): Dictation {
  const at = now.toISOString();
  return { id, concertId: c.id, title: c.title, startedAt: at, updatedAt: at, limits: { ...limits }, plays: {} };
}

export const playsOf = (d: Dictation, file: string) => d.plays[file] ?? 0;
export const totalPlays = (d: Dictation) => Object.values(d.plays).reduce((a, b) => a + b, 0);

/** Limit for a recording of the concert; 0 = no limit. */
export const limitFor = (d: Dictation, c: ConcertManifest, file: string) => (file === c.full ? d.limits.full : d.limits.part);

/** A play may start: finished dictations are free to compare, running ones only within the limit. */
export function mayPlay(d: Dictation, c: ConcertManifest, file: string): boolean {
  const max = limitFor(d, c, file);
  return !!d.endedAt || !max || playsOf(d, file) < max;
}

/** Count a play. It counts when it starts, so stopping or closing the app gives nothing back. */
export function countPlay(d: Dictation, file: string, now = new Date()): Dictation {
  if (d.endedAt) return d;
  return { ...d, plays: { ...d.plays, [file]: playsOf(d, file) + 1 }, updatedAt: now.toISOString() };
}

export function finish(d: Dictation, now = new Date()): Dictation {
  if (d.endedAt) return d;
  const at = now.toISOString();
  return { ...d, endedAt: at, updatedAt: at };
}

/** Give up without the solution. The attempt stays in the history. */
export const abort = (d: Dictation, now = new Date()): Dictation => (d.endedAt ? d : { ...finish(d, now), aborted: true });

/** Count a mistake (or take one back) after the solution was seen. */
export function noteMistake(d: Dictation, kind: keyof Mistakes, by: 1 | -1, now = new Date()): Dictation {
  if (!d.endedAt || d.aborted) return d;
  const m = { model: 0, key: 0, bass: 0, ...d.mistakes };
  return { ...d, mistakes: { ...m, [kind]: Math.max(0, m[kind] + by) }, updatedAt: now.toISOString() };
}

/** What stays of a deleted dictation. */
export const tombstone = (d: Dictation, now = new Date()): Dictation => ({ ...d, plays: {}, deleted: true, updatedAt: now.toISOString() });

/** The running dictation of a concert, else the last one; none after an aborted one, so that no solution shows. */
export function currentDictation(list: Dictation[], concertId: string): Dictation | undefined {
  const own = list.filter((d) => d.concertId === concertId).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const last = own.at(-1);
  return own.find((d) => !d.endedAt) ?? (last?.aborted ? undefined : last);
}
