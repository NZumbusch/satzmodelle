import { describe, expect, it } from 'vitest';
import { advance, avoidFirst, dropMissing, isOver, postpone, recentlyAbandoned, remaining } from './session';
import { NO_CONDITIONS } from './attempt';
import { attempt } from './testing';
import type { PracticeSession } from './types';

const s = (over: Partial<PracticeSession> = {}): PracticeSession =>
  ({ kind: 'free', conditions: NO_CONDITIONS, tempo: 'any', ids: ['A', 'B', 'C'], pos: 0, done: [], current: 'x', ...over });

describe('the running session', () => {
  it('advances and ends', () => {
    let x = advance(s());
    expect(x).toMatchObject({ pos: 1, done: ['x'], current: null });
    x = advance(advance(x));
    expect(isOver(x)).toBe(true);
    expect(remaining(x)).toBe(0);
  });
  it('an unfinished exercise goes to the end', () => {
    expect(postpone(s())).toMatchObject({ ids: ['B', 'C', 'A'], pos: 0, done: ['x'], current: null });
    expect(postpone(s({ pos: 1 })).ids).toEqual(['A', 'C', 'B']);
    expect(isOver(postpone(s({ pos: 2 })))).toBe(true);
  });
  it('drops pieces that left the library', () => {
    expect(dropMissing(s({ pos: 1 }), (id) => id !== 'B').ids).toEqual(['A', 'C']);
  });
});

describe('avoiding the piece just abandoned', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  const gone = attempt('b', '2026-12-01T10:00:00.000Z', { modelId: 'B', state: 'abandoned', rating: undefined });
  it('only if it is the latest attempt, for 12 hours', () => {
    expect(recentlyAbandoned([gone], now)).toBe('B');
    expect(recentlyAbandoned([gone, attempt('c', '2026-12-01T11:00:00.000Z')], now)).toBeNull();
    expect(recentlyAbandoned([gone], new Date('2026-12-02T12:00:00Z'))).toBeNull();
  });
  it('moves it to the end', () => {
    expect(avoidFirst(['B', 'A'], 'B')).toEqual(['A', 'B']);
    expect(avoidFirst(['B'], 'B')).toEqual(['B']);
  });
});
