// The listening round that is under way, so that it can go on after a call, a closed app or a look at something else.
// One per style: a baroque and a classical round do not know of each other.
// Only on this device; what was answered is in the history anyway.
import type { Difficulty, HearingKind, HearingSetup } from './levels';
import { STYLES, type Style } from './style';

interface Head { kind: HearingKind; level: Difficulty; setup: HearingSetup; id: string; startedAt: string }
interface State { answers: unknown[]; plays: number[]; back: number[]; followed: number[]; at: number; checked: boolean; of: number }
export type Run = Head & State & { list: unknown[] };

const KEY = 'satzmodelle.round.v1';
const parts = (s: Style) => { const k = s === 'baroque' ? KEY : `${KEY}.${s}`; return { head: `${k}.head`, state: `${k}.state`, list: `${k}.list` }; };

/** Stores what is given; the questions are large and seldom change. */
export function saveRun(s: Style, x: Head | State, list?: unknown[]) {
  const p = parts(s);
  try {
    if ('kind' in x) localStorage.removeItem(p.state);
    localStorage.setItem('kind' in x ? p.head : p.state, JSON.stringify(x));
    if (list) localStorage.setItem(p.list, JSON.stringify(list));
  } catch {
    // no room: then this round cannot be continued
    dropRun(s);
  }
}
/** Without a style: of all styles. */
export function dropRun(s?: Style) {
  try { for (const x of s ? [s] : STYLES) for (const k of Object.values(parts(x))) localStorage.removeItem(k); } catch { /* nothing was stored */ }
}
/** There was one place for all styles at first: a round of another style moves to its own. */
function sortOut() {
  const from = parts('baroque'), style = (JSON.parse(localStorage.getItem(from.head) ?? 'null') as Head | null)?.setup.style;
  if (!style || style === 'baroque') return;
  const to = parts(style);
  for (const k of ['head', 'state', 'list'] as const) {
    const x = localStorage.getItem(from[k]);
    localStorage.removeItem(from[k]);
    if (x !== null) localStorage.setItem(to[k], x);
  }
}
/** What can be told without reading the questions. */
export function runAhead(s: Style): (Head & State) | null {
  try {
    sortOut();
    const p = parts(s);
    const [head, state] = [p.head, p.state].map((k) => JSON.parse(localStorage.getItem(k) ?? 'null'));
    return head && state && localStorage.getItem(p.list) && (state.at || state.checked || state.plays.some(Boolean)) ? { ...head, ...state } : null;
  } catch { return null; }
}
export function readRun(s: Style): Run | null {
  const run = runAhead(s);
  try {
    const list = JSON.parse(localStorage.getItem(parts(s).list) ?? 'null');
    return run && Array.isArray(list) && list.length === run.of && run.answers.length === run.of ? { ...run, list } : null;
  } catch { return null; }
}
