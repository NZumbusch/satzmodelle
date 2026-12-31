import { describe, expect, it } from 'vitest';
import type { Key } from './keys';
import { hiddenModel, partOf } from './hidden';
import { MODELS, mayBeChromatic } from './models';

const KEYS = Array.from({ length: 24 }, (_, i): Key => ({ pc: i % 12, minor: i > 11 }));

describe('a model hidden in a passage', () => {
  it('is there once for every model and key, after other chords, and is not the same each time', () => {
    for (const [m, chromatic] of MODELS.flatMap((m) => (mayBeChromatic(m) ? [[m, false], [m, true]] as const : [[m, false]] as const))) {
      const starts = new Set<number>(), lengths = new Set<number>(), firsts = new Set<number>();
      for (const key of [...KEYS, ...KEYS.slice(6, 18)]) {
        const q = hiddenModel(m, key, Math.random, chromatic)!;
        expect(q, `${m} ${key.pc} ${key.minor}`).not.toBeNull();
        const p = q.phrase!, part = partOf(p, q), first = p.harmonies[part.from];
        expect(q.key).toEqual({ pc: p.key.pc, minor: m === 'lament' || key.minor });
        if (key.pc === (key.minor ? 9 : 0)) expect(q.key.pc).toBe(key.pc);
        // only this sequence, never at the very beginning
        expect(p.parts.filter((x) => x.id === part.id).length).toBe(1);
        expect(q.lead).toBe(first.at);
        expect(q.lead).toBeGreaterThan(0);
        expect(q.lines).not.toBe(p.plain);
        expect(part.to - part.from).toBeGreaterThan(3);
        starts.add(q.bass[0]);
        lengths.add(part.to - part.from);
        firsts.add(first.voices[2].m - first.voices[0].m);
      }
      // always the whole octave
      if (m !== 'octaveDown') expect(lengths.size, m).toBeGreaterThan(1);
      expect(firsts.size, m).toBeGreaterThan(2);
      // some are prepared on one step only
      if (!['parallelSus', 'fifths2', 'parallel', 'octaveUp', 'octaveDown', 'lament', 'carousel', 'fifthsUp'].includes(m)) expect(starts.size, m).toBeGreaterThan(1);
    }
  }, 90_000);
  it('has the bass that names it', () => {
    for (let i = 0; i < 20; i++) {
      const down = hiddenModel('fauxbourdon', KEYS[i])!, monte = hiddenModel('monte', KEYS[i % 12])!;
      down.bass.slice(1).forEach((d, k) => expect((down.bass[k] - Math.floor(d) + 7) % 7).toBe(1));
      expect(monte.bass.some((d) => d % 1 !== 0) || monte.bass.includes(3) || monte.bass.includes(7)).toBe(true);
    }
  });
});
