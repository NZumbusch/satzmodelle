import { describe, expect, it } from 'vitest';
import { learned, levelFor } from './quality';

describe('sound quality', () => {
  it('is chosen by the measured speed, and by the user if they want', () => {
    expect([null, 0.1, 0.4, 1].map((c) => levelFor('auto', c))).toEqual(['medium', 'full', 'medium', 'light']);
    // what is prepared may take longer
    expect([0.4, 0.7, 1, 2].map((c) => levelFor('auto', c, 0.7))).toEqual(['full', 'full', 'medium', 'light']);
    expect(levelFor('full', 5)).toBe('full');
    expect(levelFor('light', 0.01)).toBe('light');
  });
  it('learns slowly, but notices at once when a device gets slow', () => {
    expect(learned(null, 0.2, 'full')).toBe(0.2);
    expect(learned(0.2, 0.3, 'full')).toBeCloseTo(0.23);
    expect(learned(0.2, 1, 'full')).toBe(1);
    // the same device measured at two levels gives about the same
    expect(learned(0.2, 0.1, 'medium')).toBeCloseTo(0.2);
  });
});
