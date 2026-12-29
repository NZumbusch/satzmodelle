// Everything that was done, whichever exercise it was, for the history and the start page (pure, tested).
import { totalPlays, type Dictation, type Mistakes, type StoredConcert } from './concerts';
import type { HearingRound } from './rounds';
import type { Attempt } from './types';

export const AREAS = ['hearing', 'concerts', 'replay'] as const;
export type Area = (typeof AREAS)[number];
export type Entry = { startedAt: string; id: string } & (
  | { area: 'replay'; item: Attempt } | { area: 'hearing'; item: HearingRound } | { area: 'concerts'; item: Dictation });

/** Newest first. */
export function activity(attempts: Attempt[], rounds: HearingRound[], dictations: Dictation[]): Entry[] {
  const at = <T extends { startedAt: string; id: string }, A extends Area>(area: A) => (item: T) => ({ area, item, startedAt: item.startedAt, id: item.id });
  return ([...attempts.map(at('replay')), ...rounds.map(at('hearing')), ...dictations.map(at('concerts'))] as Entry[])
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export interface ConcertProgress { id: string; title: string; /** finished dictations, oldest first: plays of the whole and of all sections */ done: { at: string; full: number; parts: number; mistakes?: Mistakes }[] }

/** Finished dictations per concert, the last written first. */
export function concertProgress(dictations: Dictation[], concerts: StoredConcert[]): ConcertProgress[] {
  const out = new Map<string, ConcertProgress>();
  for (const d of [...dictations].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    if (!d.endedAt || d.aborted) continue;
    const c = concerts.find((x) => x.id === d.concertId);
    const row = out.get(d.concertId) ?? { id: d.concertId, title: c?.title ?? d.title, done: [] };
    const full = c ? d.plays[c.full] ?? 0 : 0;
    row.done.push({ at: d.startedAt, full, parts: totalPlays(d) - full, ...(d.mistakes ? { mistakes: d.mistakes } : {}) });
    out.set(d.concertId, row);
  }
  return [...out.values()].sort((a, b) => b.done.at(-1)!.at.localeCompare(a.done.at(-1)!.at));
}
