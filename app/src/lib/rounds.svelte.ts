// Listening rounds in memory and in the database, always changed together.
import { changed } from './attempts.svelte';
import { putRounds } from './db';
import type { HearingRound } from './rounds';
import { lib } from './state.svelte';

/** Stored after every answer, so nothing is lost when a round is left. */
export async function saveRound(r: HearingRound) {
  lib.rounds = [...lib.rounds.filter((x) => x.id !== r.id), r];
  await putRounds([r]);
  if (r.n === r.of) changed();
}
