import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { closest } from './sampler';
import { SAMPLES } from './sampledata';

const DIR = 'public/samples';
const RANGE: Record<string, [number, number]> = { flute: [60, 86], bassoon: [34, 78], cello: [36, 71], viola: [48, 77], violin2: [55, 84], violin1: [55, 88] };

describe('instrument samples', () => {
  it('every sample exists, and no file is left over', () => {
    for (const [voice, list] of Object.entries(SAMPLES)) {
      expect(readdirSync(`${DIR}/${voice}`).sort()).toEqual(list.map(([m]) => `${m}.mp3`).sort());
      for (const [, from, to] of list) if (to) expect(to - from!).toBeGreaterThan(0.5);
    }
  });
  it('are named with source and licence', () => {
    expect(existsSync(`${DIR}/README.md`)).toBe(true);
    expect(readFileSync(`${DIR}/README.md`, 'utf8')).toMatch(/Alexander Holm.*CC BY 3\.0/s);
    expect(readFileSync(`${DIR}/README.md`, 'utf8')).toMatch(/Sonatina Symphonic Orchestra.*Sampling Plus/s);
  });
  it('cover the range of the exercises with little pitch shift', () => {
    for (const [set, list] of Object.entries(SAMPLES)) for (let [m, to] = RANGE[set] ?? [36, 86]; m <= to; m++)
      expect(Math.abs(closest(list.map(([midi]) => ({ midi })), m).midi - m)).toBeLessThanOrEqual(3);
  });
});
