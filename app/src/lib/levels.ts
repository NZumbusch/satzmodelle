// Levels of the listening exercises: ready-made choices, or the person's own (pure, tested).
import type { DegreeSettings } from './degrees';
import { DEFAULT_MIX, type MixSettings } from './mix';
import { COURSE, MODELS, type ModelId, type ModelSettings, type Tempo } from './models';
import { GALANT, type GalantSettings } from './galant';
import { DEFAULT_PHRASES, type PhraseSettings } from './phrases';
import { COMMON, VIVALDI } from './sequences';
import type { Style } from './style';

export type HearingKind = DegreeSettings['kind'];
export const KINDS: HearingKind[] = ['bass', 'chord', 'progression', 'model', 'galant', 'special', 'speed', 'goal', 'where', 'phrase'];
/** Exercises on the Satzmodelle, and on passages. */
export const isModel = (k: HearingKind): k is 'model' | 'speed' => k === 'model' || k === 'speed';
export const isPassage = (k: HearingKind): k is 'phrase' | 'where' => k === 'phrase' || k === 'where';
/** Classical piano music: models, or special chords. */
export const isPiano = (k: HearingKind): k is 'galant' | 'special' => k === 'galant' || k === 'special';
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert', 'own'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** Progressions and Satzmodelle have a fourth level, with diminutions. */
export const levelsOf = (k: HearingKind) => DIFFICULTIES.filter((x) => (k === 'goal' || isPiano(k) ? x !== 'own' : x !== 'expert' || k === 'progression' || isModel(k)));
export const DEFAULT_LEVELS: Record<HearingKind, Difficulty> = { bass: 'easy', chord: 'easy', progression: 'easy', model: 'easy', galant: 'easy', special: 'easy', speed: 'easy', phrase: 'easy', where: 'easy', goal: 'easy' };

/** A round on one mistake: a cause from mistakes.ts, or something that was asked. */
export interface Drill { id: string; /** the exercise in which it showed, and its level */ kind: HearingKind; level: Difficulty; /** right, given instead; most frequent first */ pairs: [string, string][] }

/** Everything a round needs. */
export interface HearingSetup {
  drill?: Drill;
  /** missing: baroque */
  style?: Style;
  /** models or special chords of the classical style */
  galant?: GalantSettings;
  degrees: DegreeSettings;
  models: ModelSettings;
  phrases: PhraseSettings & { tempo: Tempo };
  mix: MixSettings;
}

const ALL = [1, 2, 3, 4, 5, 6, 7];
const DEGREES: Record<'bass' | 'chord' | 'progression' | 'goal', Partial<Record<Difficulty, Partial<DegreeSettings>>>> = {
  bass: { easy: {}, medium: { degrees: ALL }, hard: { degrees: ALL, mode: 'both', newKey: true } },
  chord: { easy: {}, medium: { degrees: [1, 2, 4, 5, 6], mode: 'both' }, hard: { degrees: ALL, mode: 'both', newKey: true, inversions: true } },
  progression: {
    easy: { length: 3 }, medium: { degrees: [1, 2, 4, 5, 6], mode: 'both' },
    hard: { degrees: ALL, mode: 'both', newKey: true, inversions: true, length: 5, modulation: true, leaps: true },
    expert: { degrees: ALL, mode: 'both', newKey: true, inversions: true, length: 8, modulation: true, sevenths: true, decoration: 'both', leaps: true },
  },
  goal: {
    easy: { degrees: [1, 2, 4, 5, 6], length: 5, modulation: true }, medium: { degrees: ALL, mode: 'both', newKey: true, length: 5, inversions: true, modulation: true },
    hard: { degrees: ALL, mode: 'both', newKey: true, length: 6, inversions: true, sevenths: true, modulation: true, decoration: 'upper' },
    expert: { degrees: ALL, mode: 'both', newKey: true, length: 6, inversions: true, sevenths: true, modulation: true, decoration: 'both', leaps: true },
  },
};
const BASE: DegreeSettings = { kind: 'bass', degrees: [1, 4, 5], mode: 'major', newKey: false, inversions: false, length: 4, modulation: false };

/** Where only the bass as a whole is asked: two or three for each of its ways. */
const SIMPLE: ModelId[] = ['fauxbourdon', 'down76', 'fifths2', 'up56', 'monte', 'fifths7', 'fifths65', 'parallel', 'fifthsUp', 'risingFifths'];

/** Classical models: from four well-known ones to three in a row. */
const GALANT_LEVELS: Record<Exclude<Difficulty, 'own'>, GalantSettings> = {
  easy: { models: ['romanesca', 'prinner', 'fonte', 'monte'], dress: 'simple', context: false, quarter: 0.6 },
  medium: { models: ['romanesca', 'doremi', 'meyer', 'prinner', 'fonte', 'monte', 'ponte', 'quiescenza'], dress: 'simple', context: true, quarter: 0.5 },
  hard: { models: [...GALANT], dress: 'rich', context: true, quarter: 0.46 },
  expert: { models: [...GALANT], dress: 'rich', context: true, row: true, quarter: 0.42 },
};

const HARD_CHORDS: GalantSettings['models'] = ['neapolitan', 'italian', 'german', 'french', 'diminished', 'applied', 'minorfour'];
/** Special chords: three that are far from the key, then those that are closer to it and the kinds of the augmented sixth. */
const SPECIAL_LEVELS: typeof GALANT_LEVELS = {
  easy: { models: ['neapolitan', 'augmented', 'diminished'], dress: 'simple', context: true, quarter: 0.6 },
  medium: { models: ['neapolitan', 'augmented', 'diminished', 'applied', 'minorfour'], dress: 'simple', context: true, quarter: 0.5 },
  hard: { models: HARD_CHORDS, dress: 'rich', context: true, quarter: 0.46 },
  expert: { models: HARD_CHORDS, dress: 'rich', context: true, row: true, quarter: 0.42 },
};

/** The settings of a round. The own choice is never changed by a level. */
export function setupFor(kind: HearingKind, level: Difficulty, own: HearingSetup): HearingSetup {
  // against the clock only the name is asked
  if (level === 'own') return kind === 'speed' || (kind === 'model' && own.models.hidden) ? { ...own, models: { ...own.models, bass: false } } : own;
  const degrees = { ...BASE, ...(isModel(kind) || isPassage(kind) || isPiano(kind) ? {} : DEGREES[kind][level]), kind, ...(kind === 'progression' && own.degrees.leaps ? { leaps: true } : {}) };
  if (level !== 'easy') Object.assign(degrees, isModel(kind) || isPassage(kind) || isPiano(kind) ? { mode: 'both', newKey: level !== 'medium' } : {});
  const byLevel = <T>(easy: T, medium: T, hard: T) => ({ easy, medium, hard, expert: hard })[level];
  return {
    ...(own.style ? { style: own.style } : {}), ...(isPiano(kind) ? { galant: (kind === 'special' ? SPECIAL_LEVELS : GALANT_LEVELS)[level] } : {}),
    degrees,
    // hard to recognise because of the figures, not because of the tempo
    models: level === 'expert' ? { models: [...MODELS], bass: false, tempo: 'medium', hidden: true, chromatic: true } : byLevel<ModelSettings>(
      { models: SIMPLE, family: true, bass: false, tempo: kind === 'speed' ? 'medium' : 'slow' },
      { models: [...COURSE, 'fifthsUp'], bass: kind === 'model', tempo: 'medium', ...(kind === 'speed' ? { family: true } : {}) },
      { models: [...MODELS], bass: kind === 'model', tempo: 'fast', lead: true, chromatic: true },
    ),
    phrases: byLevel<HearingSetup['phrases']>(
      { ...DEFAULT_PHRASES, ordinary: false, tempo: 'slow' },
      { form: 'both', models: [...COMMON], decoration: 'upper', ordinary: true, tempo: 'medium' },
      { form: 'both', models: [...VIVALDI], decoration: 'both', ordinary: true, whole: true, foreign: true, tempo: 'fast' },
    ),
    // held chords are balanced as they always were; figures sound like a recording
    mix: level === 'expert' ? { ...DEFAULT_MIX, bass: 'recording', dynamics: true, continuo: 'mixed' } : kind === 'progression' || kind === 'goal' ? DEFAULT_MIX : byLevel<MixSettings>(DEFAULT_MIX, { ...DEFAULT_MIX, bass: 'recording', dynamics: true }, { ...DEFAULT_MIX, bass: 'mixed', dynamics: true, continuo: 'mixed' }),
  };
}

/** The next level of an exercise. */
export function harder(level: Difficulty, kind: HearingKind): Difficulty | undefined {
  const next = levelsOf(kind)[levelsOf(kind).indexOf(level) + 1];
  return next === 'own' ? undefined : next;
}
