import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { allAttempts, allRecordings, deleteAllData, getSession } from './db';
import { parseManifest } from './library';
import * as p from './practice.svelte';
import { lib } from './state.svelte';
import type { StoredModel } from './types';
import type { Take } from './recorder.svelte';

const take = (id = 'r1'): Take => ({ id, n: 1, at: new Date().toISOString(), mime: 'audio/webm', duration: 1, blob: new Blob(['x']) });

beforeEach(async () => {
  await deleteAllData();
  lib.attempts = new Map();
  lib.byId = new Map(['A', 'B', 'C'].map((id) => [id, parseManifest({
    schema: 1, id, category: '01.1', kind: 'model', title: id, status: 'complete', trainable: true, audio: [{ file: 'a.mp3', role: 'task' }], notation: [],
  }, '') as StoredModel]));
  p.practice.session = p.practice.attempt = null;
});
const states = async () => (await allAttempts()).map((a) => [a.modelId, a.state]);
/** attempts of the same millisecond have no order */
const later = () => new Promise((r) => setTimeout(r, 3));
const conditions = { plays: 2, timerMin: 0, timerAllow: 'none' as const };

describe('a session', () => {
  it('stores every exercise once, with its recording and conditions', async () => {
    await p.startSession({ kind: 'exam', ids: ['A', 'B'], conditions });
    await Promise.all([p.openExercise(), p.openExercise()]);
    await p.countPlay();
    expect(p.countTake()).toBe(1);
    await p.submit(take());
    await p.rate('yes');
    await p.next();
    await p.openExercise();
    await p.skip();
    expect(p.canResume()).toBe(false);
    expect(await states()).toEqual([['A', 'rated'], ['B', 'skipped']]);
    expect((await allAttempts())[0]).toMatchObject({ kind: 'exam', conditions, playCount: 1, takeCount: 1, recordingIds: ['r1'] });
    expect((await allRecordings())[0]).toMatchObject({ id: 'r1', modelId: 'A' });
  });
  it('a session with one exercise can be repeated: every start is a new attempt', async () => {
    for (let i = 0; i < 2; i++) {
      await p.startSession({ kind: 'free', ids: ['A'], conditions: { plays: 0, timerMin: 5, timerAllow: 'none' } });
      await p.openExercise();
      expect(p.practice.attempt).toMatchObject({ state: 'practising', conditions: { timerMin: 5 } });
      await p.submit(take(`r${i}`));
      await p.next();
    }
    expect(await states()).toEqual([['A', 'submitted'], ['A', 'submitted']]);
  });
  it('leaving postpones the unfinished exercise and keeps the rest', async () => {
    await p.startSession({ kind: 'free', ids: ['A', 'B'] });
    await later();
    await p.openExercise();
    await p.leave();
    expect(p.canResume()).toBe(true);
    expect((await getSession())!.ids).toEqual(['B', 'A']);
    expect(await states()).toEqual([['A', 'abandoned']]);
    await later();
    await p.openExercise();
    await p.submit(take());
    await p.leave(); // while comparing: submitted, can be rated later
    expect((await getSession())!).toMatchObject({ pos: 1, current: null });
    expect((await states()).at(-1)).toEqual(['B', 'submitted']);
    // the piece just abandoned is not first in the next session
    await p.startSession({ kind: 'free', ids: ['A', 'B'] });
    await later();
    await p.openExercise();
    await p.leave();
    await p.startSession({ kind: 'free', ids: ['A', 'B'] });
    expect(p.practice.session!.ids).toEqual(['B', 'A']);
  });
  it('after the app was closed, the running attempt is abandoned and the rest can be continued', async () => {
    await p.startSession({ kind: 'free', ids: ['A', 'B', 'C'] });
    await p.openExercise();
    p.practice.session = p.practice.attempt = null;
    lib.byId.delete('B');
    await p.restoreSession();
    expect(await states()).toEqual([['A', 'abandoned']]);
    expect(p.practice.session!.ids).toEqual(['C', 'A']);
  });
});
