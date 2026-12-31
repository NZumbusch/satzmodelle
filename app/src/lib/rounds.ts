// Rounds of the listening exercises: what was asked, what was right, what was mixed up (pure, tested).
import { canonical } from './attempt';
import type { Dictation } from './concerts';
import type { Difficulty, HearingKind } from './levels';

/** Result for one degree, model or sequence. */
export interface RoundItem { id: string; n: number; ok: number; /** given instead, and how often */ mixed: Record<string, number>; /** against the clock: seconds of the right answers together */ time?: number }

export interface HearingRound {
  id: string;
  kind: HearingKind;
  level: Difficulty;
  startedAt: string;
  /** last answer */
  endedAt: string;
  updatedAt: string;
  /** questions in the round, and answered so far */
  of: number;
  n: number;
  /** completely right */
  ok: number;
  /** whole bass right (models with bass, passages) */
  bass?: number;
  /** models: how often it was right what the bass does */
  family?: number;
  /** passages: how often they were heard */
  plays?: number;
  items: RoundItem[];
  /** the same answers per situation: major, minor, tutti, solo, root, inverted; missing in older rounds */
  by?: RoundItem[];
  /** why something was wrong, see mistakes.ts: occasions and how often it went well; only where the items do not tell */
  why?: RoundItem[];
  /** a round on one mistake: which, see drills.ts */
  drill?: string;
}

export function tally(list: { id: string | number; ok: boolean; given?: string | number | null; time?: number | null }[]): RoundItem[] {
  const rows = new Map<string, RoundItem>();
  for (const x of list) {
    const id = String(x.id);
    const row = rows.get(id) ?? { id, n: 0, ok: 0, mixed: {} };
    rows.set(id, row);
    row.n++;
    if (x.ok) {
      row.ok++;
      if (x.time != null) row.time = (row.time ?? 0) + x.time;
    }
    else if (x.given != null && String(x.given) !== id) row.mixed[x.given] = (row.mixed[x.given] ?? 0) + 1;
  }
  return [...rows.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

/** Several rounds as one. */
export function sum(rounds: HearingRound[]): RoundItem[] {
  const rows = new Map<string, RoundItem>();
  for (const x of rounds.flatMap((r) => r.items)) {
    const row = rows.get(x.id) ?? { id: x.id, n: 0, ok: 0, mixed: {} };
    rows.set(x.id, row);
    row.n += x.n;
    row.ok += x.ok;
    if (x.time !== undefined) row.time = (row.time ?? 0) + x.time;
    for (const [k, n] of Object.entries(x.mixed)) row.mixed[k] = (row.mixed[k] ?? 0) + n;
  }
  return [...rows.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

/** Seconds to a right answer on average; null where nothing was timed. */
export function meanTime(items: RoundItem[]): number | null {
  const timed = items.filter((x) => x.time !== undefined && x.ok), n = timed.reduce((a, x) => a + x.ok, 0);
  return n ? timed.reduce((a, x) => a + x.time!, 0) / n : null;
}

/** What was given instead, most frequent first. */
export const mixedUp = (x: RoundItem) => Object.entries(x.mixed).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

/* ---------------------------------------------------------------- exchange (Drive, backup) */

interface Stamped { id: string; updatedAt: string }

/** Merge by id, the newer state wins; in any order the same result. */
export function mergeStamped<T extends Stamped>(a: T[], b: T[], resetAt?: string): T[] {
  const out = new Map<string, T>();
  for (const x of [...a, ...b]) {
    if (resetAt && x.updatedAt <= resetAt) continue;
    const cur = out.get(x.id);
    if (!cur || x.updatedAt > cur.updatedAt || (x.updatedAt === cur.updatedAt && canonical(x) > canonical(cur))) out.set(x.id, x);
  }
  return [...out.values()].sort((x, y) => x.id.localeCompare(y.id));
}

export interface ListeningFile { schema: 1; resetAt?: string; dictations: Dictation[]; rounds: HearingRound[] }

/** Running dictations stay on their device, like running attempts. */
export const listeningFile = (dictations: Dictation[], rounds: HearingRound[], resetAt?: string): ListeningFile => ({
  schema: 1, ...(resetAt ? { resetAt } : {}),
  dictations: mergeStamped(dictations.filter((d) => d.endedAt), [], resetAt), rounds: mergeStamped(rounds, [], resetAt),
});

/** Contents of the file on Drive; entries that cannot be used are left out. */
export function readListening(j: unknown): ListeningFile | null {
  const o = j as Partial<ListeningFile> | null;
  if (!o || !Array.isArray(o.dictations) || !Array.isArray(o.rounds)) return null;
  const ok = (x: Stamped & { startedAt: string }) => !!x && [x.id, x.updatedAt, x.startedAt].every((y) => typeof y === 'string' && y);
  return { schema: 1, ...(o.resetAt ? { resetAt: o.resetAt } : {}), dictations: o.dictations.filter((d) => ok(d) && !!d.plays), rounds: o.rounds.filter((r) => ok(r) && Array.isArray(r.items)) };
}

export function mergeListening(a: ListeningFile, b: ListeningFile): ListeningFile {
  const resetAt = [a.resetAt, b.resetAt].filter(Boolean).sort().pop();
  return listeningFile(mergeStamped(a.dictations, b.dictations, resetAt), mergeStamped(a.rounds, b.rounds, resetAt), resetAt);
}
