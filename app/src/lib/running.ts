// The listening round that is under way, so that it can go on after a call, a closed app or a look at something else.
// Only on this device; what was answered is in the history anyway.
import type { Difficulty, HearingKind, HearingSetup } from './levels';

interface Head { kind: HearingKind; level: Difficulty; setup: HearingSetup; id: string; startedAt: string }
interface State { answers: unknown[]; plays: number[]; back: number[]; followed: number[]; at: number; checked: boolean; of: number }
export type Run = Head & State & { list: unknown[] };

const KEY = 'satzmodelle.round.v1';
const PARTS = { head: `${KEY}.head`, state: `${KEY}.state`, list: `${KEY}.list` };

/** Stores what is given; the questions are large and seldom change. */
export function saveRun(x: Head | State, list?: unknown[]) {
  try {
    if ('kind' in x) localStorage.removeItem(PARTS.state);
    localStorage.setItem('kind' in x ? PARTS.head : PARTS.state, JSON.stringify(x));
    if (list) localStorage.setItem(PARTS.list, JSON.stringify(list));
  } catch {
    // no room: then this round cannot be continued
    dropRun();
  }
}
export function dropRun() {
  try { for (const k of Object.values(PARTS)) localStorage.removeItem(k); } catch { /* nothing was stored */ }
}
/** What can be told without reading the questions. */
export function runAhead(): (Head & State) | null {
  try {
    const [head, state] = [PARTS.head, PARTS.state].map((k) => JSON.parse(localStorage.getItem(k) ?? 'null'));
    return head && state && localStorage.getItem(PARTS.list) && (state.at || state.checked || state.plays.some(Boolean)) ? { ...head, ...state } : null;
  } catch { return null; }
}
export function readRun(): Run | null {
  const run = runAhead();
  try {
    const list = JSON.parse(localStorage.getItem(PARTS.list) ?? 'null');
    return run && Array.isArray(list) && list.length === run.of && run.answers.length === run.of ? { ...run, list } : null;
  } catch { return null; }
}
