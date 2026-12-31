import { describe, expect, it } from 'vitest';
import type { Key } from './keys';
import { LEADS } from './leadin';
import { MODELS, keyFor, modelQuestion, modelRound, overBass, withLead, type ModelQuestion } from './models';

const KEYS = Array.from({ length: 24 }, (_, i): Key => ({ pc: i % 12, minor: i > 11 }));
const at = (q: ModelQuestion, t: number) => (['bass', 'tenor', 'alto', 'top'] as const)
  .map((r) => q.lines.find((n) => n.role === r && n.start <= t && n.start + n.dur > t)?.midi).filter((m) => m !== undefined);
/** every lead-in that may come before a model */
const all = MODELS.flatMap((m) => {
  const fit = LEADS.filter((x) => !x.like.includes(m));
  return fit.flatMap((x, i) => KEYS.filter((k) => keyFor(m, k).minor === k.minor).map((key) => {
    const rolls = [0.5, (i + 0.5) / fit.length];
    return { m, x, key, q: withLead(m, key, () => rolls.shift()!) };
  }));
});

describe('chords before a model', () => {
  it('lead into it without parallels, crossing or notes out of range', () => {
    for (const { m, x, q } of all) {
      const name = `${m} after ${x.chords.map((y) => y.bass + 1).join(' ')}`;
      expect(q.lead, name).toBe(x.chords.length);
      for (let t = 0; t <= q.lead!; t++) {
        const v = at(q, t);
        expect([...v].sort((a, b) => a - b), name).toEqual(v);
        expect(v[0], name).toBeGreaterThanOrEqual(36);
        expect(v.at(-1), name).toBeLessThanOrEqual(84);
        if (!t) continue;
        const p = at(q, t - 1);
        for (let a = 0; a < v.length; a++) for (let b = a + 1; b < v.length; b++) if (v[a] !== p[a] && v[b] !== p[b]) {
          const now = (v[b] - v[a]) % 12;
          if (now === 0 || now === 7) expect((p[b] - p[a]) % 12, `${name}, chord ${t + 1}`).not.toBe(now);
        }
        // upper voices go in steps and small leaps
        for (let a = 1; a < v.length; a++) expect(Math.abs(v[a] - p[a]), `${name}, chord ${t + 1}`).toBeLessThanOrEqual(7);
      }
    }
  });
  it('end on the dominant with its leading note, and the model stays the same', () => {
    for (const { m, key, q } of all) {
      const tonic = key.pc, before = at(q, q.lead! - 1).map((n) => (n - tonic + 24) % 12), plain = modelQuestion(m, key);
      expect(before).toContain(11);
      expect(q.bass).toEqual(plain.bass);
      expect(at(q, q.lead!)).toEqual(at(plain, 0));
      const end = (y: ModelQuestion) => Math.max(...y.lines.map((n) => n.start + n.dur));
      expect(end(q)).toBe(end(plain) + q.lead!);
      expect(overBass(q, 1).map((n) => n.midi).sort()).toEqual(overBass(plain, 1).map((n) => n.midi).sort());
    }
  });
  it('are sometimes missing, and only come when asked for', () => {
    const s = { models: [...MODELS], bass: false, tempo: 'fast' as const };
    const leads = Array.from({ length: 30 }, () => modelRound({ ...s, lead: true }, 'both', true)).flat().map((q) => q.lead ?? 0);
    expect(new Set(leads)).toEqual(new Set([0, 2, 3, 4, 5]));
    expect(modelRound(s, 'both', true).every((q) => !q.lead)).toBe(true);
  });
});
