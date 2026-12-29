import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { activity, concertProgress } from './activity';
import { newDictation, noteMistake, tombstone, type Dictation, type StoredConcert } from './concerts';
import { allDictations, allRounds, mergeStoredListening, putDictations, putRounds } from './db';
import { DEFAULT_DEGREES, makeRound } from './degrees';
import { LISTENING_FILE, syncListening, type Fetch } from './drive';
import { DEFAULT_LEVELS, DIFFICULTIES, KINDS, harder, isModel, setupFor, type HearingSetup } from './levels';
import { DEFAULT_MIX } from './mix';
import { DEFAULT_MODELS, modelRound } from './models';
import { DEFAULT_PHRASES, phraseRound } from './phrases';
import { listeningFile, mergeListening, meanTime, mixedUp, sum, tally, type HearingRound } from './rounds';
import { whereRound } from './where';
import { attempt } from './testing';

const round = (id: string, at: string, over: Partial<HearingRound> = {}): HearingRound =>
  ({ id, kind: 'bass', level: 'easy', startedAt: at, endedAt: at, updatedAt: at, of: 10, n: 2, ok: 1, items: tally([{ id: 1, ok: true }, { id: 4, ok: false, given: 5 }]), ...over });
const concert = { schema: 1, id: 'K1', title: 'One', full: 'full.mp3', parts: [{ label: 'A', file: 'a.mp3' }], solution: [], dir: '', pack: 'p' } as StoredConcert;
const dictation = (id: string, at: string, over: Partial<Dictation> = {}): Dictation =>
  ({ ...newDictation(concert, { full: 0, part: 0 }, id, new Date(at)), endedAt: at, plays: { 'full.mp3': 3, 'a.mp3': 5 }, ...over });
const T = (d: number) => `2026-12-${String(d).padStart(2, '0')}T10:00:00.000Z`;

describe('levels', () => {
  const own: HearingSetup = { degrees: { ...DEFAULT_DEGREES, degrees: [2, 3] }, models: DEFAULT_MODELS, phrases: { ...DEFAULT_PHRASES, tempo: 'medium' }, mix: DEFAULT_MIX };
  it('every level of every exercise gives a full round', () => {
    for (const kind of KINDS) for (const level of DIFFICULTIES) {
      const x = setupFor(kind, level, own);
      const n = isModel(kind) ? modelRound(x.models, x.degrees.mode, x.degrees.newKey).length : kind === 'phrase' ? phraseRound(x.phrases, x.degrees.mode).length : kind === 'where' ? whereRound(x.phrases, x.degrees.mode).length : makeRound({ ...x.degrees, kind }).length;
      expect(n, `${kind} ${level}`).toBe(kind === 'phrase' ? 5 : 10);
    }
  });
  it('the own choice is used as it is and no level changes it', () => {
    const before = JSON.stringify(own);
    expect(setupFor('bass', 'own', own)).toBe(own);
    setupFor('bass', 'hard', own).degrees.degrees.push(9);
    setupFor('model', 'hard', own);
    expect(JSON.stringify(own)).toBe(before);
    expect(setupFor('bass', 'medium', own).degrees.degrees.length).toBeGreaterThan(3);
  });
  it('leads from easy to hard', () => {
    expect([harder('easy', 'bass'), harder('medium', 'bass'), harder('hard', 'bass'), harder('own', 'bass')]).toEqual(['medium', 'hard', undefined, undefined]);
    expect([harder('hard', 'progression'), harder('expert', 'progression'), harder('hard', 'speed'), harder('hard', 'where')]).toEqual(['expert', undefined, 'expert', undefined]);
    expect(Object.keys(DEFAULT_LEVELS).sort()).toEqual([...KINDS].sort());
  });
});

describe('rounds', () => {
  it('counts per degree and what was given instead', () => {
    const items = tally([{ id: 5, ok: true, given: 5 }, { id: 4, ok: false, given: 5 }, { id: 4, ok: false, given: 1 }, { id: 4, ok: false, given: 5 }, { id: 1, ok: false, given: null }]);
    expect(items.map((x) => [x.id, x.n, x.ok])).toEqual([['1', 1, 0], ['4', 3, 0], ['5', 1, 1]]);
    expect(mixedUp(items[1])).toEqual([['5', 2], ['1', 1]]);
    const all = sum([round('a', T(1)), round('b', T(2))]);
    expect(all.map((x) => [x.id, x.n, x.ok, x.mixed])).toEqual([['1', 2, 2, {}], ['4', 2, 0, { 5: 2 }]]);
  });
  it('averages the time of right answers only', () => {
    const a = tally([{ id: 'x', ok: true, time: 2 }, { id: 'x', ok: false, time: 9 }, { id: 'y', ok: true, time: 5 }, { id: 'y', ok: true, time: null }]);
    expect(a.map((x) => x.time)).toEqual([2, 5]);
    expect(meanTime([a[0]])).toBe(2);
    expect(meanTime(tally([{ id: 1, ok: true }]))).toBeNull();
    expect(sum([round('a', T(1), { items: a }), round('b', T(1), { items: a })])[0].time).toBe(4);
  });
  it('mistakes are counted only once the solution was seen, never below zero', () => {
    const d = dictation('d', T(1));
    expect(noteMistake(noteMistake(noteMistake(d, 'key', 1), 'key', 1), 'bass', -1).mistakes).toEqual({ model: 0, key: 2, bass: 0 });
    expect(noteMistake({ ...d, endedAt: undefined }, 'key', 1).mistakes).toBeUndefined();
    expect(concertProgress([noteMistake(d, 'model', 1)], [concert])[0].done[0].mistakes?.model).toBe(1);
  });
  it('one history for all three exercises, newest first', () => {
    const list = activity([attempt('a', T(1))], [round('r', T(3))], [dictation('d', T(2))]);
    expect(list.map((x) => [x.area, x.id])).toEqual([['hearing', 'r'], ['concerts', 'd'], ['replay', 'a']]);
  });
  it('dictations with their plays, without those given up', () => {
    const p = concertProgress([dictation('b', T(4), { plays: { 'full.mp3': 1 } }), dictation('a', T(2)), dictation('c', T(5), { aborted: true }), dictation('e', T(6), { endedAt: undefined })], [concert]);
    expect(p).toHaveLength(1);
    expect(p[0].done.map((x) => [x.full, x.parts])).toEqual([[3, 5], [1, 0]]);
  });
});

describe('exchange of rounds and dictations', () => {
  it('merges in any order to the same, newest state first, and keeps running dictations out', () => {
    const a = listeningFile([dictation('d', T(1)), dictation('run', T(2), { endedAt: undefined })], [round('r', T(1))]);
    const b = listeningFile([tombstone(dictation('d', T(1)), new Date(T(3)))], [round('r', T(2), { n: 5 }), round('s', T(1))]);
    const m = mergeListening(a, b);
    expect(m).toEqual(mergeListening(b, a));
    expect(m.dictations.map((d) => [d.id, d.deleted])).toEqual([['d', true]]);
    expect(m.rounds.map((r) => [r.id, r.n])).toEqual([['r', 5], ['s', 2]]);
    expect(mergeListening(m, { ...a, resetAt: T(2) }).rounds).toEqual([]);
  });
  it('syncs two devices through a mock Drive and uploads only changes', async () => {
    let body = ''; let writes = 0;
    const f: Fetch = async (input, init) => {
      const url = decodeURIComponent(String(input)), method = init?.method ?? 'GET';
      if (method === 'GET' && !/\/files\/x/.test(url)) return new Response(JSON.stringify({ files: body && url.includes(LISTENING_FILE) ? [{ id: 'x' }] : [] }));
      if (method === 'GET') return new Response(body);
      writes++;
      body = method === 'POST' ? String(init?.body).split('\r\n\r\n')[2].split('\r\n--')[0] : String(init?.body);
      return new Response('{"id":"x"}');
    };
    await syncListening(f, 'tok', listeningFile([], []));
    expect(writes).toBe(0);
    await syncListening(f, 'tok', listeningFile([dictation('d', T(1))], []));
    const second = await syncListening(f, 'tok', listeningFile([], [round('r', T(1))]));
    expect([second.dictations.length, second.rounds.length, writes]).toEqual([1, 1, 2]);
    await syncListening(f, 'tok', second);
    expect(writes).toBe(2);
    body = JSON.stringify({ schema: 2 });
    await expect(syncListening(f, 'tok', second)).rejects.toThrow('newer format');
    expect(writes).toBe(2);
  });
  it('a damaged file on Drive costs nothing on the device', async () => {
    for (const bad of ['', 'nonsense', '{}', JSON.stringify({ schema: 1, dictations: [null, {}], rounds: [{ id: 'x' }] })]) {
      let body = bad;
      const f: Fetch = async (input, init) => {
        const url = String(input);
        if ((init?.method ?? 'GET') !== 'GET') { body = String(init?.body); return new Response('{}'); }
        return new Response(/\/files\/x/.test(url) ? body : '{"files":[{"id":"x"}]}');
      };
      const r = await syncListening(f, 'tok', listeningFile([dictation('d', T(1))], [round('r', T(1))]));
      expect([r.dictations.length, r.rounds.length]).toEqual([1, 1]);
      expect(JSON.parse(body).rounds).toHaveLength(1);
    }
  });
  it('stores what came in; a running dictation survives, even a reset elsewhere', async () => {
    await putDictations([dictation('run', T(1), { endedAt: undefined }), dictation('old', T(1))]);
    await putRounds([round('r1', T(1)), round('r2', T(5))]);
    await mergeStoredListening({ dictations: [dictation('new', T(5))], rounds: [round('r3', T(6))] }, T(3));
    expect((await allDictations()).map((d) => d.id).sort()).toEqual(['new', 'run']);
    expect((await allRounds()).map((r) => r.id).sort()).toEqual(['r2', 'r3']);
  });
});
