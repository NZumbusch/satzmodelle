import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { another, chance, closest, playChord, playEnsemble, type Instrument } from './sampler';
import { SAMPLES, SHORT } from './sampledata';
import { FILES } from './stage';

const DIR = 'public/samples';
const RANGE: Record<string, [number, number]> = { flute: [60, 86], bassoon: [34, 78], cello: [36, 71], violone: [28, 59], viola: [48, 77], violin2: [55, 84], violin1: [55, 88], solo: [55, 91], solocello: [36, 74], recorder: [60, 89], italian: [30, 82], positive: [36, 86] };

describe('small differences', () => {
  it('are the same every time, but not for every note', () => {
    const x = [0, 0.25, 0.5, 0.75].map((at) => chance('violin1', 70, at)(1));
    expect(x).toEqual([0, 0.25, 0.5, 0.75].map((at) => chance('violin1', 70, at)(1)));
    expect(new Set(x).size).toBe(4);
    expect(Math.max(...x.map(Math.abs))).toBeLessThanOrEqual(1);
  });
});

describe('short strokes', () => {
  it('of a repeated note come from different recordings', () => {
    const list = [55, 56, 58, 59].map((midi) => ({ midi }));
    for (const r of [0, 0.5, 0.99]) for (const last of list) {
      const x = another(list, 57, [last], r);
      expect(x).not.toBe(last);
      expect(Math.abs(x.midi - 57)).toBeLessThanOrEqual(2);
    }
    const takes = [55, 55, 55, 58].map((midi) => ({ midi }));
    expect(another(takes, 56, [takes[1], takes[0]], 0.99)).toBe(takes[2]);
    // two takes and the neighbours
    expect(another([{ midi: 55 }, { midi: 55 }, { midi: 57 }].map((x, i, a) => (i ? x : a[0])), 55, [], 0.99).midi).toBe(57);
    expect(another([list[0]], 55, [list[0]], 0.5)).toBe(list[0]);
  });
});

describe('instrument samples', () => {
  it('every sample exists, and no file is left over', () => {
    for (const [voice, list] of Object.entries(SAMPLES)) {
      expect(readdirSync(`${DIR}/${voice}`).sort()).toEqual(list.map(([m]) => `${m}.mp3`).sort());
      for (const [, from, to] of list) if (to) expect(to - from!).toBeGreaterThan(0.5);
    }
  });
  it('so do the short strokes, with two recordings near every note', () => {
    for (const [set, list] of Object.entries(SHORT)) {
      expect(readdirSync(`${DIR}/short-${set}`).sort()).toEqual(list.flatMap(([m, takes]) => [...'abcd'].slice(0, takes).map((x) => `${m}${x}.mp3`)).sort());
      // the flute has none for its lowest notes, the bassoon for its highest
      for (let [m, to] = RANGE[set]; m <= to; m++) if ((set !== 'flute' || m >= 67) && (set !== 'bassoon' || m <= 75)) expect(list.filter(([x]) => Math.abs(x - m) <= 3).reduce((n, [, takes]) => n + takes, 0), `${set} ${m}`).toBeGreaterThan(1);
    }
  });
  it('are named with source and licence', () => {
    expect(existsSync(`${DIR}/README.md`)).toBe(true);
    expect(readFileSync(`${DIR}/README.md`, 'utf8')).toMatch(/Alexander Holm.*CC BY 3\.0/s);
    expect(readFileSync(`${DIR}/README.md`, 'utf8')).toMatch(/Sonatina Symphonic Orchestra.*Sampling Plus/s);
    expect(readFileSync(`${DIR}/README.md`, 'utf8')).toMatch(/Detmold.*CC BY 4\.0/s);
  });
  it('the hall is there for every place, and for no other', () => {
    for (const { folder, at } of Object.values(FILES)) {
      expect(readdirSync(`${DIR}/${folder}`).filter((f) => f.endsWith('.flac')).sort()).toEqual([...new Set(Object.values(at))].map((x) => `${x}.flac`).sort());
      expect(Object.keys(at)).toEqual(Object.keys(FILES.concert.at));
    }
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
      playChord(ctx as unknown as BaseAudioContext, () => ({}) as AudioNode, inst, [48, 60, 64, 67], 0, 1, [], front);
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

describe('no clicks', () => {
  it('every sound has a set level from its very beginning, because a gain is 1 until its first change', () => {
    for (const seconds of [0.1, 0.4, 1.5]) for (const struck of [true, false]) {
      const gains: { first: number }[] = [], starts: number[] = []; // the last one is the noise of the bow
      const ctx = {
        createGain: () => {
          const g = { first: Infinity }, set = (_: number, t: number) => { g.first = Math.min(g.first, t); };
          gains.push(g);
          return { gain: { setValueAtTime: set, linearRampToValueAtTime() {}, setTargetAtTime() {} }, connect: (x: unknown) => x, g };
        },
        createBufferSource: () => {
          let to: { g: { first: number } };
          return { playbackRate: { value: 1, setValueCurveAtTime() {} }, connect: (x: typeof to) => (to = x), start: (t: number) => { starts.push(t); expect(to.g.first).toBeLessThanOrEqual(t); }, stop() {} };
        },
        sampleRate: 1000, createBuffer: (_: number, length: number) => { const x = new Float32Array(length); return { getChannelData: () => x }; },
        createBiquadFilter: () => ({ frequency: {}, gain: { setValueAtTime() {}, setTargetAtTime() {} }, connect: (x: unknown) => x }),
      } as unknown as BaseAudioContext;
      const sample = { midi: 60, buffer: { sampleRate: 1000, getChannelData: () => new Float32Array(4000).fill(0.1) } };
      const inst = { voice: 'ensemble', parts: { solo: { set: 'solo', samples: [sample], short: struck ? [sample] : [] } } } as unknown as Instrument;
      playEnsemble(ctx, () => ({}) as AudioNode, inst, [{ set: 'solo', midi: 60, delay: 0, level: 1 }], 1, seconds, 1);
      expect(starts.length).toBe((struck && seconds > 0.2 ? 2 : 1) + 1);
    }
  });
});
