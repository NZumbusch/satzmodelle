// Ordinary rounds that lean towards what went wrong, without saying so: more of it, in pairs that differ just where the
// mistake was, a little easier while it goes wrong often and a little harder once it goes better (pure, tested).
import { ROUND, makeRound, progressionQuestion, type DegreeSettings, type Question } from './degrees';
import { alike, suited } from './drills';
import { isModel, type HearingKind } from './levels';
import type { Cause } from './mistakes';
import { FAMILY_IDS, MODELS, familyOf, type ModelId } from './models';
import { STRENGTH, shuffle, type Need, type Random } from './need';
import { goalId } from './phrases';
import { better, plan } from './plan';
import type { HearingRound } from './rounds';
import { needs } from './weak';

/** One cause to work on: how often it goes wrong lately, 0–1, and what was confused. */
export interface Tuned { id: Cause; share: number; pairs: [string, string][] }

const KEYS: Cause[] = ['oldkey', 'missed', 'wronggoal', 'quality', 'staying'], LINE: Cause[] = ['shifted', 'chordtone', 'sign'];
/** Above: a step easier. Below: a step harder. */
const OFTEN = 0.6, SELDOM = 0.35;
/** At most so many questions of a round are made for a mistake; the rest stays a surprise. */
const MOST = 4;

const causes = (rounds: HearingRound[], among: Cause[]): Tuned[] => plan(rounds, 30).filter((x) => among.includes(x.drill.id as Cause)).map((x) => ({ id: x.drill.id as Cause, share: x.share, pairs: x.drill.pairs }));

/** Weights for an exercise: its own weak spots, and what the other exercises have shown. */
export function tunedNeed(rounds: HearingRound[], kind: HearingKind, family = false): Need {
  const need = needs(rounds, kind);
  const more = (id: string, share: number) => { need[id] = Math.max(need[id] ?? 0, 1 + STRENGTH * Math.min(1, share)); };
  if (kind === 'progression' || kind === 'goal' || kind === 'where')
    for (const x of causes(rounds, KEYS)) {
      more(x.id === 'staying' ? 'home' : 'away', x.share);
      for (const id of x.pairs.slice(0, 2).flat()) if (id && id !== 'home') more(id, x.share);
    }
  if (isModel(kind) || kind === 'phrase')
    for (const x of causes(rounds, ['way', 'name', 'variant'])) for (const id of x.pairs.slice(0, 2).flat()) {
      const model = (MODELS as readonly string[]).includes(id);
      // what the bass does and which model it is are learnt from one another
      if (family) { if (model) more(familyOf(id as ModelId), x.share); else if ((FAMILY_IDS as string[]).includes(id)) more(id, x.share); }
      else if (model) more(id, x.share);
    }
  return need;
}

/** What a round of progressions works on, the most frequent first; what has just become better is asked once more. */
export function tunesOf(rounds: HearingRound[], s: DegreeSettings): Tuned[] {
  const fits = (id: Cause) => KEYS.includes(id) ? s.kind === 'goal' || s.modulation : s.kind === 'progression' && (id === 'chordtone' ? s.inversions : id === 'sign' ? !!s.leaps : LINE.includes(id));
  const now = causes(rounds, [...KEYS, ...LINE]).filter((x) => fits(x.id)).slice(0, 2);
  return [...now, ...better(rounds).filter((x) => fits(x.id) && !now.some((y) => y.id === x.id)).slice(0, 1).map((x) => ({ id: x.id, share: x.now, pairs: [] }))];
}

/** Nothing the level does not have, but one step up or down in it. */
function fitted(s: DegreeSettings, share: number): DegreeSettings {
  if (share >= OFTEN) return { ...s, decoration: s.decoration === 'both' ? 'upper' : 'none' };
  return share < SELDOM ? { ...s, length: Math.max(s.length, Math.min(6, s.length + 1)) } : s;
}

/** Another question that puts the same thing to the test: with the same beginning where the key matters, else with the same trap. */
export function partner(q: Question, x: Tuned, s: DegreeSettings, r: Random = Math.random): Question {
  const set = fitted(s, x.share), home = q.phrase!.key, id = (g: number) => goalId(home.minor, g - 1);
  if (KEYS.includes(x.id)) {
    const confused = x.id === 'wronggoal' || x.id === 'quality';
    // next to one that leaves one that stays, and the other way round; next to a goal the one it is taken for
    const others = x.pairs.filter((p) => p.includes(id(q.target))).flat().filter((g) => g !== id(q.target) && g !== 'home');
    const wanted = confused ? others : x.pairs.slice(0, 2).map(([g]) => g), away = confused || !q.target;
    const need: Need = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((g) => [id(g), wanted.includes(id(g)) ? 1 : confused && g === q.target ? 0 : 0.05]));
    return alike(() => progressionQuestion(home, { ...set, modulation: true }, away, r, need), q);
  }
  return suited(() => progressionQuestion(home, { ...set, modulation: false }, false, r), (y) => {
    const bass = y.accepted.map(([d]) => d);
    if (x.id === 'chordtone') return y.chordDegrees!.filter((c) => c.shape !== 'root' && c.shape !== 'seventh').length > (x.share < SELDOM ? 1 : 0);
    if (x.id === 'sign') return bass.some((d) => d > 10);
    // without the 1 on the way there is nothing to count from again
    return !bass.slice(1, -1).includes(1);
  });
}

/** An ordinary round, some of whose questions are made for the mistakes of the last ones. */
export function tunedRound(s: DegreeSettings, rounds: HearingRound[], r: Random = Math.random, n = ROUND): Question[] {
  const list = makeRound(s, r, n, tunedNeed(rounds, s.kind));
  if (s.kind !== 'progression' && s.kind !== 'goal') return list;
  const taken = new Set<number>();
  let left = MOST;
  for (const x of tunesOf(rounds, s)) {
    const confused = x.id === 'wronggoal' || x.id === 'quality';
    for (let k = Math.min(left, x.share < 0.25 ? 1 : x.share < 0.5 ? 2 : 3); k > 0; k--) {
      // a question, and its partner at least two later, so that nobody compares them side by side
      const pairs = list.flatMap((q, i) => list.map((_, j) => [i, j]).filter(([, j]) => j >= i + 2 && j <= i + 5 && !taken.has(i) && !taken.has(j) && (!confused || q.target)));
      if (!pairs.length) break;
      const [i, j] = shuffle(pairs, r)[0];
      list[j] = partner(list[i], x, s, r);
      if (KEYS.includes(x.id)) taken.add(i);
      taken.add(j);
      left--;
    }
  }
  return list;
}
