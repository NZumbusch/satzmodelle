import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup } from './backup';
import { DB_NAME, allAttempts, allRounds, closeDb, db, deleteAllData, examplesOf, hasExamples, putExample, putRounds } from './db';
import { KEPT, firstKept, slim, type Example } from './examples';
import { DEFAULT_MIX, arrange } from './mix';
import { DEFAULT_PHRASES, makePhrase } from './phrases';
import { listeningFile, type HearingRound } from './rounds';
import { attempt } from './testing';

const round = (i: number): HearingRound => { const at = new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(); return { id: `r${i}`, kind: 'phrase', level: 'hard', startedAt: at, endedAt: at, updatedAt: at, of: 5, n: 1, ok: 1, items: [] }; };
const example = (): Example => {
  const p = makePhrase({ ...DEFAULT_PHRASES, decoration: 'both', whole: true, four: true }, 'tutti', false)!;
  return { kind: 'phrase', phrase: slim({ ...p, lines: arrange(p, { ...DEFAULT_MIX, continuo: 'mixed' }, 'both', true) }), decorated: true, beat: 1, right: true, bass: 'all', models: 'all' };
};
beforeEach(deleteAllData);

describe('questions of earlier rounds', () => {
  it('come back as they were, in order, only for their round', async () => {
    const list = [example(), example(), example()];
    for (const i of [2, 0, 1]) await putExample(round(1), i, list[i]);
    await putExample(round(2), 0, list[0]);
    expect(await examplesOf(round(1))).toEqual(list);
    expect(await hasExamples(round(3))).toBe(false);
    expect(JSON.stringify(list[0]).length).toBeLessThan(400_000);
  });
  it('only the last rounds are kept', async () => {
    const x: Example = { ...example() };
    for (let i = 0; i < KEPT + 3; i++) await putExample(round(i), 0, x);
    expect([await hasExamples(round(2)), await hasExamples(round(3)), await hasExamples(round(KEPT + 2))]).toEqual([false, true, true]);
    expect(firstKept(['a|1|0', 'a|1|1', 'b|2|0'], 2)).toBeNull();
  });
  it('do not reach the backup or the file on Drive', async () => {
    await putRounds([round(1)]);
    const before = (await createBackup({ drive: {} }, '1')).size;
    await putExample(round(1), 0, example());
    expect((await createBackup({ drive: {} }, '1')).size).toBe(before);
    expect(Object.keys(listeningFile([], await allRounds()).rounds[0]).sort()).toEqual(Object.keys(round(1)).sort());
  });
  it('an older database keeps everything when it gets the new store', async () => {
    await closeDb();
    indexedDB.deleteDatabase(DB_NAME);
    const old = await openDB(DB_NAME, 6, { upgrade(d) {
      for (const s of ['files', 'userfiles', 'session']) d.createObjectStore(s);
      for (const s of ['models', 'packs', 'overrides', 'concerts', 'dictations', 'rounds']) d.createObjectStore(s, { keyPath: 'id' });
      for (const s of ['recordings', 'attempts']) d.createObjectStore(s, { keyPath: 'id' }).createIndex('model', 'modelId');
    } });
    const a = attempt('m1', '2026-12-01T10:00:00Z');
    await old.put('attempts', a);
    await old.put('rounds', round(7));
    old.close();
    expect(await allAttempts()).toEqual([a]);
    expect(await allRounds()).toEqual([round(7)]);
    expect((await db()).version).toBe(8);
  });
});
