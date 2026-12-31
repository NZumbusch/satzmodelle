import { describe, expect, it } from 'vitest';
import { modelQuestion } from './models';
import { spelled } from './models';
import { noteOf, withBass } from './ownbass';

describe('the own answer', () => {
  const q = modelQuestion('fifths7', { pc: 7, minor: true }), k = spelled(q.key), bass = q.lines.filter((n) => n.role === 'bass');
  const placesOf = (given: number[]) => bass.map((n, i) => ({ from: n.start, to: n.start + n.dur, given: given[i] === q.bass[i] ? null : noteOf(k, given[i], false) }));
  it('changes nothing where the answer is right', () => {
    expect(withBass(q.lines, placesOf(q.bass)).filter((n) => n.role === 'bass')).toEqual(bass);
  });
  it('plays the given degrees below the same upper voices', () => {
    const given = [1, 5, 6, 3, 2, 2, 5, 1], out = withBass(q.lines, placesOf(given)), low = out.filter((n) => n.role === 'bass');
    expect(out.filter((n) => n.role !== 'bass')).toHaveLength(q.lines.filter((n) => n.role !== 'bass').length);
    expect(low.map((n) => (n.l - k.l + 70) % 7 + 1)).toEqual(given);
    for (const n of low) for (const u of out.filter((x) => x.role !== 'bass' && x.start < n.start + n.dur && x.start + x.dur > n.start)) expect(n.midi).toBeLessThan(u.midi);
    expect(low[0].midi).toBe(bass[0].midi);
  });
  it('knows the leading note, raised and lowered degrees', () => {
    expect([noteOf(k, 7, false), noteOf(k, 7, true), noteOf(k, 17, false), noteOf(k, 26, false), noteOf(k, 4.5, false), noteOf(k, 4, false)].map((p) => (p.m - noteOf(k, 1, false).m + 24) % 12)).toEqual([10, 11, 11, 7, 6, 5]);
  });
});
