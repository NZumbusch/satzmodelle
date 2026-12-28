// Attempts in memory (lib.attempts) and in the database, always changed together.
import { byModel } from './attempt';
import { allAttempts, deleteRecording, mergeStoredAttempts, putAttempts, putSubmission } from './db';
import { lib } from './state.svelte';
import type { Attempt, Recording } from './types';

const listeners = new Set<() => void>();
/** Called after every change worth syncing. */
export function onAttemptsChanged(f: () => void) { listeners.add(f); }
export const changed = () => listeners.forEach((f) => f());

export const attemptList = (): Attempt[] => [...lib.attempts.values()].flat();

export function attemptById(id: string): Attempt | undefined {
  for (const l of lib.attempts.values()) for (const a of l) if (a.id === id) return a;
  return undefined;
}

function remember(list: Attempt[]) {
  const ids = new Set(list.map((a) => a.id));
  lib.attempts = byModel([...attemptList().filter((a) => !ids.has(a.id)), ...list]);
}

/** Store the state of an attempt, together with the recording handed in, if there is one. */
export async function saveAttempt(a: Attempt, recording?: Recording) {
  if (recording) await putSubmission(a, recording);
  else await putAttempts([a]);
  remember([a]);
  if (a.state !== 'practising') changed();
}

/** Take over attempts from elsewhere (sync). */
export async function mergeIn(incoming: Attempt[], resetAt?: string) {
  if (await mergeStoredAttempts(incoming, resetAt)) lib.attempts = byModel(await allAttempts());
}

export async function removeRecording(id: string, now = new Date()) {
  await deleteRecording(id);
  const owners = attemptList().filter((a) => a.recordingIds.includes(id))
    .map((a) => ({ ...a, recordingIds: a.recordingIds.filter((x) => x !== id), updatedAt: now.toISOString() }));
  if (owners.length) {
    await putAttempts(owners);
    remember(owners);
  }
  changed();
}
