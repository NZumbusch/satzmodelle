import { describe, expect, it } from 'vitest';
import { DEFAULT_DEGREES, bassDegrees, check, chordOn, degreePc, emptyAnswer, example, makeRound, nextDegree, pivots, progression, targetKey, targets, triad, type DegreeSettings } from './degrees';
import type { Key } from './keys';

/** repeatable random numbers */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const C: Key = { pc: 0, minor: false }, a: Key = { pc: 9, minor: true };
const set = (s: Partial<DegreeSettings>): DegreeSettings => ({ ...DEFAULT_DEGREES, ...s });
const pcs = (chord: number[]) => [...new Set(chord.map((m) => m % 12))].sort((x, y) => x - y);
const sorted = (l: number[]) => [...l].sort((x, y) => x - y);
const KEYS = Array.from({ length: 24 }, (_, i): Key => ({ pc: i % 12, minor: i > 11 }));

describe('degrees and chords', () => {
  it('uses the harmonic minor scale; III stays natural', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => degreePc(a, d))).toEqual([9, 11, 0, 2, 4, 5, 8]);
    expect(triad(a, 5)).toEqual([4, 8, 11]); // e gis h
    expect(triad(a, 3)).toEqual([0, 4, 7]); // c e g
    expect(triad(C, 7)).toEqual([11, 2, 5]);
  });
  it('names the new key of a modulation', () => {
    expect(targets(C).map((d) => targetKey(C, d))).toEqual([{ pc: 2, minor: true }, { pc: 4, minor: true }, { pc: 5, minor: false }, { pc: 7, minor: false }, { pc: 9, minor: true }]);
    expect(targets(a).map((d) => targetKey(a, d))).toEqual([{ pc: 0, minor: false }, { pc: 2, minor: true }, { pc: 4, minor: true }, { pc: 5, minor: false }]);
  });
  it('finds a common chord for every modulation', () => {
    expect(pivots(C, targetKey(C, 5))).toEqual([[6, 2], [1, 4], [3, 6]]);
    for (const k of KEYS) for (const d of targets(k)) {
      const list = pivots(k, targetKey(k, d));
      expect(list.length).toBeGreaterThan(0);
      for (const [h, n] of list) expect(sorted(triad(k, h))).toEqual(sorted(triad(targetKey(k, d), n)));
    }
  });
  it('voices every chord completely, without a doubled leading note', () => {
    for (const k of KEYS) for (let d = 1; d <= 7; d++) for (const inv of [false, true]) {
      const c = chordOn(k, d, inv);
      expect(c.length).toBe(4);
      expect(pcs(c)).toEqual(sorted(triad(k, d)));
      expect(c[0] % 12).toBe(triad(k, d)[inv ? 1 : 0]);
      expect(c.filter((m) => m % 12 === degreePc(k, 7)).length).toBeLessThan(2);
      expect(sorted(c)).toEqual(c);
    }
  });
});

describe('a round', () => {
  it('asks every chosen degree about equally often', () => {
    const r = makeRound(set({ degrees: [1, 4, 5] }), random(1));
    expect(r.length).toBe(10);
    for (const d of [1, 4, 5]) expect(r.filter((q) => q.accepted[0][0] === d).length).toBeGreaterThanOrEqual(3);
    for (const q of r) expect(q.chords[0][0] % 12).toBe(degreePc(q.key, q.accepted[0][0]));
    expect(new Set(r.map((q) => q.key.pc)).size).toBe(1);
  });
  it('changes the key and the mode if asked to', () => {
    const r = makeRound(set({ newKey: true, mode: 'both' }), random(2));
    expect(new Set(r.map((q) => q.key.pc)).size).toBeGreaterThan(2);
    expect(new Set(r.map((q) => q.key.minor)).size).toBe(2);
  });
  it('progressions keep to the chosen degrees, never repeat a chord and end on I or V', () => {
    const r = random(3);
    for (const degrees of [[1, 4, 5], [1, 2, 4, 5, 6], [2, 3], [1, 2, 3, 4, 5, 6, 7]]) for (let i = 0; i < 200; i++) {
      const p = progression(degrees, 4, r);
      expect(p.length).toBe(4);
      p.forEach((d, k) => { expect(degrees).toContain(d); if (k) expect(d).not.toBe(p[k - 1]); });
      if (degrees.includes(1)) expect([1, 5]).toContain(p[3]);
    }
  });
  it('a progression asks for the bass, and offers every degree it can have', () => {
    expect(bassDegrees(set({ inversions: true }))).toEqual([1, 3, 4, 5, 6, 7]);
    expect(bassDegrees(set({}))).toEqual([1, 4, 5]);
    const s = set({ kind: 'progression', inversions: true }), round = makeRound(s, random(4));
    for (const q of round) for (const [d] of q.accepted) expect(bassDegrees(s)).toContain(d);
    expect(round.some((q) => q.accepted.some(([d]) => d === 7))).toBe(true);
  });
  it('leads the four voices properly: no parallels, no augmented seconds, the leading note goes up', () => {
    const mod = (n: number) => ((n % 12) + 12) % 12, faults: string[] = [];
    for (let seed = 1; seed <= 40; seed++) for (const over of [{ degrees: [1, 4, 5], length: 3 }, { degrees: [1, 2, 4, 5, 6] }, { degrees: [1, 2, 3, 4, 5, 6, 7], length: 5, inversions: true, newKey: true, modulation: true }])
      for (const q of makeRound(set({ kind: 'progression', mode: 'both', ...over }), random(seed))) q.chords.slice(1).forEach((b, i) => {
        const p = q.chords[i], k = q.newFrom !== undefined && i + 1 >= q.newFrom ? targetKey(q.key, q.target) : q.key, tell = (x: string) => faults.push(`${x}: ${p} > ${b}`);
        const from = q.chordDegrees![i].degrees.at(-1)!, to = q.chordDegrees![i + 1].degrees[0], sixth = degreePc(k, 6), seventh = degreePc(k, 7);
        for (let x = 0; x < 4; x++) {
          for (let y = x + 1; y < 4; y++) if (b[x] !== p[x] && b[y] !== p[y] && [0, 7].includes(mod(b[y] - b[x])) && mod(b[y] - b[x]) === mod(p[y] - p[x])) tell('parallels');
          if (k.minor && Math.abs(b[x] - p[x]) === 3 && [p[x], b[x]].every((m) => [sixth, seventh].includes(mod(m)))) tell('augmented second');
          if ([5, 7].includes(from) && to === 1 && mod(p[x]) === seventh && b[x] !== p[x] + 1) tell('leading note');
        }
      });
    expect(faults).toEqual([]);
  }, 20000);
  it('modulating progressions sound as the solution says', () => {
    let modulated = 0, total = 0;
    for (let seed = 1; seed <= 60; seed++) for (const length of [4, 5, 6]) for (const inversions of [false, true])
      for (const q of makeRound(set({ kind: 'progression', modulation: true, mode: 'both', newKey: true, length, inversions }), random(seed))) {
        total++;
        expect(q.chords.length).toBe(Math.max(5, length));
        expect(q.accepted.length).toBe(q.chords.length);
        if (q.target) modulated++;
        q.chords.forEach((c, i) => {
          expect(c.length).toBe(4);
          const inNew = q.newFrom !== undefined && i >= q.newFrom;
          const k = inNew ? targetKey(q.key, q.target) : q.key;
          const chord = q.chordDegrees![i];
          expect(pcs(c)).toEqual(sorted(triad(k, chord.degrees[0])));
          // asked is the bass note, also in a first inversion (III of a minor key has the natural seventh)
          expect(c[0] % 12).toBe(triad(k, chord.degrees[0])[chord.sixth ? 1 : 0]);
          expect(c[0] % 12).toBe(degreePc(k, q.accepted[i][0]));
          if (i) expect(pcs(c)).not.toEqual(pcs(q.chords[i - 1]));
        });
      }
    expect(modulated).toBe(total / 2);
  });
});

describe('answers', () => {
  it('accepts both degrees of the common chord and wants the modulation', () => {
    const q = makeRound(set({ kind: 'progression', modulation: true }), random(5)).find((x) => x.accepted.some((y) => y.length > 1))!;
    const i = q.accepted.findIndex((x) => x.length > 1);
    for (const d of q.accepted[i]) {
      const degrees = q.accepted.map((x) => x[0]);
      degrees[i] = d;
      expect(check(q, { degrees, target: q.target }, true).all).toBe(true);
      expect(check(q, { degrees, target: 0 }, true).all).toBe(false);
    }
    expect(check(q, emptyAnswer(q), true).all).toBe(false);
  });
  it('plays an example near the question', () => {
    const q = makeRound(set({}), random(6))[0];
    expect(example(q, q.accepted[0][0])).toEqual(q.chords[0]);
  });
  it('suggests the next degree', () => {
    expect(nextDegree([1, 4, 5])).toBe(6);
    expect(nextDegree([1, 2, 3, 4, 5, 6, 7])).toBeUndefined();
  });
});
