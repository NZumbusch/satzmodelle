import { describe, expect, it } from 'vitest';
import { avoidFirst, displayOutcome, durationMin, groupByDay, hiddenUntil, isHidden, mergeHistory, recentlyAbandoned } from './history';
import type { HistoryEntry } from './types';

const e = (id: string, startedAt: string, extra: Partial<HistoryEntry> = {}): HistoryEntry =>
  ({ id, modelId: `M${id}`, startedAt, outcome: 'yes', hintsUsed: 0, ...extra });

describe('history', () => {
  it('hides timer exercises until the timer has run out', () => {
    const x = e('1', '2026-12-03T10:00:00Z', { timerMin: 10 });
    expect(hiddenUntil(x)!.toISOString()).toBe('2026-12-03T10:10:00.000Z');
    expect(isHidden(x, new Date('2026-12-03T10:09:59Z'))).toBe(true);
    expect(isHidden(x, new Date('2026-12-03T10:10:01Z'))).toBe(false);
    expect(isHidden(e('2', '2026-12-03T10:00:00Z'))).toBe(false);
  });
  it('an old unfinished entry counts as abandoned; duration in minutes', () => {
    const open = e('1', '2026-12-03T10:00:00Z', { outcome: 'open' });
    expect(displayOutcome(open, new Date('2026-12-03T10:30:00Z'))).toBe('open');
    expect(displayOutcome(open, new Date('2026-12-03T17:00:00Z'))).toBe('abandoned');
    expect(durationMin({ ...open, endedAt: '2026-12-03T10:07:20Z' })).toBe(7);
  });
  it('the last unfinished exercise does not come first in the next session', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    const list = [e('1', '2026-12-03T10:00:00Z'), e('2', '2026-12-03T11:00:00Z', { outcome: 'abandoned' })];
    expect(recentlyAbandoned(list, now)).toBe('M2');
    expect(recentlyAbandoned([...list, e('3', '2026-12-03T11:30:00Z')], now)).toBeNull(); // finished one after it
    expect(recentlyAbandoned(list, new Date('2026-12-04T12:00:00Z'))).toBeNull();           // too long ago
    expect(avoidFirst(['M2', 'A', 'B'], 'M2')).toEqual(['A', 'B', 'M2']);
    expect(avoidFirst(['M2'], 'M2')).toEqual(['M2']);
  });
  it('groups by day, newest first; merge prefers finished entries and respects a reset', () => {
    const g = groupByDay([e('1', '2026-12-02T10:00:00'), e('2', '2026-12-03T09:00:00'), e('3', '2026-12-03T11:00:00')]);
    expect(g.map((x) => [x.day, x.entries.map((y) => y.id)])).toEqual([['2026-12-03', ['3', '2']], ['2026-12-02', ['1']]]);
    const open = e('1', '2026-12-03T10:00:00Z', { outcome: 'open' });
    const done = { ...open, outcome: 'no' as const, endedAt: '2026-12-03T10:05:00Z' };
    expect(mergeHistory([open], [done])).toEqual([done]);
    expect(mergeHistory([done], [open])).toEqual([done]);
    expect(mergeHistory([open, e('2', '2026-12-04T10:00:00Z')], [], '2026-12-03T23:00:00Z').map((x) => x.id)).toEqual(['2']);
  });
});
