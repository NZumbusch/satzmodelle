// What a session consists of. Pure functions, unit-tested; the running session is in practice.svelte.ts.
import { buildSession, compareModels, effectiveDifficulty, matchesFilter, type Filter } from './library';
import { plan, type SrsPlan } from './srs';
import type { Attempt, Category, PracticeSession, StoredModel } from './types';

/** Spaced-repetition plan: the selection (models, difficulty, warmups) is the pool, the schedule decides. */
export function srsPlan(
  models: StoredModel[], cats: Map<string, Category>, attempts: Map<string, Attempt[]>, filter: Filter, now = new Date(),
): SrsPlan {
  const f: Filter = { ...filter, practice: 'all', tempo: 'any' };
  const pool = models.filter((m) => matchesFilter(m, f, cats, attempts.get(m.id))).sort(compareModels);
  return plan(pool.map((m, i) => ({ id: m.id, difficulty: effectiveDifficulty(m, cats), order: i, category: m.category })), attempts, now);
}

/** Own selection: filtered, ordered, cut to `size` (0 = all). */
export function pickSession(matching: StoredModel[], order: Filter['order'], size: number, avoid: string | null, rnd = Math.random): string[] {
  const ids = avoidFirst(buildSession(matching, order, rnd), avoid);
  return size ? ids.slice(0, size) : ids;
}

/** how long an unfinished exercise keeps out of the start of the next session */
const AVOID_MS = 12 * 60 * 60 * 1000;

/**
 * The piece abandoned most recently (within 12 h), if the latest attempt is one. The next session must
 * not start with it: changing settings must not let you continue it more easily.
 */
export function recentlyAbandoned(attempts: Attempt[], now = new Date()): string | null {
  const last = attempts.reduce<Attempt | null>((l, a) => (!l || a.startedAt > l.startedAt ? a : l), null);
  if (last?.state !== 'abandoned') return null;
  return now.getTime() - Date.parse(last.startedAt) < AVOID_MS ? last.modelId : null;
}

/** Moves the avoided piece to the end (it is not dropped: it still needs practice). */
export function avoidFirst(ids: string[], avoid: string | null): string[] {
  if (!avoid || ids.length < 2 || !ids.includes(avoid)) return ids;
  return [...ids.filter((x) => x !== avoid), avoid];
}

/* ---------------------------------------------------------------- the running session */

/** The current exercise is finished: on to the next one. */
export function advance(s: PracticeSession): PracticeSession {
  return { ...s, done: s.current ? [...s.done, s.current] : s.done, current: null, pos: s.pos + 1 };
}

/** The current exercise was left unfinished: it goes to the end. If nothing else is left, the session is over. */
export function postpone(s: PracticeSession): PracticeSession {
  const done = s.current ? [...s.done, s.current] : s.done;
  if (s.pos >= s.ids.length - 1) return { ...s, done, current: null, pos: s.ids.length };
  const ids = [...s.ids];
  ids.push(...ids.splice(s.pos, 1));
  return { ...s, ids, done, current: null };
}

export const isOver = (s: PracticeSession) => s.pos >= s.ids.length;
export const remaining = (s: PracticeSession) => Math.max(0, s.ids.length - s.pos);

/** Pieces that left the library in the meantime are dropped. */
export function dropMissing(s: PracticeSession, has: (id: string) => boolean): PracticeSession {
  const head = s.ids.slice(0, s.pos), rest = s.ids.slice(s.pos).filter(has);
  return { ...s, ids: [...head, ...rest] };
}
