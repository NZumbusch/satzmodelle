import { describe, expect, it } from 'vitest';
import {
  abandon, countPlay, countTake, durationMin, giveUp, groupByDay, hintAllowed, isHidden, isLocked, mergeAttempts,
  mergeFiles, NO_CONDITIONS, openHint, outcome, playsLeft, rate, skip, startAttempt, submit, toFile,
} from './attempt';
import { attempt } from './testing';
import type { Conditions } from './types';

const T0 = new Date('2026-12-01T10:00:00.000Z');
const min = (m: number) => new Date(T0.getTime() + m * 60000);
const start = (c: Partial<Conditions> = {}) => startAttempt(
  { modelId: 'S1', info: { title: 'T', category: '01.1' }, kind: 'free', conditions: { ...NO_CONDITIONS, ...c } }, T0);

describe('one attempt', () => {
  it('practise, submit a take, compare, rate, change the rating', () => {
    let a = openHint(start(), 'skeleton', min(1));
    a = openHint(openHint(a, 'skeleton', min(1)), 'start', min(1));
    a = countTake(countTake(countPlay(a)));
    expect(a).toMatchObject({ hints: ['skeleton', 'start'], hintCount: 2, help: 20, takeCount: 2, playCount: 1 });
    a = submit(a, 'r1', min(7));
    expect(a).toMatchObject({ state: 'submitted', recordingIds: ['r1'], endedAt: min(7).toISOString() });
    expect(outcome(a)).toBe('submitted');
    // nothing that happens while comparing changes the attempt
    expect(countPlay(countTake(openHint(a, 'degrees')))).toEqual(a);
    a = rate(rate(a, 'yes', min(8)), 'partly', min(9));
    expect(a).toMatchObject({ state: 'rated', rating: 'partly', endedAt: min(7).toISOString() });
    expect(durationMin(a)).toBe(7);
    expect([skip(a), abandon(a), giveUp(a), submit(a, 'r2')]).toEqual([a, a, a, a]);
  });
  it('rating needs a submission; giving up fixes the rating', () => {
    expect(rate(start(), 'yes').state).toBe('practising');
    const g = giveUp(start(), min(3));
    expect(g).toMatchObject({ state: 'rated', rating: 'no', gaveUp: true });
    expect(rate(g, 'yes')).toEqual(g);
  });
  it('without a microphone the submission is marked', () => {
    expect(submit(start(), null)).toMatchObject({ state: 'submitted', withoutRecording: true, recordingIds: [] });
  });
  it('minimum time locks hints and giving up, except the allowed hint', () => {
    const a = start({ timerMin: 10, timerAllow: 'skeleton' });
    expect(isLocked(a, min(5))).toBe(true);
    expect([hintAllowed(a, 'skeleton', min(5)), hintAllowed(a, 'start', min(5)), hintAllowed(a, 'start', min(11))]).toEqual([true, false, true]);
    expect(giveUp(a, min(5))).toEqual(a);
    expect(openHint(a, 'start', min(5))).toEqual(a);
    expect(giveUp(a, min(11)).gaveUp).toBe(true);
    // submitting early is fine, and shows the piece in the history
    expect(isHidden(abandon(a, min(2)), min(5))).toBe(true);
    expect(isHidden(submit(a, 'r', min(2)), min(5))).toBe(false);
    expect(isHidden(abandon(a, min(2)), min(11))).toBe(false);
  });
  it('play limit', () => {
    const a = start({ plays: 2 });
    expect([playsLeft(a), playsLeft(countPlay(countPlay(countPlay(a)))), playsLeft(start())]).toEqual([2, 0, null]);
  });
});

describe('merging', () => {
  const a1 = attempt('a1', '2026-01-01T10:00:00.000Z'), a2 = attempt('a2', '2026-01-02T10:00:00.000Z');
  it('is commutative and idempotent; the newer state wins', () => {
    const later = { ...a1, rating: 'no' as const, updatedAt: '2026-01-05T00:00:00.000Z' };
    const m = mergeAttempts([a1], [later, a2]);
    expect(m).toEqual(mergeAttempts([a2, later], [a1]));
    expect(m.map((a) => a.rating)).toEqual(['no', 'yes']);
    expect(mergeAttempts(m, m)).toEqual(m);
  });
  it('at the same time, the one with the linked recording wins', () => {
    const linked = { ...a1, recordingIds: ['r1'] };
    expect(mergeAttempts([a1], [linked])).toEqual([linked]);
    expect(mergeAttempts([linked], [a1])).toEqual([linked]);
  });
  it('a reset removes everything before it, on every device', () => {
    const m = mergeFiles(toFile([a1, a2]), toFile([], '2026-01-01T12:00:00.000Z'));
    expect(m.attempts.map((a) => a.id)).toEqual(['a2']);
    expect(m.resetAt).toBe('2026-01-01T12:00:00.000Z');
  });
  it('a converted rating gives way to the attempt that turns up with its history', () => {
    const only = attempt(`a-S1-${a1.endedAt}`, a1.endedAt!, { endedAt: a1.endedAt });
    expect(mergeAttempts([only], [a1])).toEqual([a1]);
    expect(mergeAttempts([only], [])).toEqual([only]);
  });
  it('running attempts are not exchanged', () => {
    expect(toFile([start(), a1]).attempts).toEqual([a1]);
  });
  it('groups by day, newest first', () => {
    expect(groupByDay([a1, a2]).map((g) => g.attempts[0].id)).toEqual(['a2', 'a1']);
  });
});
