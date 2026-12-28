// Levels of the listening exercises: ready-made choices, or the person's own (pure, tested).
import type { DegreeSettings } from './degrees';
import { DEFAULT_MIX, type MixSettings } from './mix';
import { DEFAULT_MODELS, MODELS, type ModelSettings, type Tempo } from './models';
import { DEFAULT_PHRASES, type PhraseSettings } from './phrases';
import { SEQUENCES, WEIGHT } from './sequences';

export type HearingKind = DegreeSettings['kind'];
export const KINDS: HearingKind[] = ['bass', 'chord', 'progression', 'model', 'phrase'];
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'own'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DEFAULT_LEVELS: Record<HearingKind, Difficulty> = { bass: 'easy', chord: 'easy', progression: 'easy', model: 'easy', phrase: 'easy' };

/** Everything a round needs. */
export interface HearingSetup {
  degrees: DegreeSettings;
  models: ModelSettings;
  phrases: PhraseSettings & { tempo: Tempo };
  mix: MixSettings;
}

const ALL = [1, 2, 3, 4, 5, 6, 7];
const DEGREES: Record<'bass' | 'chord' | 'progression', Record<'easy' | 'medium' | 'hard', Partial<DegreeSettings>>> = {
  bass: { easy: {}, medium: { degrees: ALL }, hard: { degrees: ALL, mode: 'both', newKey: true } },
  chord: { easy: {}, medium: { degrees: [1, 2, 4, 5, 6], mode: 'both' }, hard: { degrees: ALL, mode: 'both', newKey: true, inversions: true } },
  progression: {
    easy: { length: 3 }, medium: { degrees: [1, 2, 4, 5, 6], mode: 'both' },
    hard: { degrees: ALL, mode: 'both', newKey: true, inversions: true, length: 5, modulation: true },
  },
};
const BASE: DegreeSettings = { kind: 'bass', degrees: [1, 4, 5], mode: 'major', newKey: false, inversions: false, length: 4, modulation: false };

/** The settings of a round. The own choice is never changed by a level. */
export function setupFor(kind: HearingKind, level: Difficulty, own: HearingSetup): HearingSetup {
  if (level === 'own') return own;
  const degrees = { ...BASE, ...(kind === 'model' || kind === 'phrase' ? {} : DEGREES[kind][level]), kind };
  if (level !== 'easy') Object.assign(degrees, kind === 'model' || kind === 'phrase' ? { mode: 'both', newKey: level === 'hard' } : {});
  const byLevel = <T>(easy: T, medium: T, hard: T) => ({ easy, medium, hard })[level];
  return {
    degrees,
    models: byLevel<ModelSettings>(
      { ...DEFAULT_MODELS, bass: false, tempo: 'slow' },
      { models: [...DEFAULT_MODELS.models, 'fifths65', 'down76', 'up56'], bass: true, tempo: 'medium' },
      { models: [...MODELS], bass: true, tempo: 'fast' },
    ),
    phrases: byLevel<HearingSetup['phrases']>(
      { ...DEFAULT_PHRASES, ordinary: false, tempo: 'slow' },
      { form: 'both', models: SEQUENCES.filter((x) => WEIGHT[x]), decoration: 'upper', ordinary: true, tempo: 'medium' },
      { form: 'both', models: [...SEQUENCES], decoration: 'both', ordinary: true, tempo: 'fast' },
    ),
    mix: byLevel<MixSettings>(DEFAULT_MIX, { ...DEFAULT_MIX, bass: 'recording', dynamics: true }, { bass: 'mixed', dynamics: true, continuo: 'mixed' }),
  };
}

export const harder = (level: Difficulty): Difficulty | undefined => (level === 'easy' ? 'medium' : level === 'medium' ? 'hard' : undefined);
