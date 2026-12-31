import { describe, expect, it } from 'vitest';
import { FEATURES, heard, likeness } from './critic';
import { WEIGHTS } from './critic-weights';
import { COUNTED, FOLLOWS } from './figures';
import type { LineNote } from './models';

const line = (role: LineNote['role'], l: number[], dur: number): LineNote[] => l.map((x, i) => ({ role, l: x, midi: 60 + 2 * x, start: i * dur, dur }));

describe('figures', () => {
  it('fill half a bar, and follow only rhythms that exist', () => {
    for (const [name, list] of Object.entries(COUNTED)) {
      const rhythms = list.map((x) => x.split('|')[1].split(' ')[0].replace(/[a-wyzA-Z+-]/g, 't'));
      for (const x of list) for (const shape of x.split('|')[1].split(' ')) {
        let size = 1, sum = 0;
        for (const c of shape) if (c >= '1' && c <= '9') size = Number(c); else if (c === '/') size = 0.5; else if (c !== '*') sum += size;
        expect(sum, shape).toBe(shape[0] === '*' ? 12 : 8);
      }
      for (const [from, to] of Object.entries(FOLLOWS[name as keyof typeof FOLLOWS])) for (const x of [from, ...to.split(' ').filter((_, i) => i % 2 === 0)]) expect(rhythms).toContain(x);
    }
  });
});

describe('critic', () => {
  const bass = line('bass', Array.from({ length: 16 }, (_, i) => i % 5), 0.5);
  const lively = [...line('top', Array.from({ length: 48 }, (_, i) => 10 + [0, 1, 2, 3, 5, 3, 1, 4, 2][i % 9]), 8 / 48), ...bass], dull = [...line('top', Array(32).fill(10), 0.25), ...bass];
  it('hears repeated notes, steps and range', () => {
    const x = heard(dull, 0, 8)!, y = heard(lively, 0, 8)!, of = (v: number[], name: (typeof FEATURES)[number]) => v[FEATURES.indexOf(name)];
    expect(x.length).toBe(FEATURES.length);
    expect(of(x, 'repeats')).toBe(1);
    expect(of(x, 'range')).toBe(0);
    expect(of(y, 'range')).toBe(5);
    expect(heard([], 0, 8)).toBeNull();
    for (const w of Object.values(WEIGHTS)) for (const k of ['mean', 'sd', 'line', 'square'] as const) expect(w[k].length).toBe(FEATURES.length);
  });
  it('likes a moving line better than one note', () => {
    for (const form of ['tutti', 'solo'] as const) expect(likeness(lively, form, false)).toBeGreaterThan(likeness(dull, form, false));
  });
});
