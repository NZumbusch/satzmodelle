// The running session: which exercise is open, its attempt, and what happens next.
// Rules of a single attempt are in attempt.ts, the order of the session in session.ts.
import * as rules from './attempt';
import { attemptById, attemptList, saveAttempt } from './attempts.svelte';
import { getSession, putSession } from './db';
import { pieceInfo } from './library';
import { advance, avoidFirst, dropMissing, isOver, postpone, recentlyAbandoned } from './session';
import { lib } from './state.svelte';
import type { Take } from './recorder.svelte';
import type { Attempt, Conditions, HintId, PracticeSession, Rating, SessionKind, Tempo } from './types';

export const practice = $state<{ session: PracticeSession | null; attempt: Attempt | null }>({ session: null, attempt: null });

/** The stored session can be continued. */
export const canResume = () => !!practice.session && !isOver(practice.session);

async function setSession(s: PracticeSession | null) {
  practice.session = s;
  await putSession(s ? $state.snapshot(s) : null);
}

async function setAttempt(a: Attempt, take?: Take) {
  await saveAttempt(a, take && { id: take.id, modelId: a.modelId, at: take.at, mime: take.mime, duration: take.duration, blob: take.blob });
  practice.attempt = a;
}

/** App start: whatever was running when the app was closed is over; the rest can be continued. */
export async function restoreSession() {
  for (const a of attemptList().filter((x) => x.state === 'practising')) await saveAttempt(rules.abandon(a, new Date(a.updatedAt)));
  let s = (await getSession()) ?? null;
  if (!s) return;
  const was = s.current ? attemptById(s.current) : undefined;
  if (s.current) s = !was || was.state === 'abandoned' ? postpone(s) : advance(s);
  s = dropMissing(s, (id) => lib.byId.has(id));
  await setSession(isOver(s) ? null : s);
}

export async function startSession(o: { kind: SessionKind; ids: string[]; conditions?: Conditions; tempo?: Tempo | 'any' }) {
  // an exercise that was left unfinished must not simply come back first
  const ids = avoidFirst(o.ids, recentlyAbandoned(attemptList()));
  practice.attempt = null;
  await setSession({ kind: o.kind, ids, conditions: { ...(o.conditions ?? rules.NO_CONDITIONS) }, tempo: o.tempo ?? 'any', pos: 0, done: [], current: null });
}

let opening: Promise<void> | null = null;
/** Start the attempt at the current exercise, unless it is already running. */
export function openExercise(): Promise<void> {
  opening ??= begin().finally(() => (opening = null));
  return opening;
}

async function begin() {
  let s = practice.session;
  if (!s || s.current) return;
  s = dropMissing($state.snapshot(s), (id) => lib.byId.has(id));
  const m = lib.byId.get(s.ids[s.pos]);
  if (!m) { await setSession(s); return; }
  const a = rules.startAttempt({ modelId: m.id, info: pieceInfo(m, lib.catMap.get(m.category)), kind: s.kind, conditions: s.conditions });
  await setAttempt(a);
  await setSession({ ...s, current: a.id });
}

async function change(f: (a: Attempt) => Attempt) {
  const a = practice.attempt && $state.snapshot(practice.attempt);
  if (!a) return;
  const b = f(a);
  if (b === a) return;
  practice.attempt = b; // at once: the next tap must see it
  await saveAttempt(b);
}

export const openHint = (h: HintId) => change((a) => rules.openHint(a, h));
export const countPlay = () => change((a) => rules.countPlay(a));
export const giveUp = () => change((a) => rules.giveUp(a));
export const rate = (r: Rating) => change((a) => rules.rate(a, r));

/** Returns the number of the recording. */
export function countTake(): number {
  void change((a) => rules.countTake(a));
  return practice.attempt?.takeCount ?? 0;
}

/** Throws if it could not be stored; then nothing has changed. */
export async function submit(take: Take | null) {
  const a = practice.attempt && $state.snapshot(practice.attempt);
  if (!a || a.state !== 'practising') return;
  await setAttempt(rules.submit(a, take?.id ?? null), take ?? undefined);
}

/** On to the next exercise (or the summary). */
export async function next() {
  if (!practice.session || opening) return;
  practice.attempt = null;
  await setSession(advance($state.snapshot(practice.session)));
}

export async function skip() {
  await change((a) => rules.skip(a));
  await next();
}

/** The practice screen is left: an unfinished exercise is over, the rest of the session stays. */
export async function leave() {
  const s = practice.session && $state.snapshot(practice.session);
  if (!s || !practice.attempt) return;
  const unfinished = practice.attempt.state === 'practising';
  if (unfinished) await change((a) => rules.abandon(a));
  practice.attempt = null;
  await setSession(unfinished ? postpone(s) : advance(s));
}

export const clearSession = () => { practice.attempt = null; return setSession(null); };
