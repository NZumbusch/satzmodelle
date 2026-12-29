import { describe, expect, it } from 'vitest';
import { DEFAULT_MIX, arrange } from './mix';
import { DEFAULT_PHRASES, makePhrase, type Phrase } from './phrases';
import { SEQUENCES, mod, pitch } from './sequences';

const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const make = (n: number, four: boolean, decoration: 'none' | 'both' = 'none') => Array.from({ length: n }, (_, i) => makePhrase({ ...DEFAULT_PHRASES, models: [...SEQUENCES], decoration, four, whole: i % 4 === 0 }, i % 2 ? 'solo' : 'tutti', i % 4 < 2, seeded(i))).filter((p): p is Phrase => !!p);
const fifth = (a: number, b: number) => [0, 7].includes(mod(b - a, 12)) ? mod(b - a, 12) : -1;

describe('viola', () => {
  it('stays silent where violas play the bass or only the continuo accompanies', () => {
    for (const [i, p] of make(60, true, 'both').entries()) {
      const l = arrange(p, { ...DEFAULT_MIX, continuo: 'mixed' }, 'both', true, seeded(i)), solo = l.some((n) => n.role === 'top' && n.player === 'bassoon');
      for (const n of l) if (n.role === 'tenor' && (n.by === 'viola' || solo)) expect(n.level).toBeLessThan(0.01);
      if (p.form === 'tutti') expect(l.some((n) => n.role === 'tenor' && n.level! > 0.1)).toBe(true);
    }
  });
  const all = make(300, true);
  it('is there on demand only, between the bass and the top, in its range', () => {
    expect(make(20, false).every((p) => p.harmonies.every((h) => h.viola === undefined) && p.lines.every((n) => n.role !== 'tenor'))).toBe(true);
    let rests = 0, sum = 0;
    for (const p of all) for (const h of p.harmonies) {
      sum++;
      if (!h.viola) { rests++; continue; }
      expect(h.viola.m).toBeGreaterThanOrEqual(Math.max(48, h.voices[0].m));
      expect(h.viola.m).toBeLessThan(h.voices[2].m);
    }
    expect(rests / sum).toBeLessThan(0.03);
  });
  it('keeps the rules: hardly any parallel fifths and octaves, no doubled leading note', () => {
    let bad = 0, steps = 0, cross = 0;
    for (const p of all) p.harmonies.forEach((h, i) => {
      const lead = mod(h.key.pc + 11, 12), v = h.viola;
      if (!v) return;
      if (v.m > h.voices[1].m) cross++;
      if (mod(v.m, 12) === lead) expect(h.voices.some((x) => mod(x.m, 12) === lead)).toBe(false);
      const b = p.harmonies[i - 1];
      if (!b?.viola || b.viola.m === v.m) return;
      steps++;
      if (h.voices.some((x, j) => x.m !== b.voices[j].m && fifth(b.viola!.m, b.voices[j].m) >= 0 && fifth(b.viola!.m, b.voices[j].m) === fifth(v.m, x.m))) bad++;
    });
    expect(bad / steps).toBeLessThan(0.01);
  });
  it('prepares the seventh of a dominant and leads it down', () => {
    let held = 0, leaps = [0, 0];
    for (const p of all) p.harmonies.forEach((h, i) => {
      const seven = pitch(h.key, 3), b = p.harmonies[i - 1], n = p.harmonies[i + 1];
      if (h.root !== 4 || !h.dominant || !h.viola || !b?.viola || mod(h.viola.l - seven.l, 7)) return;
      held++;
      expect(h.viola.m === b.viola.m || (b.root === h.root && h.viola.l === b.viola.l - 1)).toBe(true);
      if (n?.viola) expect([0, -1]).toContain(n.viola.l - h.viola.l);
    });
    for (const [j, l] of [make(300, false), all].entries()) for (const p of l) p.harmonies.forEach((h, i) => {
      const b = p.harmonies[i - 1], seven = pitch(h.key, 3);
      if (b && h.root === 4 && h.dominant && [1, 2].some((v) => !mod(h.voices[v].l - seven.l, 7) && h.voices[v].m !== b.voices[v].m)) leaps[j]++;
    });
    expect(held).toBeGreaterThan(30);
    expect(leaps[1]).toBeLessThan(leaps[0] / 2);
  });
  it('fills the passage, also with figures', () => {
    for (const p of make(80, true, 'both')) for (const h of p.harmonies) {
      const n = p.lines.filter((x) => x.role === 'tenor' && x.start < h.at + 1e-6 && x.start + x.dur > h.at + 1e-6);
      expect(n.length).toBeLessThanOrEqual(1);
      if (n.length && h.viola && n[0].midi !== h.viola.m) expect(p.lines.filter((x) => Math.abs(x.start - h.at) < 1e-6).every((x) => (x.midi - n[0].midi) % 12 === 0)).toBe(true);
    }
  });
});
