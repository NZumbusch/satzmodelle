// Helpers for the tests.
import type { Attempt } from './types';

/** A rated attempt of 5 minutes; everything can be overridden. */
export function attempt(id: string, startedAt: string, over: Partial<Attempt> = {}): Attempt {
  const endedAt = new Date(Date.parse(startedAt) + 5 * 60000).toISOString();
  return {
    id, modelId: 'S1', info: { title: 'T', category: '01.1' }, startedAt, endedAt, state: 'rated', rating: 'yes',
    hints: [], hintCount: 0, help: 0, playCount: 1, takeCount: 1, recordingIds: [],
    conditions: { plays: 0, timerMin: 0, timerAllow: 'none' }, kind: 'free', updatedAt: endedAt, ...over,
  };
}
