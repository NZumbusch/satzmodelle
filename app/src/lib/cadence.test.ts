import { describe, expect, it } from 'vitest';
import { cadence } from './cadence';
import { parseKey } from './keys';

describe('cadence', () => {
  it('C major: I–IV–V–I with the bass first', () => {
    expect(cadence(parseKey('C-Dur')!)).toEqual([
      [48, 64, 67, 72], [53, 65, 69, 72], [43, 62, 67, 71], [48, 64, 67, 72],
    ]);
  });
  it('minor uses the raised leading tone', () => {
    const [, iv, v] = cadence(parseKey('a-Moll')!);
    expect(iv.map((m) => m % 12)).toEqual([2, 2, 5, 9]); // d d f a
    expect(v.map((m) => m % 12)).toEqual([4, 11, 4, 8]); // e h e gis
  });
  it('keeps the tonic in a middle register', () => {
    for (let pc = 0; pc < 12; pc++) {
      const top = cadence({ pc, minor: false })[0][1] - 4;
      expect(top).toBeGreaterThanOrEqual(55);
      expect(top).toBeLessThanOrEqual(66);
    }
  });
});
