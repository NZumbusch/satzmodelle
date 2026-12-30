import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chance, closest, playChord, type Instrument } from './sampler';
import { SAMPLES } from './sampledata';

const DIR = 'public/samples';
const RANGE: Record<string, [number, number]> = { flute: [60, 86], bassoon: [34, 78], cello: [36, 71], viola: [48, 77], violin2: [55, 84], violin1: [55, 88] };

describe('small differences', () => {
  it('are the same every time, but not for every note', () => {
    const x = [0, 0.25, 0.5, 0.75].map((at) => chance('violin1', 70, at)(1));
    expect(x).toEqual([0, 0.25, 0.5, 0.75].map((at) => chance('violin1', 70, at)(1)));
    expect(new Set(x).size).toBe(4);
    expect(Math.max(...x.map(Math.abs))).toBeLessThanOrEqual(1);
  });
});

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

describe('the bass in front', () => {
  it('sounds louder than usual and the other voices softer, with every instrument', () => {
    const loud = (voice: Instrument['voice'], front: boolean) => {
      const got = new Map<number, number>();
      const node = () => ({ connect: (x: unknown) => x, start() {}, stop() {}, setPeriodicWave() {}, frequency: { value: 0 }, gain: { setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {} } });
      const ctx = {
        createPeriodicWave: () => ({}), createGain: node,
        createOscillator: () => {
          const o = node();
          Object.defineProperty(o.frequency, 'value', { set: (f: number) => notes.push(Math.round(69 + 12 * Math.log2(f / 440))) });
          return o;
        },
      };
      ctx.createGain = () => {
        const g = node();
        g.gain.linearRampToValueAtTime = ((v: number) => peaks.push(v)) as never;
        return g;
      };
      const peaks: number[] = [], notes: number[] = [];
      const sets = ['piano', 'cello', 'viola', 'violin1', 'violin2', 'harpsichord', 'flute'] as const;
      const inst = { voice, parts: Object.fromEntries(sets.map((set) => [set, { set, samples: null }])) } as unknown as Instrument;
      playChord(ctx as unknown as BaseAudioContext, {} as AudioNode, inst, [48, 60, 64, 67], 0, 1, [], front);
      notes.forEach((m, i) => got.set(m, (got.get(m) ?? 0) + peaks[i]));
      return got;
    };
    for (const voice of ['piano', 'strings', 'ensemble'] as const) {
      const even = loud(voice, false), front = loud(voice, true);
      expect(even.size).toBeGreaterThan(3);
      for (const [m, x] of front) expect(x / even.get(m)!, `${voice} ${m}`).toBeCloseTo(m === 48 ? 1.4 : 0.35);
    }
  });
});
