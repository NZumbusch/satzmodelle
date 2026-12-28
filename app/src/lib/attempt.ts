// One attempt at an exercise, as pure functions: practising -> submitted -> rated.
// Nothing here stores or draws anything; see practice.svelte.ts (flow) and attempts.svelte.ts (storage).
import { ratingId } from './legacy';
import type { Attempt, Conditions, HintId, PieceInfo, Rating, SessionKind } from './types';

const MIN = 60 * 1000;
export const NO_CONDITIONS: Conditions = { plays: 0, timerMin: 0, timerAllow: 'none' };

/** What a hint costs, in points of 100: the skeleton gives away far more than the opening. */
export const HINT_POINTS: Record<HintId, number> = { start: 5, degrees: 10, skeleton: 15 };

export function newAttemptId(now = new Date()) {
  return `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function startAttempt(
  o: { modelId: string; info: PieceInfo; kind: SessionKind; conditions: Conditions }, now = new Date(),
): Attempt {
  return {
    id: newAttemptId(now), modelId: o.modelId, info: o.info, startedAt: now.toISOString(), state: 'practising',
    hints: [], hintCount: 0, help: 0, playCount: 0, takeCount: 0, recordingIds: [],
    conditions: { ...o.conditions }, kind: o.kind, updatedAt: now.toISOString(),
  };
}

const change = (a: Attempt, patch: Partial<Attempt>, now: Date): Attempt => ({ ...a, ...patch, updatedAt: now.toISOString() });

/* ---------------------------------------------------------------- conditions */

/** End of the minimum time, or null without one. */
export function lockedUntil(a: Attempt): Date | null {
  return a.conditions.timerMin ? new Date(Date.parse(a.startedAt) + a.conditions.timerMin * MIN) : null;
}

export function isLocked(a: Attempt, now = new Date()): boolean {
  const t = lockedUntil(a);
  return !!t && t > now;
}

export function hintAllowed(a: Attempt, h: HintId, now = new Date()): boolean {
  return a.state === 'practising' && (!isLocked(a, now) || a.conditions.timerAllow === h);
}

/** Plays left, or null without a limit. */
export function playsLeft(a: Attempt): number | null {
  return a.conditions.plays ? Math.max(0, a.conditions.plays - a.playCount) : null;
}

/** With a minimum time, a piece that was not submitted stays hidden in the history until the time is over. */
export function isHidden(a: Attempt, now = new Date()): boolean {
  return a.state !== 'submitted' && a.state !== 'rated' && isLocked(a, now);
}

/* ---------------------------------------------------------------- practising */

export function openHint(a: Attempt, h: HintId, now = new Date()): Attempt {
  if (!hintAllowed(a, h, now) || a.hints?.includes(h)) return a;
  const hints = [...(a.hints ?? []), h];
  return change(a, { hints, hintCount: hints.length, help: hints.reduce((s, x) => s + HINT_POINTS[x], 0) }, now);
}

export function countPlay(a: Attempt, now = new Date()): Attempt {
  return a.state === 'practising' ? change(a, { playCount: a.playCount + 1 }, now) : a;
}

export function countTake(a: Attempt, now = new Date()): Attempt {
  return a.state === 'practising' ? change(a, { takeCount: a.takeCount + 1 }, now) : a;
}

/* ---------------------------------------------------------------- ending it */

/** Hand in a recording; null only when no microphone is available. */
export function submit(a: Attempt, recordingId: string | null, now = new Date()): Attempt {
  if (a.state !== 'practising') return a;
  return change(a, {
    state: 'submitted', endedAt: now.toISOString(),
    ...(recordingId ? { recordingIds: [recordingId] } : { withoutRecording: true }),
  }, now);
}

/** Not possible during the minimum time: it would be a way around it. */
export function giveUp(a: Attempt, now = new Date()): Attempt {
  if (a.state !== 'practising' || isLocked(a, now)) return a;
  return change(a, { state: 'rated', rating: 'no', gaveUp: true, endedAt: now.toISOString() }, now);
}

export function rate(a: Attempt, rating: Rating, now = new Date()): Attempt {
  if ((a.state !== 'submitted' && a.state !== 'rated') || a.gaveUp) return a;
  return change(a, { state: 'rated', rating }, now);
}

export function skip(a: Attempt, now = new Date()): Attempt {
  return a.state === 'practising' ? change(a, { state: 'skipped', endedAt: now.toISOString() }, now) : a;
}

export function abandon(a: Attempt, now = new Date()): Attempt {
  return a.state === 'practising' ? change(a, { state: 'abandoned', endedAt: now.toISOString() }, now) : a;
}

/* ---------------------------------------------------------------- lists */

export type RatedAttempt = Attempt & { rating: Rating; endedAt: string };

export function ratedOnly(list: Attempt[] | undefined): RatedAttempt[] {
  return (list ?? []).filter((a): a is RatedAttempt => a.state === 'rated' && !!a.rating && !!a.endedAt);
}

/** Outcome for lists: the rating, or how the attempt ended. */
export function outcome(a: Attempt): Rating | Exclude<Attempt['state'], 'rated'> {
  return a.state === 'rated' ? a.rating! : a.state;
}

export function durationMin(a: Attempt): number | null {
  if (!a.endedAt || a.endedAt === a.startedAt) return null;
  return Math.max(0, Math.round((Date.parse(a.endedAt) - Date.parse(a.startedAt)) / MIN));
}

export function groupByDay<T extends { startedAt: string }>(list: T[]): { day: string; attempts: T[] }[] {
  const out = new Map<string, T[]>();
  for (const a of [...list].sort((x, y) => y.startedAt.localeCompare(x.startedAt))) {
    const d = new Date(a.startedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.set(key, [...(out.get(key) ?? []), a]);
  }
  return [...out.entries()].map(([day, attempts]) => ({ day, attempts }));
}

export function byModel(list: Attempt[]): Map<string, Attempt[]> {
  const out = new Map<string, Attempt[]>();
  for (const a of [...list].sort((x, y) => x.startedAt.localeCompare(y.startedAt))) {
    const l = out.get(a.modelId);
    if (l) l.push(a);
    else out.set(a.modelId, [a]);
  }
  return out;
}

/* ---------------------------------------------------------------- exchange (Drive, backup) */

export interface AttemptFile {
  schema: 2;
  updatedAt: string;
  /** attempts last changed at or before this moment were deleted ("reset progress") on some device */
  resetAt?: string;
  attempts: Attempt[];
}

/** Running attempts stay on their device. */
export function toFile(list: Attempt[], resetAt?: string): AttemptFile {
  const attempts = list.filter((a) => a.state !== 'practising').sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
  return { schema: 2, updatedAt: new Date().toISOString(), ...(resetAt ? { resetAt } : {}), attempts };
}

export function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
}

export const sameAttempt = (a: Attempt | undefined, b: Attempt | undefined) => canonical(a) === canonical(b);

function newer(a: Attempt, b: Attempt): Attempt {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (a.recordingIds.length !== b.recordingIds.length) return a.recordingIds.length > b.recordingIds.length ? a : b;
  return canonical(a) >= canonical(b) ? a : b;
}

/** Merge by id, the newer state wins. Commutative and idempotent, so syncing in any order converges. */
export function mergeAttempts(a: Attempt[], b: Attempt[], resetAt?: string): Attempt[] {
  const out = new Map<string, Attempt>();
  for (const x of [...a, ...b]) {
    if (resetAt && x.updatedAt <= resetAt && x.state !== 'practising') continue;
    const cur = out.get(x.id);
    out.set(x.id, cur ? newer(cur, x) : x);
  }
  // a converted rating whose history entry turned up later (see legacy.ts)
  for (const x of [...out.values()]) if (x.endedAt && x.id !== ratingId(x.modelId, x.endedAt)) out.delete(ratingId(x.modelId, x.endedAt));
  return [...out.values()].sort((x, y) => x.startedAt.localeCompare(y.startedAt) || x.id.localeCompare(y.id));
}

export function mergeFiles(a: AttemptFile, b: AttemptFile): AttemptFile {
  const resetAt = [a.resetAt, b.resetAt].filter(Boolean).sort().pop();
  return { ...toFile(mergeAttempts(a.attempts, b.attempts, resetAt), resetAt), updatedAt: [a.updatedAt, b.updatedAt].sort().pop()! };
}
