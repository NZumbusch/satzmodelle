// Hearing Satzmodelle: a model from the tonic with a cadence at its end. Asked are its name and the bass.
// Pure: the models as steps of the scale, the questions, the lines to play and the answers.
import type { Room } from './room';
import type { Continuo, Role, Player } from './ensemble';
import type { Key } from './keys';
import type { Phrase } from './phrases';
import { LOWERED, RAISED } from './degrees';
import { leadIn, type Step } from './leadin';
import { share, shuffle, type Need, type Random } from './need';
import { NATURAL, SCALES, type SpelledKey } from './sequences';

/** From simple to hard; in this order further models are suggested. */
export const MODELS = [
  'fifths7', 'parallel', 'fauxbourdon', 'up56', 'fifths65', 'down76', 'monte', 'parallelSus', 'fifths2',
  'fifthsUp', 'risingFifths', 'carousel', 'octaveUp', 'octaveDown', 'lament', 'thirds6', 'thirds9', 'fourths6', 'scale',
] as const;
export type ModelId = (typeof MODELS)[number];
/** Those of the first weeks of the course. */
export const COURSE = MODELS.slice(0, 9);

/**
 * What the bass does as a whole: by step or in leaps, down or up. Then the names within it, each with its variants, which mostly
 * differ in the upper voices. In this order they are shown.
 */
export const GROUPS = {
  down: { sixths: ['fauxbourdon', 'down76'], seconds: ['fifths2'], lament: ['lament'], octave: ['octaveDown'] },
  up: { chain56: ['up56', 'monte'], octave: ['octaveUp'], scale: ['scale'] },
  falling: { fifths: ['fifths7'], thirds: ['fifths65', 'thirds6', 'thirds9'], fourths: ['parallel', 'parallelSus', 'fourths6'], carousel: ['carousel'] },
  rising: { fifthsUp: ['fifthsUp'], risingFifths: ['risingFifths'] },
} as const satisfies Record<string, Record<string, readonly ModelId[]>>;
export type FamilyId = keyof typeof GROUPS;
type Names<T> = T extends unknown ? keyof T : never;
export type GroupId = Names<(typeof GROUPS)[FamilyId]>;
export const FAMILY_IDS = Object.keys(GROUPS) as FamilyId[];
export const groupsOf = (f: FamilyId) => Object.entries(GROUPS[f]) as [GroupId, readonly ModelId[]][];
export const FAMILIES = Object.fromEntries(FAMILY_IDS.map((f) => [f, groupsOf(f).flatMap(([, m]) => m)])) as Record<FamilyId, ModelId[]>;
export const familyOf = (m: ModelId) => FAMILY_IDS.find((f) => FAMILIES[f].includes(m))!;
export const groupOf = (m: ModelId) => groupsOf(familyOf(m)).find(([, own]) => own.includes(m))![0];
export const TEMPI = { slow: 1.3, medium: 0.85, fast: 0.55 } as const;
export type Tempo = keyof typeof TEMPI;

/**
 * Steps count from the tonic in the bass (0), 7 = an octave higher; .5 = the semitone between two steps: a raised step in the bass,
 * a lowered one (the seventh of an applied dominant) above it. The other way round: .25 = raised above the bass, .75 = the next step lowered in the bass.
 */
interface Chord { bass: number; upper: number[]; /** the dominant: leading note in minor */ dominant?: boolean }
const c = (bass: number, ...upper: number[]): Chord => ({ bass, upper });
const V = (bass: number, ...upper: number[]): Chord => ({ bass, upper, dominant: true });
/** II6 – V – I after a chord on step 2 */
const CLOSE = [c(3, 12, 15), V(4, 13, 15), c(0, 14, 16)];
/** II6/5 – V – I after a low tonic chord, with a third upper voice */
const CLOSE_LOW = [c(3, 7, 8, 12), V(4, 6, 8, 11), c(0, 7, 9, 11)];

const CHORDS: Record<ModelId, Chord[]> = {
  // descending fifths, guide notes in the upper voices
  fifths7: [c(7, 11, 16), c(3, 12, 16), c(6, 12, 15), c(2, 11, 15), c(5, 11, 14), c(1, 10, 14), V(4, 10, 13), c(0, 9, 14)],
  fifths65: [c(7, 11, 16), c(5, 10, 16), c(6, 10, 15), c(4, 9, 15), c(5, 9, 14), c(3, 8, 14), V(4, 8, 13), c(0, 9, 14)],
  // each bass note becomes the seventh and resolves down
  fifths2: [c(7, 14, 16), c(7, 15, 17), c(6, 15, 18), c(6, 14, 16), c(5, 14, 17), c(5, 13, 15), c(4, 13, 16), c(4, 12, 14), c(3, 12, 15), c(3, 11, 13), c(2, 11, 14), ...CLOSE],
  fauxbourdon: [c(7, 14, 18), c(6, 15, 18), c(5, 14, 17), c(4, 13, 16), c(3, 12, 15), c(2, 11, 14), ...CLOSE],
  down76: [c(7, 14, 18), c(7, 16, 19), c(6, 15, 19), c(6, 15, 18), c(5, 14, 18), c(5, 14, 17), c(4, 13, 17), c(4, 13, 16), c(3, 12, 16), c(3, 12, 15), c(2, 11, 15), c(2, 11, 14), ...CLOSE],
  up56: [c(0, 9, 11), c(0, 9, 12), c(1, 10, 12), c(1, 10, 13), c(2, 11, 13), c(2, 11, 14), c(3, 12, 14), c(3, 12, 15), c(4, 13, 15), c(4, 13, 16), c(5, 14, 16), ...CLOSE],
  // two rising steps, each with its own leading note in the bass
  monte: [c(0, 11, 14, 16), c(2, 11, 12.5, 14), c(3, 10, 12, 14), c(3.5, 8, 12, 14), c(4, 8, 11, 13), c(0, 9, 11, 14), c(3, 10, 12, 14), V(4, 8, 11, 13), c(0, 9, 11, 14)],
  parallel: [c(7, 11, 14, 16), c(4, 11, 13, 15), c(5, 9, 12, 14), c(2, 9, 11, 13), c(3, 7, 10, 12), c(0, 7, 9, 11), ...CLOSE_LOW],
  parallelSus: [c(7, 11, 14, 16), c(4, 11, 14, 15), c(4, 11, 13, 15), c(5, 9, 12, 15), c(5, 9, 12, 14), c(2, 9, 12, 13), c(2, 9, 11, 13), c(3, 7, 10, 13), c(3, 7, 10, 12), c(0, 7, 10, 11), c(0, 7, 9, 11), ...CLOSE_LOW],
  // G D A E, the fourths change between the voices
  fifthsUp: [c(0, 14, 16), c(4, 14, 15), c(4, 13, 18), c(1, 12, 18), c(1, 15, 17), c(5, 15, 16), c(5, 14, 19), c(2, 13, 19), c(2, 16, 18), c(3, 15, 19), V(4, 13, 18), c(0, 14, 16)],
  risingFifths: [c(0, 9, 11), c(3, 10, 12), c(1, 10, 12), c(4, 11, 13), c(2, 11, 13), c(5, 12, 14), ...CLOSE],
  // each goal is reached through its own sixth and seventh degree
  carousel: [c(7, 14, 16), c(2, 14, 16), c(3.5, 14, 15), c(4.5, 13, 15), c(5, 13, 14), c(0, 12, 14), c(1, 12, 12.5), c(2, 11, 12.5), c(3, 11, 12), c(3, 10, 12), V(4, 8, 13), c(0, 9, 14)],
  octaveUp: [c(0, 14, 16), V(1, 13, 17), c(2, 14, 18), c(3, 14, 19), V(4, 13, 18), c(5, 14, 17), V(6, 15, 17), c(7, 16, 18), c(3, 15, 19), V(4, 13, 18), c(0, 14, 16)],
  octaveDown: [c(7, 14, 16), c(6, 15, 18), c(5, 14, 17.25), c(4, 13, 18), V(3, 13, 18), c(2, 14, 18), V(1, 13, 17), c(0, 14, 16), ...CLOSE],
  lament: [c(7, 16, 18), c(7, 16, 19), c(6.5, 15, 19), c(6, 15, 18), c(5.5, 14, 18), c(5, 14, 17), V(4, 13, 18), c(0, 14, 16)],
  // the falling chain of suspensions of Corelli over three other basses
  thirds6: [c(7, 14, 16), c(3, 14, 15), c(1, 13, 15), c(2, 13, 14), c(0, 12, 14), c(1, 12, 13), c(-1, 11, 13), c(0, 11, 12), c(3, 10, 12), V(4, 8, 13), c(0, 9, 14)],
  thirds9: [c(7, 14, 16), c(5, 14, 16), c(6, 14, 15), c(4, 13, 15), c(5, 13, 14), c(3, 12, 14), c(4, 12, 13), c(2, 11, 13), c(3, 10, 12), V(4, 8, 13), c(0, 9, 14)],
  fourths6: [c(7, 14, 16), c(4, 14, 15), c(1, 13, 15), c(3, 13, 14), c(0, 12, 14), c(2, 12, 13), c(-1, 11, 13), c(1, 11, 12), V(4, 11, 13), c(0, 9, 14)],
  // the same chain over a rising scale: 9-8, 7-6, 4-3, 9-8, 7-6
  scale: [c(0, 16, 18), c(1, 16, 17), c(1, 15, 17), c(2, 15, 16), c(2, 14, 16), c(4, 14, 15), c(4, 13, 15), c(5, 13, 14), c(5, 12, 14), c(6, 12, 13), c(6, 11, 13), c(7, 9, 11), c(3, 8, 12), V(4, 8, 13), c(0, 9, 14)],
};
/** The same with applied dominants: every chord turns into one, or comes from one. */
const CHROMATIC: Partial<Record<ModelId, Chord[]>> = {
  fifths65: [c(7, 14, 16), c(3.5, 14, 15), c(4, 13, 15), c(2, 12.5, 14), c(3, 12, 14), c(1.5, 12, 13), c(2, 11, 13), c(0.5, 11, 12), c(1, 10, 12), V(4, 8, 13), c(0, 9, 14)],
  fifths2: [c(7, 14, 16), c(7, 15, 17.25), c(6, 15, 18), c(5.75, 14, 16), c(5, 14, 17), c(3, 15, 19), V(4, 13, 18), c(0, 14, 16)],
  // over each bass note major turns to minor
  fifthsUp: [c(0, 14, 16), c(4, 13, 15), c(4, 12.5, 18), c(1, 12, 17.25), c(1, 15, 17), c(5, 14.25, 16), c(5, 14, 19), c(2, 13, 18.25), c(2, 16, 18), c(3, 15, 19), V(4, 13, 18), c(0, 14, 16)],
};
export const mayBeChromatic = (m: ModelId) => m in CHROMATIC;
/** In the other mode their chromatic steps would mean something else. */
const MODE: Partial<Record<ModelId, 'major' | 'minor'>> = { monte: 'major', carousel: 'major', octaveUp: 'major', octaveDown: 'major', lament: 'minor' };
/** The key, in a mode that the model has. */
export const keyFor = (model: ModelId, key: Key, chromatic = false): Key => {
  const mode = chromatic ? 'major' : MODE[model];
  return mode ? { ...key, minor: mode === 'minor' } : key;
};

/** The letter of a step. */
function letter(key: Key, step: number, bass: boolean): number {
  const k = spelled(key), tonic = midi(key, 0);
  const part = step - Math.floor(step);
  return k.l + 7 * Math.round((tonic - NATURAL[k.l]) / 12) + (part === 0.25 || (part === 0.5 && bass) ? Math.floor(step) : Math.ceil(step));
}

function midi(key: Key, step: number, dominant = false): number {
  // a lowered step is counted from the step itself
  if (step - Math.floor(step) === 0.75) return midi(key, Math.ceil(step)) - 1;
  const whole = Math.floor(step), n = ((whole % 7) + 7) % 7;
  const tonic = 39 + ((key.pc - 3 + 12) % 12); // E flat 2 to D 3
  return tonic + 12 * Math.floor(whole / 7) + SCALES[key.minor ? 'minor' : 'major'][n] + (step > whole ? 1 : 0) + (dominant && key.minor && n === 6 ? 1 : 0);
}

/** A held note; start and length in bass notes. */
export interface LineNote { midi: number; /** letter, see Pitch in sequences.ts */ l: number; start: number; dur: number; role: Role; /** loudness, 1 if left out */ level?: number; /** sounding part of the written length */ gate?: number; /** bound to the note before it, without a new stroke */ slur?: boolean; /** semitones from this note to the one it is bound to */ bound?: number; /** played so many dB more strongly than usual: its level has that already, but loud notes are brighter too */ force?: number; /** the last notes ring on */ ring?: boolean; /** ensemble: what the right hand of the keyboard plays with it, instead of doubling the voices */ hand?: { notes: number[]; dur: number; level?: number; /** clearly broken */ broken?: boolean }; /** who plays the bass in the ensemble */ by?: Continuo; /** semitones it sounds higher than written */ shift?: number; /** the hall and the seats of this passage */ room?: Room; /** ensemble: who leads instead of the flute; in the bass, who joins the cello */ player?: Player; /** trill with this note above */ trill?: number; /** one of the quick notes of such a trill, as it is played; the score writes them as one */ quick?: { midi: number; trill: number } }

/** Tonic letters of the usual spellings, by pitch class. */
const LETTERS = { major: [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6], minor: [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6] };
export const spelled = (key: Key): SpelledKey => ({ l: LETTERS[key.minor ? 'minor' : 'major'][key.pc], pc: key.pc, minor: key.minor });

/** What sounds between two times, from 0 on. */
export const slice = (lines: LineNote[], a: number, b: number): LineNote[] =>
  lines.filter((n) => n.start < b - 1e-6 && n.start + n.dur > a + 1e-6)
    .map((n) => { const start = Math.max(n.start, a); return { ...n, start: start - a, dur: Math.min(n.start + n.dur, b) - start }; });


export interface ModelQuestion {
  model: ModelId;
  /** with applied dominants, see CHROMATIC */
  chromatic?: boolean;
  key: Key;
  /** degrees of the bass, with their accidentals as in degrees.ts; 4.5 = raised fourth in older rounds */
  bass: number[];
  lines: LineNote[];
  /** the passage it is hidden in, see hidden.ts */
  phrase?: Phrase;
  /** chords before the model, each as long as one of its bass notes; the time at which it begins */
  lead?: number;
}

const degreeOf = (step: number) => {
  const part = step - Math.floor(step), whole = part === 0.75 ? Math.ceil(step) : Math.floor(step);
  return (((whole % 7) + 7) % 7) + 1 + (part === 0.75 ? LOWERED : part ? RAISED : 0);
};
const roleOf = (voice: number, voices: number): Role =>
  voice === 0 ? 'bass' : voice === voices - 1 ? 'top' : voice === voices - 2 ? 'alto' : 'tenor';

const chordsOf = (model: ModelId, chromatic: boolean) => (chromatic && CHROMATIC[model]) || CHORDS[model];
export function modelQuestion(model: ModelId, key: Key, lead: Step[] = [], chromatic = false): ModelQuestion {
  const chords: Chord[] = [...lead, ...chordsOf(model, chromatic)];
  const bass: number[] = [];
  const lines: LineNote[] = [];
  const last: LineNote[] = [];
  let at = 0;
  chords.forEach((ch, i) => {
    const first = i === 0 || chords[i - 1].bass !== ch.bass;
    if (first && i >= lead.length) bass.push(degreeOf(ch.bass));
    const shared = !first || chords[i + 1]?.bass === ch.bass;
    const dur = shared ? 0.5 : i === chords.length - 1 ? 2 : 1;
    const steps = [ch.bass, ...ch.upper];
    steps.forEach((step, v) => {
      const m = midi(key, step, ch.dominant);
      // a voice that stays is held: that is how a suspension is prepared
      if (last[v]?.midi === m) last[v].dur += dur;
      else lines.push((last[v] = { midi: m, l: letter(key, step, v === 0), start: at, dur, role: roleOf(v, steps.length) }));
    });
    at += dur;
  });
  return { model, ...(chromatic && mayBeChromatic(model) ? { chromatic } : {}), key, bass, lines, ...(lead.length ? { lead: lead.length } : {}) };
}
/** The same with other chords before it. */
export const withLead = (model: ModelId, key: Key, r: Random = Math.random, chromatic = false) => modelQuestion(model, key, leadIn(model, chordsOf(model, chromatic)[0], key.minor, r), chromatic);

/** What sounds over one bass note, from 0 on. */
export function overBass(q: ModelQuestion, index: number): LineNote[] {
  const b = q.lines.filter((n) => n.role === 'bass')[index + (q.lead ?? 0)];
  return slice(q.lines, b.start, b.start + b.dur);
}

export interface ModelSettings { models: ModelId[]; bass: boolean; tempo: Tempo; /** ordinary chords may come before the model */ lead?: boolean; /** hidden in a passage with figures; then only the name is asked */ hidden?: boolean; /** only the family is asked: what the bass does */ family?: boolean; /** some come with applied dominants */ chromatic?: boolean }
export const DEFAULT_MODELS: ModelSettings = { models: ['fifths7', 'parallel', 'fauxbourdon'], bass: true, tempo: 'medium' };
export const nextModel = (have: ModelId[]) => MODELS.find((m) => !have.includes(m));

/** Every chosen model about equally often (or every family, if that is asked), or with `need` the weak ones more. */
export function modelRound(s: ModelSettings, mode: 'major' | 'minor' | 'both', newKey: boolean, r: Random = Math.random, n = 10, need?: Need): ModelQuestion[] {
  const models = s.models.length ? s.models : DEFAULT_MODELS.models;
  const spread = <T extends string>(ids: T[]): T[] => {
    if (need) return share(ids, n, need, r);
    const bag: T[] = [];
    while (bag.length < n) bag.push(...shuffle(ids, r));
    return bag.slice(0, n);
  };
  const make = (): Key => ({ pc: Math.floor(r() * 12), minor: mode === 'minor' || (mode === 'both' && r() < 0.5) });
  let key = make();
  const asked = s.family
    ? spread(FAMILY_IDS.filter((f) => models.some((m) => familyOf(m) === f))).map((f) => { const own = models.filter((m) => familyOf(m) === f); return own[Math.floor(r() * own.length)]; })
    : spread(models);
  return shuffle(asked, r).map((model, i) => {
    if (i && newKey) key = make();
    const chromatic = !!s.chromatic && mayBeChromatic(model) && r() < 0.5, k = keyFor(model, key, chromatic);
    return s.lead ? withLead(model, k, r, chromatic) : modelQuestion(model, k, [], chromatic);
  });
}

/** `family` is what the bass does; where the model was named it follows from it. */
export interface ModelAnswer { model: ModelId | null; family?: FamilyId | null; /** the name, while the variant is still open */ group?: GroupId | null; chromatic?: boolean; bass: (number | null)[] }
export const familyGiven = (a: Pick<ModelAnswer, 'model' | 'family'>) => (a.model ? familyOf(a.model) : a.family ?? null);
export function checkModel(q: ModelQuestion, a: ModelAnswer, s: Pick<ModelSettings, 'bass' | 'family'>) {
  const family = familyGiven(a) === familyOf(q.model);
  const group = family && (a.model ? groupOf(a.model) : a.group) === groupOf(q.model);
  // the mark counts only for models that come both ways
  const model = a.model === q.model && (!mayBeChromatic(q.model) || !!a.chromatic === !!q.chromatic);
  const same = (d: number | null) => (d === 4.5 ? RAISED + 4 : d);
  const bass = q.bass.map((d, i) => same(a.bass[i]) === same(d));
  return { family, group, model, bass, all: (s.family ? family : model) && (!s.bass || bass.every(Boolean)) };
}
