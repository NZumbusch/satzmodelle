// Diminutions: every voice gets a motif of up to two bars for each part of the phrase. Its rhythms, what follows what,
// and the contours come from a count of some 220 fast movements by Vivaldi (figures.ts), completed by figures
// from op. 3, triplets and closes. A passage has a theme: the opening states it, sequences take up a piece of it. Of
// several motifs the one that fits best is taken; where a contour would make parallel fifths or octaves or a harsh
// clash, another one with the same rhythm steps in. Pure.
import type { LineNote } from './models';
import { COUNTED, FOLLOWS } from './figures';
import { METRES, type Family, type Metre } from './metre';
import type { Form, Harmony, Part } from './phrases';
import { SEQUENCES, mod, pitch, up, type Pitch, type SpelledKey } from './sequences';

export type Decoration = 'none' | 'upper' | 'bass' | 'both';
export const DECORATIONS: Decoration[] = ['none', 'upper', 'bass', 'both'];
type Random = () => number;
/** semiquavers in a harmony of length 1 */
const GRID = 8;
/** Notes with their lengths in semiquavers; no pitch: a rest. `tie`: goes on from the same note before it. */
type Figure = { p: Pitch | null; n: number; tie?: boolean }[];

/**
 * A figure for one minim, a bar of 3/4 or 3/8 or a dotted crotchet, written as letters. A digit gives the length in semiquavers of all
 * that follows (at first 1; 0: ten, :: twelve), / makes it half of one.
 *   t        the note of the voice itself; ~ the same, tied to the note before; o its octave, O the step under that; . a rest
 *   k l m n  the next notes of the chord below, in turn; K the neighbour under k
 *   a b c z  the next notes of the chord above
 *   + -      a step up or down from the note before
 *   d e f g h i  one to six steps down the scale; u v w y one to four steps up
 *   P Q R S  the last four steps that lead into the next note; x that note itself, early: ~ in the next figure goes on with it
 * A * makes triplets of it: twelve parts to the minim instead of eight.
 * Figures for a minim also serve in 3/4: the first half is played twice; where no note begins in the middle, the form for three crotchets follows a |.
 */
type Shape = string;
/** How many notes a figure has. */
const notesIn = (x: Shape) => { let n = counts.get(x); if (n === undefined) counts.set(x, (n = x.replace(/\|.*|[^a-zA-Z+-]/g, '').length)); return n; };
const counts = new Map<Shape, number>();
const HOLD = '~', REPEAT = '2tttt', BROKEN = 'tklktklk', SUSPEND = '2~lkt', QUICK = ['tdefedtu', 'tdtuvuvw', 'tbabtbab', 'tdtuPQRS'], STEPS = ['2tuvu', '2t1de2dt', '2tdtS'];
/** A motif is one to four figures in turn. */
interface Motif { figures: Shape[]; weight: number }
/** "weight figure" or "weight figure figure" */
const motifs = (...list: string[]) => list.map((x): Motif => { const [weight, ...figures] = x.split(' '); return { figures, weight: Number(weight) }; });
const TOP: Record<Form, Motif[]> = {
  tutti: motifs(
    '1 2tttt', '1 2tttt tklktklk', '1 tttttttt 2tttt', '2 2tttt tdtuPQRS', '1 2tttS', '1 tklktklk 2tttt', '1 tklktklk',
    // quavers along the scale and across the chord
    '3 2tdef', '2 2tded', '3 2tabc', '2 2tklk', '2 2ttoo', '2 2tolk', '2 2tkab', '2 2tuvw', '3 2tklm', '2 2tbab', '1 2ttuu 2tttt', '3 2tuvu', '2 2tudt', '3 2tdtS', '3 2tQRS', '2 2t4t2k|2t4t4k2t', '2 2t4a2t', '3 2tk.x', '2 4t2tS',
    // after a rest, like an upbeat
    '2 2.tkl', '2 2.tuv', '2 2.ttt', '2 2.PQR', '1 2.t1defg', '2 2.1tuvwyv',
    // quavers with a turn
    '3 2t1de2dt', '3 2t1de2fg', '2 2t1uv2wy', '3 2t1uv2ut tklktklk', '2 2t1ed2tt', '2 2t1edtuvw', '2 2ttt1RS', '2 2tt1def', '2 2t1tu2vt|2t1tu2vuvt', '2 4t1uvwy', '2 6t1RS|4t6t1RS',
    // semiquavers
    '3 tdefghio', '2 toihgfed 2tklm',
    '1 1t/defghi4o', '2 3t/de3t/de', '1 1t/defghi2tt',
    '5 tdtuvuvw', '5 tdefedtu', '4 tutdefgh', '4 tdtuPQRS', '3 tuvutdtu', '3 2tu1vutd', '2 tutuvuvu', '2 tuvwyvut', '2 4t1PQRS', '1 tdutvuwv', '2 1tdef4e 2tttt', '1 1tu6a', '1 1t2ttt1t', '1 2t1tt2tt 2tklk',
  ),
  solo: motifs(
    // across the strings
    '4 tbabtbab', '3 tlnltlnl', '3 tklktklk', '3 tkKktkKk', '2 tavatava', '2 tatatata', '2 tklttklt', '2 tatktatk', '2 tktatkta', '2 tkkttkkt', '2 tkkktkkk', '1 tlnnnltt', '1 taaataaa', '1 tllltlll', '1 tadatada', '1 tklmtklm', '1 tkmktuvt',
    // after a rest or a tied note, like an upbeat
    '2 .tutdefg', '2 .tkltklk', '1 .tabcbab', '2 ~tdefedt', '1 2.1tuvwyv', '1 2.tuv',
    // along the scale
    '2 tklmnmlk', '2 tabcbabt', '1 toktlaka',
    '3 tvutdutd', '3 tvuvtvuv', '3 tvuvtudt', '2 tuvutvut', '2 tuvtedte', '2 tdtuvuvw', '2 tdutvuwv', '2 tutdedef', '2 tdefedtu', '2 tdtatdta', '2 tdefghio', '2 toihgfed tkmktkmk', '2 tdefgQRS', '2 tuvw2yS', '1 tdeftdef', '1 tedtetde',
    // quicker and slower notes in turn
    '3 2t1de2fg', '2 2t1fg2h1io', '2 1tdef2ed', '2 2tuvw', '2 2tdef', '2 2tttt tklktklk', '2 2t1edtuvw', '2 tuvu2tk', '1 tdtu2tk', '3 4t1PQRS', '2 ~ 4t1PQRS', '2 ~ tdefedtu', '2 1tu6a 4t1PQRS', '2 2t4a2t',
    // demisemiquavers
    '3 3t/de3t/de', '2 3t/uv3w/vu', '1 1t/tttttt1t/tttttt', '2 1t/defghi4o', '1 2t/defg2h1RS', '1 1t/dudu1t2tk',
    // triplets
    '2 *2tdefgh', '1 *2tabcba', '2 *2tkltkl', '1 *2tkttat', '1 *2tvutde', '1 *tklmlktklmlk', '1 *tktatatktata',
    '1 3t1dtuvu', '1 2takt tbabtbab', '2 2t4t2k|2t4t4k2t', '1 1t2tka1t', '1 1tuvw4v tdefedtu', '1 2tatb|2tabcba',
  ),
};
const CADENCE: Record<Form, Motif[]> = {
  tutti: motifs('1 2tttt', '1 2tttt tklktklk', '3 2tuvu', '2 2tQRS', '2 tdtuPQRS', '2 2t1uv2ut 2tktk', '1 2tttS', '2 tdefedtu 2tktk', '3 2t1de2dt', '1 2tktk', '1 4tt', '1 2ttt1RS'),
  solo: motifs('2 tdtuPQRS', '2 tdefedtu', '2 tvutdutd', '2 tklktklk', '1 tdtu2tk', '1 tuvu2tk', '1 2t1de2dt', '1 6t1RS|4t6t1RS', '2 tbabtbab', '1 tvuvtvuv'),
};
const BASS: Record<Form | 'cadence', Motif[]> = {
  tutti: motifs('4 2tttt', '3 4tt', '2 4tS', '2 2tdtS', '1 ~', '2 6t2t|4t6t2t', '3 2t1oO2ot', '3 2tuvu', '2 tttttttt', '2 2tuvt|4t2uvwv', '3 2tttS', '2 2tatS', '2 2tQRS', '2 4to', '2 2toto', '1 2toot', '2 2tktt', '1 4t2t1de', '1 2tdtk', '2 2tdto', '1 5t1QRS|4t5t1QRS', '1 2t1ed2tt', '1 2t1tu2vt|2t1tu2vuvt'),
  solo: motifs('7 ~', '3 4tt', '2 4t.', '1 2tttt', '3 2tuvt|4t2uvwv', '2 2tuvu', '2 2tklk', '1 2totS', '1 2t.t.', '1 2t.tS', '1 2tatS', '2 2tQRS', '3 4tS', '2 4tk', '1 2tdtk', '2 2tdef', '2 2tdto', '1 2toot', '2 4to', '2 2tkKt', '1 2t1de2dt', '1 2tt1PQRS'),
  cadence: motifs('2 4tt', '2 2tttt', '2 4tS', '2 2tatS', '2 2toto 2tatS', '2 2tdto', '2 2tQRS', '2 4to'),
};
/** What all play together in octaves, as at the beginning of many tuttis. */
const UNISON = motifs('2 2t1ed2tt', '2 2tkKk 2tttt', '2 2tttS', '2 2tabt', '2 2tt1tuvu', '1 2tuvt', '2 tdefedtu 2tttt', '1 4tt', '1 2t1tt2tt 2tklk');
const TOGETHER = 0.2;
/** Sometimes the bass has the quick figure and the violins its quavers. */
const RUNS = motifs('2 tdtuvutd', '2 2t1edtuvw', '2 tuvwyvut', '2 tdefedtu', '2 tdefghio', '1 tuvutdtu', '2 tdtuPQRS', '2 tkKktdtu 2tttt', '2 tklktdtu', '1 toihgfed 2tttt');
const CALM = motifs('4 2tttt', '3 4tt', '2 ~', '2 2tttS', '1 4t2t.');
const EXCHANGE: Record<Form, number> = { tutti: 0.16, solo: 0.05 };
/** The last dominant: a long note, often with a trill, that goes to the tonic early, or 2 – 7 – 1. */
const CLOSES = motifs('4 6t2x|4t6t2x', '1 4t2t1tx', '2 4tk');
/** In a solo a part often ends with a breath before the next motif begins. */
const BREATHS = motifs('2 2tktt', '3 4tk', '2 4t.', '3 4tt', '2 2tde.', '1 8t'), BREATH: Record<Form, number> = { tutti: 0.12, solo: 0.25 };
/** The accompanying second violin. */
const UNDER: Record<Form, Motif[]> = { tutti: motifs('5 2tttt', '2 2.t.t', '2 2.ttt', '1 4tt', '2 8.', '1 4t.'), solo: motifs('5 ~', '3 2tttt', '2 2.t.t', '1 2.ttt', '2 4tt', '2 4t.') };
/** The figures that are not counted, and those for all cases. */
interface Kit { repeat: Shape; suspend: Shape; cadence: Record<Form, Motif[]>; ground: Motif[]; unison: Motif[]; runs: Motif[]; calm: Motif[]; closes: Motif[]; breaths: Motif[]; under: Record<Form, Motif[]>; /** where nothing else fits: quick ones and others */ plain: { quick: Shape[]; steps: Shape[]; more: Shape[] } }
const MINIMS: Kit = { repeat: REPEAT, suspend: SUSPEND, cadence: CADENCE, ground: BASS.cadence, unison: UNISON, runs: RUNS, calm: CALM, closes: CLOSES, breaths: BREATHS, under: UNDER, plain: { quick: QUICK, steps: STEPS, more: [BROKEN, '2tt1tklk'] } };
/** For a bar of 3/8 or a dotted crotchet. */
const SIXES: Kit = {
  repeat: '2ttt', suspend: '2~kt',
  cadence: { tutti: motifs('2 2ttt', '3 2tut', '2 2tRS', '2 2tkl', '1 4tS', '1 2ttS', '1 tdtuvu'), solo: motifs('2 tdtuvu', '2 tdefed', '2 2tRS', '2 2tkl', '1 4tS', '1 tkltkl', '2 2tut') },
  ground: motifs('3 6t', '3 2ttt', '3 4tS', '1 2toS', '2 4to'),
  unison: motifs('3 2tkt', '2 2ttS', '2 2tut', '2 2tkl', '1 4tt', '1 2tat'),
  runs: motifs('3 tdtuvu', '2 tuvuvu', '2 tdefed', '1 2tuv', '1 tdeRQS'), calm: motifs('3 2ttt', '3 4tt', '2 6t', '2 ~'),
  closes: motifs('4 4t2x', '2 3t1t2x', '2 4tk'), breaths: motifs('3 4t.', '3 6t', '2 4tk'),
  under: { tutti: motifs('4 2ttt', '3 4tt', '2 2.tt', '2 4t.', '2 6.', '1 6t'), solo: motifs('6 ~', '2 2ttt', '2 4t.', '2 2.tt', '2 6t') },
  plain: { quick: ['tdtuvu', 'tdefed', 'tkltkl'], steps: ['2tut', '2tdt', '2tdS'], more: ['tklklk', '2tkl', '2tkt'] },
};
/** A rhythm of half a bar with its contours, the usual one first. */
interface Group { rhythm: string; weight: number; contours: Shape[] }
type Table = 'topTutti' | 'topSolo' | 'bassTutti' | 'bassSolo';
const rhythmOf = (x: Shape) => x.replace(/\|.*/, '').replace(/[a-wyzA-Z+-]/g, 't');
/** Rhythms that reach over the half bar only work where the next note belongs to the chord, so they are tried more often. */
const ACROSS = 4;
/** The same for rhythms that begin after a rest, like an upbeat. */
const LATER = 2.5;
/** A bar of one long note always fits, so in 3/4 and 3/8 it is tried less often. */
const RESTING = 0.35;
/** Quick figures fit less often than plain ones, so they are tried more often; the bass of a solo is calmer. */
const PACE: Record<Table, number> = { topTutti: 0.5, topSolo: 0.35, bassTutti: 0, bassSolo: -0.9 };
/** The counted rhythms and those of the lists above, which add contours, triplets and demisemiquavers. */
type Vocabulary = Record<Table, Map<string, Group>>;
const vocabulary = (family: Family) => Object.fromEntries((Object.keys(COUNTED[family]) as Table[]).map((name) => {
  const groups = new Map<string, Group>();
  for (const line of COUNTED[family][name]) {
    const [often, contours] = line.split('|');
    // very frequent rhythms leave some room for the others
    groups.set(rhythmOf(contours.split(' ')[0]), { rhythm: rhythmOf(contours.split(' ')[0]), weight: (name.startsWith('top') && family !== 'compound' && family !== 'common' && notesIn(contours.split(' ')[0]) < 2 ? RESTING : 1) * Number(often) ** 0.65 * (contours.includes('x') ? ACROSS : 1) * (/^[\d:]?\./.test(contours) ? LATER : 1) * Math.max(1, notesIn(contours.split(' ')[0])) ** PACE[name], contours: contours.split(' ') });
  }
  const form = name.endsWith('Tutti') ? 'tutti' : 'solo';
  if (family === 'common') for (const m of name.startsWith('top') ? TOP[form] : BASS[form]) m.figures.forEach((x, i) => {
    const rhythm = rhythmOf(x), have = groups.get(rhythm);
    if (!have) groups.set(rhythm, { rhythm, weight: i ? 1 : m.weight, contours: [x] });
    else if (!have.contours.includes(x)) have.contours.splice(6 + 2 * i, 0, x);
  });
  return [name, groups];
})) as Vocabulary;
type Following = Record<Table, Map<string, { rhythm: string; weight: number }[]>>;
const following = (family: Family) => Object.fromEntries(Object.entries(FOLLOWS[family]).map(([name, x]) => [name, new Map(Object.entries(x).map(([from, to]) => {
  const words = to.split(' ');
  return [from, words.flatMap((w, i) => (i % 2 ? [] : [{ rhythm: w, weight: Number(words[i + 1]) }]))];
}))])) as Following;
/** What each family of metres is made of; read when it is needed first. */
const books = new Map<Family, { words: Vocabulary; after: Following; kit: Kit; /** other contours for a figure */ similar: Map<string, Shape[]> }>();
function bookOf(family: Family) {
  let x = books.get(family);
  if (!x) books.set(family, (x = { words: vocabulary(family), after: following(family), kit: family === 'eight' || family === 'compound' ? SIXES : MINIMS, similar: new Map() }));
  return x;
}
/** How two bars are built from half bars, and about how often in a hundred: set so that neighbouring bars relate as they do in the scores. */
const PLANS: Record<Form, [string, number][]> = {
  tutti: [['ABCD', 26], ['ABAB', 9], ['AAAA', 10], ['ABCC', 10], ['AABC', 10], ['ABCB', 10], ['ABCA', 10], ['AAAB', 2], ['ABAC', 3], ['ABBB', 4], ['AABA', 4], ['ABBA', 4]],
  solo: [['AAAA', 24], ['ABCD', 18], ['AABC', 11], ['ABBB', 7], ['AAAB', 3], ['ABAB', 5], ['ABCC', 8], ['ABBC', 6], ['ABCB', 6], ['ABAC', 2], ['AABA', 5], ['ABBA', 4]],
};
/** The bass is much steadier than the violins. */
const GROUND: Record<Form, [string, number][]> = {
  tutti: [['AAAA', 40], ['AAAB', 14], ['ABAB', 10], ['AABA', 7], ['ABBB', 7], ['AABC', 7], ['ABAC', 7], ['ABCD', 6]],
  solo: [['AAAA', 28], ['AAAB', 14], ['ABAB', 14], ['AABA', 8], ['ABBB', 9], ['AABC', 9], ['ABAC', 8], ['ABCD', 9]],
};
/** In a sequence every step is alike: one figure, or two in turn. */
const STEPWISE: Record<Form, number> = { tutti: 0.35, solo: 0.6 };
/** How often a later part takes up the theme. */
const THEME: Record<Form, number> = { tutti: 0.45, solo: 0.35 };
/**
 * How a new motif relates to the one before, counted where the rhythm of a bar changes: it keeps the end, the beginning
 * or both halves in turn, else it contrasts.
 */
const RELATED: Record<Form, [Relation, number][]> = {
  tutti: [['end', 18], ['beginning', 15], ['turned', 12], ['contrast', 55]],
  solo: [['end', 18], ['beginning', 18], ['turned', 11], ['contrast', 53]],
};
type Relation = 'end' | 'beginning' | 'turned' | 'contrast';
/** How evenly the contours of a rhythm are used (0: all alike), and how often two of them are joined; the scores hardly ever repeat a contour of eight notes. */
const FLAT = 0.35, SPLICED = 0.55, EVEN: Record<string, number> = { tttttttt: 4, '2tttt': 3, tttttttttttt: 4, '2tttttt': 3, tttttt: 2 };
const TRIES = 22;
/** Of so many motifs that fit, the one that flows best is taken. */
const GOOD = 4;
const STRAY = 0.8;
/** How low and how high the figures of the voices go. */
const LIMITS: [number, number][] = [[36, 64], [50, 84], [55, 89]];

/** The neighbour in the scale; notes of the chord keep their accidental, no augmented seconds. */
function neighbour(k: SpelledKey, chord: Pitch[], p: Pitch, d: 1 | -1): Pitch {
  const own = chord.find((c) => mod(c.l - p.l - d, 7) === 0);
  const tonic = pitch(k, 0);
  const near = own ?? pitch(k, mod(p.l + d - tonic.l, 7));
  const m = near.m + 12 * Math.round((p.m + d * 1.5 - near.m) / 12);
  const size = Math.abs(m - p.m);
  return { l: p.l + d, m: size === 0 || size > 2 ? p.m + d * (size ? 2 : 1) : m };
}
const steps = (k: SpelledKey, chord: Pitch[], from: Pitch, d: 1 | -1, count: number): Pitch[] => {
  const out = [from];
  while (out.length <= count) {
    const q = neighbour(k, chord, out.at(-1)!, d);
    // in minor the sixth is raised on the way to a raised seventh
    const has = (l: number) => chord.find((c) => mod(c.l - l, 7) === 0), after = has(q.l + d);
    out.push(!has(q.l) && after && mod(d * (after.m - q.m), 12) === 3 ? { l: q.l, m: q.m + d } : q);
  }
  return out.slice(1);
};

/** Before a new chord the accidentals of the present one still count: a leading note stays raised. */
const around = (h: Harmony, next: Harmony) => [...h.voices, ...next.voices];

/** At most a figure's length of one harmony. */
interface Cell { h: Harmony; /** semiquavers of a figure in this metre, from one accent to the next, and before this cell in the same figure */ whole: number; beat: number; from: number; /** voices that follow */ next: Harmony; at: number; n: number; /** the figure's place in the part, and its own */ k: number; i: number; first: boolean; /** the last chord follows */ last: boolean }

/** The notes around one voice of a harmony: what can be reached by step, on the chord, and into the next note. */
interface Reach { own: Pitch[]; under: Pitch[]; over: Pitch[]; down: Pitch[]; rise: Pitch[]; back: [Pitch[], Pitch[]] }
const reached = new WeakMap<Harmony, Map<Harmony, Reach[]>>();
function reach(h: Harmony, next: Harmony, v: number): Reach {
  let m = reached.get(h);
  if (!m) reached.set(h, (m = new Map()));
  let all = m.get(next);
  if (!all) m.set(next, (all = []));
  if (all[v]) return all[v];
  const t = h.voices[v], x = next.voices[v];
  // over a suspension the note it resolves to already counts
  const own = next.root === h.root ? around(h, next) : h.voices;
  const chord = h.voices.filter((_, i) => i || !h.bassDissonant);
  /** The notes of the chord on one side, in turn. */
  const ladder = (d: 1 | -1) => [0, 1, 2].flatMap((o) => chord.filter((y) => mod(y.l - t.l, 7)).map((y) => {
    const by = d > 0 ? mod(y.l - t.l, 7) : -mod(t.l - y.l, 7), at = up(t, by, d * mod(d * (y.m - t.m), 12));
    return up(at, 7 * o * d, 12 * o * d);
  })).concat([1, 2].map((o) => up(t, 7 * o * d, 12 * o * d))).sort((p, q) => d * (p.m - q.m)).filter((p, i, list) => !i || p.m !== list[i - 1].m);
  const into = (side: 1 | -1) => steps(next.key, around(h, next), x, side, 4);
  return (all[v] = { own, under: ladder(-1), over: ladder(1), down: steps(h.key, own, t, -1, 6), rise: steps(h.key, own, t, 1, 4), back: [into(-1), into(1)] });
}

/** Digits of figures beyond nine. */
const LONGER: Record<string, number> = { 0: 10, ':': 12 };
/** The figure of one voice (0 the bass) in a cell; null where it does not fit there. `tied`: its note was already there. */
function figure(shape: Shape, c: Cell, v: number, tied: boolean): Figure | null {
  const { h, next, n } = c, t = h.voices[v], x = next.voices[v];
  if (shape === HOLD || n > c.whole) return [{ p: t, n, tie: shape === HOLD || n > 2 }];
  const [first, three] = shape.split('|'), triplet = shape[0] === '*', scale = triplet ? 1.5 : 1, beat = c.beat * scale;
  const read = (x: string) => {
    const out: { id: string; n: number }[] = [];
    let size = 1;
    for (const id of x) if (id >= '0' && id <= ':') size = LONGER[id] ?? Number(id); else if (id === '/') size = 0.5; else if (id !== '*') out.push({ id, n: size });
    return out;
  };
  let list = read(n === 12 && three ? three : first), length = list.reduce((a, y) => a + y.n, 0) / scale;
  if (length === 8 && n !== 8) {
    // the first crotchet alone, or twice before the second one
    if (triplet || (n !== 4 && n !== 12)) return null;
    let half = 0, sum = 0;
    while (sum < beat) sum += list[half++].n;
    if (sum > beat || (n === 4 && three)) return null;
    if (n === 4) list.length = half; else list.unshift(...list.slice(0, half).map((y) => (y.id === '~' ? { ...y, id: 't' } : y)));
    if (n === 12 && list[half].id === '~') [list[0], list[half]] = [list[half], list[0]];
  } else if (length !== n) {
    // a harmony that takes only a part of the bar gets that part of the figure
    let at = 0;
    const cut = list.filter((y) => { const here = at; at += y.n / scale; return here >= c.from && here < c.from + n; });
    length = cut.reduce((a, y) => a + y.n, 0) / scale;
    at = 0;
    if (!cut.length || length !== n || (c.from && !list.some((y) => { const here = at; at += y.n / scale; return here === c.from; }))) return null;
    // the new harmony begins with its own note
    list = c.from && (cut[0].id !== '.' || !v) ? [{ ...cut[0], id: 't' }, ...cut.slice(1)] : cut;
  }
  if (list[0].id === '~' && !tied) list[0] = { ...list[0], id: 't' };
  // a note that is held over, like every suspension, may not be left out
  if (list[0].id === '.' && tied && v) return null;

  const { own, under, over, down, rise, back: into } = reach(h, next, v);
  /** Another form of a note of the chord: a natural seventh beside the leading note. */
  const against = (p: Pitch) => h.voices.some((y) => mod(y.l - p.l, 7) === 0 && mod(y.m - p.m, 12) !== 0);
  const inChord = (p: Pitch) => h.voices.some((y) => mod(y.l - p.l, 7) === 0);
  // the next note as an upbeat, unless it contradicts an accidental of this chord
  const soon = h.voices.some((y) => mod(y.l - x.l, 7) === 0 && mod(y.m - x.m, 12)) ? t : x;
  const octave = v === 0 && t.m < 50 ? up(t, 7, 12) : up(t, -7, -12);
  // into the next note if possible from the side that is further away
  const away = x.m > t.m ? 1 : -1;
  for (const side of [-away, away] as (1 | -1)[]) {
    const back = into[side === 1 ? 1 : 0];
    const note = (id: string): Pitch | null => {
      if (id === '.') return null;
      if (id === 'o') return octave;
      if (id === 'O') return neighbour(h.key, own, octave, -1);
      if (id === 'x') return soon;
      if (id === 'K') return neighbour(h.key, own, under[0], -1);
      for (const [ids, notes] of [['klmn', under], ['abcz', over], ['defghi', down], ['uvwy', rise], ['SRQP', back]] as [string, Pitch[]][]) if (ids.includes(id)) return notes[ids.indexOf(id)];
      return t;
    };
    let at = 0, prev = t;
    const out = list.map((y) => {
      const p = y.id === '+' || y.id === '-' ? steps(h.key, own, prev, y.id === '+' ? 1 : -1, 1)[0] : note(y.id);
      if (p) prev = p;
      return { p, n: y.n, id: y.id, at: (at += y.n) - y.n };
    });
    // a note foreign to the chord is not reached and left by leap
    const far = (p: Pitch, q?: Pitch | null) => !!q && Math.abs(p.l - q.l) > 1;
    const loose = out.some(({ p }, i) => p && !own.some((z) => mod(z.l - p.l, 7) === 0) && far(p, out[i - 1]?.p) && far(p, i + 1 < out.length ? out[i + 1].p : x));
    // on a crotchet only notes of the chord, but the bass may pass; no note twice where a step leads on
    const good = out.every((y, i) => !y.p || !against(y.p) && (y.at % beat || inChord(y.p) || (v === 0 && 'PQRS'.includes(y.id))) && !(y.id === 'S' && i && out[i - 1].p?.m === y.p.m && y.n < 2));
    if (good && !loose) return out.map(({ p, n: long, id }) => ({ p, n: long / scale, ...(id === '~' ? { tie: true } : {}) }));
    if (!list.some((y) => 'PQRS'.includes(y.id))) return null;
  }
  return null;
}

type Triple = [Shape, Shape, Shape];
/** The figures of a cell, which shapes they come from, and which voices were there early; null: nothing fits. */
type Solved = { figures: Figure[]; shapes: Triple; on: string } | null;
/** Semitones a voice may leap inside a figure. */
const WIDEST = [16, 16, 24];
/** So many other contours are tried. */
const OTHERS = 8;

/** What sounds at every sixth of a semiquaver, so that triplets and demisemiquavers fit; a crotchet has 24; 0: a rest. */
const spreads = new WeakMap<Figure, Uint8Array>();
function spread(f: Figure): Uint8Array {
  let x = spreads.get(f);
  if (!x) {
    x = new Uint8Array(f.reduce((n, y) => n + Math.round(y.n * 6), 0));
    let at = 0;
    for (const { p, n } of f) x.fill(p?.m ?? 0, at, (at += Math.round(n * 6)));
    spreads.set(f, x);
  }
  return x;
}
/** 1 for octaves, 8 for fifths, else 0. */
const perfect = (a: number, b: number) => { const s = (b - a + 144) % 12; return s === 0 || s === 7 ? s + 1 : 0; };

/** Parallel fifths or octaves between neighbouring notes or from one accent to the next (`beat`, as in `spread`: a crotchet), up to the first notes of the next harmony; an octave leap is no motion. */
export function parallels(voices: Figure[], next: Pitch[], beat = 24): boolean {
  const grid = voices.map(spread), size = grid[0].length, at = (v: number, t: number) => (t < size ? grid[v][t] : next[v].m);
  for (let i = 0; i < grid.length; i++) for (let j = i + 1; j < grid.length; j++) for (let t = 1; t <= size; t++) {
    const a1 = at(i, t), b1 = at(j, t);
    if (!a1 || !b1) continue;
    const now = perfect(a1, b1);
    if (now) for (const back of [1, beat]) {
      if (back > 1 && t % beat) break;
      const a0 = grid[i][t - back], b0 = grid[j][t - back];
      if (a0 && b0 && (a1 - a0) % 12 && (b1 - b0) % 12 && now === perfect(a0, b0)) return true;
    }
  }
  return false;
}

/** Voices that disturb each other: a foreign note on a crotchet in a second or seventh, two foreign ones that do not fit, a voice under the bass. */
function harsh(voices: Figure[], h: Harmony, beat: number): boolean {
  const grid = voices.map(spread), own = new Set(h.voices.map((v) => v.m % 12));
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) for (let t = 0; t < grid[0].length; t++) {
    const a = grid[i][t], b = grid[j][t];
    // only where something changes
    if (!a || !b || (t % beat && a === grid[i][t - 1] && b === grid[j][t - 1])) continue;
    if (i === 0 && b <= a) return true;
    const count = (own.has(a % 12) ? 0 : 1) + (own.has(b % 12) ? 0 : 1), gap = (b - a + 144) % 12;
    if (count && (gap === 1 || gap === 2 || gap > 9) && (count === 2 || t % beat === 0)) return true;
  }
  return false;
}

/**
 * How badly a voice gets from one figure into the next, on average: by step it flows, a fourth or more breaks it off.
 * Most of all where another motif begins (`fresh`): there Vivaldi leads on by step, while a motif that is repeated may leap.
 */
function joins(list: (Figure | null | undefined)[], form: Form, fresh: (i: number) => boolean): number {
  let sum = 0, n = 0;
  list.forEach((f, i) => {
    const w = fresh(i + 1) ? 2 : 0.6;
    const a = f?.at(-1), b = list[i + 1]?.[0];
    if (!a?.p || !b?.p || f!.length < 3) return;
    const size = Math.abs(a.p.l - b.p.l), before = f!.at(-2)?.p;
    // straight on in the same direction has the most drive
    const on = before && size === 1 && (a.p.l - before.l) * (b.p.l - a.p.l) > 0;
    sum += w * (size === 0 ? 0.3 : size === 1 ? (on ? 0 : 0.1) : size === 2 ? 0.6 : size > 13 ? 6 : form === 'solo' || size < 7 ? 1.2 : 0.6);
    n += w;
  });
  return n ? sum / n : 0.6;
}
/** How often a figure that comes back has another contour than the first time: a motif is known by its shape, not by its rhythm alone. */
function strays(list: (Figure | null | undefined)[], names: Shape[]): number {
  const seen = new Map<Shape, string>();
  let off = 0, n = 0;
  list.forEach((f, i) => {
    if (!f || f.length < 3) return;
    const way = f.slice(1).map((x, j) => (x.p && f[j].p ? Math.sign(x.p.l - f[j].p!.l) : 9)).join(), first = seen.get(names[i]);
    if (first === undefined) seen.set(names[i], way);
    else { n++; if (first !== way) off++; }
  });
  return n ? off / n : 0;
}
/** How much smaller the figures are than in the scores, where a figure of half a bar spans a fourth to a fifth, in solos a sixth. */
function narrow(list: (Figure | null | undefined)[], form: Form): number {
  const spans = list.flatMap((f) => { const l = (f ?? []).flatMap((x) => (x.p ? [x.p.l] : [])); return l.length > 2 ? [Math.max(...l) - Math.min(...l)] : []; });
  return spans.length ? Math.max(0, (form === 'solo' ? 4.6 : 3.6) - spans.reduce((n, x) => n + x, 0) / spans.length) : 0;
}
/** What easy motifs lack, since they always fit: notes that reach over the half bar, beginnings after a rest, quick notes. */
function lively(list: (Figure | null | undefined)[], names: Shape[]): number {
  const over = names.filter((x) => /x(\||$)/.test(x) || /^[\d:]?\./.test(x)).length;
  return (0.7 * over + 0.04 * list.reduce((n, f) => n + (f?.length ?? 0), 0)) / names.length;
}
/** How much of a line stays on one note. Plain motifs always fit, so without this they would win too often. */
function still(list: (Figure | null | undefined)[]): number {
  const p = list.flatMap((f) => (f ?? []).filter((x) => !x.tie).map((x) => x.p?.m));
  return p.filter((x, i) => i && x === p[i - 1]).length / Math.max(8, p.length);
}
/** Neighbouring parts differ in pace, or one moves by step and the other by leap or on one note. */
function contrast(a: Motif, b: Motif): boolean {
  const [x, y] = [a, b].map((m) => m.figures[0]), kind = (s: Shape) => (/[klmnabcoK]/.test(s) ? 2 : /[defghiuvwyPQR]/.test(s) ? 1 : 0);
  return kind(x) !== kind(y) || Math.max(notesIn(x), notesIn(y)) >= 1.5 * Math.min(notesIn(x), notesIn(y));
}

/** What is known about the cells of a passage, by the time they begin; for several versions of the same harmonies. */
export type Memo = Map<number, Map<string, unknown>>;
/** How much two figures differ in what they are made of: repeated notes, steps, leaps. */
const madeOf = (x: Shape) => [/t/g, /[defghiuvwyPQRSK+-]/g, /[klmnabczoO]/g].map((k) => (x.match(k) ?? []).length);
const unlike = (x: Shape, y: Shape) => { const a = madeOf(x), b = madeOf(y); return a.reduce((n, z, i) => n + Math.abs(z - b[i]), 0); };

export function decorate(h: Harmony[], parts: Part[], what: Decoration, form: Form, metre: Metre, r: Random, memo: Memo = new Map()): LineNote[] | null {
  /** semiquavers of a figure */
  const { cell: whole, beat, family } = METRES[metre], { words, after: follow, kit, similar } = bookOf(family);
  if (what === 'none') return null;
  const upper = what !== 'bass', low = what !== 'upper';
  const pick = (l: readonly Motif[]) => {
    let x = r() * l.reduce((n, m) => n + m.weight, 0);
    return l.find((m) => (x -= m.weight) < 0) ?? l[0];
  };
  const lines: LineNote[] = [];
  const held: (LineNote | null)[] = [null, null, null];
  const before = (i: number, v: number) => h[i - 1]?.voices[v].m === h[i].voices[v].m;

  /** A motif of up to two bars: how its half bars repeat, and rhythms that follow each other as in the scores. */
  const invent = (name: Table, steady: boolean, not?: Shape): Motif => {
    const groups = words[name], low = name.startsWith('bass'), all = [...groups.values()].filter((g) => !low || !g.rhythm.replace(/^[\d:]/, '').startsWith('.'));
    const draw = <T extends { weight: number }>(l: T[]): T => { let x = r() * l.reduce((n, y) => n + y.weight, 0); return l.find((y) => (x -= y.weight) < 0) ?? l[0]; };
    const one = (g: Group) => draw(g.contours.map((x, j) => ({ x, weight: 1 / (j + 3) ** FLAT }))).x;
    // even notes: the first crotchet of one contour and the second of another make a new one
    const contour = (g: Group): Shape => { const x = one(g), cut = EVEN[g.rhythm]; return cut && r() < SPLICED ? x.slice(0, cut) + one(g).slice(cut) : x; };
    const a = draw(all.filter((g) => g.rhythm[0] !== '~' && !/^[\d:]\.$/.test(g.rhythm) && (!not || g.rhythm !== rhythmOf(not))));
    // a triplet goes on in triplets
    if (a.rhythm[0] === '*') return { figures: [contour(a)], weight: 1 };
    const after = (g: Group): Group => {
      const next = (follow[name].get(g.rhythm) ?? []).filter((x) => x.rhythm !== g.rhythm).flatMap((x) => { const y = all.find((z) => z.rhythm === x.rhythm); return y ? [{ ...y, weight: x.weight }] : []; });
      if (next.length && r() < 0.8) return draw(next);
      const pace = (y: Group) => notesIn(y.rhythm), like = all.filter((y) => y !== g && y.rhythm[0] !== '*' && Math.max(pace(y), pace(g)) <= 2 * Math.min(pace(y), pace(g)));
      return draw(like.length ? like : all);
    };
    const plan = steady ? (r() < STEPWISE[form] ? 'A' : 'AB') : draw((low ? GROUND : PLANS)[form].map(([x, weight]) => ({ x, weight }))).x;
    const letters: Record<string, Shape> = { A: contour(a) };
    let last = a;
    for (const y of plan) if (!(y in letters)) letters[y] = contour((last = after(last)));
    return { figures: [...plan].map((y) => letters[y]), weight: 1 };
  };
  /** Another motif after `m`: it keeps a part of it or contrasts. */
  const following = (name: Table, steady: boolean, m: Motif): Motif => {
    let x = r() * RELATED[form].reduce((n, y) => n + y[1], 0);
    const how = RELATED[form].find((y) => (x -= y[1]) < 0)![0], f = m.figures;
    let other = invent(name, steady, f[0]);
    if (how === 'contrast') { for (let i = 0; i < 3 && !contrast(other, m); i++) other = invent(name, steady, f[0]); return other; }
    if (f[0][0] === '*' || other.figures[0][0] === '*') return other;
    const [a, b] = [f[0], f[1] ?? f[0]], c = other.figures[0];
    // a bar of the new motif, and for two bars once more with something new
    const bar = how === 'end' ? [c, b] : how === 'beginning' ? [a, c] : a === b ? [b, c] : [b, a];
    const more = other.figures.find((y) => y !== c) ?? c;
    return { figures: steady || r() < 0.5 ? bar : [...bar, ...(r() < 0.4 ? [bar[0], more] : [more, bar[1]])], weight: 1 };
  };
  const kept = (key: string, make: () => Shape[]) => { let x = similar.get(key); if (!x) similar.set(key, (x = make())); return x; };
  /** Other contours for the same rhythm, the most similar first. */
  const others = (name: Table, x: Shape) => (x === HOLD || x === kit.repeat ? [] : kept(name + x, () => [...(words[name].get(rhythmOf(x))?.contours ?? [])].filter((y) => y !== x).map((y) => ({ y, d: unlike(x, y) })).sort((a, b) => a.d - b.d).slice(0, OTHERS).map((z) => z.y)
    // where the next note cannot come early, one of this chord fills its place
    .concat(x.endsWith('x') && !x.includes('|') ? [...'ka-+t'].map((y) => x.slice(0, -1) + y) : [])));

  // parts contrast above, while the bass likes to go on as it began
  let above: Motif | null = null, beneath: Motif | null = null, theme: Motif | null = null;
  const tables = { top: form === 'tutti' ? 'topTutti' : 'topSolo', bass: form === 'tutti' ? 'bassTutti' : 'bassSolo' } as const;
  for (const part of parts) {
    const cells: Cell[] = [];
    for (let i = part.from; i < part.to; i++) {
      // the place in the bar decides which part of a figure a short harmony of 3/4 gets
      const size = Math.round(h[i].dur * GRID), end = !h[i + 1], place = Math.round(h[i].at * GRID) % whole, inner = family === 'three' && place + size <= whole ? place : 0;
      for (let from = 0; from < size; from += end ? size : whole) {
        const n = end ? size : Math.min(whole, size - from), stays = from + n < size;
        cells.push({ h: h[i], next: stays || end ? h[i] : h[i + 1], at: h[i].at + from / GRID, n, k: cells.length ? cells.at(-1)!.k + (inner ? 0 : 1) : 0, i: cells.length, whole, beat, from: from ? 0 : inner, first: from === 0, last: !stays && i === h.length - 2 });
      }
    }
    const index = (c: Cell) => h.indexOf(c.h);
    if (form === 'tutti' && what === 'both' && part === parts[0] && part.id !== 'pedal' && r() < TOGETHER) {
      const m = pick(kit.unison);
      for (const c of cells) {
        const ok = (f: Figure | null) => f?.every(({ p }) => !p || (p.m >= LIMITS[0][0] && p.m <= LIMITS[0][1] - 4)) ? f : null;
        let at = c.at;
        for (const { p, n } of ok(figure(m.figures[c.k % m.figures.length], c, 0, false)) ?? figure(kit.repeat, c, 0, false) ?? figure(HOLD, c, 0, false)!) {
          if (p) (['bass', 'alto', 'top'] as const).forEach((role, o) => lines.push({ midi: p.m + 12 * o, l: p.l + 7 * o, start: at, dur: n / GRID, role }));
          at += n / GRID;
        }
      }
      continue;
    }
    const closing = part.id === 'cadence' || part.id === 'confirm';
    const steady = (SEQUENCES as readonly string[]).includes(part.id);
    // suspensions that are held in both upper voices make a motif of their own
    const ties = [1, 2].map((v) => cells.filter((c) => c.first && index(c) > part.from && before(index(c), v)).length), suspended = Math.min(...ties) > 0 && r() < 0.3;
    /** The second violin goes with the first in tuttis, or answers it half a bar later; in solos it accompanies or is silent. */
    const under = (top: Motif): Motif => {
      const [a, ...more] = top.figures, x = r();
      if (a === kit.suspend || x < (form === 'tutti' ? 0.72 : 0.12)) return top;
      if (more.length && x < (form === 'tutti' ? 0.88 : 0.2)) return { figures: [...more, a], weight: 1 };
      return pick([...(ties[0] > 1 ? [{ figures: [kit.suspend], weight: 3 }] : []), ...kit.under[form]]);
    };
    const upwards = (): Motif => {
      if (closing) {
        if (r() < 0.5) return theme && r() < 0.4 ? theme : above ? following(tables.top, false, above) : invent(tables.top, false);
        const m = pick(kit.cadence[form]);
        return r() < 0.4 ? { ...m, figures: [...m.figures, pick(kit.cadence[form]).figures[0]] } : m;
      }
      if (suspended && r() < 0.5) return { figures: [kit.suspend], weight: 1 };
      if (theme && r() < THEME[form]) {
        // a sequence takes up its beginning or its end
        const f = theme.figures, from = steady && f.length > 2 && r() < 0.4 ? f.length - 2 : 0;
        return steady ? { ...theme, figures: f.slice(from, from + (r() < 0.4 ? 1 : 2)) } : theme;
      }
      return above ? following(tables.top, steady, above) : invent(tables.top, steady);
    };
    const hold: Motif = { figures: [HOLD], weight: 1 };
    const simple = (...x: Shape[]) => x.every((y) => y === HOLD || y === kit.repeat);

    // many motifs are tried: what is known about a cell is kept
    const known = cells.map((c) => { let m = memo.get(c.at); if (!m) memo.set(c.at, (m = new Map())); return m; });
    const once = <T>(c: Cell, name: string, make: () => T): T => {
      const m = known[c.i];
      if (!m.has(name)) m.set(name, make());
      return m.get(name) as T;
    };
    /** All voices of a cell; `on`: which of them go on with a note that came early. */
    const figures = (c: Cell, shapes: Triple, on: string): Figure[] | null => once(c, on + shapes.join(' '), () => {
      const i = index(c), f = shapes.map((x, v) => { const tied = on[v] === '1' || (c.first && before(i, v)); return once(c, `${v}${tied}${x}`, () => figure(x, c, v, tied)); });
      if (f.some((x) => !x)) return null;
      const all = f as Figure[], fits = (x: Figure, lo: number, hi: number) => x.every(({ p }) => !p || (p.m >= lo && p.m <= hi));
      if (all.some((x, v) => !simple(shapes[v]) && !fits(x, ...LIMITS[v]))) return null;
      // no leap beyond an octave into the next chord, no augmented second
      const awkward = (p: Pitch | null, q: Pitch) => !!p && (Math.abs(p.m - q.m) > 12 || (Math.abs(p.l - q.l) === 1 && Math.abs(p.m - q.m) > 2));
      if (all.some((x, v) => x.some(({ p }, k) => k > 0 && p && x[k - 1].p && Math.abs(p.m - x[k - 1].p!.m) > WIDEST[v]))) return null;
      if (!simple(...shapes) && all.some((x, v) => awkward(x.at(-1)!.p, c.next.voices[v]))) return null;
      return shapes.every((x) => x === HOLD) ? all : parallels(all, c.next.voices, c.beat * 6) || harsh(all, c.h, c.beat * 6) ? null : all;
    });
    /** Which voices reach the next cell early and stay there. */
    const early = (c: Cell, shapes: Triple, f: Figure[]) => f.map((x, v) => (/x(\||$)/.test(shapes[v]) && c.n === whole && x.at(-1)!.p?.m === c.next.voices[v].m && x.length > 1 ? '1' : '0')).join('');
    const wanted = (c: Cell, m: { bass: Motif; alto: Motif; top: Motif; close: Shape | null; breath: Shape | null }): Triple => {
      if (c.n > whole || !h[index(c) + 1]) return [HOLD, HOLD, HOLD];
      // a bass note that is held over as a dissonance is not left
      const fixed = low && (c.h.bassDissonant || c.next.bassDissonant), close = c.last && m.close && (c.n === 4 ? '3t1x' : m.close);
      const turn = ({ figures: f }: Motif) => f[c.k % f.length];
      const end = m.breath && c.i === cells.length - 1 && c.n === whole ? m.breath : null;
      return [fixed ? kit.repeat : turn(m.bass), close ? kit.repeat : turn(m.alto), close || end || turn(m.top)];
    };

    /** The figures of a motif for all cells; where a contour does not fit, others with its rhythm are tried, first those that helped before. */
    const solve = (m: Parameters<typeof wanted>[1], enough: number): { list: Solved[]; cost: number } => {
      const list: Solved[] = [], helped = new Map<Shape, Shape>();
      let on = '000', cost = 0;
      for (const c of cells) {
        const want = wanted(c, m), [b, a, t] = want, first = (x: Shape, l: Shape[]) => { const y = helped.get(x); return y ? [y, ...l.filter((z) => z !== y)] : l; };
        let shapes = want, f = figures(c, want, on);
        const attempt = (x: Triple) => { if (!f && (f = figures(c, x, on))) { shapes = x; x.forEach((y, v) => { if (y !== want[v]) helped.set(want[v], y); }); } };
        if (!f) {
          for (const x of first(t, others(tables.top, t))) attempt([b, a === t ? x : a, x]);
          for (const x of first(a, others(tables.top, a))) attempt([b, x, t]);
          for (const x of first(b, others(tables.bass, b))) attempt([x, a, t]);
          cost += f ? 0.6 / cells.length : 4 / cells.length;
        }
        list.push(f && { figures: f, shapes, on });
        on = f ? early(c, shapes, f) : '000';
        if (cost > enough) break;
      }
      return { list, cost };
    };

    /** The last notes of the part before. */
    const last: Figure = lines.filter((x) => x.role === 'top').slice(-3).map((x) => ({ p: { l: x.l, m: x.midi }, n: x.dur * GRID }));
    const run = low && upper && !closing && r() < EXCHANGE[form];
    let best: Solved[] = [], motif = null as Parameters<typeof wanted>[1] | null, least = Infinity;
    for (let i = 0, good = 0; i < TRIES && good < GOOD; i++) {
      const go = beneath && r() < 0.5, top = upper ? run ? pick(kit.calm) : upwards() : hold;
      const m = { bass: low ? run ? pick(kit.runs) : go ? beneath! : closing && form === 'tutti' && r() < 0.6 ? pick(kit.ground) : invent(tables.bass, steady) : hold, top, alto: upper ? under(top) : hold, close: upper && closing && r() < 0.6 ? pick(kit.closes).figures[0] : null, breath: upper && !closing && !steady && cells.length > 3 && r() < BREATH[form] ? pick(kit.breaths).figures[0] : null };
      const { list: all, cost: misfit } = solve(m, least);
      if (all.length < cells.length) continue;
      if (misfit < 0.7) good++;
      const names = cells.map((c) => wanted(c, m)[2]), line = all.map((x) => x?.figures[2]);
      const cost = misfit + joins([last, ...line], form, (j) => j <= 1 || (j <= names.length && names[j - 1] !== names[j - 2])) * (form === 'solo' ? 1 : 0.9) + (upper && !run ? strays(line, names) * STRAY - lively(line, names) : 0) + (upper && !run ? still(line) * (form === 'solo' ? 1 : 1.5) + narrow(line, form) * 0.25 : 0) + (upper && above && !closing && !contrast(m.top, above) ? 0.3 : 0);
      if (cost < least) [best, motif, least] = [all, m, cost];
    }
    [above, beneath] = [motif!.top, run ? null : motif!.bass];
    if (upper && !closing && !run) theme ??= motif!.top;
    cells.forEach((c, i) => {
      let chosen = best[i]?.figures;
      if (!chosen) {
        const [b, a, t] = wanted(c, motif!);
        const plain = (x: Shape, ...simple: Shape[]) => (x === HOLD ? [x] : [x, ...simple]);
        search: for (const bass of plain(b, kit.repeat, HOLD)) for (const top of plain(t, ...(notesIn(t) >= 0.75 * whole ? kit.plain.quick : form === 'tutti' ? kit.plain.steps : []), ...kit.plain.more, kit.repeat, HOLD)) for (const alto of plain(a, kit.repeat, HOLD))
          if ((chosen = figures(c, [bass, alto, top], '000') ?? undefined)) break search;
      }
      const on = best[i]?.on ?? '000';
      (chosen ?? c.h.voices.map((p): Figure => [{ p, n: c.n, tie: true }])).forEach((notes, v) => {
        let at = c.at;
        for (const { p, n, tie } of notes) {
          const dur = n / GRID, last = held[v], j = index(c), early = !h[j + 1] && last && last.start + 1e-6 >= h[j - 1].at + h[j - 1].dur - 0.25;
          if (!p) held[v] = null;
          else if (tie && last && last.midi === p.m && Math.abs(last.start + last.dur - at) < 1e-6 && !early && (v > 0 || !c.first || on[v] === '1' || h[j - 1].root === c.h.root || c.h.bassDissonant)) last.dur += dur;
          else {
            lines.push((held[v] = { midi: p.m, l: p.l, start: at, dur, role: (['bass', 'alto', 'top'] as const)[v] }));
            // the long note before the end of a cadence
            if (v === 2 && c.last && n >= (whole === 6 ? 4 : 6) && motif!.close) held[v]!.trill = neighbour(c.h.key, c.h.voices, p, 1).m;
          }
          at += dur;
        }
      });
    });
  }
  return lines;
}
