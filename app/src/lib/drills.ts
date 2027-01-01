// Rounds on one mistake: not the same question in other clothes, but the one thing that went wrong, first by itself, then
// next to what it is confused with, at the end as difficult as the person's own level (pure, tested).
import { makeRound, progressionQuestion, type DegreeSettings, type Question } from './degrees';
import { isModel, isPiano, setupFor, type Difficulty, type Drill, type HearingKind, type HearingSetup } from './levels';
import { isGalant } from './galant';
import { isCause, type Cause } from './mistakes';
import { COURSE, FAMILIES, FAMILY_IDS, GROUPS, MODELS, familyOf, groupOf, modelRound, type FamilyId, type ModelId, type ModelQuestion } from './models';
import { shuffle, type Need, type Random } from './need';
import { homeKey } from './phrases';
import { SEQUENCES, type SequenceId } from './sequences';

export const DRILL = 8;
/** So many questions show the thing by itself. */
export const PLAIN = 4;
const ALL = [1, 2, 3, 4, 5, 6, 7], TRIES = 12, PARTNERS = 6;
const GOAL = /^(major|minor)-[1-7]$/;

const KIND: Record<Cause, HearingKind> = {
  oldkey: 'progression', missed: 'goal', wronggoal: 'goal', quality: 'goal', staying: 'goal', shifted: 'progression', chordtone: 'progression', sign: 'progression',
  related: 'chord', way: 'model', name: 'model', variant: 'model', passmodels: 'phrase', passbass: 'progression',
};
/** The exercise in which something is practised. */
export function kindOf(d: Pick<Drill, 'id' | 'kind'>): HearingKind {
  if (isCause(d.id)) return KIND[d.id];
  if (GOAL.test(d.id)) return 'goal';
  return d.kind === 'where' ? 'progression' : d.kind === 'speed' ? 'model' : d.kind;
}

const isModelId = (x: string): x is ModelId => (MODELS as readonly string[]).includes(x);
/** What is in play: the two or three things that get confused. */
const involved = (d: Drill, max: number) => [...new Set([...(isCause(d.id) ? [] : [d.id]), ...d.pairs.slice(0, max).flat()])].filter(Boolean);

function modelsFor(d: Drill, have: readonly ModelId[]): ModelId[] {
  const ids = involved(d, 2), all = [...new Set([...have, ...COURSE])];
  if (d.id === 'way') {
    const own = [...new Set(ids.map((x) => (isModelId(x) ? familyOf(x) : (x as FamilyId))))].filter((f) => FAMILY_IDS.includes(f)), families = own.length > 1 ? own : FAMILY_IDS;
    return families.flatMap((f) => { const known = FAMILIES[f].filter((m) => all.includes(m)); return known.length ? known : FAMILIES[f].slice(0, 1); });
  }
  const models = ids.filter(isModelId);
  if (!models.length) return [...have];
  // the variants of a name belong together
  return d.id === 'variant' ? [...new Set(models.flatMap((m) => (GROUPS[familyOf(m)] as Record<string, readonly ModelId[]>)[groupOf(m)]))] : models;
}

/** What a round on a mistake runs on: the person's own level, narrowed to what matters. */
export function drillSetup(d: Drill, levels: Record<HearingKind, Difficulty>, own: HearingSetup): { kind: HearingKind; level: Difficulty; setup: HearingSetup } {
  const kind = kindOf(d), level = kind === d.kind || (isModel(kind) && isModel(d.kind)) ? d.level : levels[kind], base = setupFor(kind, level, own), s = base.degrees;
  const homes = new Set(involved(d, 3).map((x) => x.match(GOAL)?.[1]).filter(Boolean)), mode = homes.size === 1 ? ([...homes][0] as 'major' | 'minor') : s.mode;
  const degrees = (over: Partial<DegreeSettings>) => ({ kind, level, setup: { ...base, drill: d, degrees: { ...s, kind, ...over } } });
  if (isPiano(kind)) { const models = involved(d, 3).filter(isGalant); return { kind, level, setup: { ...base, drill: d, galant: { ...base.galant!, row: false, ...(models.length > 1 ? { models } : {}) } } }; }
  if (kind === 'goal') return degrees({ mode, degrees: ALL });
  if (kind === 'progression') {
    const deg = { degrees: ALL, modulation: d.id === 'oldkey', mode: d.id === 'oldkey' ? mode : s.mode, length: Math.max(4, s.length) };
    if (d.id === 'passbass') return degrees({ ...deg, inversions: true, sevenths: true, decoration: 'both' });
    if (d.id === 'sign' || Number(d.id) > 7) return degrees({ ...deg, leaps: true, inversions: true });
    if (d.id === 'chordtone') return degrees({ ...deg, inversions: true });
    return degrees(deg);
  }
  if (kind === 'bass' || kind === 'chord') {
    const list = involved(d, 2).map(Number).filter((x) => ALL.includes(x)).slice(0, 4);
    return degrees({ degrees: (list.length > 1 ? list : [...new Set([1, 5, ...list])]).sort((a, b) => a - b) });
  }
  if (kind === 'phrase') {
    const models = involved(d, 6).filter((x): x is SequenceId => (SEQUENCES as readonly string[]).includes(x)).slice(0, 3);
    // the lament ends on the dominant of its own key, so no solo is made of it
    return { kind, level, setup: { ...base, drill: d, phrases: { ...base.phrases, whole: false, ordinary: false, ...(models.length ? { models, form: models.every((x) => x === 'lament') ? 'tutti' as const : 'both' as const } : {}) } } };
  }
  const m = base.models;
  return { kind, level, setup: { ...base, drill: d, models: { ...m, models: modelsFor(d, m.models), bass: false, family: d.id === 'way', tempo: m.tempo === 'fast' ? 'medium' : m.tempo } } };
}

/** The first of some tries that fits, else the last one. */
export function suited<T>(make: () => T, fits: (x: T) => boolean): T {
  let x = make();
  for (let i = 1; i < TRIES && !fits(x); i++) x = make();
  return x;
}
/** Of some tries the one whose bass goes the same way for longest: two questions that differ just where it matters. */
export function alike(make: () => Question, other: Question): Question {
  const same = (x: Question) => { let i = 0; while (i < x.accepted.length && x.accepted[i][0] === other.accepted[i]?.[0]) i++; return i; };
  return Array.from({ length: PARTNERS }, make).reduce((a, b) => (same(b) > same(a) ? b : a));
}

/** Questions of degrees: single ones, progressions, and where they lead. */
export function drillRound(d: Drill, s: DegreeSettings, r: Random = Math.random): Question[] {
  if (s.kind === 'bass' || s.kind === 'chord') {
    const half = (over: Partial<DegreeSettings>) => makeRound({ ...s, ...over }, r, PLAIN);
    // the first ones in one key and in root position
    return [...half({ newKey: false, inversions: false }), ...half({})];
  }
  const minor = () => s.mode === 'minor' || (s.mode === 'both' && r() < 0.5);
  const plain = { ...s, decoration: 'none' as const }, at = (i: number) => (i < PLAIN ? plain : s);
  if (d.id === 'oldkey' || s.kind === 'goal') {
    const goals = involved(d, 3).filter((x) => GOAL.test(x));
    const need = (home: { minor: boolean }): Need => { const own = goals.filter((g) => g.startsWith(home.minor ? 'minor' : 'major')); return own.length ? Object.fromEntries(ALL.map((x) => { const g = `${home.minor ? 'minor' : 'major'}-${x}`; return [g, own.includes(g) ? 1 : own.length > 1 ? 0 : 0.15]; })) : {}; };
    // each half stays in one key, so that the old 1 can be held
    return [0, 1].flatMap((half) => {
      const home = homeKey(minor(), r), own = at(half * PLAIN), set = { ...own, length: Math.min(own.length, 6) }, away = () => progressionQuestion(home, set, true, r, need(home)), stays = () => progressionQuestion(home, { ...set, modulation: true }, false, r);
      if (d.id === 'oldkey' && !half) return Array.from({ length: PLAIN }, () => ({ ...away(), told: true }));
      const first = away(), few = d.id === 'wronggoal' || d.id === 'quality' || GOAL.test(d.id);
      return shuffle([first, alike(stays, first), away(), few || d.id === 'oldkey' ? away() : stays()], r);
    });
  }
  const home = homeKey(minor(), r), id = Number(d.id), wanted = involved(d, 2).map(Number).filter((x) => x > 0);
  return Array.from({ length: DRILL }, (_, i) => {
    const key = i < PLAIN || !s.newKey ? home : homeKey(minor(), r), length = Math.min(Math.max(s.length, 4), 3 + Math.floor(i / 2));
    const fits = (q: Question) => {
      const bass = q.accepted.map(([x]) => x);
      if (d.id === 'chordtone') return q.chordDegrees!.some((x) => x.shape !== 'root' && x.shape !== 'seventh');
      if (d.id === 'sign') return bass.some((x) => x > 10);
      // at first the 1 comes back on the way, to count from again
      if (d.id === 'shifted') return i >= PLAIN || bass.slice(1, -1).includes(1);
      return !id || (bass.includes(id) && (i >= PLAIN || wanted.length < 2 || bass.includes(wanted.find((x) => x !== id)!) || r() < 0.5));
    };
    return suited(() => progressionQuestion(key, { ...(d.id === 'passbass' ? s : at(i)), modulation: false, length }, false, r), fits);
  });
}

/** Satzmodelle that get confused, first as they are, then as the level has them. */
export function drillModels(s: HearingSetup, r: Random = Math.random): ModelQuestion[] {
  const { mode, newKey } = s.degrees;
  return [...modelRound({ ...s.models, lead: false, chromatic: false }, mode, false, r, PLAIN), ...modelRound(s.models, mode, newKey, r, DRILL - PLAIN)];
}
