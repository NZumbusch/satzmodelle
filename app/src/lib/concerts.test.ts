import 'fake-indexeddb/auto';
import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup, restoreBackup } from './backup';
import { abort, countPlay, currentDictation, finish, mayPlay, newDictation, parseConcert, playsOf } from './concerts';
import { openDB } from 'idb';
import { DB_NAME, allAttempts, closeDb, allConcerts, allDictations, allModels, allPacks, deleteAllData, getFile, putDictations } from './db';
import { importZip } from './importer';

const manifest = (id: string, extra = {}) => ({
  schema: 1, id, title: `Demo ${id}`, full: 'audio/full.mp3',
  parts: [{ label: 'Tutti 1', file: 'audio/1.mp3' }, { label: 'Solo 1', file: 'audio/2.mp3' }], solution: ['solution.webp'], ...extra,
});
const c = { ...parseConcert(manifest('K1'), 'p/K1'), pack: 'p' };
const zip = (files: Record<string, unknown>) => new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(typeof v === 'string' ? v : JSON.stringify(v))]))) as BlobPart]);
const model = (id: string) => ({ schema: 1, id, category: '90.1', kind: 'model', title: id, status: 'complete', trainable: true, difficulty: null, audio: [{ file: 'a.wav', role: 'task' }], notation: [] });

beforeEach(deleteAllData);

describe('dictation', () => {
  it('limits the whole and every section separately', () => {
    let d = newDictation(c, { full: 1, part: 2 }, 'd1');
    d = countPlay(d, c.full);
    expect(mayPlay(d, c, c.full)).toBe(false);
    for (const left of [true, false]) {
      d = countPlay(d, 'audio/1.mp3');
      expect(mayPlay(d, c, 'audio/1.mp3')).toBe(left);
    }
    expect(mayPlay(d, c, 'audio/2.mp3')).toBe(true);
  });
  it('0 = no limit; after finishing everything can be played and nothing is counted', () => {
    let d = countPlay(newDictation(c, { full: 0, part: 1 }, 'd1'), c.full);
    expect(mayPlay(d, c, c.full)).toBe(true);
    d = finish(countPlay(d, 'audio/1.mp3'));
    expect(mayPlay(d, c, 'audio/1.mp3')).toBe(true);
    expect(playsOf(countPlay(d, 'audio/1.mp3'), 'audio/1.mp3')).toBe(1);
  });
  it('the running dictation comes before finished ones', () => {
    const a = newDictation(c, { full: 1, part: 1 }, 'a', new Date(1000));
    const b = finish(newDictation(c, { full: 1, part: 1 }, 'b', new Date(2000)));
    expect(currentDictation([b, a], 'K1')?.id).toBe('a');
    expect(currentDictation([b], 'K1')?.id).toBe('b');
    expect(currentDictation([b], 'K2')).toBeUndefined();
  });
});

describe('database', () => {
  it('version 4 gets the new stores and keeps its data', async () => {
    await closeDb();
    indexedDB.deleteDatabase(DB_NAME);
    const old = await openDB(DB_NAME, 4, {
      upgrade(d) {
        for (const s of ['models', 'packs', 'overrides', 'recordings', 'attempts']) d.createObjectStore(s, { keyPath: 'id' });
        for (const s of ['files', 'userfiles', 'session']) d.createObjectStore(s);
      },
    });
    await old.put('attempts', { id: 'a1', modelId: 'A' });
    old.close();
    expect(await allAttempts()).toEqual([{ id: 'a1', modelId: 'A' }]);
    expect(await allConcerts()).toEqual([]);
  });
});

describe('giving up', () => {
  it('keeps the attempt but never shows a solution', () => {
    const first = finish(newDictation(c, { full: 1, part: 1 }, 'a', new Date('2026-01-01')));
    const second = abort(newDictation(c, { full: 1, part: 1 }, 'b', new Date('2026-01-02')));
    expect([second.aborted, !!second.endedAt]).toEqual([true, true]);
    expect(abort(first)).toBe(first);
    expect(currentDictation([first, second], c.id)).toBeUndefined();
    expect(currentDictation([first], c.id)).toBe(first);
  });
});

describe('import', () => {
  it('reads concerts, skips broken ones with a warning', async () => {
    const r = await importZip(zip({ 'x/K1/concert.json': manifest('K1'), 'x/K1/audio/full.mp3': 'abc', 'x/K2/concert.json': { id: 'K2' } }), 'k', 'add');
    expect([r.models, r.concerts, r.warnings.length]).toEqual([0, 1, 1]);
    const [k] = await allConcerts();
    expect((await getFile(`${k.dir}/${k.full}`))?.size).toBe(3);
  });
  it('concerts and models replace only their own kind', async () => {
    await importZip(zip({ 'm/model.json': model('A') }), 'models', 'add');
    await importZip(zip({ 'k/concert.json': manifest('K1') }), 'concerts', 'add');
    await importZip(zip({ 'm/model.json': model('B') }), 'models2', 'replace');
    expect([(await allModels()).map((m) => m.id), (await allConcerts()).map((k) => k.id)]).toEqual([['B'], ['K1']]);
    await importZip(zip({ 'k/concert.json': manifest('K2') }), 'concerts2', 'replace');
    expect([(await allModels()).map((m) => m.id), (await allConcerts()).map((k) => k.id)]).toEqual([['B'], ['K2']]);
    expect((await allPacks()).length).toBe(2);
  });
  it('a backup brings back concerts, their files and dictations', async () => {
    await importZip(zip({ 'k/K1/concert.json': manifest('K1'), 'k/K1/audio/full.mp3': 'abc', 'k/K2/concert.json': manifest('K2') }), 'k', 'add');
    const d = finish(newDictation(c, { full: 3, part: 5 }, 'd1'));
    await putDictations([d]);
    const backup = await createBackup({}, 'test');
    await deleteAllData();
    await restoreBackup(backup, 'merge');
    const k = (await allConcerts()).find((x) => x.id === 'K1')!;
    expect((await getFile(`${k.dir}/${k.full}`))?.size).toBe(3);
    expect(await allDictations()).toEqual([d]);
  });
});
