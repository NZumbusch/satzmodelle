// The fixture is a database written by the last version before attempts (demo library), with the
// confidence and due dates that version computed.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { zipSync, strToU8 } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from './fixtures/database-v3.json';
import { byModel, ratedOnly } from './attempt';
import { BackupError, createBackup, restoreBackup } from './backup';
import { allAttempts, allRecordings, closeDb, db, deleteAllData, putAttempts, putRecording } from './db';
import {
  checkConversion, convertAttempts, convertProgressFile, convertSettings, linkRecordings,
  type LegacyHistory, type LegacyProgress, type RecordingMeta,
} from './legacy';
import { confidence } from './mastery';
import { schedule } from './srs';
import { attempt } from './testing';

const old = fixture as unknown as {
  progress: LegacyProgress[]; history: LegacyHistory[]; recordings: (RecordingMeta & { mime: string })[];
  settings: Record<string, unknown>;
  expected: Record<string, { confidence: number; due: string; intervalDays: number; ease: number }>;
};
const blob = () => new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' });
const progressFile = () => ({
  schema: 1 as const, updatedAt: '2026-12-25T00:00:00Z',
  entries: Object.fromEntries(old.progress.map((p) => [p.id, { info: p.info, attempts: p.attempts }])), history: old.history,
});
const ratings = old.progress.reduce((n, p) => n + p.attempts.length, 0);

async function makeV3(history = old.history) {
  const d = await openDB('satzmodelle', 3, {
    upgrade(x) {
      x.createObjectStore('files');
      for (const s of ['models', 'packs', 'progress', 'overrides', 'history']) x.createObjectStore(s, { keyPath: 'id' });
      x.createObjectStore('userfiles');
      x.createObjectStore('recordings', { keyPath: 'id' }).createIndex('model', 'modelId');
    },
  });
  for (const p of old.progress) await d.put('progress', p);
  for (const h of history) await d.put('history', h);
  for (const r of old.recordings) await d.put('recordings', { ...r, blob: blob() });
  await d.put('files', blob(), 'pack/x.mp3');
  d.close();
}

/** Same number of ratings, same confidence, same due date for every piece. */
function expectSame(list: Awaited<ReturnType<typeof allAttempts>>) {
  expect(ratedOnly(list)).toHaveLength(ratings);
  const m = byModel(list);
  for (const [id, e] of Object.entries(old.expected)) {
    expect(confidence(m.get(id)), id).toBeCloseTo(e.confidence, 10);
    const s = schedule(m.get(id));
    expect(s.due!.toISOString(), id).toBe(e.due);
    expect(s.intervalDays, id).toBeCloseTo(e.intervalDays, 10);
    expect(s.ease, id).toBeCloseTo(e.ease, 10);
  }
}

beforeEach(async () => { await closeDb(); globalThis.indexedDB = new IDBFactory(); });

describe('database upgrade', () => {
  it('keeps every rating, history entry, recording and date', async () => {
    await makeV3();
    const list = await allAttempts();
    expectSame(list);
    for (const h of old.history) expect(list.find((a) => a.id === h.id)).toMatchObject({ modelId: h.modelId, startedAt: h.startedAt });
    expect(list.map((a) => a.state)).not.toContain('practising');
    expect(await allRecordings()).toHaveLength(old.recordings.length);
    const d = await db();
    expect([...d.objectStoreNames]).toEqual(['attempts', 'concerts', 'dictations', 'examples', 'files', 'models', 'overrides', 'packs', 'recordings', 'rounds', 'session', 'sounds', 'userfiles']);
    expect(await d.count('files')).toBe(1);
  });
  it('puts the recording filed under the next piece back where it belongs', async () => {
    await makeV3();
    const list = await allAttempts();
    for (const r of old.recordings) expect(list.filter((a) => a.recordingIds.includes(r.id)), r.id).toHaveLength(1);
    const misfiled = old.recordings.find((r) => r.modelId === 'D900102')!;
    expect(list.find((a) => a.recordingIds.includes(misfiled.id))!.modelId).toBe('D900101');
  });
  it('changes nothing when the conversion fails', async () => {
    const broken = [...old.history, { id: 'bad', modelId: 'S1', outcome: 'yes', hintsUsed: 0 } as unknown as LegacyHistory];
    await makeV3(broken);
    await expect(db()).rejects.toThrow();
    const d = await openDB('satzmodelle');
    expect(d.version).toBe(3);
    expect(await d.count('progress')).toBe(old.progress.length);
    expect(await d.count('history')).toBe(broken.length);
    expect(await d.count('recordings')).toBe(old.recordings.length);
    d.close();
  });
  it('version 5, the last one before listening rounds, keeps everything', async () => {
    const stores = ['files', 'models', 'packs', 'overrides', 'userfiles', 'recordings', 'attempts', 'session', 'concerts', 'dictations'];
    const outside = ['files', 'userfiles', 'session'];
    const d5 = await openDB('satzmodelle', 5, { upgrade(d) {
      for (const s of stores) {
        const o = d.createObjectStore(s, outside.includes(s) ? undefined : { keyPath: 'id' });
        if (s === 'recordings' || s === 'attempts') o.createIndex('model', 'modelId');
      }
    } });
    for (const s of stores) for (const id of ['a', 'b']) await d5.put(s, { id, modelId: 'S1', x: s }, outside.includes(s) ? id : undefined);
    d5.close();
    const d = await db();
    expect(d.version).toBe(8);
    for (const s of stores) expect(await d.getAll(s as 'attempts'), s).toEqual(['a', 'b'].map((id) => ({ id, modelId: 'S1', x: s })));
    expect(await d.count('rounds')).toBe(0);
  });
  it('a new database simply starts empty', async () => {
    expect(await allAttempts()).toEqual([]);
  });
});

describe('conversion', () => {
  it('joins a rating with its history entry and is repeatable', () => {
    const list = convertAttempts(old.progress, old.history);
    expect(list).toHaveLength(ratings + old.history.filter((h) => !['yes', 'partly', 'no'].includes(h.outcome)).length);
    expect(convertProgressFile(progressFile())).toEqual(list);
    expect(list.find((a) => a.hintCount === 3)).toMatchObject({ hints: null, help: 18 });
  });
  it('the check notices a missing rating', () => {
    const list = convertAttempts(old.progress, old.history);
    expect(() => checkConversion(old.progress, old.history, list.slice(1))).toThrow();
  });
  it('links recordings only when it is clear', () => {
    const a = [
      attempt('a', '2026-12-01T10:00:00.000Z', { modelId: 'A', takeCount: 0 }),
      attempt('b', '2026-12-01T10:10:00.000Z', { modelId: 'B', takeCount: 0 }),
    ];
    const rec = (id: string, modelId: string, at: string, duration = 10) => ({ id, modelId, at, duration });
    const out = linkRecordings(a, [
      rec('during', 'A', '2026-12-01T10:03:00.000Z'),
      rec('movedOn', 'B', '2026-12-01T10:10:00.500Z'),
      rec('otherPiece', 'C', '2026-12-01T10:12:00.000Z'),
      rec('nextDay', 'B', '2026-12-02T10:12:00.000Z'),
      rec('before', 'A', '2026-11-01T10:12:00.000Z'),
    ]);
    expect(out.map((x) => x.recordingIds)).toEqual([['during', 'movedOn'], []]);
    expect(out[0].takeCount).toBe(2);
    expect(linkRecordings(out, [rec('during', 'A', '2026-12-01T10:03:00.000Z')])).toEqual(out);
  });
  it('settings', () => {
    const s = convertSettings({ ...old.settings, practice: { timerMin: 15, timerAllow: 'skeleton', exam: false, examPlays: 3 } });
    expect(s).toMatchObject({
      defaultSpeed: 0.8, start: 'exam', exam: { plays: 0, timerMin: 15, timerAllow: 'skeleton' },
      hints: { order: ['degrees', 'start', 'skeleton'], enabled: { start: true, degrees: true, skeleton: true } },
    });
    expect(Object.keys(s)).not.toContain('ladder');
    expect(convertSettings({ filter: { order: 'srs' } })).toMatchObject({ start: 'today', filter: { order: 'random' } });
  });
});

describe('backups', () => {
  const entries = (schema: number) => ({
    'backup.json': strToU8(JSON.stringify({
      schema, app: 'satzmodelle', version: '0.6.0', createdAt: '2026-12-25T00:00:00Z', settings: old.settings, progress: progressFile(),
      units: [],
    })),
  });
  const zip = (e: Record<string, Uint8Array>) => new Blob([zipSync(e) as BlobPart]);
  const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e instanceof BackupError ? e.code : String(e)));

  it('an old backup is converted; restoring it twice, or onto the converted device, adds nothing', async () => {
    for (const r of old.recordings) await putRecording({ ...r, blob: blob() });
    const meta = await restoreBackup(zip(entries(1)), 'merge');
    expect(meta.settings).toMatchObject({ start: 'free' });
    const first = await allAttempts();
    expectSame(first);
    expect(first.flatMap((a) => a.recordingIds)).toHaveLength(old.recordings.length);
    await restoreBackup(zip(entries(1)), 'merge');
    expect(await allAttempts()).toEqual(first);
    await closeDb();
    globalThis.indexedDB = new IDBFactory();
    await makeV3();
    const upgraded = await allAttempts();
    expect(upgraded).toEqual(first);
    await restoreBackup(zip(entries(1)), 'merge');
    expect(await allAttempts()).toEqual(upgraded);
  });
  it('round trip with the new format; running attempts are left out', async () => {
    const a = attempt('a1', '2026-12-01T10:00:00.000Z', { modelId: 'A', recordingIds: ['r1'], hints: ['start'], hintCount: 1, help: 5 });
    await putAttempts([a, attempt('a2', '2026-12-02T10:00:00.000Z', { state: 'practising', rating: undefined })]);
    await putRecording({ id: 'r1', modelId: 'A', at: a.endedAt!, mime: 'audio/webm', duration: 1, blob: blob() });
    const b = await createBackup({ lang: 'en', drive: { secret: 1 } }, '1');
    await deleteAllData();
    expect((await restoreBackup(b, 'replace')).settings).toEqual({ lang: 'en' });
    expect(await allAttempts()).toEqual([a]);
    expect((await allRecordings()).map((r) => r.id)).toEqual(['r1']);
  });
  it('"replace" deletes nothing when the file cannot be used', async () => {
    await putAttempts([attempt('a1', '2026-12-01T10:00:00.000Z')]);
    expect(await code(restoreBackup(new Blob(['no zip']), 'replace'))).toBe('notBackup');
    expect(await code(restoreBackup(zip({ 'x.txt': new Uint8Array([1]) }), 'replace'))).toBe('notBackup');
    expect(await code(restoreBackup(zip(entries(9)), 'replace'))).toBe('newer');
    const missing = { 'backup.json': strToU8(JSON.stringify({ schema: 2, app: 'satzmodelle', createdAt: '', attempts: { schema: 2, attempts: [] }, settings: {}, units: [{ key: 'pack:x', name: 'X' }] })) };
    expect(await code(restoreBackup(zip(missing), 'replace'))).toBe('incomplete');
    expect(await allAttempts()).toHaveLength(1);
  });
  it('restoring after "reset progress" survives the next sync', async () => {
    const reset = '2026-11-30T00:00:00.000Z';
    await restoreBackup(zip(entries(1)), 'merge', undefined, reset);
    expect((await allAttempts()).filter((a) => a.updatedAt <= reset)).toEqual([]);
  });
});
