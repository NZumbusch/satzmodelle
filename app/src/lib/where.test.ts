import { describe, expect, it } from 'vitest';
import { craft, DEFAULT_PHRASES, NEIGHBOURS, goalId, makePhrase, phraseRound, relatedKey } from './phrases';
import { LOWERED, RAISED, degreeName } from './degrees';
import { SEQUENCES } from './sequences';
import { alsoRight, bassDegree, readingOf, stops, targetOf, untilStop, whereRound } from './where';

const all = { ...DEFAULT_PHRASES, form: 'both' as const, models: [...SEQUENCES], decoration: 'both' as const };
// keys and stops do not depend on which version of the figures is taken
craft.versions = 1;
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
  it('holds the full chord also where an upper voice has not begun yet', () => {
    const q = whereRound(all, 'both')[0], last = q.phrase.harmonies[q.stop];
    for (const role of ['top', 'alto']) {
      const end = untilStop(q.phrase.lines.filter((n) => n.role !== role || n.start > last.at), q).filter((n) => n.start === last.at);
      expect(end.map((n) => n.midi).sort()).toEqual(last.voices.map((p) => p.m).sort());
    }
  });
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
    const often = { major: { 4: 34, 1: 24, 5: 22, 3: 10, 2: 10 }, minor: { 2: 33, 4: 30, 5: 19, 3: 12, 6: 6 } };
    for (const mode of ['major', 'minor'] as const) {
      const round = phraseRound({ ...all, form: 'solo' }, mode, Math.random, 300), to = round.map((p) => targetOf(p.key, p.end));
      for (const [step, share] of Object.entries(often[mode])) expect(Math.abs((to.filter((x) => x === Number(step)).length / round.length) * 100 - share), `${mode} ${step}`).toBeLessThan(12);
    }
  }, 30000);
  it('accepts the key whose dominant has just sounded as a second reading', () => {
    // G major: G7 leads to C, which is IV in G and I in C
    const G = { l: 4, pc: 7, minor: false }, names = 'cdefgab', pcs = [0, 2, 4, 5, 7, 9, 11];
    const chord = (root: number, ...notes: string[]) => ({ root, key: G, at: 0, dur: 1, voices: notes.map((n) => ({ l: names.indexOf(n[0]), m: 48 + pcs[names.indexOf(n[0])] + (n[1] === '#' ? 1 : 0) })) });
    const p = (...harmonies: object[]) => ({ form: 'solo', key: G, harmonies }) as unknown as Parameters<typeof alsoRight>[0];
    const tonic = chord(3, 'c', 'g', 'e');
    const c = alsoRight(p(chord(0, 'g', 'b', 'f'), tonic), 1)!;
    expect(c).toMatchObject({ degree: 1, away: true, target: 3, key: { pc: 0, minor: false } });
    expect(alsoRight(p(chord(0, 'g', 'b', 'f'), chord(3, 'e', 'g', 'c')), 1)?.degree).toBe(3);
    expect(alsoRight(p(chord(0, 'g', 'b', 'd'), tonic), 1)).toBeUndefined();
    expect(alsoRight(p(chord(1, 'a', 'c#', 'e'), chord(4, 'd', 'f#', 'a')), 1)).toMatchObject({ degree: 1, target: 4 });
    expect(alsoRight(p(chord(1, 'a', 'c#', 'g'), chord(4, 'd', 'f#', 'c')), 1)).toBeUndefined();
    const q = { ...p(), phrase: p(), stop: 1, degree: 4, away: false, key: G, target: 0, also: c };
    expect([readingOf(q, 0).degree, readingOf(q, 3).degree, readingOf(q, 4).degree, readingOf(q, null).degree]).toEqual([4, 1, 4, 4]);
  });
  it('a second reading is always another key, and most questions have only one', () => {
    let two = 0;
    const round = Array.from({ length: 80 }, () => whereRound(all, 'both')).flat();
    for (const q of round) if (q.also) {
      two++;
      expect(q.also.target).not.toBe(q.target);
      expect(q.phrase.form).toBe('solo');
      expect(NEIGHBOURS[q.phrase.key.minor ? 'minor' : 'major'].flat()).toContain(q.also.target);
    }
    expect(two).toBeGreaterThan(3);
    expect(two).toBeLessThan(round.length / 3);
  }, 20000);
  it('can stop on notes outside the key; on an applied dominant both keys are right', () => {
    const pcOf = (key: { pc: number; minor: boolean }, d: number) => (key.pc + (key.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11])[(d % 10) - 1] + (d > LOWERED ? 11 : d > RAISED ? 1 : 0)) % 12;
    const seen = new Set<string>();
    let outside = 0, both = 0;
    const round = Array.from({ length: 40 }, () => whereRound({ ...all, foreign: true }, 'both')).flat();
    for (const q of round) {
      const h = q.phrase.harmonies[q.stop], bass = h.voices[0].m % 12;
      for (const x of [q, ...(q.also ? [q.also] : [])]) expect(pcOf(x.key, x.degree)).toBe(bass);
      if (q.degree > 7 && !(q.key.minor && q.degree === 17)) { outside++; seen.add(degreeName(q.degree)); }
      if (h.dominant && ![4, 6].includes(h.root) && q.also) { both++; expect([5, 7, 2, 4, 17]).toContain(q.also.degree); expect(q.also.target).not.toBe(q.target); }
    }
    expect(outside / round.length).toBeGreaterThan(0.05);
    expect(outside / round.length).toBeLessThan(0.5);
    expect(both).toBeGreaterThan(10);
    expect(seen).toContain('♯4');
  }, 20000);
  it('a tutti never leaves its key', () => {
    for (let i = 0; i < 100; i++) expect(stops(makePhrase(all, 'tutti', i % 2 === 0)!).every((x) => !x.away)).toBe(true);
  });
});
