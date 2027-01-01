// "Where am I?": a passage stops on some chord. Asked are the degree in the bass and whether the home key was left. Pure.
import { RAISED, noteDegree } from './degrees';
import { slice, type LineNote } from './models';
import { NEIGHBOURS, phraseRound, relatedKey, type Harmony, type Phrase, type PhraseSettings } from './phrases';
import { mod, pitch, type SpelledKey, type SequenceId } from './sequences';
import { needOf, pickBy, type Need } from './need';

/** One way to hear the chord on which a passage stops. */
interface Reading { /** in the key that is reached, 1–7 or with an accidental as in degrees.ts */ degree: number; away: boolean; key: SpelledKey; /** the key reached as a step of the home key, 0 = still at home */ target: number }
export interface WhereQuestion extends Reading { phrase: Phrase; /** harmony on which it stops */ stop: number; /** a second reading that is just as right */ also?: Reading }
export const ROUND = 10;
/** The last chord is held this long, in half notes. */
const HOLD = 2;
const RARE = 5;
/** The sequences whose bass leaves the key are asked more often here than Vivaldi has them, or there would be too few such notes to practise. */
const LEAVES: SequenceId[] = ['up56chrom', 'thirds65chrom', 'fifths2chrom', 'fifthsUpChrom', 'carousel', 'lament'], MORE = 4;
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

/** Where a passage may stop: never while it is still open which key it is. `foreign`: also on notes outside the key and on applied dominants. */
export function stops(p: Phrase, foreign = false): { stop: number; degree: number; away: boolean }[] {
  const changed = p.harmonies.findIndex((h) => !same(h.key, p.key));
  const settled = changed < 0 ? Infinity : p.harmonies.findIndex((h, i) => i >= changed && h.root === 4 && h.dominant);
  return p.harmonies.slice(0, -1).flatMap((h, stop) => {
    const degree = foreign ? noteDegree(h.key, h.voices[0]) : bassDegree(h), away = stop > settled;
    return stop < FIRST || degree === null || (!foreign && applied(h)) || (changed >= 0 && stop >= changed && !away) ? [] : [{ stop, degree, away }];
  });
}

/** Which neighbour of the home key a key is. */
export const targetOf = (home: SpelledKey, k: SpelledKey) => NEIGHBOURS[home.minor ? 'minor' : 'major'].flat().find((step) => step && same(relatedKey(home, step), k)) ?? (same(home, k) ? 0 : undefined);

/** After its own dominant a chord is just as well the tonic of a new key: nothing heard so far decides against it. */
export function alsoRight(p: Phrase, stop: number): Reading | undefined {
  const h = p.harmonies[stop], before = p.harmonies[stop - 1];
  if (!before || h.root === 0 || !same(before.key, h.key) || ![4, 6].includes(mod(before.root - h.root, 7))) return;
  const key = relatedKey(h.key, h.root), target = targetOf(p.key, key);
  if (target === undefined) return;
  const pcs = (x: Harmony, from: number) => new Set([...x.voices, ...(x.viola ? [x.viola] : [])].map((v) => mod(v.m - from, 12)));
  const now = pcs(h, key.pc), then = pcs(before, key.pc), third = key.minor ? 3 : 4;
  // a plain triad on the new tonic, led to by the new leading note, which is foreign to the old key or forms a tritone with the seventh
  if (![0, third].every((x) => now.has(x)) || [...now].some((x) => ![0, third, 7].includes(x)) || !then.has(11)) return;
  const foreign = ![0, 1, 2, 3, 4, 5, 6].some((step) => pitch(h.key, step).m % 12 === mod(key.pc + 11, 12));
  const degree = bassDegree({ ...h, key });
  return degree !== null && (foreign || then.has(5)) ? { degree, away: target !== 0, key, target } : undefined;
}

/** On an applied dominant the key it belongs to is just as right. */
function dominantOf(p: Phrase, stop: number): Reading | undefined {
  const h = p.harmonies[stop], key = relatedKey(h.key, h.root + 3), target = targetOf(p.key, key);
  if (!applied(h) || target === undefined || same(key, h.key) || !h.voices.some((v) => mod(v.m - key.pc, 12) === 11)) return;
  return { degree: noteDegree(key, h.voices[0]), away: target !== 0, key, target };
}

/** The reading an answer is measured by: the one whose key was named. */
export const readingOf = (q: WhereQuestion, target: number | null): Reading => (q.also && q.also.target === target ? q.also : q);

/** With accidentals the leading note of a minor key is a raised seventh, also in the second reading. */
function second(p: Phrase, stop: number, foreign: boolean): Reading | undefined {
  const x = (foreign ? dominantOf(p, stop) : undefined) ?? (p.form === 'tutti' ? undefined : alsoRight(p, stop));
  return x && foreign ? { ...x, degree: noteDegree(x.key, p.harmonies[stop].voices[0]) } : x;
}

export function whereRound(s: PhraseSettings, mode: 'major' | 'minor' | 'both', r: () => number = Math.random, n = ROUND, need?: Need): WhereQuestion[] {
  const pick = <T>(l: T[]) => l[Math.floor(r() * l.length)];
  const [home, away] = [0.3 * needOf(need, 'home'), 0.7 * needOf(need, 'away')];
  return phraseRound({ ...s, whole: false, ...(s.foreign ? { need: { ...need, ...Object.fromEntries(LEAVES.map((id) => [id, MORE * needOf(need ?? {}, id)])) } } : need ? { need } : {}) }, mode, r, n).map((phrase) => {
    const all = stops(phrase, s.foreign), far = all.filter((x) => x.away), near = all.filter((x) => !x.away);
    const list = far.length && (!near.length || r() < away / (home + away)) ? far : near;
    // every degree has the same chance, however often it occurs; with `need` the weak ones a better one, and notes outside the key too: few passages have one
    const degree = pickBy([...new Set(list.map((x) => x.degree))], (d) => needOf(need, d) * (d > 7 && d !== RAISED + 7 ? RARE : 1), r), at = pick(list.filter((x) => x.degree === degree));
    const key = phrase.harmonies[at.stop].key;
    return { ...at, phrase, key, target: at.away ? targetOf(phrase.key, key)! : 0, also: second(phrase, at.stop, !!s.foreign) };
  });
}

/** The passage up to the stop, with its last chord held. */
export function untilStop(lines: LineNote[], q: WhereQuestion): LineNote[] {
  const { at, voices, viola } = q.phrase.harmonies[q.stop];
  const last = lines.filter((n) => (n.role !== 'tenor' || !!viola) && n.start <= at + 1e-6 && n.start + n.dur > at + 1e-6).map((n) => ({ ...n, start: at, dur: HOLD }));
  // a voice that rests on the beat joins in, also one that has not begun yet, and after a unison the full chord sounds
  const top = last.find((n) => n.role === 'top') ?? lines.findLast((n) => n.role === 'top' && n.start < at) ?? lines.find((n) => n.role === 'top' || n.role === 'alto');
  for (const role of ['top', 'alto'] as const) if (top && !last.some((n) => n.role === role)) last.push({ ...top, role, start: at, dur: HOLD, ...(top.hand ? { hand: { notes: [], dur: 0 } } : {}) });
  for (const n of last) { const v = n.role === 'tenor' ? viola! : voices[n.role === 'bass' ? 0 : n.role === 'alto' ? 1 : 2]; [n.midi, n.l] = [v.m, v.l]; }
  return [...slice(lines, 0, at), ...last];
}
