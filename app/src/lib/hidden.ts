// A Satzmodell inside a passage: other chords come first, it starts on any step, is longer or shorter, lies in any position and
// moves in figures. So it has to be heard by its harmony, not by the shape of its voices. Pure.
import { makePhrase, usualKey, type Phrase } from './phrases';
import { RAISED, LOWERED } from './degrees';
import { keyFor, spelled, type ModelId, type ModelQuestion } from './models';
import type { Key } from './keys';
import type { Random } from './need';
import { mod, pitch, type SequenceId } from './sequences';

/** The same model among the sequences of the passages. */
const SAME: Record<ModelId, SequenceId> = {
  fifths7: 'fifths7', fifths65: 'thirds65', fifths2: 'fifths2', fauxbourdon: 'fauxbourdon', down76: 'down76', up56: 'up56', monte: 'up56chrom', parallel: 'parallel', parallelSus: 'parallelSus',
  fifthsUp: 'fifthsUp', risingFifths: 'risingFifths', carousel: 'carousel', octaveUp: 'octaveRule', octaveDown: 'octaveRule', lament: 'lament', thirds6: 'thirds6', thirds9: 'thirds9', fourths6: 'fourths6', scale: 'scale',
};
const CHROMATIC: Partial<Record<ModelId, SequenceId>> = { fifths65: 'thirds65chrom', fifths2: 'fifths2chrom', fifthsUp: 'fifthsUpChrom' };
type Which = Pick<ModelQuestion, 'model' | 'chromatic'>;
export const sameAs = (q: Which): SequenceId => (q.chromatic && CHROMATIC[q.model]) || SAME[q.model];
/** Where the model is in its passage. */
export const partOf = (p: Phrase, q: Which) => p.parts.find((x) => x.id === sameAs(q))!;
/** The rule of the octave is one sequence, but up and down are two models. */
const goes = (p: Phrase, from: number) => mod(p.harmonies[from + 1].voices[0].l - p.harmonies[from].voices[0].l, 7);
const WAY: Partial<Record<ModelId, number>> = { octaveUp: 1, octaveDown: 6 };

/** In the key that is asked for, if it is a usual one. */
export function hiddenModel(model: ModelId, wanted: Key, r: Random = Math.random, chromatic = false): ModelQuestion | null {
  const which: Which = { model, ...(chromatic ? { chromatic } : {}) }, id = sameAs(which);
  const home = usualKey(spelled(model === 'lament' ? keyFor(model, wanted) : wanted), r), key: Key = { pc: home.pc, minor: home.minor };
  const form = r() < 0.5 && model !== 'lament' ? 'solo' : 'tutti', s = { form, models: [id], decoration: 'both', ordinary: false } as const;
  // at least four chords, or there is too little to tell it by
  const make = (f: 'tutti' | 'solo') => {
    const p = makePhrase({ ...s, models: [id] }, f, key.minor, r, id, home), part = p && partOf(p, which);
    return part && part.to - part.from > 3 && (!WAY[model] || goes(p, part.from) === WAY[model]) ? p : null;
  };
  let phrase: Phrase | null = null;
  for (let i = 0; i < 24 && !phrase; i++) phrase = make(i < 12 || model === 'lament' ? form : form === 'solo' ? 'tutti' : 'solo');
  if (!phrase) return null;
  const part = partOf(phrase, which), own = phrase.harmonies.slice(part.from, part.to);
  const degree = (h: (typeof own)[number]) => {
    const s = mod(h.voices[0].l - pitch(h.key, 0).l, 7), by = mod(h.voices[0].m - pitch(h.key, s).m, 12);
    return s + 1 + (by === 11 ? LOWERED : by === 1 && !(h.key.minor && s === 6) ? RAISED : 0);
  };
  return { ...which, key, phrase, lines: phrase.lines, lead: own[0].at, bass: own.map(degree).filter((d, i, all) => d !== all[i - 1]) };
}
