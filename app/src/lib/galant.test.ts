import { describe, expect, it } from 'vitest';
import { faults, linesOf } from './classic';
import { GALANT, SPECIAL, galantQuestion, galantRound, onlyMajor, type GalantId } from './galant';
import { mod } from './sequences';

const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

describe('models of the classical style', () => {
  const all = ([...GALANT, ...SPECIAL] as GalantId[]).flatMap((m) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((i) => (['4/4', '3/4', '6/8'] as const).map((metre) => ({ m, metre, q: galantQuestion([m], { pc: (i * 5) % 12, minor: !onlyMajor(m) && i % 3 === 0 }, { dress: i % 2 ? 'rich' : 'simple', context: i > 1 }, seeded(i * 7 + m.length), metre) }))));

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
  it('a special chord sounds with all its notes, none raised twice at a time, and the augmented sixth opens to the octave', () => {
    const list = galantRound({ models: [...SPECIAL], dress: 'rich', context: true, quarter: 0.5 }, 'both', true, seeded(3), 400);
    expect(list.some((q) => q.key.minor && q.models[0] === 'neapolitan')).toBe(true);
    const size = { neapolitan: 3, italian: 3, german: 4, french: 4, diminished: 4, applied: 4, minorfour: 3 } as Record<string, number>;
    for (const q of list) for (const p of [q.piece, q.plain]) {
      const i = q.spans[0].from + 1, from = p.starts[i], to = p.starts[i + 1], s = q.stages[i], now = p.notes.filter((n) => n.at >= from - 1e-6 && n.at < to - 1e-6);
      for (const t of s.tones) expect(now.some((n) => mod(n.m, 12) === t.pc), `${q.models} ${q.metre}`).toBe(true);
      if (size[q.models[0]]) expect(s.tones).toHaveLength(size[q.models[0]]);
      if (['italian', 'german', 'french', 'augmented'].includes(q.models[0])) {
        const home = mod(q.key.pc, 12), next = q.stages[i + 1];
        expect(mod(s.bass.m - home, 12)).toBe(8);
        expect(mod(next.bass.m - home, 12)).toBe(7);
        expect(s.bass.m - next.bass.m).toBe(1);
        expect(s.tones.some((t) => mod(t.pc - home, 12) === 6)).toBe(true);
      }
      if (p === q.plain) for (const pc of s.lone ?? []) expect(now.filter((n) => mod(n.m, 12) === pc).length).toBe(1);
    }
  });
  it('the left hand sometimes has the melody, and starts it on the bass', () => {
    const list = galantRound({ models: GALANT, dress: 'rich', context: true, row: true, quarter: 0.5 }, 'both', true, seeded(9), 60), led = list.filter((q) => q.piece.notes.some((n) => n.lead));
    expect(led.length).toBeGreaterThan(10);
    expect(led.length).toBeLessThan(55);
    for (const q of led) for (const s of q.stages.keys()) { const at = q.piece.starts[s], lead = q.piece.notes.find((n) => n.lead && n.at === at); if (lead) expect(lead.m).toBe(q.stages[s].bass.m); }
  });
  it('the melody is shaped and stays in front of the bass, the bass in front of the rest', () => {
    const level = (q: { lines: { role: string; level?: number }[] }, role: string) => { const l = q.lines.filter((n) => n.role === role).map((n) => n.level!); return { mean: l.reduce((a, b) => a + b, 0) / l.length, least: Math.min(...l), most: Math.max(...l) }; };
    for (const q of galantRound({ models: GALANT, dress: 'rich', context: true, quarter: 0.5 }, 'both', true, seeded(6), 60)) {
      const top = level(q, 'top'), bass = level(q, 'bass');
      expect(top.mean).toBeGreaterThan(bass.mean + 0.08);
      expect(bass.least).toBeGreaterThan(0.5);
      expect(top.most - top.least).toBeGreaterThan(0.15);
      expect(top.most).toBeLessThan(1.5);
    }
  });
  it('there are triplets, and never notes between them in the other hand', () => {
    const list = galantRound({ models: GALANT, dress: 'rich', context: true, row: true, quarter: 0.5 }, 'both', true, seeded(4), 200), found = new Set<string>();
    for (const q of list) {
      const beats = [new Map<number, Set<number>>(), new Map<number, Set<number>>()];
      for (const n of q.piece.notes) { const t = Math.round(n.at * 12), b = Math.floor(t / 12); beats[n.hand].set(b, (beats[n.hand].get(b) ?? new Set()).add(t % 12)); }
      for (const h of [0, 1]) for (const [b, on] of beats[h]) if ([...on].some((x) => x % 3)) {
        found.add(q.metre + h);
        expect([...(beats[1 - h].get(b) ?? [])].filter((x) => x && !on.has(x)), `${q.models} ${q.metre} ${b}`).toEqual([]);
      }
    }
    expect([...found].sort()).toEqual(['3/4' + 0, '3/4' + 1, '4/4' + 0, '4/4' + 1]);
  });
  it('a round asks every model, and rows of several', () => {
    const s = { models: GALANT, dress: 'rich' as const, context: true, quarter: 0.5 };
    expect(new Set(galantRound(s, 'both', true, seeded(1), 11).map((q) => q.models[0])).size).toBe(11);
    for (const q of galantRound({ ...s, row: true }, 'both', true, seeded(2))) { expect(q.models).toHaveLength(3); expect(new Set(q.models).size).toBe(3); expect(q.spans.map((x) => x.id)).toEqual(q.models); }
  });
});
