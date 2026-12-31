import { describe, expect, it } from 'vitest';
import { cadence } from './cadence';
import { orchestrate, playedInRole, rightHand, roles, section, strings } from './ensemble';
import { parseKey } from './keys';

const KEYS = ['C', 'Des', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'As', 'A', 'B', 'H'];

describe('baroque ensemble', () => {
  it('keeps bass and top voice, and the harpsichord adds no pitch class', () => {
    for (const k of KEYS) for (const mode of ['Dur', 'Moll']) {
      const key = parseKey(mode === 'Dur' ? `${k}-Dur` : `${k.toLowerCase()}-Moll`);
      if (!key) continue;
      let hand: number[] = [];
      for (const chord of cadence(key)) {
        const r = orchestrate(chord, hand);
        hand = r.hand;
        const all = r.played.filter((p) => p.set !== 'violone').map((p) => p.midi);
        expect(Math.min(...all)).toBe(chord[0]);
        expect(Math.max(...all)).toBe(Math.max(...chord));
        expect(new Set(hand.map((m) => m % 12))).toEqual(new Set(chord.slice(1).map((m) => m % 12)));
        expect(hand[hand.length - 1] - hand[0]).toBeLessThan(12);
      }
    }
  });
  it('does not double a leading note in the bass', () => {
    // V6 in C: B in the bass, G D G above
    expect(rightHand([47, 62, 67, 74]).some((m) => m % 12 === 11)).toBe(false);
  });
  it('plays a single note with cello and harpsichord', () => {
    expect(orchestrate([48]).played.map((p) => [p.set, p.midi])).toEqual([['cello', 48], ['harpsichord', 48]]);
  });
  it('adds a violone an octave below in a tutti, as far down as it goes, but not below one cello', () => {
    const deep = (midi: number, player?: 'cello') => playedInRole(midi, 'bass', 'ensemble', 'harpsichord', false, player).filter((p) => p.set === 'violone').map((p) => p.midi);
    expect(deep(48)).toEqual([36]);
    expect(deep(38)).toEqual([38]);
    expect(deep(48, 'cello')).toEqual([]);
  });
  it('gives each voice of a chord its own string section, within its range', () => {
    expect(strings([48, 60, 64, 67]).map((p) => p.set)).toEqual(['cello', 'violone', 'viola', 'violin2', 'violin1']);
    expect(section('violin2', 50)).toBe('viola');
    expect(section('viola', 45)).toBe('cello');
    expect(section('cello', 74)).toBe('viola');
  });
  it('finds the voices of a score', () => {
    const n = (part: number, midi: number, start = 0) => ({ part, midi, start, dur: 1 });
    expect(roles([n(0, 72), n(1, 48), n(2, 64)])).toEqual(['top', 'bass', 'alto']);
    expect(roles([n(0, 48), n(0, 64), n(0, 72), n(0, 50, 1)])).toEqual(['bass', 'alto', 'top', 'bass']);
    expect(playedInRole(72, 'top', 'ensemble')[0].set).toBe('flute');
    expect(playedInRole(60, 'top', 'ensemble', 'harpsichord', false, 'bassoon').map((p) => p.set)).toEqual(['bassoon']);
    expect(playedInRole(45, 'bass', 'ensemble', 'lute', false, 'bassoon').map((p) => p.set)).toEqual(['cello', 'solocello', 'violone', 'bassoon', 'lute']);
    expect(playedInRole(72, 'top', 'strings').map((p) => p.set)).toEqual(['violin1']);
  });
});
