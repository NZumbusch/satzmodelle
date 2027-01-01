import { describe, expect, it } from 'vitest';
import { faults, linesOf } from './classic';
import { GALANT, galantQuestion, galantRound, onlyMajor } from './galant';

const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

describe('models of the classical style', () => {
  const all = GALANT.flatMap((m) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((i) => (['4/4', '3/4', '6/8'] as const).map((metre) => ({ m, metre, q: galantQuestion([m], { pc: (i * 5) % 12, minor: !onlyMajor(m) && i % 3 === 0 }, { dress: i % 2 ? 'rich' : 'simple', context: i > 1 }, seeded(i * 7 + m.length), metre) }))));

  const rows = galantRound({ models: GALANT, dress: 'rich', context: true, row: true, quarter: 0.5 }, 'both', true, seeded(5), 60);
  for (const q of rows) all.push({ m: q.models[0], metre: q.metre, q });

  it('every note lies in its bar and both hands are full', () => {
    for (const { q } of all) for (const hand of [0, 1]) {
      const list = q.piece.notes.filter((n) => n.hand === hand);
      expect(Math.max(...list.map((n) => n.at + n.dur))).toBeCloseTo(q.piece.length);
      expect(list.every((n) => n.dur > 0)).toBe(true);
    }
  });
  it('the bass of the model sounds at the beginning of each stage, the hands do not cross', () => {
    for (const { q } of all) {
      const bass = linesOf(q.piece).filter((n) => n.role === 'bass').map((n) => n.start);
      for (const d of q.degrees) expect(bass).toContain(d.at / 2);
      for (const n of q.piece.notes.filter((x) => !x.hand)) for (const b of q.piece.notes.filter((x) => x.hand && x.at === n.at)) expect(n.m, `${q.models} ${q.metre} ${n.at} ${q.key.pc}`).toBeGreaterThan(b.m);
    }
  });
  it('sounds in a good range and sings', () => {
    for (const { q, m, metre } of all) {
      const top = q.piece.notes.filter((n) => !n.hand).map((n) => n.m), low = q.piece.notes.filter((n) => n.hand).map((n) => n.m);
      expect(Math.min(...top), m).toBeGreaterThan(57);
      expect(Math.max(...top), m).toBeLessThan(90);
      expect(Math.min(...low), m).toBeGreaterThan(33);
      expect(metre).toBe(q.metre);
    }
  });
  it('no parallels with the bass, nothing that cannot be sung', () => {
    const found = all.flatMap(({ q, m, metre }) => faults(q.piece, q.stages).map((f) => `${q.models} ${metre} ${f} ${q.key.pc}${q.key.minor} ${q.piece.notes.filter((n) => !n.hand && Math.abs(n.at - Number(f.split(' ')[1])) < 2).map((n) => n.m)}`));
    expect(found).toEqual([]);
  });
  it('a round asks every model, and rows of several', () => {
    const s = { models: GALANT, dress: 'rich' as const, context: true, quarter: 0.5 };
    expect(new Set(galantRound(s, 'both', true, seeded(1), 11).map((q) => q.models[0])).size).toBe(11);
    for (const q of galantRound({ ...s, row: true }, 'both', true, seeded(2))) { expect(q.models).toHaveLength(3); expect(new Set(q.models).size).toBe(3); expect(q.spans.map((x) => x.id)).toEqual(q.models); }
  });
});
