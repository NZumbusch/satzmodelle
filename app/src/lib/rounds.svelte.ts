// Listening rounds in memory and in the database, always changed together.
import { changed } from './attempts.svelte';
import { putExample, putRounds } from './db';
import type { Example } from './examples';
import type { HearingRound } from './rounds';
import { lib } from './state.svelte';

/** Stored after every answer, so nothing is lost when a round is left. */
export async function saveRound(r: HearingRound, example?: Example) {
  await putRounds([r]);
  lib.rounds = [...lib.rounds.filter((x) => x.id !== r.id), r];
  if (r.n === r.of) changed();
  // a full memory must not lose the round itself
  if (example) await putExample(r, r.n - 1, example).catch((e) => console.warn('example not stored', e));
}
