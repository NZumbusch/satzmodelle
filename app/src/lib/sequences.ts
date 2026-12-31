// The sequences of baroque trio writing, as cells that are repeated a step higher or lower. Pure.
// Written for two upper voices and a bass; phrases.ts joins them to other chords where the voices fit.

/** A spelled pitch: letter (C0 = 0, seven per octave) and MIDI number. */
export interface Pitch { l: number; m: number }
export interface SpelledKey { /** letter of the tonic, 0 = C */ l: number; pc: number; minor: boolean }

export const NATURAL = [0, 2, 4, 5, 7, 9, 11];
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
export const mod = (n: number, by: number) => ((n % by) + by) % by;
export const up = (p: Pitch, letters: number, semitones: number): Pitch => ({ l: p.l + letters, m: p.m + semitones });

/** Step of a key as a pitch; step 0 is the tonic between E2 and E flat 3. Minor is natural, alterations are written out. */
export function pitch(k: SpelledKey, step: number, alter = 0): Pitch {
  const tonic = 40 + mod(k.pc - 40, 12);
  const octave = Math.round((tonic - NATURAL[k.l]) / 12);
  return { l: k.l + 7 * octave + step, m: tonic + 12 * Math.floor(step / 7) + SCALES[k.minor ? 'minor' : 'major'][mod(step, 7)] + alter };
}

/** One harmony: upper voices either written out or as pairs of steps to choose from. */
export interface Chord {
  bass: Pitch;
  /** the bass falls an octave to it from the same note */
  falls?: boolean;
  dur: number;
  /** root of the chord as a step of the key, 0–6 */
  root: number;
  upper?: [Pitch, Pitch];
  /** allowed pairs of pitch classes, best first */
  pairs?: [Pitch, Pitch][];
  /** a dominant: its dissonances may enter without preparation */
  dominant?: boolean;
  /** the viola adds no seventh */
  bare?: boolean;
  /** the bass is the dissonance (4/2) and resolves down */
  bassDissonant?: boolean;
  /** over a held bass note dissonances are free */
  pedal?: boolean;
}

export const SEQUENCES = [
  'fifths7', 'risingFifths', 'up56chrom', 'thirds65', 'lament', 'octaveRule', 'fauxbourdon', 'down76', 'up56',
  'fifths2', 'parallel', 'parallelSus', 'fifthsUp', 'thirds65chrom', 'fifths2chrom', 'fifthsUpChrom', 'carousel',
  'thirds6', 'thirds9', 'fourths6', 'scale',
] as const;
export type SequenceId = (typeof SEQUENCES)[number];
/**
 * How often they come: as in 227 fast movements of Vivaldi (opp. 6 and 8 and further concertos), where falling fifths are
 * more than a quarter of what can be told apart. The rarest are asked a little more often than there, or one would never learn them.
 */
export const WEIGHT: Record<SequenceId, number> = {
  fifths7: 8, octaveRule: 2, lament: 3, risingFifths: 2, up56chrom: 2, up56: 2, down76: 2, thirds65: 1.5, fauxbourdon: 1.5, thirds65chrom: 1,
  fifths2: 0.5, parallel: 0.5, parallelSus: 0.5, fifthsUp: 0.5, fifths2chrom: 0.5, fifthsUpChrom: 0.5, carousel: 0.5,
  thirds6: 0.5, thirds9: 0.5, fourths6: 0.5, scale: 0.5,
};
/** From the course, after Corelli: only in the Satzmodelle and the own choice, not in passages like Vivaldi's. */
const CORELLI: SequenceId[] = ['thirds6', 'thirds9', 'fourths6', 'scale'];
export const VIVALDI = SEQUENCES.filter((x) => !CORELLI.includes(x));
/** Those of the medium level. */
export const COMMON: SequenceId[] = ['fifths7', 'risingFifths', 'up56chrom', 'thirds65', 'lament', 'octaveRule', 'thirds65chrom'];

const N = (k: SpelledKey) => (s: number, alter = 0) => pitch(k, s, alter);
/** Triad on a step is diminished: no applied dominant leads there. */
const diminished = (k: SpelledKey, s: number) => pitch(k, s + 4).m - pitch(k, s).m === 6;

/** Six-five chord on the leading note of `t`, then `t` itself: the fourth above it falls, the fifth stays. */
function applied(k: SpelledKey, t: number, dur = 1): Chord[] {
  const n = N(k), T = n(t);
  return [
    { bass: up(T, -1, -1), upper: [up(T, 10, 17), up(T, 11, 19)], dur, root: mod(t + 4, 7), dominant: true },
    { bass: T, upper: [n(t + 9), n(t + 11)], dur, root: mod(t, 7) },
  ];
}

/** Applied dominants in root position: the third is raised, the seventh lowered where the root goes a fifth down to a major or minor chord. */
function sharpened(k: SpelledKey, list: Chord[]): Chord[] {
  return list.map((c, i) => {
    if (i === list.length - 1 || diminished(k, c.root) || diminished(k, c.root + 3) || list[i + 1].root !== mod(c.root + 3, 7)) return c;
    const tone = (p: Pitch): Pitch => { const o = p.l - c.bass.l, at = 12 * Math.floor(o / 7) + [0, 2, 4, 5, 7, 9, 10][mod(o, 7)]; return { l: p.l, m: c.bass.m + at }; };
    // the fifth of a rising pair gives way to the seventh
    const upper = c.upper!.map((p) => tone(mod(p.l - c.bass.l, 7) === 4 ? up(p, 2, 0) : p)) as [Pitch, Pitch];
    return { ...c, upper, dominant: true };
  });
}

/** Where a sequence can start, how it moves, and how many cells are usual. */
interface Kind {
  starts: { major: number[]; minor: number[] };
  shift: number;
  cells: [number, number];
  /** chords per cell after which it may stop, besides the end of a cell */
  stops?: number[];
  cell?: (k: SpelledKey, s: number) => Chord[] | null;
  /** how often its harmonies change twice as fast, half as fast or slower still, counted by the length of a cell; else as written */
  pace?: [number, number][];
  /** how often its dominants are sharpened */
  applied?: number;
  /** not a repeated cell: the whole passage */
  whole?: (k: SpelledKey, s: number, r: () => number) => Chord[];
}

const KINDS: Record<SequenceId, Kind> = {
  // I7 IV7 | VII7 III7 | … each seventh is held over and falls
  fifths7: { starts: { major: [7, 8, 5], minor: [7, 8, 5] }, shift: -1, cells: [2, 4], pace: [[0.5, 0.45]], stops: [1], applied: 0.35, cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 9), n(s + 13)], dur: 1, root: mod(s, 7) }, { bass: n(s - 4), upper: [n(s + 9), n(s + 12)], dur: 1, root: mod(s - 4, 7) }];
  } },
  // C–F, D–G, E–A
  risingFifths: { starts: { major: [0, 1], minor: [2, 0] }, shift: 1, cells: [2, 3], pace: [[2, 0.2]], applied: 0.45, cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 9), n(s + 11)], dur: 1, root: mod(s, 7) }, { bass: n(s + 3), upper: [n(s + 10), n(s + 12)], dur: 1, root: mod(s + 3, 7) }];
  } },
  up56chrom: { starts: { major: [1, 3], minor: [3, 2] }, shift: 1, cells: [2, 4], pace: [[2, 0.25]], cell: (k, s) => (diminished(k, s) ? null : applied(k, s)) },
  thirds65: { starts: { major: [3, 6, 5], minor: [3, 6, 5] }, shift: -1, cells: [2, 4], pace: [[0.5, 0.35]], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 11), n(s + 12)], dur: 1, root: mod(s - 2, 7) }, { bass: n(s + 1), upper: [n(s + 10), n(s + 12)], dur: 1, root: mod(s + 1, 7) }];
  } },
  thirds65chrom: { starts: { major: [5, 4], minor: [7, 6] }, shift: -1, cells: [2, 4], pace: [[0.5, 0.1]], cell: (k, s) => (diminished(k, s) ? null : applied(k, s)) },
  fauxbourdon: { starts: { major: [6, 5], minor: [6, 5] }, shift: -1, cells: [4, 6], pace: [[2, 0.3]], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 9), n(s + 12)], dur: 1, root: mod(s - 2, 7) }];
  } },
  down76: { starts: { major: [6, 5, 3], minor: [6, 5, 3] }, shift: -1, cells: [3, 5], pace: [[2, 0.3]], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 9), n(s + 13)], dur: 0.5, root: mod(s - 2, 7) }, { bass: n(s), upper: [n(s + 9), n(s + 12)], dur: 0.5, root: mod(s - 2, 7) }];
  } },
  up56: { starts: { major: [0, 1], minor: [0, 2] }, shift: 1, cells: [3, 5], pace: [[2, 0.65], [4, 0.2]], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 9), n(s + 11)], dur: 0.5, root: mod(s, 7) }, { bass: n(s), upper: [n(s + 9), n(s + 12)], dur: 0.5, root: mod(s - 2, 7) }];
  } },
  // the bass is held, becomes the dissonance and falls
  fifths2: { starts: { major: [7, 4], minor: [7, 4] }, shift: -1, cells: [3, 5], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 8), n(s + 10)], dur: 0.5, root: mod(s + 1, 7), bassDissonant: true }, { bass: n(s - 1), upper: [n(s + 8), n(s + 11)], dur: 0.5, root: mod(s - 3, 7) }];
  } },
  fifths2chrom: { starts: { major: [7], minor: [7] }, shift: -1, cells: [2, 3], whole: (k, s, r) => {
    const out: Chord[] = [];
    let b = pitch(k, s);
    for (let i = 0; i < (k.minor ? 3 : 2) - (r() < 0.3 ? 1 : 0); i++) {
      const low = up(b, -1, -1);
      out.push({ bass: b, upper: [up(b, 8, 14), up(b, 10, 18)], dur: 1, root: mod(s + 1 - i, 7), bassDissonant: true, dominant: true });
      out.push({ bass: low, upper: [up(b, 8, 14), up(b, 11, 19)], dur: 1, root: mod(s - 3 - i, 7) });
      b = up(b, -1, -2);
    }
    return out;
  } },
  parallel: { starts: { major: [7], minor: [7, 9] }, shift: -2, cells: [2, 3], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 7), n(s + 9)], dur: 1, root: mod(s, 7) }, { bass: n(s - 3), upper: [n(s + 6), n(s + 8)], dur: 1, root: mod(s - 3, 7) }];
  } },
  parallelSus: { starts: { major: [5], minor: [5] }, shift: -2, cells: [2, 3], cell: (k, s) => {
    const n = N(k), a = mod(s, 7), b = mod(s - 3, 7);
    return [
      { bass: n(s), upper: [n(s + 8), n(s + 9)], dur: 0.5, root: a }, { bass: n(s), upper: [n(s + 7), n(s + 9)], dur: 0.5, root: a },
      { bass: n(s - 3), upper: [n(s + 7), n(s + 8)], dur: 0.5, root: b }, { bass: n(s - 3), upper: [n(s + 6), n(s + 8)], dur: 0.5, root: b },
    ];
  } },
  // rising fifths with 4–3 suspensions that change between the voices
  fifthsUp: { starts: { major: [4], minor: [4, 6] }, shift: 1, cells: [1, 2], pace: [[2, 0.4]], stops: [2], cell: (k, s) => {
    const n = N(k), a = mod(s, 7), b = mod(s - 3, 7);
    return [
      { bass: n(s), upper: [n(s + 10), n(s + 11)], dur: 0.5, root: a }, { bass: n(s), upper: [n(s + 9), n(s + 14)], dur: 0.5, root: a },
      { bass: n(s - 3), upper: [n(s + 8), n(s + 14)], dur: 0.5, root: b }, { bass: n(s - 3), upper: [n(s + 11), n(s + 13)], dur: 0.5, root: b },
    ];
  } },
  fifthsUpChrom: { starts: { major: [4], minor: [6] }, shift: 1, cells: [1, 2], pace: [[2, 0.4]], stops: [2], cell: (k, s) => {
    const R = pitch(k, s), Q = pitch(k, s - 3), a = mod(s, 7), b = mod(s - 3, 7);
    if (diminished(k, s) || diminished(k, s - 3)) return null;
    return [
      { bass: R, upper: [up(R, 9, 16), up(R, 11, 19)], dur: 0.5, root: a }, { bass: R, upper: [up(R, 9, 15), up(R, 14, 24)], dur: 0.5, root: a },
      { bass: Q, upper: [up(Q, 11, 19), up(Q, 16, 28)], dur: 0.5, root: b }, { bass: Q, upper: [up(Q, 14, 24), up(Q, 16, 27)], dur: 0.5, root: b },
    ];
  } },
  // the bass climbs to each goal through its own sixth and seventh degree, then leaps to the third below
  carousel: { starts: { major: [5], minor: [7, 5] }, shift: -2, cells: [2, 3], cell: (k, s) => {
    if (diminished(k, s)) return null;
    const n = N(k), T = n(s), third = n(s + 9), a = mod(s, 7);
    return [
      { bass: up(T, -2, -3), upper: [third, up(T, 10, 17)], dur: 1, root: mod(s + 3, 7), dominant: true },
      { bass: up(T, -1, -1), upper: [up(T, 8, 14), up(T, 10, 17)], dur: 1, root: mod(s + 4, 7), dominant: true },
      { bass: T, upper: [up(T, 8, 14), third], dur: 1, root: a },
      { bass: n(s - 5), upper: [n(s + 7), third], dur: 1, root: a },
    ];
  } },
  // Corelli's falling chain of suspensions over other basses: a third down and a step up, first as six-five and sixth, then as ninth and triad
  thirds6: { starts: { major: [3, 6, 5], minor: [3, 6, 5] }, shift: -1, cells: [2, 4], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 11), n(s + 12)], dur: 1, root: mod(s - 2, 7) }, { bass: n(s - 2), upper: [n(s + 10), n(s + 12)], dur: 1, root: mod(s - 4, 7) }];
  } },
  thirds9: { starts: { major: [6, 3], minor: [6, 3] }, shift: -1, cells: [2, 4], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 8), n(s + 9)], dur: 1, root: mod(s, 7) }, { bass: n(s - 2), upper: [n(s + 7), n(s + 9)], dur: 1, root: mod(s - 2, 7) }];
  } },
  // a fourth down, a third up: 4 and 6
  fourths6: { starts: { major: [4, 8], minor: [4, 8] }, shift: -1, cells: [2, 4], cell: (k, s) => {
    const n = N(k);
    return [{ bass: n(s), upper: [n(s + 10), n(s + 11)], dur: 1, root: mod(s, 7) }, { bass: n(s - 3), upper: [n(s + 9), n(s + 11)], dur: 1, root: mod(s - 5, 7) }];
  } },
  // 4-3, 9-8, 7-6 over three steps up, then a third
  scale: { starts: { major: [4, 1], minor: [4, 1] }, shift: 4, cells: [1, 2], cell: (k, s) => {
    const n = N(k), over = (b: number, a: number, root: number): Chord[] => [
      { bass: n(b), upper: [n(a - 1), n(a)], dur: 0.5, root: mod(root, 7) }, { bass: n(b), upper: [n(a - 2), n(a)], dur: 0.5, root: mod(root, 7) }];
    return [...over(s, s + 11, s), ...over(s + 1, s + 10, s + 1), ...over(s + 2, s + 9, s)];
  } },
  lament: { starts: { major: [], minor: [7] }, shift: 0, cells: [1, 1], whole: (k, _s, r) => {
    const n = N(k), v: [Pitch, Pitch][] = [[n(4), n(1)]], iv: [Pitch, Pitch][] = [[n(3), n(0)]];
    const chromatic = r() < 0.6;
    return [
      ...(chromatic ? [{ bass: n(6, 1), pairs: v, dur: 1, root: 4 }] : []), { bass: n(6), pairs: v, dur: 1, root: 4 },
      ...(chromatic ? [{ bass: n(5, 1), pairs: iv, dur: 1, root: 3 }] : []), { bass: n(5), pairs: iv, dur: 1, root: 3 },
      { bass: n(4), pairs: [[n(6, 1), n(1)]], dur: 1, root: 4 },
    ];
  } },
  octaveRule: { starts: { major: [1, 6], minor: [1, 6] }, shift: 0, cells: [1, 1], whole: (k, s, r) => {
    const n = N(k), lead = k.minor ? 1 : 0;
    const one = (step: number, root: number, pairs: [Pitch, Pitch][], more: Partial<Chord> = {}, alter = 0): Chord => ({ bass: n(step, alter), pairs, root, dur: 1, ...more });
    const seven = n(6, lead);
    if (s === 1) {
      const rise = [
        one(1, 6, [[seven, n(3)]], { dominant: true }), one(2, 0, [[n(0), n(4)]]), one(3, 1, [[n(5), n(1)], [n(5), n(0)]]), one(4, 4, [[seven, n(1)]]),
        one(5, 3, [[n(3), n(0)]], {}, lead), one(6, 4, [[n(1), n(3)], [n(3), n(4)]], { dominant: true }, lead), one(7, 0, [[n(2), n(4)], [n(2), n(0)]]),
      ];
      return r() < 0.5 ? rise : rise.slice(0, 4);
    }
    const fall = [
      one(6, 4, [[n(4), n(1)]]), one(5, 3, [[n(3), n(0)]]), one(4, 4, [[seven, n(1)]]),
      one(3, 4, [[seven, n(1)]], { bassDissonant: true, dominant: true }), one(2, 0, [[n(0), n(4)]]), one(1, 6, [[seven, n(3)]], { dominant: true }), one(0, 0, [[n(2), n(4)], [n(2), n(0)]]),
    ];
    return fall;
  } },
};

export const startsOf = (id: SequenceId, minor: boolean) => KINDS[id].starts[minor ? 'minor' : 'major'];

/** A sequence from a start step on; null where it does not exist (a diminished goal). `free`: its harmonies may change faster or slower than usual. */
export function sequence(id: SequenceId, k: SpelledKey, start: number, r: () => number, free = false): Chord[] | null {
  const kind = KINDS[id];
  if (kind.whole) return kind.whole(k, start, r);
  let x = r();
  const pace = (free && kind.pace?.find(([, often]) => (x -= often) < 0)?.[0]) || 1;
  // quick ones have a cell more, very slow ones no more than they need
  const cells = (pace < 1 ? 1 : 0) + kind.cells[0] + Math.floor(r() * (kind.cells[1] - kind.cells[0] + 1) * (kind.cell!(k, start)?.some((c) => c.dur * pace > 1) ? 0 : 1));
  const out: Chord[] = [];
  let size = 0;
  for (let i = 0; i < cells; i++) {
    const cell = kind.cell!(k, start + i * kind.shift);
    if (!cell) { if (i < kind.cells[0]) return null; break; }
    size = cell.length;
    out.push(...cell.map((c) => ({ ...c, dur: c.dur * pace })));
  }
  if (kind.stops && r() < 0.5) {
    out.length -= size - kind.stops[0];
    // the last one fills its half bar
    if (pace < 1) out[out.length - 1].dur /= pace;
  }
  return kind.applied && r() < kind.applied ? sharpened(k, out) : out;
}
