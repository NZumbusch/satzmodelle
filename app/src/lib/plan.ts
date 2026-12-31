// What to practise next, what has become better, and how secure each exercise is: the answers of "Fortschritt" (pure, tested).
import { kindOf } from './drills';
import { KINDS, isModel, type Difficulty, type Drill, type HearingKind } from './levels';
import { CAUSES, isCause, whyOf, type Cause } from './mistakes';
import { mixedUp, type HearingRound, type RoundItem } from './rounds';
import { weakSpots } from './weak';

const FADE = 0.85, LAST = 30, ENOUGH = 3, TWICE = 2, WEAK = 0.25;
/** A cause says more than the thing it happened to. */
const CAUSE = 1.3;

export interface Next { drill: Drill; /** wrong of all occasions lately */ wrong: number; n: number; /** exercises in which it showed, latest first */ kinds: HearingKind[]; weight: number; /** share of errors, 0–1, recent rounds first */ share: number; /** something asked: what it was mistaken for */ item?: RoundItem }

const newest = (rounds: HearingRound[]) => [...rounds].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
interface Seen { r: HearingRound; x: RoundItem }
const seen = (rounds: HearingRound[], id: Cause): Seen[] => rounds.flatMap((r) => whyOf(r).filter((x) => x.id === id).map((x) => ({ r, x })));

function next(id: Cause, list: Seen[]): Next | null {
  let n = 0, wrong = 0, all = 0, bad = 0;
  const pairs: Record<string, number> = {};
  list.forEach(({ x }, age) => {
    const w = FADE ** age;
    n += x.n * w; wrong += (x.n - x.ok) * w; all += x.n; bad += x.n - x.ok;
    for (const [k, c] of Object.entries(x.mixed)) pairs[k] = (pairs[k] ?? 0) + c * w;
  });
  if (all < ENOUGH || bad < TWICE || wrong / n < WEAK) return null;
  // only where it went wrong, and the last rounds in which it did
  const own = list.filter(({ x }) => x.ok < x.n), kinds = [...new Set(own.map(({ r }) => r.kind))];
  return {
    drill: { id, kind: own[0].r.kind, level: own[0].r.level, pairs: Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k.split('>') as [string, string]) },
    wrong: bad, n: all, kinds, share: wrong / n, weight: CAUSE * (wrong / n) * (all / (all + ENOUGH)),
  };
}

const GOALS = /^(major|minor)-/, TO: Cause[] = ['oldkey', 'missed', 'wronggoal', 'quality'];

/** The few things that bring most: causes first, then single degrees, chords and models. */
export function plan(rounds: HearingRound[], max = 3): Next[] {
  const list = newest(rounds).slice(0, LAST), causes = CAUSES.flatMap((id) => next(id, seen(list, id)) ?? []), have = new Set<string>(causes.map((x) => x.drill.id));
  const items = weakSpots(list, 20).filter((x) => !x.than && x.item.id !== 'home' && x.item.id !== 'away' && !(
    // already said by a cause
    (GOALS.test(x.item.id) && TO.some((c) => have.has(c))) || (isModel(x.kind) && ['way', 'name', 'variant'].some((c) => have.has(c)))
    || (x.kind === 'chord' && have.has('related')) || (x.kind === 'phrase' && have.has('passmodels'))))
    .map((x): Next => ({
      drill: { id: x.item.id, kind: x.kind, level: x.level, pairs: mixedUp(x.item).slice(0, 3).map(([k]) => [x.item.id, k]) },
      wrong: x.item.n - x.item.ok, n: x.item.n, kinds: [x.kind], share: x.share, weight: x.share * (x.item.n / (x.item.n + ENOUGH)), item: x.item,
    }));
  // the same degree in two exercises, or two causes practised the same way with the same pair, once
  const out: Next[] = [];
  for (const x of [...causes, ...items].sort((a, b) => b.weight - a.weight)) if (!out.some((y) => y.drill.id === x.drill.id && kindOf(y.drill) === kindOf(x.drill))) out.push(x);
  return out.slice(0, max);
}

/** What went wrong often and hardly does any more. */
export function better(rounds: HearingRound[]): { id: Cause; before: number; now: number }[] {
  return CAUSES.flatMap((id) => {
    const list = seen(newest(rounds), id);
    let i = 0, n = 0, bad = 0;
    while (i < list.length && n < 5) { n += list[i].x.n; bad += list[i].x.n - list[i].x.ok; i++; }
    const old = list.slice(i, i + LAST), oldN = old.reduce((a, { x }) => a + x.n, 0), before = old.reduce((a, { x }) => a + x.n - x.ok, 0) / oldN;
    return n >= 5 && oldN >= 4 && before - bad / n >= 0.25 && bad / n <= 0.2 ? [{ id, before, now: bad / n }] : [];
  });
}

/** What went wrong most in one round, if it did more than once. */
export function mainCause(r: HearingRound): Next | null {
  const found = CAUSES.flatMap((id) => next(id, seen([r], id)) ?? []).sort((a, b) => b.wrong - a.wrong || b.weight - a.weight)[0];
  return found && !(r.drill && isCause(r.drill) && r.drill === found.drill.id) ? found : null;
}

export type State = 'secure' | 'shaky' | 'insecure' | 'new';
export interface Standing { kind: HearingKind; level: Difficulty; state: State; /** share right in the last rounds of this level */ share: number; /** compared with the rounds before: points up or down, null: nothing to compare */ trend: 'up' | 'down' | 'same' | null; rounds: HearingRound[] }
const FEW = 3, MOVE = 0.1;
/** Every exercise done so far, at the level it was done last. Rounds on one mistake are left out: they are meant to be hard. */
export function standings(rounds: HearingRound[]): Standing[] {
  return KINDS.flatMap((kind) => {
    const all = newest(rounds.filter((r) => r.kind === kind && !r.drill && r.n));
    if (!all.length) return [];
    const same = all.filter((r) => r.level === all[0].level), of = (l: HearingRound[]) => { const n = l.reduce((a, r) => a + r.n, 0); return { n, share: n ? l.reduce((a, r) => a + r.ok, 0) / n : 0 }; };
    const now = of(same.slice(0, FEW)), then = of(same.slice(FEW, 2 * FEW)), by = now.share - then.share;
    return [{ kind, level: all[0].level, share: now.share, state: now.n < 5 ? 'new' : now.share >= 0.85 ? 'secure' : now.share >= 0.6 ? 'shaky' : 'insecure', trend: !then.n || now.n < 5 ? null : by >= MOVE ? 'up' : by <= -MOVE ? 'down' : 'same', rounds: all }];
  });
}
