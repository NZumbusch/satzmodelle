import { describe, expect, it } from 'vitest';
import { addMark, compare, keyBoard, parseAnalysis, scoreOf, segments, timeInKey, type Analysis, type Mark, spanOf, windowAt } from './movement';
import { spelledKeyName } from './phrases';

const C = { l: 0, pc: 0, minor: false }, G = { l: 4, pc: 7, minor: false }, a = { l: 5, pc: 9, minor: true }, d = { l: 1, pc: 2, minor: true }, F = { l: 3, pc: 5, minor: false };
const piece: Analysis = {
  length: 120, keys: [{ at: 0, key: C }, { at: 30, key: G }, { at: 60, key: a }, { at: 80, key: C }],
  touched: [{ at: 15, end: 17, key: d }], chords: [{ at: 20, end: 22, kind: 'neapolitan' }, { at: 50, end: 51, kind: 'augmented' }],
  cadences: [{ at: 28, kind: 'half' }, { at: 58, kind: 'full' }, { at: 90, kind: 'evaded' }], bars: [],
};
const ALL = { key: true, chord: true, cadence: true };
const key = (at: number, k: typeof C): Mark => ({ id: `k${at}`, at, topic: 'key', key: k });
const spot = (at: number, kind: 'neapolitan' | 'augmented' | 'diminished'): Mark => ({ id: `c${at}`, at, topic: 'chord', kind });
const states = (marks: Mark[], focus = { key: true, chord: false, cadence: false }) => compare(piece, marks, focus).map((f) => f.state);

describe('a whole movement', () => {
  it('takes late taps for right and says how late', () => {
    const found = compare(piece, [key(33, G), key(72, a), key(81, C)], { ...ALL, chord: false, cadence: false });
    expect(found.map((f) => [f.state, f.late])).toEqual([['right', 3], ['right', 12], ['right', 1]]);
    expect(scoreOf(found, { key: true, chord: false, cadence: false })).toEqual({ key: [3, 3] });
  });
  it('every change counts, also the way back to a key that was never left', () => {
    expect(states([key(31, G), key(82, C)])).toEqual(['right', 'missed', 'right']);
    expect(states([])).toEqual(['missed', 'missed', 'missed']);
    // the last key was set too early, for the one before
    expect(states([key(31, G), key(66, C)])).toEqual(['right', 'mixed', 'right']);
  });
  it('tells a wrong key, a key that was only touched and one that is not there', () => {
    expect(states([key(31, F), key(61, a), key(81, C)])).toEqual(['mixed', 'right', 'right']);
    expect(states([key(16, d), key(19, C), key(31, G), key(61, a), key(81, C)])).toEqual(['touched', 'right', 'right', 'right']);
    expect(states([key(5, F), key(10, C), key(31, G), key(61, a), key(81, C)])).toEqual(['extra', 'right', 'right', 'right']);
  });
  it('compares chords and cadences, an evaded cadence may be tapped or not', () => {
    expect(states([spot(23, 'neapolitan'), spot(24.4, 'neapolitan'), spot(52, 'diminished'), spot(100, 'diminished')], { key: false, chord: true, cadence: false })).toEqual(['right', 'again', 'mixed', 'extra']);
    const c = (at: number, kind: 'full' | 'half' | 'deceptive'): Mark => ({ id: `x${at}`, at, topic: 'cadence', kind });
    expect(states([c(29, 'half'), c(91, 'deceptive')], { key: false, chord: false, cadence: true })).toEqual(['right', 'missed']);
  });
  it('measures the time in the right key', () => {
    expect(timeInKey(piece, [])).toBeCloseTo(70 / 120);
    expect(timeInKey(piece, [key(30, G), key(60, a), key(80, C)])).toBe(1);
  });
  it('a tap on the key that holds changes nothing, a quick second tap corrects', () => {
    let m = addMark([], { topic: 'key', key: C }, 5, C, '1');
    expect(m).toEqual([]);
    m = addMark(m, { topic: 'key', key: F }, 30, C, '2');
    m = addMark(m, { topic: 'key', key: G }, 30.8, C, '3');
    expect(m.map((x) => x.id)).toEqual(['3']);
    expect(segments(C, m, 120).map((s) => [s.at, s.end])).toEqual([[0, 30.8], [30.8, 120]]);
  });
  it('offers the near keys, or all', () => {
    expect(keyBoard(C).map((r) => r.map(spelledKeyName))).toEqual([['Es-Dur', 'B-Dur', 'F-Dur', 'C-Dur', 'G-Dur', 'D-Dur'], ['c-Moll', 'g-Moll', 'd-Moll', 'a-Moll', 'e-Moll', 'h-Moll']]);
    expect(keyBoard(a)[1].map(spelledKeyName)).toEqual(['d-Moll', 'a-Moll', 'e-Moll', 'h-Moll', 'fis-Moll', 'cis-Moll']);
    for (const home of [C, a, { l: 2, pc: 3, minor: false }, { l: 6, pc: 11, minor: true }]) {
      expect(new Set(keyBoard(home, true).flat().map((k) => `${k.pc}${k.minor}`)).size).toBe(24);
      for (const k of keyBoard(home, true).flat()) expect(() => spelledKeyName(k)).not.toThrow();
    }
  });
  it('refuses an analysis without keys', () => {
    expect(() => parseAnalysis({ length: 3 })).toThrow();
    expect(parseAnalysis(JSON.parse(JSON.stringify(piece)))).toEqual(piece);
  });

  it('a long movement is magnified around one moment', () => {
    expect(spanOf(24, 326)).toBe(24);
    const span = spanOf(209, 326);
    expect(span).toBeCloseTo(50, 0);
    expect(windowAt(0, span, 209, 30)).toBe(0); // already inside: nothing jumps
    expect(windowAt(0, span, 209, 108)).toBeCloseTo(108 - span / 2);
    expect(windowAt(0, span, 209, 208, true)).toBeCloseTo(209 - span); // never beyond the end
    expect(windowAt(80, span, 209, null)).toBe(80);
  });
});
