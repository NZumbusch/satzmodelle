import { describe, expect, it } from 'vitest';
import { DEFAULT_PHRASES, NEIGHBOURS, goalId, makePhrase, phraseRound, relatedKey } from './phrases';
import { SEQUENCES } from './sequences';
import { bassDegree, stops, targetOf, untilStop, whereRound } from './where';

const all = { ...DEFAULT_PHRASES, form: 'both' as const, models: [...SEQUENCES], decoration: 'both' as const };
describe('where am I', () => {
  it('stops on a degree of the key that is reached, in a settled key, with the last chord held', () => {
    let away = 0;
    const degrees = new Set<number>();
    for (let i = 0; i < 20; i++) for (const q of whereRound(all, 'both')) {
      const h = q.phrase.harmonies, last = h[q.stop];
      degrees.add(q.degree);
      if (q.away) away++;
      expect(q.degree).toBe(bassDegree(last));
      expect(!last.dominant || [4, 6].includes(last.root)).toBe(true);
      expect(q.key).toBe(last.key);
      const home = q.phrase.key, reached = q.target ? relatedKey(home, q.target) : home;
      expect([reached.pc, reached.minor]).toEqual([q.key.pc, q.key.minor]);
      expect(NEIGHBOURS[home.minor ? 'minor' : 'major'].flat()).toContain(q.target);
      expect(q.key === q.phrase.key).toBe(!q.away);
      if (q.away) expect(h.slice(0, q.stop).some((x) => x.key === q.key && x.root === 4 && x.dominant)).toBe(true);
      expect(q.stop).toBeGreaterThanOrEqual(3);
      expect(q.stop).toBeLessThan(h.length - 1);
      const lines = untilStop(q.phrase.lines, q), end = lines.filter((n) => n.start === last.at);
      expect(Math.max(...lines.map((n) => n.start + n.dur))).toBe(last.at + 2);
      expect(end.map((n) => n.midi).sort()).toEqual(last.voices.map((p) => p.m).sort());
    }
    expect(degrees.size).toBe(7);
    expect(away).toBeGreaterThan(30);
    expect(away).toBeLessThan(110);
  }, 20000);
  it('offers the neighbours in the circle of fifths, each minor under its relative major', () => {
    const near = (x: number) => ((x % 12) + 12) % 12;
    for (const minor of [false, true]) {
      const home = { l: 0, pc: 0, minor }, [top, low] = NEIGHBOURS[minor ? 'minor' : 'major'].map((row) => row.map((s) => (s ? relatedKey(home, s) : home)));
      expect(top.every((k) => !k.minor) && low.every((k) => k.minor)).toBe(true);
      for (const row of [top, low]) expect([near(row[1].pc - row[0].pc), near(row[2].pc - row[1].pc)]).toEqual([7, 7]);
      top.forEach((k, i) => expect(near(k.pc - low[i].pc)).toBe(3));
    }
  });
  it('leads more often to a key that is weak', () => {
    const s = { ...all, form: 'solo' as const }, ids = [2, 3, 4, 5, 6];
    const count = (need?: Record<string, number>) => Array.from({ length: 12 }, () => whereRound(s, 'major', Math.random, 10, need)).flat().filter((q) => q.target === 3).length;
    const need = Object.fromEntries([...ids.map((d) => [goalId(false, d - 1), 1]), [goalId(false, 3), 5]]);
    expect(count(need)).toBeGreaterThan(count() * 1.3);
  }, 20000);
  it('modulates about as often to each key as Vivaldi', () => {
    // per cent, see GOALS in phrases.ts
    const often = { major: { 4: 31, 5: 31, 1: 19, 3: 10, 2: 9 }, minor: { 4: 29, 2: 26, 3: 19, 5: 16, 6: 10 } };
    for (const mode of ['major', 'minor'] as const) {
      const round = phraseRound({ ...all, form: 'solo' }, mode, Math.random, 300), to = round.map((p) => targetOf(p.key, p.end));
      for (const [step, share] of Object.entries(often[mode])) expect(Math.abs((to.filter((x) => x === Number(step)).length / round.length) * 100 - share), `${mode} ${step}`).toBeLessThan(12);
    }
  }, 30000);
  it('a tutti never leaves its key', () => {
    for (let i = 0; i < 100; i++) expect(stops(makePhrase(all, 'tutti', i % 2 === 0)!).every((x) => !x.away)).toBe(true);
  });
});
