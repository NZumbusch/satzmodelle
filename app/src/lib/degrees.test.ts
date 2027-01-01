import { describe, expect, it } from 'vitest';
import { changesOf, partsOf, type Answer, earliest, goalOf, lastChord, measured, DEFAULT_DEGREES, bassDegrees, LOWERED, RAISED, check, chordOn, degreeName, degreePc, emptyAnswer, example, makeRound, nextDegree, noteDegree, pivots, progression, solution, targetKey, targets, triad, type DegreeSettings, type Question } from './degrees';
import type { Key } from './keys';
import { relatedKey } from './phrases';
import { setupFor, type HearingSetup } from './levels';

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
  const levels: Partial<DegreeSettings>[] = [{ degrees: [1, 4, 5], length: 3 }, { degrees: [1, 2, 4, 5, 6] }, { degrees: [1, 2, 3, 4, 5, 6, 7], length: 5, inversions: true, newKey: true, modulation: true },
    { degrees: [1, 2, 3, 4, 5, 6, 7], length: 6, inversions: true, newKey: true, modulation: true, sevenths: true, decoration: 'both' }];
  const rounds = (seeds: number) => [...levels, ...levels.map((x) => ({ ...x, leaps: true }))].flatMap((over) => Array.from({ length: seeds }, (_, i) => makeRound(set({ kind: 'progression', mode: 'both', ...over }), random(i + 1))).flat());
  const mod = (n: number) => ((n % 12) + 12) % 12;
  it('the voices keep the rules: no parallels, no augmented seconds, the leading note does not leap away', () => {
    const faults: string[] = [];
    for (const q of rounds(40)) q.phrase!.harmonies.slice(1).forEach((h, i) => {
      const before = q.phrase!.harmonies[i], b = [...h.voices, h.viola].map((x) => x?.m), p = [...before.voices, before.viola].map((x) => x?.m), tell = (x: string) => faults.push(`${x}: ${p} > ${b}`);
      const sixth = degreePc(h.key, 6), seventh = degreePc(h.key, 7);
      b.forEach((m, x) => {
        const from = p[x];
        if (m === undefined || from === undefined) return;
        for (let y = x + 1; y < 4; y++) if (b[y] !== undefined && p[y] !== undefined && m !== from && b[y] !== p[y] && [0, 7].includes(mod(Math.abs(b[y]! - m))) && mod(Math.abs(b[y]! - m)) === mod(Math.abs(p[y]! - from))) tell('parallels');
        if (h.key.minor && Math.abs(m - from) === 3 && [m, from].every((n) => [sixth, seventh].includes(mod(n)))) tell('augmented second');
        if (before.key === h.key && [4, 6].includes(before.root) && h.root === 0 && mod(from) === seventh && m !== from + 1 && (x === 0 || x === 2)) tell('leading note');
      });
    });
    expect(faults).toEqual([]);
  }, 30000);
  it('progressions sound as the solution says, and the bass is asked', () => {
    const forms = new Set<string>();
    let modulated = 0, asked = 0, four = 0, all = 0;
    for (const q of rounds(30)) {
      const chords = q.chordDegrees!;
      expect(q.chords.length).toBe(chords.length);
      expect(q.accepted.length).toBe(chords.length);
      if (q.newFrom !== undefined) modulated++;
      if (q.phrase!.lines !== q.phrase!.plain) asked++;
      q.chords.forEach((c, i) => {
        const x = chords[i], k = x.applied ? targetKey(q.key, chords[i + 1].degrees[0]) : x.borrowed ? { ...q.key, minor: true } : q.newFrom !== undefined && i >= q.newFrom ? targetKey(q.key, q.target) : q.key, own = triad(k, x.degrees[0]);
        const seventh = degreePc(k, ((x.degrees[0] + 5) % 7) + 1), may = ['root', 'sixth'].includes(x.shape) ? own : [...own, seventh];
        forms.add(x.shape);
        all++;
        if (c.length === 4) four++;
        for (const m of c) expect(may).toContain(m % 12);
        // the third is always there
        expect(c.some((m) => m % 12 === own[1])).toBe(true);
        if (q.accepted[i][0] < 8 && !x.applied && !(k.minor && q.accepted[i][0] === 7)) expect(c[0] % 12).toBe(degreePc(k, q.accepted[i][0]));
      });
      const end = q.phrase!.harmonies.at(-1)!;
      expect(chords.at(-1)!.shape).toBe('root');
      if (q.phrase!.lines !== q.phrase!.plain) expect(end.at % (2 * q.phrase!.long)).toBe(0);
    }
    expect([...forms].sort()).toEqual(['root', 'second', 'seventh', 'sixfive', 'sixth']);
    expect(modulated).toBe(600);
    expect(asked).toBe(600);
    expect(four / all).toBeGreaterThan(0.9);
  }, 30000);
  it('with leaps the bass changes its register and has notes outside the key, asked with their accidentals', () => {
    const names = { major: new Map<string, number>(), minor: new Map<string, number>() };
    const share = (leaps: boolean) => {
      let far = 0, n = 0;
      for (const over of levels) for (let seed = 1; seed <= 25; seed++) for (const q of makeRound(set({ kind: 'progression', mode: 'both', ...over, leaps }), random(seed))) {
        const bass = q.phrase!.harmonies.map((h) => h.voices[0].m);
        q.chords.forEach((c, i) => {
          expect(c[0]).toBe(bass[i]);
          if (i) { n++; if (Math.abs(bass[i] - bass[i - 1]) >= 7) far++; expect(Math.abs(bass[i] - bass[i - 1])).toBeLessThanOrEqual(12); }
          const [d] = q.accepted[i];
          if (!leaps) return expect(d).toBeLessThan(8);
          const k = q.newFrom !== undefined && i >= q.newFrom ? targetKey(q.key, q.target) : q.key, step = d % 10, natural = degreePc(k, step) - (k.minor && step === 7 ? 1 : 0);
          expect(mod(bass[i] - natural)).toBe(d > LOWERED ? 11 : d > RAISED ? 1 : 0);
          names[k.minor ? 'minor' : 'major'].set(degreeName(d), 1);
          // an applied dominant leads to its chord
          if (q.chordDegrees![i].applied) expect(mod(bass[i + 1] - bass[i])).toBe(q.chordDegrees![i].shape === 'root' ? 5 : 1);
          if (q.chordDegrees![i].applied && q.chordDegrees![i].shape !== 'root') expect(bass[i + 1]).toBe(bass[i] + 1);
        });
      }
      return far / n;
    };
    const few = share(false);
    expect(share(true)).toBeGreaterThan(few + 0.15);
    // ♯2, the leading note to III, comes about once in 600 modulations
    expect([...names.major.keys()].filter((x) => x !== '♯2').sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '♭6', '♯1', '♯4', '♯5']);
    expect([...names.minor.keys()].sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '♯3', '♯4', '♯7']);
  }, 30000);
  it('any choice of degrees gives a round', () => {
    for (let a = 1; a <= 7; a++) for (let b = a + 1; b <= 7; b++) for (const mode of ['major', 'minor'] as const) for (const over of levels.slice(1))
      expect(makeRound(set({ kind: 'progression', ...over, mode, degrees: [a, b] }), random(a * b), 4).length).toBe(4);
  }, 30000);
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
  const hard = set({ kind: 'progression', degrees: [1, 2, 3, 4, 5, 6, 7], length: 5, inversions: true, sevenths: true, modulation: true, leaps: true });
  it('a close on V after its own dominant also counts as a modulation', () => {
    const all = Array.from({ length: 40 }, (_, i) => makeRound(hard, random(i))).flat(), both = all.filter((q) => q.also);
    expect(both.length).toBeGreaterThan(5);
    for (const q of both) {
      expect(q.target).toBe(0);
      for (const x of [q.accepted, q.also!.accepted]) expect(check(q, { degrees: x.map((y) => y[0]), target: x === q.accepted ? 0 : 5 }, true).all).toBe(true);
      // the numbers have to fit the key that was named
      expect(check(q, { degrees: q.also!.accepted.map((y) => y[0]), target: 0 }, true).all).toBe(false);
      expect(q.also!.accepted.at(-1)).toEqual([1]);
      expect(measured(q, { degrees: [], target: 5 }).accepted).toBe(q.also!.accepted);
    }
    const inMinor = Array.from({ length: 20 }, (_, i) => makeRound({ ...hard, mode: 'minor' }, random(i))).flat();
    expect(inMinor.some((q) => q.also)).toBe(false);
  }, 30000);
  it('♯7 is the leading note in major too, but not the lowered 7 in minor', () => {
    const q = makeRound({ ...hard, modulation: false }, random(1))[0], degrees = q.accepted.map((x) => x[0]), accepted = [[7], ...q.accepted.slice(1)];
    degrees[0] = RAISED + 7;
    expect(check({ ...q, key: { ...q.key, minor: false }, accepted }, { degrees, target: null }, false).all).toBe(true);
    expect(check({ ...q, key: { ...q.key, minor: true }, accepted }, { degrees, target: null }, false).all).toBe(false);
  });
  it('asks only for the goal: every one ends with a cadence, and the last chord tells it', () => {
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      const s = setupFor('goal', level, { degrees: DEFAULT_DEGREES } as HearingSetup).degrees;
      const all = Array.from({ length: 30 }, (_, i) => makeRound(s, random(i))).flat();
      expect(all.filter((q) => q.target).length).toBe(240);
      for (const q of all) {
        const p = q.phrase!, step = goalOf(q), end = step ? targetKey(q.key, q.target) : q.key, last = lastChord(p);
        expect([p.end.pc, p.end.minor]).toEqual([end.pc, end.minor]);
        expect(p.harmonies.at(-1)!.voices[0].m % 12).toBe(end.pc);
        const want: Record<string, string> = q.key.minor ? { 0: 'home', 2: 'seven', 3: 'one', 4: 'seven', 5: 'one' } : { 0: 'home', 1: 'neither', 2: 'seven', 3: 'one', 4: 'seven', 5: 'one' };
        expect(last).toEqual({ old: want[step], minor: end.minor });
      }
    }
  }, 60000);
  it('plays an example near the question', () => {
    const q = makeRound(set({}), random(6))[0];
    expect(example(q, q.accepted[0][0])).toEqual(q.chords[0]);
  });
  it('suggests the next degree', () => {
    expect(nextDegree([1, 4, 5])).toBe(6);
    expect(nextDegree([1, 2, 3, 4, 5, 6, 7])).toBeUndefined();
  });
});

describe('where the new key begins', () => {
  const set = { ...DEFAULT_DEGREES, kind: 'progression' as const, degrees: [1, 2, 3, 4, 5, 6, 7], length: 6, modulation: true };
  let x = 5;
  const random = () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const all = Array.from({ length: 6 }, () => makeRound(set, random)).flat().filter((q) => q.newFrom !== undefined);

  it('accepts the common chord on either line, with the number of that line', () => {
    expect(all.length).toBeGreaterThan(20);
    for (const q of all) {
      const at = q.newFrom!, old = q.accepted.map((d) => d[0]), both = old.map((d, i) => (i === at - 1 ? q.accepted[i].at(-1)! : d));
      expect(check(q, { degrees: old, target: q.target, from: at }, true).all).toBe(true);
      expect(check(q, { degrees: both, target: q.target, from: at - 1 }, true).all).toBe(true);
      if (old[at - 1] !== both[at - 1]) expect(check(q, { degrees: old, target: q.target, from: at - 1 }, true).degrees[at - 1]).toBe(false);
      expect(check(q, { degrees: old, target: q.target, from: at + 1 }, true)).toMatchObject({ place: false, target: true, all: false });
    }
  });

  it('accepts an earlier beginning only where every chord belongs to the new key', () => {
    let early = 0;
    for (const q of all) {
      const first = earliest(q), to = relatedKey(q.phrase!.key, q.target - 1);
      expect(first).toBeLessThan(q.newFrom!);
      const degrees = q.accepted.map((d, i) => (i >= first ? noteDegree(to, q.phrase!.harmonies[i].voices[0]) % 10 : d[0]));
      expect(check(q, { degrees, target: q.target, from: first }, true).all).toBe(true);
      if (first > 1) expect(check(q, { degrees, target: q.target, from: first - 1 }, true).place).toBe(false);
      if (first < q.newFrom! - 1) early++;
    }
    expect(early).toBeGreaterThan(0);
  });

  it('is at different places, and only where the goal is asked it closes with V–I at once', () => {
    const before = (q: Question) => q.accepted.length - q.newFrom!, times = all.map(before);
    for (const n of [2, 3, 4]) expect(times.filter((x) => x === n).length).toBeGreaterThan(all.length / 8);
    for (const length of [5, 6]) for (const q of Array.from({ length: 4 }, () => makeRound({ ...set, length, mode: 'both', leaps: true }, random)).flat()) {
      expect(q.accepted.length).toBe(length);
      expect(q.accepted.at(-1)!.some((d) => d === 1 || d === 5)).toBe(true);
      if (q.newFrom !== undefined) expect(q.newFrom).toBeGreaterThan(1);
    }
    expect(new Set(makeRound({ ...set, kind: 'goal' }, random, 30).filter((q) => q.newFrom !== undefined).map(before))).toEqual(new Set([2]));
  });

  it('shows one number per chord, counted from where the answer changes', () => {
    for (const q of all) {
      const first = earliest(q), to = relatedKey(q.phrase!.key, q.target - 1);
      for (const from of [q.newFrom!, q.newFrom! - 1, first]) {
        const s = solution(q, { degrees: q.accepted.map(() => 1), target: q.target, from }, true);
        expect(s.changes).toEqual([{ target: q.target, from }]);
        expect(check(q, { degrees: s.degrees, target: q.target, from }, true).all).toBe(true);
        // the names of the chords belong to the same key as the numbers; V and VII in minor can have the natural seventh
        s.chords!.forEach((x, i) => {
          if (x.applied) return;
          const old = triad(i >= q.newFrom! ? to : q.phrase!.key, q.chordDegrees![i].degrees[0]);
          expect(triad(i >= from ? to : q.phrase!.key, x.degrees[0]).filter((p) => old.includes(p)).length).toBeGreaterThan(to.minor && [5, 7].includes(x.degrees[0]) ? 1 : 2);
        });
      }
      expect(solution(q, { degrees: [], target: q.target, from: q.newFrom! + 1 }, true).changes[0].from).toBe(q.newFrom);
      expect(solution(q, { degrees: [], target: 0, from: null }, true).changes[0].from).toBe(q.newFrom);
    }
  });

  it('takes no new key as staying, and still reads answers from before', () => {
    const q = all[0], degrees = q.accepted.map((d) => d[0]);
    expect(check(q, { degrees, target: null, from: null }, true).target).toBe(false);
    expect(check(q, { degrees, target: q.target }, true).all).toBe(true);
  });
});

describe('three keys', () => {
  const set: DegreeSettings = { ...DEFAULT_DEGREES, kind: 'progression', degrees: [1, 2, 3, 4, 5, 6, 7], length: 8, modulation: true, mode: 'both', newKey: true, inversions: true, sevenths: true, leaps: true };
  let x = 9;
  const random = () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const all = Array.from({ length: 12 }, () => makeRound(set, random)).flat(), three = all.filter((q) => q.second);
  const right = (q: Question): Answer => ({ degrees: q.accepted.map(([d]) => d), target: q.target, from: q.newFrom, second: q.second ? { target: q.second.target, from: q.second.newFrom } : null });

  it('come in a good part of the long progressions, at different places, each with its dominant and tonic', () => {
    expect(three.length).toBeGreaterThan(all.length * 0.2);
    expect(all.filter((q) => q.newFrom === undefined).length).toBe(all.length / 2);
    expect(new Set(three.map((q) => `${q.newFrom} ${q.second!.newFrom}`)).size).toBeGreaterThan(3);
    expect(three.some((q) => q.second!.target === 1) && three.some((q) => q.second!.target > 1)).toBe(true);
    for (const q of three) {
      expect(q.accepted.length).toBe(8);
      const names = q.chordDegrees!.map((c) => c.degrees), two = q.second!.newFrom;
      expect([names[q.newFrom!], names[two]]).toEqual([[5], [5]]);
      expect(two - q.newFrom!).toBeGreaterThan(1);
      // the common chords have the same notes in both keys
      const keys = [q.phrase!.key, relatedKey(q.phrase!.key, q.target - 1), relatedKey(q.phrase!.key, q.second!.target - 1)];
      [q.newFrom! - 1, two - 1].forEach((at, i) => expect(triad(keys[i], names[at][0])).toEqual(triad(keys[i + 1], names[at].at(-1)!)));
      expect(new Set(keys.slice(0, 2).map((k) => `${k.pc}${k.minor}`)).size).toBe(2);
      expect(q.phrase!.end).toEqual(keys[2]);
    }
  });

  it('are checked one after the other', () => {
    for (const q of three) {
      const a = right(q), two = q.second!.newFrom;
      expect(check(q, a, true)).toMatchObject({ target: true, place: true, all: true });
      expect(check(q, { ...a, second: null }, true)).toMatchObject({ target: false, all: false });
      expect(check(q, { ...a, second: { target: q.second!.target, from: two + 1 } }, true)).toMatchObject({ target: true, place: false });
      // both common chords counted in the newer key
      const shown = solution(q, { ...a, from: q.newFrom! - 1, second: { target: q.second!.target, from: two - 1 } }, true);
      expect(shown.changes.map((c) => c.from)).toEqual([q.newFrom! - 1, two - 1]);
      expect(check(q, { degrees: shown.degrees, target: q.target, from: q.newFrom! - 1, second: { target: q.second!.target, from: two - 1 } }, true).all).toBe(true);
      expect(solution(q, a, true)).toMatchObject({ changes: changesOf(q), degrees: a.degrees });
      // who only heard the last key missed the one before
      expect(partsOf(q, { ...a, target: q.second!.target, from: two, second: null })[0].a.target).toBe(0);
    }
    const one = all.find((q) => q.newFrom !== undefined && !q.second)!, extra = one.target === 5 ? 4 : 5;
    expect(check(one, { ...right(one), second: { target: extra, from: 7 } }, true)).toMatchObject({ target: false, all: false });
  });
});
