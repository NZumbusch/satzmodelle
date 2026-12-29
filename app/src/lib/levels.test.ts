import { describe, expect, it } from 'vitest';
import { DEFAULT_DEGREES } from './degrees';
import { setupFor, type Difficulty, type HearingSetup } from './levels';

describe('leaps in progressions', () => {
  it('belong to hard and very hard, and are a choice elsewhere', () => {
    const own = (leaps: boolean) => ({ degrees: { ...DEFAULT_DEGREES, leaps } }) as unknown as HearingSetup;
    const on = (level: Difficulty, leaps: boolean) => !!setupFor('progression', level, own(leaps)).degrees.leaps;
    expect((['easy', 'medium', 'hard', 'expert', 'own'] as const).map((x) => on(x, false))).toEqual([false, false, true, true, false]);
    expect((['easy', 'medium', 'own'] as const).every((x) => on(x, true))).toBe(true);
  });
});
