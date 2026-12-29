// Dictations in memory and in the database, always changed together.
import { changed } from './attempts.svelte';
import { abort, countPlay, finish, newDictation, noteMistake, tombstone, type Mistakes, type Dictation, type StoredConcert } from './concerts';
import { deleteDictation, putDictations } from './db';
import { lib, settings } from './state.svelte';

async function save(d: Dictation) {
  await putDictations([d]);
  lib.dictations = [...lib.dictations.filter((x) => x.id !== d.id), d];
}

export const startDictation = (c: StoredConcert) => save(newDictation(c, $state.snapshot(settings.concerts), crypto.randomUUID()));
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
