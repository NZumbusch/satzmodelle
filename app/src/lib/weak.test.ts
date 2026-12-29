import { describe, expect, it } from 'vitest';
import { DEFAULT_DEGREES, again, check, degreePc, makeRound, type DegreeSettings } from './degrees';
import { modelRound } from './models';
import { comeBack, needOf, share, type Need } from './need';
import { DEFAULT_PHRASES, phraseRound } from './phrases';
import { mergeListening, listeningFile, tally, type HearingRound } from './rounds';
import { needs, weakSpots } from './weak';
import { whereRound } from './where';

/** repeatable random numbers */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const A = (id: string | number, ok: number, wrong: number, given?: string) =>
  [...Array(ok).fill({ id, ok: true }), ...Array(wrong).fill({ id, ok: false, given })];
let n = 0;
const round = (kind: HearingRound['kind'], day: number, list: Parameters<typeof tally>[0], over: Partial<HearingRound> = {}): HearingRound => {
  const at = `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`;
  return { id: `r${n++}`, kind, level: 'medium', startedAt: at, endedAt: at, updatedAt: at, of: 10, n: 10, ok: 5, items: tally(list), ...over };
};
const count = (l: (string | number)[], x: string | number) => l.filter((y) => y === x).length;

describe('how often something is asked', () => {
  it('weighs mistakes, and what it was mistaken for, more than secure things', () => {
    const need = needs([round('bass', 1, [...A(1, 8, 0), ...A(4, 2, 6, '6'), ...A(6, 8, 0), ...A(5, 8, 0)])], 'bass');
    expect(need[4]).toBeGreaterThan(need[6]);
    expect(need[6]).toBeGreaterThan(need[1]);
    expect(need[1]).toBeCloseTo(need[5]);
    // new: more than secure, less than weak
    expect(needOf(need, 2)).toBeGreaterThan(need[1]);
    expect(needOf(need, 2)).toBeLessThan(need[4]);
  });
  it('forgets old mistakes once it goes well', () => {
    const bad = round('bass', 1, A(4, 0, 5)), good = [2, 3, 4, 5, 6, 7, 8].map((d) => round('bass', d, A(4, 3, 0)));
    expect(needs([bad], 'bass')[4]).toBeGreaterThan(3);
    expect(needs([...good, bad], 'bass')[4]).toBeLessThan(1.8);
  });
  it('shares the experience with Satzmodelle, and counts slow answers', () => {
    const rounds = [round('speed', 1, [...Array(5).fill({ id: 'monte', ok: true, time: 6 }), ...Array(5).fill({ id: 'up56', ok: true, time: 2 })])];
    for (const kind of ['model', 'speed'] as const) expect(needs(rounds, kind).monte).toBeGreaterThan(needs(rounds, kind).up56);
    expect(needs(rounds, 'where')).toEqual({});
  });
  it('divides a round by weight, and nothing secure disappears for good', () => {
    const need: Need = { 1: 1.2, 4: 3.6, 5: 1.2 }, seen = [0, 0, 0];
    for (let i = 0; i < 200; i++) {
      const l = share([1, 4, 5], 10, need, random(i));
      expect(l.length).toBe(10);
      expect(count(l, 4)).toBe(6);
      [1, 4, 5].forEach((d, k) => (seen[k] += count(l, d)));
    }
    expect(seen[0]).toBeGreaterThan(300);
    expect(seen[2]).toBeGreaterThan(300);
  });
});

describe('rounds with weak spots', () => {
  const degrees = (over: Partial<DegreeSettings>): DegreeSettings => ({ ...DEFAULT_DEGREES, degrees: [1, 2, 3, 4, 5, 6, 7], ...over });
  it('ask them more often in every exercise', () => {
    const asked = (need?: Need) => {
      const got = { bass: 0, progression: 0, model: 0, phrase: 0, where: 0 };
      for (let i = 0; i < 30; i++) {
        got.bass += count(makeRound(degrees({ kind: 'bass' }), random(i), 10, need).map((q) => q.accepted[0][0]), 2);
        got.progression += count(makeRound(degrees({ kind: 'progression' }), random(i), 10, need).flatMap((q) => q.accepted.map((x) => x[0])), 2);
        got.model += count(modelRound({ models: ['fifths7', 'parallel', 'monte', 'up56'], bass: false, tempo: 'slow' }, 'major', false, random(i), 10, need).map((q) => q.model), 'monte');
        got.phrase += count(phraseRound({ ...DEFAULT_PHRASES, ordinary: false, need }, 'major', random(i)).flatMap((p) => p.parts.map((x) => x.id)), 'thirds65');
        got.where += count(whereRound(DEFAULT_PHRASES, 'major', random(i), 10, need).map((q) => q.degree), 2);
      }
      return got;
    };
    const secure = Object.fromEntries([1, 3, 4, 5, 6, 7, 'fifths7', 'parallel', 'up56', 'risingFifths', 'up56chrom'].map((x) => [x, 1]));
    const even = asked(), weak = asked({ ...secure, 2: 4, monte: 4, thirds65: 4 });
    for (const k of Object.keys(even) as (keyof typeof even)[]) expect(weak[k], k).toBeGreaterThan(even[k] * 1.25);
  });
  it('bring a mistake back two to four questions later, once', () => {
    const ids = [1, 4, 5, 1, 5, 1, 5, 1, 5, 1];
    for (let i = 0; i < 20; i++) expect([3, 4, 5]).toContain(comeBack(ids, 1, [], random(i)));
    expect(comeBack(ids, 1, [3, 5])).toBe(4);
    expect(comeBack(ids, 0, [])).toBeNull(); // comes anyway
    expect(comeBack([1, 4, 5, 6], 2, [])).toBeNull(); // too late
  });
  it('ask the same degree again', () => {
    for (const kind of ['bass', 'chord'] as const) {
      const s = degrees({ kind, newKey: true, inversions: false });
      for (const q of makeRound(s, random(3))) {
        const x = again(q, s, random(4)), d = q.accepted[0][0];
        expect(x.chords[0][0] % 12).toBe(degreePc(x.key, d));
        expect(check(x, { degrees: [d], target: null }, false).all).toBe(true);
      }
    }
  });
});

describe('weak spots', () => {
  it('are the worst with enough answers, with what they are mistaken for', () => {
    const x = weakSpots([round('where', 1, [...A(4, 1, 5, '6'), ...A(1, 9, 0), ...A(7, 0, 2)]), round('model', 2, A('monte', 3, 2, 'up56'))]);
    expect(x.map((y) => [y.kind, y.item.id, y.level])).toEqual([['where', '4', 'medium'], ['model', 'monte', 'medium']]);
    expect(x[0].item.mixed).toEqual({ 6: 5 });
  });
  it('compare situations', () => {
    const by = tally([...A('major', 9, 1), ...A('minor', 4, 6), ...A('tutti', 6, 4), ...A('solo', 6, 4)]);
    const x = weakSpots([round('where', 1, A(1, 20, 0), { by })]);
    expect(x.map((y) => [y.item.id, y.than?.id])).toEqual([['minor', 'major']]);
    expect(weakSpots([])).toEqual([]);
  });
  it('travel through Drive, with rounds of older versions beside them', () => {
    const a = round('bass', 1, A(1, 1, 0), { by: tally(A('minor', 1, 0)) }), old = round('bass', 2, A(1, 1, 0));
    const back = mergeListening(listeningFile([], [a]), JSON.parse(JSON.stringify(listeningFile([], [old, a]))));
    expect(back.rounds).toEqual([a, old]);
    expect(weakSpots(back.rounds)).toEqual([]);
  });
});
