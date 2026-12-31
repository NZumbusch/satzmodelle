// Levels of the listening exercises: ready-made choices, or the person's own (pure, tested).
import type { DegreeSettings } from './degrees';
import { DEFAULT_MIX, type MixSettings } from './mix';
import { DEFAULT_MODELS, MODELS, type ModelSettings, type Tempo } from './models';
import { DEFAULT_PHRASES, type PhraseSettings } from './phrases';
import { SEQUENCES, WEIGHT } from './sequences';

export type HearingKind = DegreeSettings['kind'];
export const KINDS: HearingKind[] = ['bass', 'chord', 'progression', 'model', 'speed', 'goal', 'where', 'phrase'];
/** How the menu groups them; against the clock is a switch of the Satzmodelle. */
export const GROUPS = [{ id: 'notes', kinds: ['bass', 'chord', 'progression'] }, { id: 'models', kinds: ['model'] }, { id: 'passages', kinds: ['phrase', 'where', 'goal'] }] as const satisfies { id: string; kinds: HearingKind[] }[];
/** Exercises on the Satzmodelle, and on passages. */
export const isModel = (k: HearingKind): k is 'model' | 'speed' => k === 'model' || k === 'speed';
export const isPassage = (k: HearingKind): k is 'phrase' | 'where' => k === 'phrase' || k === 'where';
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert', 'own'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** Progressions and Satzmodelle have a fourth level, with diminutions. */
export const levelsOf = (k: HearingKind) => DIFFICULTIES.filter((x) => (k === 'goal' ? x !== 'own' : x !== 'expert' || k === 'progression' || isModel(k)));
export const DEFAULT_LEVELS: Record<HearingKind, Difficulty> = { bass: 'easy', chord: 'easy', progression: 'easy', model: 'easy', speed: 'easy', phrase: 'easy', where: 'easy', goal: 'easy' };

/** Everything a round needs. */
export interface HearingSetup {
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
    expert: { degrees: ALL, mode: 'both', newKey: true, inversions: true, length: 6, modulation: true, sevenths: true, decoration: 'both', leaps: true },
  },
  goal: {
    easy: { degrees: [1, 2, 4, 5, 6], length: 5, modulation: true }, medium: { degrees: ALL, mode: 'both', newKey: true, length: 5, inversions: true, modulation: true },
    hard: { degrees: ALL, mode: 'both', newKey: true, length: 6, inversions: true, sevenths: true, modulation: true, decoration: 'upper' },
    expert: { degrees: ALL, mode: 'both', newKey: true, length: 6, inversions: true, sevenths: true, modulation: true, decoration: 'both', leaps: true },
  },
};
const BASE: DegreeSettings = { kind: 'bass', degrees: [1, 4, 5], mode: 'major', newKey: false, inversions: false, length: 4, modulation: false };

/** The settings of a round. The own choice is never changed by a level. */
export function setupFor(kind: HearingKind, level: Difficulty, own: HearingSetup): HearingSetup {
  // against the clock only the name is asked
  if (level === 'own') return kind === 'speed' || (kind === 'model' && own.models.hidden) ? { ...own, models: { ...own.models, bass: false } } : own;
  const degrees = { ...BASE, ...(isModel(kind) || isPassage(kind) ? {} : DEGREES[kind][level]), kind, ...(kind === 'progression' && own.degrees.leaps ? { leaps: true } : {}) };
  if (level !== 'easy') Object.assign(degrees, isModel(kind) || isPassage(kind) ? { mode: 'both', newKey: level !== 'medium' } : {});
  const byLevel = <T>(easy: T, medium: T, hard: T) => ({ easy, medium, hard, expert: hard })[level];
  return {
    degrees,
    // hard to recognise because of the figures, not because of the tempo
    models: level === 'expert' ? { models: [...MODELS], bass: false, tempo: 'medium', hidden: true } : byLevel<ModelSettings>(
      { ...DEFAULT_MODELS, bass: false, tempo: kind === 'speed' ? 'medium' : 'slow' },
      { models: [...DEFAULT_MODELS.models, 'fifths65', 'down76', 'up56'], bass: kind === 'model', tempo: 'medium' },
      { models: [...MODELS], bass: kind === 'model', tempo: 'fast', lead: true },
    ),
    phrases: byLevel<HearingSetup['phrases']>(
      { ...DEFAULT_PHRASES, ordinary: false, tempo: 'slow' },
      { form: 'both', models: SEQUENCES.filter((x) => WEIGHT[x]), decoration: 'upper', ordinary: true, tempo: 'medium' },
      { form: 'both', models: [...SEQUENCES], decoration: 'both', ordinary: true, whole: true, foreign: true, tempo: 'fast' },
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
