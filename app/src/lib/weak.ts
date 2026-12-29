// Weak spots in listening: which degrees, models and situations go wrong (pure, tested).
import { KINDS, isModel, type Difficulty, type HearingKind } from './levels';
import { PRIOR, STRENGTH, type Need } from './need';
import { meanTime, sum, type HearingRound, type RoundItem } from './rounds';

/** Older rounds count less and less, so that progress shows soon. */
const FADE = 0.85, LAST = 20;
/** The assumption for something new counts as this many answers. */
const PRIOR_N = 2;

const latest = (rounds: HearingRound[]) => [...rounds].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, LAST);

/** Weights from earlier rounds. Models by ear and against the clock share their experience. */
export function needs(rounds: HearingRound[], kind: HearingKind): Need {
  const n: Record<string, number> = {}, wrong: Record<string, number> = {};
  const add = (to: Record<string, number>, id: string, x: number) => (to[id] = (to[id] ?? 0) + x);
  const own = latest(rounds.filter((r) => r.kind === kind || (isModel(r.kind) && isModel(kind))));
  own.forEach((r, age) => {
    const w = FADE ** age;
    for (const x of r.items) {
      add(n, x.id, x.n * w);
      add(wrong, x.id, (x.n - x.ok) * w);
      // what it is mistaken for comes along: the two are learnt by comparing them
      for (const [id, k] of Object.entries(x.mixed)) add(wrong, id, (k * w) / 2);
    }
  });
  const items = sum(own.filter((r) => r.kind === 'speed')), mean = meanTime(items);
  const out: Need = {};
  for (const id of Object.keys(wrong)) {
    const share = Math.min(1, (wrong[id] + PRIOR * PRIOR_N) / ((n[id] ?? 0) + PRIOR_N));
    const own = meanTime(items.filter((x) => x.id === id));
    // right, but slower than the others
    const slow = mean && own ? Math.min(0.5, Math.max(0, own / mean - 1)) : 0;
    out[id] = 1 + STRENGTH * share + slow;
  }
  return out;
}

/* ---------------------------------------------------------------- what to show */

export interface WeakSpot { kind: HearingKind; item: RoundItem; /** share of errors, 0–1, recent rounds first */ share: number; /** where it was asked last */ level: Difficulty; /** a situation (minor, solo …), not something asked; then what it is compared with */ than?: RoundItem }

/** Pairs of situations that are compared. */
export const SITUATIONS: [string, string][] = [['major', 'minor'], ['tutti', 'solo'], ['root', 'inverted']];
const ENOUGH = 4, WEAK = 0.25, GAP = 0.15, GAP_N = 8;

/** The weakest spots of all exercises; only where there are enough answers to say so. */
export function weakSpots(rounds: HearingRound[], max = 5): WeakSpot[] {
  const out: WeakSpot[] = [];
  for (const kind of KINDS) {
    const own = latest(rounds.filter((r) => r.kind === kind));
    const faded = (id: string, of: (r: HearingRound) => RoundItem[]) => {
      let n = 0, wrong = 0;
      own.forEach((r, age) => { for (const x of of(r)) if (x.id === id) { n += x.n * FADE ** age; wrong += (x.n - x.ok) * FADE ** age; } });
      return n ? wrong / n : 0;
    };
    for (const item of sum(own)) {
      const share = faded(item.id, (r) => r.items);
      if (item.n >= ENOUGH && share >= WEAK) out.push({ kind, item, share, level: own.find((r) => r.items.some((x) => x.id === item.id))!.level });
    }
    const by = situations(own);
    for (const pair of SITUATIONS) {
      const [a, b] = pair.map((id) => by.find((x) => x.id === id));
      if (!a || !b || a.n < GAP_N || b.n < GAP_N) continue;
      const [good, bad] = a.ok / a.n >= b.ok / b.n ? [a, b] : [b, a];
      const share = faded(bad.id, (r) => r.by ?? []);
      if (good.ok / good.n - bad.ok / bad.n >= GAP && share >= WEAK) out.push({ kind, item: bad, share, level: own.find((r) => r.by?.some((x) => x.id === bad.id))!.level, than: good });
    }
  }
  // few answers say less
  const weight = (x: WeakSpot) => x.share * (x.item.n / (x.item.n + 3));
  return out.sort((a, b) => weight(b) - weight(a)).slice(0, max);
}

/** Answers per situation: major and minor, tutti and solo, root position and inversion. */
export const situations = (rounds: HearingRound[]): RoundItem[] => sum(rounds.map((r) => ({ ...r, items: r.by ?? [] })));
