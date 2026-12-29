import { describe, expect, it } from 'vitest';
import { DEFAULT_PHRASES, makePhrase } from './phrases';
import { SEQUENCES } from './sequences';
import { bassDegree, stops, untilStop, whereRound } from './where';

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
  it('a tutti never leaves its key', () => {
    for (let i = 0; i < 100; i++) expect(stops(makePhrase(all, 'tutti', i % 2 === 0)!).every((x) => !x.away)).toBe(true);
  });
});
