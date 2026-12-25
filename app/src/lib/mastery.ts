// How secure is a piece? The one definition behind the filter "noch nicht sicher" and the statistics.
import { ratedOnly, type RatedAttempt } from './attempt';
import type { Attempt } from './types';

export type Level = 'secure' | 'shaky' | 'insecure' | 'new';

const RATING_VALUE = { yes: 1, partly: 0.5, no: 0 } as const;
/** the last attempts count most */
const RECENCY = [1, 0.6, 0.36, 0.22, 0.13];

/** Rating minus the help it took. */
export function attemptValue(a: Pick<RatedAttempt, 'rating' | 'help'>): number {
  return Math.max(0, RATING_VALUE[a.rating] - a.help / 100);
}

/** 0..1, or null without rated attempts: weighted mean of the last five, newest first. */
export function confidence(attempts: Attempt[] | undefined): number | null {
  const recent = ratedOnly(attempts).sort((x, y) => y.endedAt.localeCompare(x.endedAt)).slice(0, RECENCY.length);
  if (!recent.length) return null;
  let sum = 0, w = 0;
  recent.forEach((a, i) => { sum += attemptValue(a) * RECENCY[i]; w += RECENCY[i]; });
  return sum / w;
}

export function level(c: number | null): Level {
  if (c === null) return 'new';
  if (c >= 0.75) return 'secure';
  if (c >= 0.4) return 'shaky';
  return 'insecure';
}

export const levelOf = (attempts: Attempt[] | undefined) => level(confidence(attempts));
