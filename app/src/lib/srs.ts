// Spaced repetition (in the spirit of SM-2, as used by Anki). The schedule is derived entirely from the
// attempts (ratings + help used), so nothing new has to be stored, synced or backed up.
import { ratedOnly, type RatedAttempt } from './attempt';
import { shuffle } from './need';
import type { Attempt } from './types';

const DAY = 24 * 60 * 60 * 1000;
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
/** new pieces mixed into a repetition session */
export const NEW_PER_SESSION = 5;

export interface Schedule {
  reps: number; // successful reviews in a row
  ease: number;
  intervalDays: number;
  due: Date | null; // null = never practised (new)
  lastAt: Date | null;
}

/** SM-2 quality 0..5 from the rating and the help used (points, see HINT_POINTS). */
export function quality(a: Pick<RatedAttempt, 'rating' | 'help'>): number {
  if (a.rating === 'no') return 1;
  if (a.rating === 'partly') return 3;
  return a.help === 0 ? 5 : a.help <= 15 ? 4 : 3;
}

export function schedule(attempts: Attempt[] | undefined): Schedule {
  const list = ratedOnly(attempts).sort((x, y) => x.endedAt.localeCompare(y.endedAt));
  let reps = 0, ease = START_EASE, interval = 0;
  let last: Date | null = null;
  for (const a of list) {
    const at = new Date(a.endedAt);
    const elapsed = last ? (at.getTime() - last.getTime()) / DAY : Infinity;
    const q = quality(a);
    if (a.rating === 'no') {
      // forgotten: start again tomorrow
      reps = 0;
      interval = 1;
    } else if (a.rating === 'partly') {
      // "hard": stays close to the current interval
      interval = Math.max(1, interval * 1.2);
    } else if (reps > 0 && elapsed < interval * 0.5) {
      // practised again long before it was due (e.g. twice in one session): no extra growth
    } else {
      reps += 1;
      interval = reps === 1 ? 1 : reps === 2 ? 3 : interval * ease * (q === 5 ? 1.15 : q === 3 ? 0.85 : 1);
    }
    ease = Math.max(MIN_EASE, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    last = at;
  }
  if (!last) return { reps: 0, ease: START_EASE, intervalDays: 0, due: null, lastAt: null };
  interval = Math.min(interval, 365);
  return { reps, ease, intervalDays: interval, due: new Date(last.getTime() + interval * DAY), lastAt: last };
}

/** Due when the due date is today or earlier (whole days, so a morning session catches today's reviews). */
export function isDue(s: Schedule, now = new Date()): boolean {
  if (!s.due) return false;
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return s.due < endOfToday;
}

function overdueRatio(s: Schedule, now: Date) {
  return (now.getTime() - s.due!.getTime()) / DAY / Math.max(1, s.intervalDays);
}

export interface Item { id: string; difficulty: number; order: number; /** its Satzmodell */ category?: string }

export interface SrsPlan {
  due: string[]; // most overdue first
  fresh: string[]; // never practised, from all categories in turn
  practised: string[]; // practised, not due, longest ago first
}

/** New pieces from every category in turn, the least practised category first; in each the easiest first, and those opened before without a rating last. */
function inTurn(fresh: Item[], items: Item[], attempts: Map<string, Attempt[]>): Item[] {
  const opened = (it: Item) => attempts.get(it.id)?.length ?? 0, of = (it: Item) => it.category ?? '';
  const had = new Map<string, number>(), rest = new Map<string, Item[]>();
  for (const it of items) had.set(of(it), (had.get(of(it)) ?? 0) + (opened(it) ? 1 : 0));
  for (const it of [...fresh].sort((a, b) => opened(a) - opened(b) || a.difficulty - b.difficulty || a.order - b.order)) rest.set(of(it), [...(rest.get(of(it)) ?? []), it]);
  const out: Item[] = [];
  while (out.length < fresh.length) {
    const next = [...rest].filter(([, l]) => l.length).reduce((a, b) => (had.get(b[0])! < had.get(a[0])! ? b : a));
    out.push(next[1].shift()!);
    had.set(next[0], had.get(next[0])! + 1);
  }
  return out;
}

export function plan(items: Item[], attempts: Map<string, Attempt[]>, now = new Date()): SrsPlan {
  const withS = items.map((it) => ({ it, s: schedule(attempts.get(it.id)) }));
  const due = withS.filter((x) => isDue(x.s, now)).sort((a, b) => overdueRatio(b.s, now) - overdueRatio(a.s, now));
  const fresh = inTurn(withS.filter((x) => !x.s.due).map((x) => x.it), items, attempts);
  const practised = withS.filter((x) => x.s.due && !isDue(x.s, now))
    .sort((a, b) => a.s.lastAt!.getTime() - b.s.lastAt!.getTime());
  return { due: due.map((x) => x.it.id), fresh: fresh.map((x) => x.id), practised: practised.map((x) => x.it.id) };
}

/** Spread `b` evenly through `a` (new pieces between the reviews, not as a block at the end). */
export function interleave(a: string[], b: string[]): string[] {
  if (!a.length) return [...b];
  const out: string[] = [];
  const step = (a.length + 1) / (b.length + 1);
  let bi = 0;
  for (let i = 0; i < a.length; i++) {
    while (bi < b.length && (bi + 1) * step <= i + 1) out.push(b[bi++]);
    out.push(a[i]);
  }
  return out.concat(b.slice(bi));
}

/** Today's session: everything due, with up to NEW_PER_SESSION new pieces mixed in, in random order: the order must not tell the category. */
export function todaysSession(p: SrsPlan, r: () => number = Math.random): string[] {
  return interleave(p.due, shuffle(p.fresh.slice(0, NEW_PER_SESSION), r));
}

/**
 * "Weiter üben" after today's session: first the remaining new pieces; once everything has been
 * practised, start over with the pieces practised longest ago.
 */
export function continueSession(p: SrsPlan): { kind: 'due' | 'new' | 'oldest'; ids: string[] } {
  if (p.due.length) return { kind: 'due', ids: todaysSession(p) };
  if (p.fresh.length) return { kind: 'new', ids: p.fresh };
  return { kind: 'oldest', ids: p.practised };
}
