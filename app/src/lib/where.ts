// "Where am I?": a passage stops on some chord. Asked are the degree in the bass and whether the home key was left. Pure.
import { slice, type LineNote } from './models';
import { NEIGHBOURS, phraseRound, relatedKey, type Harmony, type Phrase, type PhraseSettings } from './phrases';
import { mod, pitch, type SpelledKey } from './sequences';
import { needOf, pickBy, type Need } from './need';

export interface WhereQuestion { phrase: Phrase; /** harmony on which it stops */ stop: number; /** 1–7 in the key that is reached */ degree: number; away: boolean; key: SpelledKey; /** the key reached as a step of the home key, 0 = still at home */ target: number }
export const ROUND = 10;
/** The last chord is held this long, in half notes. */
const HOLD = 2;
/** Chords that are always heard before the stop. */
const FIRST = 3;

const same = (a: SpelledKey, b: SpelledKey) => a.pc === b.pc && a.minor === b.minor;

/** Degree of the bass, null for a chromatic note; in minor both sevenths count. */
export function bassDegree(h: Harmony): number | null {
  const bass = h.voices[0], step = mod(bass.l - pitch(h.key, 0).l, 7), alter = mod(bass.m - pitch(h.key, step).m, 12);
  return alter === 0 || (alter === 1 && h.key.minor && step === 6) ? step + 1 : null;
}

/** A dominant of another step than the tonic: the key would be doubtful. */
const applied = (h: Harmony) => !!h.dominant && ![4, 6].includes(h.root);

/** Where a passage may stop: never while it is still open which key it is. */
export function stops(p: Phrase): { stop: number; degree: number; away: boolean }[] {
  const changed = p.harmonies.findIndex((h) => !same(h.key, p.key));
  const settled = changed < 0 ? Infinity : p.harmonies.findIndex((h, i) => i >= changed && h.root === 4 && h.dominant);
  return p.harmonies.slice(0, -1).flatMap((h, stop) => {
    const degree = bassDegree(h), away = stop > settled;
    return stop < FIRST || degree === null || applied(h) || (changed >= 0 && stop >= changed && !away) ? [] : [{ stop, degree, away }];
  });
}

/** Which neighbour of the home key a key is. */
export const targetOf = (home: SpelledKey, k: SpelledKey) => NEIGHBOURS[home.minor ? 'minor' : 'major'].flat().find((step) => step && same(relatedKey(home, step), k))!;

export function whereRound(s: PhraseSettings, mode: 'major' | 'minor' | 'both', r: () => number = Math.random, n = ROUND, need?: Need): WhereQuestion[] {
  const pick = <T>(l: T[]) => l[Math.floor(r() * l.length)];
  const [home, away] = [0.3 * needOf(need, 'home'), 0.7 * needOf(need, 'away')];
  return phraseRound({ ...s, whole: false, ...(need ? { need } : {}) }, mode, r, n).map((phrase) => {
    const all = stops(phrase), far = all.filter((x) => x.away), near = all.filter((x) => !x.away);
    const list = far.length && (!near.length || r() < away / (home + away)) ? far : near;
    // every degree has the same chance, however often it occurs; with `need` the weak ones a better one
    const degree = pickBy([...new Set(list.map((x) => x.degree))], (d) => needOf(need, d), r), at = pick(list.filter((x) => x.degree === degree));
    const key = phrase.harmonies[at.stop].key;
    return { ...at, phrase, key, target: at.away ? targetOf(phrase.key, key) : 0 };
  });
}

/** The passage up to the stop, with its last chord held. */
export function untilStop(lines: LineNote[], q: WhereQuestion): LineNote[] {
  const { at, voices, viola } = q.phrase.harmonies[q.stop];
  const last = lines.filter((n) => (n.role !== 'tenor' || !!viola) && n.start <= at + 1e-6 && n.start + n.dur > at + 1e-6).map((n) => ({ ...n, start: at, dur: HOLD }));
  // a middle voice that rests on the beat joins in, and after a unison the full chord sounds
  const top = last.find((n) => n.role === 'top');
  if (top && !last.some((n) => n.role === 'alto')) last.push({ ...top, role: 'alto', ...(top.hand ? { hand: { notes: [], dur: 0 } } : {}) });
  for (const n of last) { const v = n.role === 'tenor' ? viola! : voices[n.role === 'bass' ? 0 : n.role === 'alto' ? 1 : 2]; [n.midi, n.l] = [v.m, v.l]; }
  return [...slice(lines, 0, at), ...last];
}
