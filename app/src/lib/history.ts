// History of opened exercises. Pure helpers (unit-tested); storage is in db.ts.
import type { HistoryEntry, Outcome } from './types';

const MIN = 60 * 1000;
/** an entry still 'open' after this long was left without finishing (app closed, tab switched) */
const STALE_MS = 6 * 60 * MIN;
/** how long an unfinished exercise keeps out of the start of the next session */
const AVOID_MS = 12 * 60 * MIN;

export function newEntryId(now = new Date()) {
  return `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** With a minimum timer the piece and its solution stay hidden until the timer has run out. */
export function hiddenUntil(e: HistoryEntry): Date | null {
  return e.timerMin ? new Date(Date.parse(e.startedAt) + e.timerMin * MIN) : null;
}

export function isHidden(e: HistoryEntry, now = new Date()): boolean {
  const h = hiddenUntil(e);
  return !!h && h > now;
}

export function displayOutcome(e: HistoryEntry, now = new Date()): Outcome {
  if (e.outcome === 'open' && now.getTime() - Date.parse(e.startedAt) > STALE_MS) return 'abandoned';
  return e.outcome;
}

export function durationMin(e: HistoryEntry): number | null {
  if (!e.endedAt) return null;
  return Math.max(0, Math.round((Date.parse(e.endedAt) - Date.parse(e.startedAt)) / MIN));
}

/**
 * The exercise that was left unfinished most recently (within 12 h), if the latest entry is one.
 * The next session must not start with it: changing settings must not let you continue it more easily.
 */
export function recentlyAbandoned(entries: HistoryEntry[], now = new Date()): string | null {
  const last = [...entries].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  if (!last || (last.outcome !== 'open' && last.outcome !== 'abandoned')) return null;
  return now.getTime() - Date.parse(last.startedAt) < AVOID_MS ? last.modelId : null;
}

/** Moves the avoided piece to the end of a session (it is not dropped: it still needs practice). */
export function avoidFirst(ids: string[], avoid: string | null): string[] {
  if (!avoid || ids.length < 2 || !ids.includes(avoid)) return ids;
  return [...ids.filter((x) => x !== avoid), avoid];
}

export function groupByDay(entries: HistoryEntry[]): { day: string; entries: HistoryEntry[] }[] {
  const out = new Map<string, HistoryEntry[]>();
  for (const e of [...entries].sort((a, b) => b.startedAt.localeCompare(a.startedAt))) {
    const d = new Date(e.startedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.set(key, [...(out.get(key) ?? []), e]);
  }
  return [...out.entries()].map(([day, list]) => ({ day, entries: list }));
}

/** Merge two history lists by id (sync/restore): a finished entry beats an unfinished one. */
export function mergeHistory(a: HistoryEntry[], b: HistoryEntry[], resetAt?: string): HistoryEntry[] {
  const byId = new Map<string, HistoryEntry>();
  for (const e of [...a, ...b]) {
    if (resetAt && e.startedAt <= resetAt) continue;
    const cur = byId.get(e.id);
    if (!cur || (!cur.endedAt && e.endedAt) || (cur.endedAt && e.endedAt && e.endedAt > cur.endedAt)) byId.set(e.id, e);
  }
  return [...byId.values()].sort((x, y) => x.startedAt.localeCompare(y.startedAt));
}
