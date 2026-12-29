// A Satzmodell inside a passage: other chords come first, it starts on any step, is longer or shorter, lies in any position and
// moves in figures. So it has to be heard by its harmony, not by the shape of its voices. Pure.
import { makePhrase, usualKey, type Phrase } from './phrases';
import type { ModelId, ModelQuestion } from './models';
import { spelled } from './models';
import type { Key } from './keys';
import type { Random } from './need';
import { mod, pitch, type SequenceId } from './sequences';

/** The same model among the sequences of the passages. */
export const SAME: Record<ModelId, SequenceId> = {
  fifths7: 'fifths7', fifths65: 'thirds65', fifths2: 'fifths2', fauxbourdon: 'fauxbourdon', down76: 'down76', up56: 'up56', monte: 'up56chrom', parallel: 'parallel', parallelSus: 'parallelSus',
};
/** Where the model is in its passage. */
export const partOf = (p: Phrase, model: ModelId) => p.parts.find((x) => x.id === SAME[model])!;

/** In the key that is asked for, if it is a usual one. */
export function hiddenModel(model: ModelId, wanted: Key, r: Random = Math.random): ModelQuestion | null {
  const home = usualKey(spelled(wanted), r), key: Key = { pc: home.pc, minor: home.minor };
  const form = r() < 0.5 ? 'solo' : 'tutti', s = { form, models: [SAME[model]], decoration: 'both', ordinary: false } as const;
  // at least four chords, or there is too little to tell it by
  const make = (f: 'tutti' | 'solo') => {
    const p = makePhrase({ ...s, models: [SAME[model]] }, f, key.minor, r, SAME[model], home), part = p && partOf(p, model);
    return part && part.to - part.from > 3 ? p : null;
  };
  let phrase: Phrase | null = null;
  for (let i = 0; i < 12 && !phrase; i++) phrase = make(i < 6 ? form : form === 'solo' ? 'tutti' : 'solo');
  if (!phrase) return null;
  const part = partOf(phrase, model), own = phrase.harmonies.slice(part.from, part.to);
  const degree = (h: (typeof own)[number]) => { const s = mod(h.voices[0].l - pitch(h.key, 0).l, 7); return s + 1 + (mod(h.voices[0].m - pitch(h.key, s).m, 12) === 1 && !(h.key.minor && s === 6) ? 0.5 : 0); };
  return { model, key, phrase, lines: phrase.lines, lead: own[0].at, bass: own.map(degree).filter((d, i, all) => d !== all[i - 1]) };
}
