// Dictations in memory and in the database, always changed together.
import { changed } from './attempts.svelte';
import { abort, countPlay, finish, newDictation, noteMistake, tombstone, type Mistakes, type Dictation, type StoredConcert } from './concerts';
import { deleteDictation, putDictations } from './db';
import { LEVELS, type Focus, type Mark, type Score, type TapLevel } from './movement';
import { lib, settings } from './state.svelte';

async function save(d: Dictation) {
  // in memory at once, so that quick changes after each other build on it
  lib.dictations = [...lib.dictations.filter((x) => x.id !== d.id), d];
  await putDictations([d]);
}

export const startDictation = (c: StoredConcert) => save(newDictation(c, $state.snapshot(settings.concerts), crypto.randomUUID()));
/** A whole movement to tap along. */
export const startTapping = (c: StoredConcert, level: TapLevel, focus: Focus) =>
  save({ ...newDictation(c, { full: LEVELS[level].plays, part: 0 }, crypto.randomUUID()), tapping: { level, focus, marks: [] } });
/** The taps so far; with a score it is finished. */
export async function saveTaps(d: Dictation, marks: Mark[], score?: Score) {
  // a play may have been counted meanwhile
  const last = $state.snapshot(lib.dictations.find((x) => x.id === d.id) ?? d) as Dictation;
  if (!last.tapping || last.endedAt) return;
  const next = { ...last, tapping: { ...last.tapping, marks, ...(score ? { score } : {}) }, updatedAt: new Date().toISOString() };
  await save(score ? finish(next) : next);
  if (score) changed();
}
export const addPlay = (d: Dictation, file: string) => save(countPlay($state.snapshot(d) as Dictation, file));
export const finishDictation = (d: Dictation) => save(finish($state.snapshot(d) as Dictation)).then(changed);
export const abortDictation = (d: Dictation) => save(abort($state.snapshot(d) as Dictation)).then(changed);

export const countMistake = (d: Dictation, kind: keyof Mistakes, by: 1 | -1) => save(noteMistake($state.snapshot(d) as Dictation, kind, by)).then(changed);

export async function discardDictation(id: string) {
  const d = lib.dictations.find((x) => x.id === id);
  // a running one never left this device
  if (d?.endedAt) await putDictations([tombstone($state.snapshot(d) as Dictation)]);
  else await deleteDictation(id);
  lib.dictations = lib.dictations.filter((x) => x.id !== id);
  if (d?.endedAt) changed();
}
