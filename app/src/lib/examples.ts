// The questions of a listening round with what was answered, to look at their scores again from the history.
// They are large, so they stay on this device and only those of the last rounds are kept.
import type { GalantId, GalantQuestion } from './galant';
import type { FamilyId, ModelId, ModelQuestion } from './models';
import type { Harmony, Phrase } from './phrases';
import type { HearingRound } from './rounds';
import type { WhereQuestion } from './where';

export type Grade = 'all' | 'some' | 'none';
export type Example = { /** seconds of a half note */ beat: number; right: boolean } & (
  | { kind: 'phrase'; phrase: Phrase; decorated: boolean; bass: Grade; models: Grade }
  | { kind: 'where'; phrase: Phrase; decorated: boolean; stop: number; degree: number; away: boolean; key: WhereQuestion['key']; /** a second right answer */ also?: { degree: number; key: WhereQuestion['key'] }; /** `target` is missing in rounds before the key was asked */ given: { degree: number | null; away: boolean | null; target?: number | null } }
  | { kind: 'goal'; phrase: Phrase; decorated: boolean; /** the key that was named, as a step of the first key */ given: number }
  | { kind: 'galant'; question: GalantQuestion; given: (GalantId | null)[] }
  | { kind: 'model'; question: ModelQuestion; model: ModelId | null; /** where only the family was asked, or no model of it was chosen */ family?: FamilyId | null; chromatic?: boolean; bass: (number | null)[] }
);
export interface StoredExample { key: string; example: Example }

/** Rounds whose questions are kept. */
export const KEPT = 40;
const roundKey = (r: Pick<HearingRound, 'id' | 'startedAt'>) => `${r.startedAt}|${r.id}`;
/** Sorts by time, then by the place in the round. */
export const exampleKey = (r: Pick<HearingRound, 'id' | 'startedAt'>, i: number) => `${roundKey(r)}|${String(i).padStart(3, '0')}`;
export const exampleRange = (r: Pick<HearingRound, 'id' | 'startedAt'>): [string, string] => [`${roundKey(r)}|`, `${roundKey(r)}|~`];
/** The first key to keep; everything before it belongs to older rounds. Null if there are not too many yet. */
export function firstKept(keys: string[], kept = KEPT): string | null {
  const rounds = [...new Set(keys.map((k) => k.slice(0, k.lastIndexOf('|'))))].sort();
  return rounds.length > kept ? rounds[rounds.length - kept] : null;
}

/** Only what the score and the playback need. */
export const slim = (p: Phrase): Phrase => ({ ...p, harmonies: p.harmonies.map(({ pairs: _, upper: __, ...h }): Harmony => h) });
