// App-private storage. IndexedDB lives in the WebView's private data directory on Android
// (not visible to the gallery, file managers or other apps; backups are disabled in the manifest).
import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { mergeAttempts, sameAttempt } from './attempt';
import { checkConversion, convertAttempts, linkRecordings, type LegacyHistory, type LegacyProgress } from './legacy';
import type { Dictation, StoredConcert } from './concerts';
import { exampleKey, exampleRange, firstKept, type Example, type StoredExample } from './examples';
import { mergeStamped, type HearingRound } from './rounds';
import type { Attempt, Category, ModelOverride, PracticeSession, Recording, StoredModel } from './types';

export interface Pack {
  id: string; // also the path prefix of its files
  name: string;
  importedAt: string;
  fileCount: number;
  bytes: number;
  categories: Category[];
}

/** A piano sound the user imported (see sounds.ts). */
export interface PianoSound { id: string; name: string; importedAt: string; bytes: number; /** seconds in which a note dies away */ release?: number; tuning?: 'vallotti';
  /** below which strength of a note the softer recordings play, softest first; their number is `soft` in `notes` */
  touch?: number[]; notes: { midi: number; blob: Blob; soft?: number }[] }

interface Schema extends DBSchema {
  files: { key: string; value: Blob };
  models: { key: string; value: StoredModel & { pack: string } };
  packs: { key: string; value: Pack };
  overrides: { key: string; value: ModelOverride };
  userfiles: { key: string; value: Blob };
  recordings: { key: string; value: Recording; indexes: { model: string } };
  attempts: { key: string; value: Attempt; indexes: { model: string } };
  concerts: { key: string; value: StoredConcert };
  dictations: { key: string; value: Dictation };
  rounds: { key: string; value: HearingRound };
  /** questions of the last rounds, only on this device (see examples.ts) */
  examples: { key: string; value: StoredExample };
  sounds: { key: string; value: PianoSound };
  /** one entry, key 'current' */
  session: { key: string; value: PracticeSession };
}

export type { Recording };

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
export const DB_NAME = 'satzmodelle';

type Upgrade = IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>;

export function db() {
  dbp ??= open();
  return dbp;
}

async function open(): Promise<IDBPDatabase<Schema>> {
  let failure: unknown;
  try {
    return await openDB<Schema>(DB_NAME, 8, {
      async upgrade(d, _old, _new, tx) {
        try {
          const has = (name: string) => (d.objectStoreNames as unknown as DOMStringList).contains(name);
          if (!has('files')) d.createObjectStore('files');
          if (!has('models')) d.createObjectStore('models', { keyPath: 'id' });
          if (!has('packs')) d.createObjectStore('packs', { keyPath: 'id' });
          if (!has('overrides')) d.createObjectStore('overrides', { keyPath: 'id' });
          if (!has('userfiles')) d.createObjectStore('userfiles');
          if (!has('recordings')) d.createObjectStore('recordings', { keyPath: 'id' }).createIndex('model', 'modelId');
          if (!has('attempts')) d.createObjectStore('attempts', { keyPath: 'id' }).createIndex('model', 'modelId');
          if (!has('session')) d.createObjectStore('session');
          if (!has('concerts')) d.createObjectStore('concerts', { keyPath: 'id' });
          if (!has('dictations')) d.createObjectStore('dictations', { keyPath: 'id' });
          if (!has('rounds')) d.createObjectStore('rounds', { keyPath: 'id' });
          if (!has('examples')) d.createObjectStore('examples', { keyPath: 'key' });
          if (!has('sounds')) d.createObjectStore('sounds', { keyPath: 'id' });
          if (has('progress')) await convert(d, tx as Upgrade, has('history'));
        } catch (e) {
          // all or nothing: the old database stays exactly as it was
          failure = e;
          try { tx.abort(); } catch { /* already aborted */ }
          tx.done.catch(() => {});
        }
      },
    });
  } catch (e) {
    dbp = null;
    throw failure ?? e;
  }
}

/** Databases before version 4 had "progress" and "history" instead of attempts (see legacy.ts). */
async function convert(d: IDBPDatabase<Schema>, tx: Upgrade, hasHistory: boolean) {
  const old = (name: string) => (tx as unknown as { objectStore(n: string): { getAll(): Promise<unknown[]> } }).objectStore(name);
  const progress = (await old('progress').getAll()) as LegacyProgress[];
  const history = hasHistory ? ((await old('history').getAll()) as LegacyHistory[]) : [];
  const recordings = await tx.objectStore('recordings').getAll();
  const attempts = linkRecordings(convertAttempts(progress, history), recordings);
  checkConversion(progress, history, attempts);
  for (const a of attempts) await tx.objectStore('attempts').put(a);
  if ((await tx.objectStore('attempts').count()) !== attempts.length) throw new Error('conversion: not everything was stored');
  const drop = (name: string) => (d as unknown as { deleteObjectStore(n: string): void }).deleteObjectStore(name);
  drop('progress');
  if (hasHistory) drop('history');
}

/** For tests. */
export async function closeDb() {
  if (dbp) (await dbp).close();
  dbp = null;
}

export async function getFile(path: string): Promise<Blob | undefined> {
  const d = await db();
  if (path.startsWith('user/')) return d.get('userfiles', path);
  return d.get('files', path);
}

export async function allModels() {
  return (await db()).getAll('models');
}

export async function allPacks() {
  return (await db()).getAll('packs');
}

export async function allOverrides() {
  return (await db()).getAll('overrides');
}

export async function allAttempts(): Promise<Attempt[]> {
  return (await db()).getAll('attempts');
}

export async function allSounds() {
  return (await db()).getAll('sounds');
}

export async function getSound(id: string) {
  return (await db()).get('sounds', id);
}

export async function putSound(s: PianoSound) {
  await (await db()).put('sounds', s);
}

export async function deleteSound(id: string) {
  await (await db()).delete('sounds', id);
}

export async function allConcerts() {
  return (await db()).getAll('concerts');
}

export async function allDictations() {
  return (await db()).getAll('dictations');
}

export async function putDictations(list: Dictation[]) {
  const tx = (await db()).transaction('dictations', 'readwrite');
  for (const d of list) tx.store.put(d);
  await tx.done;
}

export async function deleteDictation(id: string) {
  await (await db()).delete('dictations', id);
}

export async function allRounds() {
  return (await db()).getAll('rounds');
}

export async function putRounds(list: HearingRound[]) {
  const tx = (await db()).transaction('rounds', 'readwrite');
  for (const r of list) tx.store.put(r);
  await tx.done;
}

export async function putExample(r: HearingRound, i: number, example: Example) {
  const tx = (await db()).transaction('examples', 'readwrite');
  tx.store.put({ key: exampleKey(r, i), example });
  const first = i ? null : firstKept(await tx.store.getAllKeys());
  if (first) tx.store.delete(IDBKeyRange.upperBound(first, true));
  await tx.done;
}

export async function examplesOf(r: HearingRound): Promise<Example[]> {
  return (await (await db()).getAll('examples', IDBKeyRange.bound(...exampleRange(r)))).map((x) => x.example);
}

export async function hasExamples(r: HearingRound): Promise<boolean> {
  return (await (await db()).count('examples', IDBKeyRange.bound(...exampleRange(r)))) > 0;
}

/** Take over dictations and rounds from elsewhere: the newer state wins, running dictations stay. */
export async function mergeStoredListening(incoming: { dictations: Dictation[]; rounds: HearingRound[] }, resetAt?: string) {
  const tx = (await db()).transaction(['dictations', 'rounds'], 'readwrite');
  const dictations = tx.objectStore('dictations'), rounds = tx.objectStore('rounds');
  const all = await dictations.getAll();
  const running = all.filter((d) => !d.endedAt);
  const merged = mergeStamped(all.filter((d) => d.endedAt), incoming.dictations.filter((d) => !running.some((x) => x.id === d.id)), resetAt);
  const before = await rounds.getAll();
  const mergedRounds = mergeStamped(before, incoming.rounds, resetAt);
  // write first, then delete only what a reset removed: a failure never leaves an emptied store
  for (const d of merged) dictations.put(d);
  for (const r of mergedRounds) rounds.put(r);
  const keep = new Set([...running, ...merged, ...mergedRounds].map((x) => x.id));
  for (const d of all) if (!keep.has(d.id)) dictations.delete(d.id);
  for (const r of before) if (!keep.has(r.id)) rounds.delete(r.id);
  await tx.done;
}

export async function putAttempts(list: Attempt[]) {
  const tx = (await db()).transaction('attempts', 'readwrite');
  for (const a of list) tx.store.put(a);
  await tx.done;
}

/**
 * Merge attempts from elsewhere (sync, backup) with the stored ones in one transaction: the newer state
 * wins, attempts from before a reset are removed. Returns whether anything changed.
 */
export async function mergeStoredAttempts(incoming: Attempt[], resetAt?: string): Promise<boolean> {
  const tx = (await db()).transaction('attempts', 'readwrite');
  const before = new Map((await tx.store.getAll()).map((a) => [a.id, a]));
  const after = mergeAttempts([...before.values()], incoming, resetAt);
  const ids = new Set(after.map((a) => a.id));
  let changed = false;
  for (const id of before.keys()) if (!ids.has(id)) { tx.store.delete(id); changed = true; }
  for (const a of after) if (!sameAttempt(a, before.get(a.id))) { tx.store.put(a); changed = true; }
  await tx.done;
  return changed;
}

/** The submission: attempt and recording are stored together or not at all. */
export async function putSubmission(a: Attempt, r: Recording) {
  const tx = (await db()).transaction(['attempts', 'recordings'], 'readwrite');
  tx.objectStore('recordings').put(r);
  tx.objectStore('attempts').put(a);
  await tx.done;
}

export async function getSession(): Promise<PracticeSession | undefined> {
  return (await db()).get('session', 'current');
}

export async function putSession(s: PracticeSession | null) {
  const d = await db();
  if (s) await d.put('session', s, 'current');
  else await d.delete('session', 'current');
}

export async function putOverride(o: ModelOverride, keepDate = false) {
  await (await db()).put('overrides', keepDate && o.updatedAt ? o : { ...o, updatedAt: new Date().toISOString() });
}

export async function putUserFile(path: string, blob: Blob) {
  await (await db()).put('userfiles', blob, path);
}

export async function recordingsFor(modelId: string): Promise<Recording[]> {
  const list = await (await db()).getAllFromIndex('recordings', 'model', modelId);
  return list.sort((a, b) => b.at.localeCompare(a.at));
}

export async function allRecordings(): Promise<Recording[]> {
  return (await db()).getAll('recordings');
}

export async function getRecording(id: string): Promise<Recording | undefined> {
  return (await db()).get('recordings', id);
}

export async function putRecording(r: Recording) {
  await (await db()).put('recordings', r);
}

export async function deleteRecording(id: string) {
  await (await db()).delete('recordings', id);
}

/** Delete all files with a given pack prefix. */
async function deletePackFiles(packId: string) {
  const d = await db();
  const range = IDBKeyRange.bound(`${packId}/`, `${packId}/￿`);
  const tx = d.transaction('files', 'readwrite');
  await tx.store.delete(range);
  await tx.done;
}

export async function deletePack(packId: string) {
  const d = await db();
  await deletePackFiles(packId);
  const tx = d.transaction(['models', 'concerts', 'packs'], 'readwrite');
  for (const s of ['models', 'concerts'] as const)
    for (const m of await tx.objectStore(s).getAll()) if (m.pack === packId) await tx.objectStore(s).delete(m.id);
  await tx.objectStore('packs').delete(packId);
  await tx.done;
}

/** Remove packs whose models and concerts have all been superseded by a newer import. */
export async function gcPacks() {
  const d = await db();
  const used = new Set([...(await d.getAll('models')), ...(await d.getAll('concerts'))].map((m) => m.pack));
  for (const p of await d.getAll('packs')) if (!used.has(p.id)) await deletePack(p.id);
}

/** Wipe everything: library, attempts, edits, user files, recordings. */
export async function deleteAllData() {
  const d = await db();
  const stores = ['files', 'models', 'packs', 'attempts', 'session', 'overrides', 'userfiles', 'recordings', 'concerts', 'dictations', 'rounds', 'examples', 'sounds'] as const;
  const tx = d.transaction([...stores], 'readwrite');
  await Promise.all(stores.map((s) => tx.objectStore(s).clear()));
  await tx.done;
}

export async function estimateStorage(): Promise<{ usage?: number; quota?: number }> {
  try {
    return (await navigator.storage?.estimate?.()) ?? {};
  } catch {
    return {};
  }
}
