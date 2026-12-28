// Dictations in memory and in the database, always changed together.
import { abort, countPlay, finish, newDictation, type Dictation, type StoredConcert } from './concerts';
import { deleteDictation, putDictations } from './db';
import { lib, settings } from './state.svelte';

async function save(d: Dictation) {
  await putDictations([d]);
  lib.dictations = [...lib.dictations.filter((x) => x.id !== d.id), d];
}

export const startDictation = (c: StoredConcert) => save(newDictation(c, $state.snapshot(settings.concerts), crypto.randomUUID()));
export const addPlay = (d: Dictation, file: string) => save(countPlay($state.snapshot(d) as Dictation, file));
export const finishDictation = (d: Dictation) => save(finish($state.snapshot(d) as Dictation));
export const abortDictation = (d: Dictation) => save(abort($state.snapshot(d) as Dictation));

export async function discardDictation(id: string) {
  await deleteDictation(id);
  lib.dictations = lib.dictations.filter((x) => x.id !== id);
}
