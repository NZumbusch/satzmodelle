import { describe, expect, it } from 'vitest';
import { events, headStart, PART, playersOf, split, TAIL, tuned, type Music } from './clips';
import type { Instrument } from './sampler';

const inst: Instrument = { voice: 'ensemble', parts: {} };
const line = (start: number, dur: number, midi = 60) => ({ midi, start, dur, role: 'top' }) as unknown as Music['lines'][number];

describe('clips', () => {
  const music: Music = { sounds: [{ notes: [48, 64], seconds: 1 }, { notes: [], seconds: 0.5 }], lines: [line(2, 1), line(0, 6), { ...line(1, 1), level: 0 }], beat: 1 };
  it('puts the lines after the chords, in order and without silent notes', () => {
    const { list, from, end } = events(inst, music);
    expect(from).toBe(1.5);
    expect(list.map((e) => [e.at, e.end])).toEqual([[0, 1], [1.5, 7.5], [3.5, 4.5]]);
    expect(end).toBe(7.5);
  });
  it('only the bass is changed by the setting for it', () => {
    expect(tuned('ensemble', 'bass', 6)).toBeCloseTo(1.995, 3);
    expect(tuned('strings', 'bass', 0)).toBe(1);
    expect(tuned('ensemble', 'top', 6)).toBe(1);
    expect(tuned('piano', 'bass', 6)).toBe(1);
  });
  it('every note is in exactly one part, which is long enough for it', () => {
    const { list } = events(inst, { ...music, lines: Array.from({ length: 40 }, (_, i) => line(i * 0.7, 0.5 + (i % 5))) }), parts = split(list);
    expect(parts.flatMap((p) => p.events)).toEqual(list);
    for (const p of parts) for (const e of p.events) {
      expect(e.at).toBeGreaterThanOrEqual(p.at - 1e-6);
      expect(e.at).toBeLessThan(p.at + PART);
      expect(e.end + TAIL).toBeLessThanOrEqual(p.at + p.seconds + 1e-6);
    }
  });
  it('names the instruments that are needed, and no others', () => {
    expect(playersOf('piano', music)).toEqual(['piano']);
    const bass = { ...line(0, 1, 48), role: 'bass' as const }, solo = { ...line(0, 1, 76), player: 'recorder' as const };
    expect(playersOf('ensemble', { sounds: [], lines: [bass, { ...solo, hand: { notes: [], dur: 0 } }] })).toEqual(['cello', 'harpsichord', 'recorder', 'solocello', 'violone']);
    expect(playersOf('ensemble', { sounds: [], lines: [{ ...bass, player: 'cello', by: 'lute' }] })).toEqual(['lute', 'solocello']);
  });
  it('waits only on devices that cannot keep up', () => {
    expect(headStart(0.3, 20)).toBe(0);
    expect(headStart(1.5, 20)).toBeCloseTo(19);
  });
});
