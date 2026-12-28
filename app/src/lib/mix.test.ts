import { describe, expect, it } from 'vitest';
import { bassInFront, mix, type Balance } from './mix';
import { modelQuestion } from './models';

const { lines } = modelQuestion('fifths7', { pc: 0, minor: false });
const mean = (l: typeof lines, role: string) => { const x = l.filter((n) => n.role === role); return x.reduce((a, n) => a + (n.level ?? 1), 0) / x.length; };
const share = (bass: Balance, form: 'tutti' | 'solo') => { const l = mix(lines, { bass, dynamics: false }, form, [0, 4], () => 0.5); return mean(l, 'bass') / mean(l, 'top'); };

describe('mix', () => {
  it('leaves a clear and even sound alone', () => {
    expect(mix(lines, { bass: 'clear', dynamics: false }, 'tutti', [0])).toBe(lines);
  });
  it('the bass gets weaker step by step, and weaker in solos', () => {
    expect(share('recording', 'tutti')).toBeLessThan(1);
    expect(share('recording', 'solo')).toBeLessThan(share('recording', 'tutti'));
    expect(share('hard', 'tutti')).toBeLessThan(share('recording', 'tutti'));
    expect(share('hard', 'solo')).toBeLessThan(share('hard', 'tutti'));
    expect(share('hard', 'solo')).toBeGreaterThan(0.1);
  });
  it('changes only levels, in audible limits', () => {
    for (let i = 0; i < 30; i++) {
      const l = mix(lines, { bass: 'mixed', dynamics: true }, i % 2 ? 'solo' : 'tutti', [0, 2, 5]);
      expect(l.map(({ level: _, ...n }) => n)).toEqual(lines);
      for (const n of l) { expect(n.level).toBeGreaterThan(0.02); expect(n.level).toBeLessThan(1.5); }
    }
  });
  it('can bring the bass to the front', () => expect(mean(bassInFront(lines), 'bass')).toBeGreaterThan(3 * mean(bassInFront(lines), 'top')));
});
