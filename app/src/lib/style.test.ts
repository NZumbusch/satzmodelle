import { describe, expect, it } from 'vitest';
import { classicLines } from './classic';
import { makeRound } from './degrees';
import { galantQuestion } from './galant';
import { KINDS, setupFor, DEFAULT_LEVELS, type HearingSetup } from './levels';
import { DEFAULT_DEGREES } from './degrees';
import { DEFAULT_MIX } from './mix';
import { DEFAULT_MODELS, spelled } from './models';
import { DEFAULT_PHRASES } from './phrases';
import { fifths, pianoXml } from './pianoxml';
import { MENU, STYLES, kindIn, styleOf } from './style';

const own: HearingSetup = { style: 'classic', degrees: DEFAULT_DEGREES, models: DEFAULT_MODELS, phrases: { ...DEFAULT_PHRASES, tempo: 'medium' }, mix: DEFAULT_MIX };

describe('styles', () => {
  it('every exercise is in a menu, and a style only offers its own', () => {
    for (const k of KINDS) expect(STYLES.some((s) => kindIn(s, k) === k), k).toBe(true);
    expect(kindIn('classic', 'speed')).toBe('galant');
    expect(kindIn('baroque', 'galant')).toBe('model');
    expect(kindIn('baroque', 'speed')).toBe('speed');
    expect(MENU.classic.flatMap((g) => g.kinds)).not.toContain('phrase');
    expect(DEFAULT_LEVELS.galant).toBe('easy');
  });
  it('pieces say their style, or it follows from what they are', () => {
    expect([styleOf({}), styleOf({ analysis: 'a' }), styleOf({ style: 'baroque', analysis: 'a' }), styleOf({ style: 'unknown' })]).toEqual(['baroque', 'classic', 'baroque', 'baroque']);
  });
  it('a round keeps its style; the classical models get harder', () => {
    expect(setupFor('progression', 'easy', own).style).toBe('classic');
    expect(setupFor('galant', 'easy', own).galant!.models).toHaveLength(4);
    expect(setupFor('galant', 'expert', own).galant!.row).toBe(true);
    expect(setupFor('model', 'easy', { ...own, style: undefined }).galant).toBeUndefined();
  });
  it('progressions as piano music keep the bass of every chord', () => {
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) for (const q of makeRound(setupFor('progression', level, own).degrees)) {
      const lines = classicLines(q.phrase!.harmonies, 'rich');
      for (const h of q.phrase!.harmonies) expect(lines.some((n) => n.role === 'bass' && Math.abs(n.start - h.at) < 1e-6 && n.midi === Math.min(...h.voices.map((v) => v.m)))).toBe(true);
      expect(Math.max(...lines.map((n) => n.start + n.dur))).toBeCloseTo(q.phrase!.beats);
    }
  });
  it('triplets are written as three in the time of two', () => {
    const at = [0, 1 / 3, 2 / 3, 1, 5 / 3, 2], notes = at.map((x, i) => ({ at: x, dur: (at[i + 1] ?? 3) - x, l: 35, m: 60, hand: 0 as const })), xml = pianoXml({ metre: '3/4', notes: [...notes, { at: 0, dur: 3, l: 28, m: 48, hand: 1 }], starts: [0], length: 3 }, { l: 0, pc: 0, minor: false });
    const right = xml.match(/<note>.*?<\/note>/g)!.filter((n) => n.includes('<voice>1</voice>'));
    expect(right.map((n) => [n.match(/<duration>(\d+)/)![1], n.match(/<type>(\w+)/)![1], n.includes('time-modification')])).toEqual([['4', 'eighth', true], ['4', 'eighth', true], ['4', 'eighth', true], ['8', 'quarter', true], ['4', 'eighth', true], ['12', 'quarter', false]]);
    expect(xml.match(/<tuplet type="start"/g)).toHaveLength(2);
    expect(xml.match(/<tuplet type="stop"/g)).toHaveLength(2);
  });
  it('a chord that begins within a rest keeps its degree', () => {
    const note = (at: number, dur: number, hand: 0 | 1) => ({ at, dur, l: hand ? 28 : 35, m: hand ? 48 : 60, hand }), xml = pianoXml({ metre: '4/4', notes: [note(0, 1, 0), note(3, 1, 0), note(0, 2, 1), note(2, 2, 1)], starts: [0, 2], length: 4 }, { l: 0, pc: 0, minor: false }, [{ at: 0, top: '1', bass: '1' }, { at: 2, top: '5', bass: '7' }]);
    expect(xml.match(/<words[^>]*>[^<]*/g)!.map((x) => x.at(-1))).toEqual(['1', '5', '1', '7']);
  });
  it('the score fills every bar of both hands', () => {
    expect([fifths({ l: 0, pc: 0, minor: false }), fifths({ l: 6, pc: 10, minor: false }), fifths({ l: 1, pc: 2, minor: true }), fifths({ l: 4, pc: 7, minor: false }), fifths({ l: 3, pc: 5, minor: true })]).toEqual([0, -2, -1, 1, -4]);
    for (const metre of ['4/4', '3/4', '6/8'] as const) for (let i = 0; i < 40; i++) {
      const q = galantQuestion(['prinner'], { pc: 2, minor: false }, { dress: 'rich', context: true }, Math.random, metre), xml = pianoXml(q.piece, spelled(q.key), q.degrees), full = metre === '4/4' ? 48 : 36;
      for (const bar of xml.match(/<measure .*?<\/measure>/g)!) for (const v of [1, 2]) {
        const notes = bar.match(/<note>.*?<\/note>/g)!.filter((n) => n.includes(`<voice>${v}</voice>`) && !n.includes('<chord/>'));
        expect(notes.reduce((n, x) => n + Number(x.match(/<duration>(\d+)/)![1]), 0)).toBe(full);
      }
      expect(xml.match(/<words/g)).toHaveLength(8);
    }
  });
});
