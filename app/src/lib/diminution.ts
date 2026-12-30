// Diminutions: every voice gets a motif of quavers and semiquavers for a whole part of the phrase, as a sequence needs
// it. The figures and their weights follow a count of 36 fast movements from Vivaldi's opp. 6 and 8: what the violins
// play in tuttis and solos, how the bass moves, what accompanies; a few come from nine more in op. 3. Of several motifs the one that fits most chords is
// taken; where it would make parallel fifths or octaves or a harsh clash, a simpler figure steps in. Pure.
import type { LineNote } from './models';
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
 * A figure for one minim, written as letters. A digit gives the length in semiquavers of all that follows (at first 1), / makes it half of one.
 *   t        the note of the voice itself; ~ the same, tied to the note before; o its octave, O the step under that; . a rest
 *   k l m n  the next notes of the chord below, in turn; K the neighbour under k
 *   a b c    the next notes of the chord above
 *   d e f g h i  one to six steps down the scale; u v w y one to four steps up
 *   P Q R S  the last four steps that lead into the next note; x that note itself, early
 * A * makes triplets of it: twelve parts to the minim instead of eight.
 * In 3/4 the first half is played twice; where no note begins in the middle, the form for three crotchets follows a |.
 */
type Shape = string;
/** How many notes a figure has. */
const notesIn = (x: Shape) => x.replace(/\|.*|[^a-zA-Z]/g, '').length;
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
const TRIES = 24;
/** Of so many motifs that fit, the one that flows best is taken. */
const GOOD = 3;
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

/** At most a minim of one harmony, or a bar of three crotchets. */
interface Cell { h: Harmony; /** voices that follow */ next: Harmony; at: number; n: number; /** its place in the part */ k: number; first: boolean; /** the last chord follows */ last: boolean }

/** The figure of one voice (0 the bass) in a cell; null where it does not fit there. `tied`: its note was already there. */
function figure(shape: Shape, c: Cell, v: number, tied: boolean): Figure | null {
  const { h, next, n } = c, t = h.voices[v], x = next.voices[v];
  if (shape === HOLD || ![4, 8, 12].includes(n)) return [{ p: t, n, tie: shape === HOLD || n > 2 }];
  const [whole, three] = shape.split('|'), triplet = shape[0] === '*', beat = triplet ? 6 : 4;
  if (triplet && n === 12) return null;
  const list: { id: string; n: number }[] = [];
  let size = 1;
  for (const id of n === 12 && three ? three : whole) if (id >= '1' && id <= '9') size = Number(id); else if (id === '/') size = 0.5; else if (id !== '*') list.push({ id, n: size });
  if (!three && n !== 8) {
    // the first crotchet alone, or twice before the second one
    let half = 0, sum = 0;
    while (sum < beat) sum += list[half++].n;
    if (sum > beat) return null;
    if (n === 4) list.length = half; else list.unshift(...list.slice(0, half).map((y) => (y.id === '~' ? { ...y, id: 't' } : y)));
    if (n === 12 && list[half].id === '~') [list[0], list[half]] = [list[half], list[0]];
  } else if (n === 4) return null;
  if (list[0].id === '~' && !tied) return [{ p: t, n }];
  // a note that is held over, like every suspension, may not be left out
  if (list[0].id === '.' && tied && v) return null;

  // over a suspension the note it resolves to already counts
  const own = next.root === h.root ? around(h, next) : h.voices;
  const chord = h.voices.filter((_, i) => i || !h.bassDissonant);
  /** Another form of a note of the chord: a natural seventh beside the leading note. */
  const against = (p: Pitch) => h.voices.some((y) => mod(y.l - p.l, 7) === 0 && mod(y.m - p.m, 12) !== 0);
  const inChord = (p: Pitch) => h.voices.some((y) => mod(y.l - p.l, 7) === 0);
  /** The notes of the chord on one side, in turn. */
  const ladder = (d: 1 | -1) => [0, 1, 2].flatMap((o) => chord.filter((y) => mod(y.l - t.l, 7)).map((y) => {
    const by = d > 0 ? mod(y.l - t.l, 7) : -mod(t.l - y.l, 7), at = up(t, by, d * mod(d * (y.m - t.m), 12));
    return up(at, 7 * o * d, 12 * o * d);
  })).concat([1, 2].map((o) => up(t, 7 * o * d, 12 * o * d))).sort((p, q) => d * (p.m - q.m)).filter((p, i, all) => !i || p.m !== all[i - 1].m);
  // the next note as an upbeat, unless it contradicts an accidental of this chord
  const soon = h.voices.some((y) => mod(y.l - x.l, 7) === 0 && mod(y.m - x.m, 12)) ? t : x;
  const down = steps(h.key, own, t, -1, 6), rise = steps(h.key, own, t, 1, 4), under = ladder(-1), over = ladder(1);
  const octave = v === 0 && t.m < 50 ? up(t, 7, 12) : up(t, -7, -12);
  // into the next note if possible from the side that is further away
  const away = x.m > t.m ? 1 : -1;
  for (const side of [-away, away] as (1 | -1)[]) {
    const back = steps(next.key, around(h, next), x, side, 4);
    const note = (id: string): Pitch | null => {
      if (id === '.') return null;
      if (id === 'o') return octave;
      if (id === 'O') return neighbour(h.key, own, octave, -1);
      if (id === 'x') return soon;
      if (id === 'K') return neighbour(h.key, own, under[0], -1);
      for (const [ids, notes] of [['klmn', under], ['abc', over], ['defghi', down], ['uvwy', rise], ['SRQP', back]] as [string, Pitch[]][]) if (ids.includes(id)) return notes[ids.indexOf(id)];
      return t;
    };
    let at = 0;
    const out = list.map((y) => ({ p: note(y.id), n: y.n, id: y.id, at: (at += y.n) - y.n }));
    // a note foreign to the chord is not reached and left by leap
    const far = (p: Pitch, q?: Pitch | null) => !!q && Math.abs(p.l - q.l) > 1;
    const loose = out.some(({ p }, i) => p && !own.some((z) => mod(z.l - p.l, 7) === 0) && far(p, out[i - 1]?.p) && far(p, i + 1 < out.length ? out[i + 1].p : x));
    // on a crotchet only notes of the chord, but the bass may pass; no note twice where a step leads on
    const good = out.every((y, i) => !y.p || !against(y.p) && (y.at % beat || inChord(y.p) || (v === 0 && 'PQRS'.includes(y.id))) && !(y.id === 'S' && i && out[i - 1].p?.m === y.p.m && y.n < 2));
    if (good && !loose) return out.map(({ p, n: length, id }) => ({ p, n: (length * 4) / beat, ...(id === '~' ? { tie: true } : {}) }));
    if (!list.some((y) => 'PQRS'.includes(y.id))) return null;
  }
  return null;
}

/** What sounds at every sixth of a semiquaver, so that triplets and demisemiquavers fit; a crotchet has 24. */
const spread = (f: Figure) => f.flatMap(({ p, n }) => Array<Pitch | null>(Math.round(n * 6)).fill(p));
const perfect = (a: Pitch, b: Pitch) => { const s = mod(b.m - a.m, 12); return s === 0 || s === 7 ? s + 1 : 0; };

/** Parallel fifths or octaves between neighbouring notes or from crotchet to crotchet, up to the first notes of the next harmony; an octave leap is no motion. */
export function parallels(voices: Figure[], next: Pitch[]): boolean {
  const grid = voices.map((f, v) => [...spread(f), next[v]]);
  for (let i = 0; i < grid.length; i++) for (let j = i + 1; j < grid.length; j++) for (let t = 1; t < grid[i].length; t++) for (const back of t % 24 ? [1] : [1, 24]) {
    const [a0, a1, b0, b1] = [grid[i][t - back], grid[i][t], grid[j][t - back], grid[j][t]];
    if (!a0 || !a1 || !b0 || !b1 || mod(a0.m - a1.m, 12) === 0 || mod(b0.m - b1.m, 12) === 0) continue;
    const now = perfect(a1, b1);
    if (now && now === perfect(a0, b0)) return true;
  }
  return false;
}

/** Voices that disturb each other: a foreign note on a crotchet in a second or seventh, two foreign ones that do not fit, a voice under the bass. */
function harsh(voices: Figure[], h: Harmony): boolean {
  const grid = voices.map(spread), foreign = (p: Pitch) => !h.voices.some((v) => mod(v.m - p.m, 12) === 0);
  for (let t = 0; t < grid[0].length; t++) for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    const a = grid[i][t], b = grid[j][t];
    if (!a || !b) continue;
    if (i === 0 && b.m <= a.m) return true;
    const count = Number(foreign(a)) + Number(foreign(b)), gap = mod(b.m - a.m, 12);
    if (count && [1, 2, 10, 11].includes(gap) && (count === 2 || t % 24 === 0)) return true;
  }
  return false;
}

/** How badly a voice gets from one figure into the next, on average: by step it flows, a fourth or more breaks it off. */
function joins(list: (Figure | null | undefined)[], form: Form): number {
  let sum = 0, n = 0;
  list.forEach((f, i) => {
    const a = f?.at(-1), b = list[i + 1]?.[0];
    if (!a?.p || !b?.p || f!.length < 3) return;
    const size = Math.abs(a.p.l - b.p.l), before = f!.at(-2)?.p;
    // straight on in the same direction has the most drive
    const on = before && size === 1 && (a.p.l - before.l) * (b.p.l - a.p.l) > 0;
    sum += size === 0 ? 0.3 : size === 1 ? (on ? 0 : 0.1) : size === 2 ? 0.6 : form === 'solo' || size < 7 ? 1.2 : 0.6;
    n++;
  });
  return n ? sum / n : 0.6;
}
/** Neighbouring parts differ in pace, or one moves by step and the other by leap or on one note. */
function contrast(a: Motif, b: Motif): boolean {
  const [x, y] = [a, b].map((m) => m.figures[0]), kind = (s: Shape) => (/[klmnabcoK]/.test(s) ? 2 : /[defghiuvwyPQR]/.test(s) ? 1 : 0);
  return kind(x) !== kind(y) || Math.max(notesIn(x), notesIn(y)) >= 1.5 * Math.min(notesIn(x), notesIn(y));
}

export function decorate(h: Harmony[], parts: Part[], what: Decoration, form: Form, triple: boolean, r: Random): LineNote[] | null {
  /** semiquavers of a figure */
  const whole = triple ? 12 : GRID;
  if (what === 'none') return null;
  const upper = what !== 'bass', low = what !== 'upper';
  const pick = (l: readonly Motif[]) => {
    let x = r() * l.reduce((n, m) => n + m.weight, 0);
    return l.find((m) => (x -= m.weight) < 0) ?? l[0];
  };
  const lines: LineNote[] = [];
  const held: (LineNote | null)[] = [null, null, null];
  const before = (i: number, v: number) => h[i - 1]?.voices[v].m === h[i].voices[v].m;

  // parts contrast above, while the bass likes to go on as it began
  let above: Motif | null = null, beneath: Motif | null = null;
  for (const part of parts) {
    const cells: Cell[] = [];
    for (let i = part.from; i < part.to; i++) {
      const size = h[i].dur * GRID, end = !h[i + 1];
      for (let from = 0; from < size; from += end ? size : whole) {
        const n = end ? size : Math.min(whole, size - from), stays = from + n < size;
        cells.push({ h: h[i], next: stays || end ? h[i] : h[i + 1], at: h[i].at + from / GRID, n, k: cells.length, first: from === 0, last: !stays && i === h.length - 2 });
      }
    }
    const index = (c: Cell) => h.indexOf(c.h);
    if (form === 'tutti' && what === 'both' && part === parts[0] && part.id !== 'pedal' && r() < TOGETHER) {
      const m = pick(UNISON);
      for (const c of cells) {
        const ok = (f: Figure | null) => f?.every(({ p }) => !p || (p.m >= LIMITS[0][0] && p.m <= LIMITS[0][1] - 4)) ? f : null;
        let at = c.at;
        for (const { p, n } of ok(figure(m.figures[c.k % m.figures.length], c, 0, false)) ?? figure(REPEAT, c, 0, false)!) {
          if (p) (['bass', 'alto', 'top'] as const).forEach((role, o) => lines.push({ midi: p.m + 12 * o, l: p.l + 7 * o, start: at, dur: n / GRID, role }));
          at += n / GRID;
        }
      }
      continue;
    }
    const closing = part.id === 'cadence' || part.id === 'confirm';
    // suspensions that are held in both upper voices make a motif of their own
    const ties = [1, 2].map((v) => cells.filter((c) => c.first && index(c) > part.from && before(index(c), v)).length);
    const tops: Motif[] = closing ? CADENCE[form] : [...TOP[form], ...(Math.min(...ties) > 0 ? [{ figures: [SUSPEND], weight: form === 'tutti' ? 8 : 6 }] : [])];
    /** The second violin goes with the first in tuttis, or with the bass; in solos it accompanies or is silent. */
    const under = (top: Motif): Motif => {
      const [a, ...more] = top.figures;
      if (a === SUSPEND) return top;
      if (form === 'tutti' && more.length && r() < 0.35) return { figures: [...more, a], weight: 1 };
      if (form === 'tutti' && r() < 0.5) return top;
      const held = ties[0] > 1 ? motifs('3 2~lkt') : [];
      return pick([...held, ...(form === 'tutti' ? motifs('5 2tttt', '2 2.t.t', '1 2.ttt', '1 4tt', '2 ~') : motifs('5 ~', '3 2tttt', '2 2.t.t', '1 2.ttt', '2 4tt', '1 4t.'))]);
    };
    const simple = (...x: Shape[]) => x.every((y) => y === HOLD || y === REPEAT);
    /**
     * Two bars in the scores seldom repeat one figure only: it is answered by others, and comes back. In a sequence
     * the answer comes within the bar, so that the steps stay alike.
     */
    const varied = (table: Motif[]): Motif => {
      const m = pick(table), [a, b] = m.figures, plain = table.filter((x) => x.figures[0][0] !== '*'), like = plain.filter((x) => Math.max(notesIn(x.figures[0]), notesIn(a)) <= 1.5 * Math.min(notesIn(x.figures[0]), notesIn(a)));
      // the answers go on at the same pace; it changes with the next part
      const [c, d] = [0, 1].map(() => pick(like.length && r() < 0.75 ? like : plain).figures[0]);
      if (a === SUSPEND || a[0] === '*' || r() < (form === 'solo' ? 0.5 : 0.3)) return m;
      if ((SEQUENCES as readonly string[]).includes(part.id)) return b ? m : { ...m, figures: [a, c] };
      const x = b ?? c;
      return { ...m, figures: [[a, x, a, d], [a, x, d, x], [a, a, x, d], [a, x, d, c]][Math.floor(r() * 4)] };
    };
    const hold: Motif = { figures: [HOLD], weight: 1 };

    // many motifs are tried: what is known about a cell is kept
    const known = cells.map(() => new Map<string, unknown>());
    const once = <T>(c: Cell, name: string, make: () => T): T => {
      const m = known[c.k];
      if (!m.has(name)) m.set(name, make());
      return m.get(name) as T;
    };
    const figures = (c: Cell, ...shapes: [Shape, Shape, Shape]): Figure[] | null => once(c, shapes.join(' '), () => {
      const i = index(c), f = shapes.map((x, v) => once(c, v + x, () => figure(x, c, v, c.first && before(i, v))));
      if (f.some((x) => !x)) return null;
      const all = f as Figure[], fits = (x: Figure, lo: number, hi: number) => x.every(({ p }) => !p || (p.m >= lo && p.m <= hi));
      if (all.some((x, v) => !simple(shapes[v]) && !fits(x, ...LIMITS[v]))) return null;
      // no leap beyond an octave into the next chord, no augmented second
      const awkward = (p: Pitch | null, q: Pitch) => !!p && (Math.abs(p.m - q.m) > 12 || (Math.abs(p.l - q.l) === 1 && Math.abs(p.m - q.m) > 2));
      if (!simple(...shapes) && all.some((x, v) => awkward(x.at(-1)!.p, c.next.voices[v]))) return null;
      return shapes.every((x) => x === HOLD) ? all : parallels(all, c.next.voices) || harsh(all, c.h) ? null : all;
    });
    const wanted = (c: Cell, m: { bass: Motif; alto: Motif; top: Motif; close: Shape | null }): [Shape, Shape, Shape] => {
      if (c.n > whole || !h[index(c) + 1]) return [HOLD, HOLD, HOLD];
      // a bass note that is held over as a dissonance is not left
      const fixed = low && (c.h.bassDissonant || c.next.bassDissonant), close = c.last && m.close && (c.n === 4 ? '3t1x' : m.close);
      const turn = ({ figures: f }: Motif) => f[c.k % f.length];
      return [fixed ? REPEAT : turn(m.bass), close ? REPEAT : turn(m.alto), close || turn(m.top)];
    };

    const run = low && upper && !closing && r() < EXCHANGE[form];
    let best: (Figure[] | null)[] = [], motif = null as Parameters<typeof wanted>[1] | null, least = Infinity;
    for (let i = 0, good = 0; i < TRIES && good < GOOD; i++) {
      const fresh = tops.filter((x) => x.figures[0] !== above?.figures[0]);
      const go = beneath && r() < 0.5, top = upper ? run ? pick(CALM) : varied(fresh) : hold;
      const m = { bass: low ? run ? pick(RUNS) : go ? beneath! : varied(BASS[closing && form === 'tutti' ? 'cadence' : form]) : hold, top, alto: upper ? under(top) : hold, close: upper && closing && r() < 0.6 ? pick(CLOSES).figures[0] : null };
      const all: (Figure[] | null)[] = [], much = cells.length / 6;
      let miss = 0;
      for (const c of cells) {
        const x = figures(c, ...wanted(c, m));
        all.push(x);
        // already worse than the best one
        if (!x && (++miss - much) * 4 >= least) break;
      }
      if (all.length < cells.length) continue;
      if (miss <= much) good++;
      const cost = Math.max(0, miss - much) * 4 + joins(all.map((x) => x?.[2]), form) * (form === 'solo' ? 1 : 0.5) + (upper && above && !closing && !contrast(m.top, above) ? 0.5 : 0);
      if (cost < least) [best, motif, least] = [all, m, cost];
    }
    [above, beneath] = [motif!.top, run ? null : motif!.bass];
    cells.forEach((c, i) => {
      let chosen = best[i];
      if (!chosen) {
        const [b, a, t] = wanted(c, motif!);
        const plain = (x: Shape, ...simple: Shape[]) => (x === HOLD ? [x] : [x, ...simple]);
        search: for (const bass of plain(b, REPEAT, HOLD)) for (const top of plain(t, ...(notesIn(t) >= 6 ? QUICK : form === 'tutti' ? STEPS : []), BROKEN, '2tt1tklk', REPEAT, HOLD)) for (const alto of plain(a, REPEAT, HOLD))
          if ((chosen = figures(c, bass, alto, top))) break search;
      }
      (chosen ?? c.h.voices.map((p): Figure => [{ p, n: c.n, tie: true }])).forEach((notes, v) => {
        let at = c.at;
        for (const { p, n, tie } of notes) {
          const dur = n / GRID, last = held[v], j = index(c), early = !h[j + 1] && last && last.start + 1e-6 >= h[j - 1].at + h[j - 1].dur - 0.25;
          if (!p) held[v] = null;
          else if (tie && last && last.midi === p.m && Math.abs(last.start + last.dur - at) < 1e-6 && !early && (v > 0 || !c.first || h[j - 1].root === c.h.root || c.h.bassDissonant)) last.dur += dur;
          else {
            lines.push((held[v] = { midi: p.m, l: p.l, start: at, dur, role: (['bass', 'alto', 'top'] as const)[v] }));
            // the long note before the end of a cadence
            if (v === 2 && c.last && n >= 6 && motif!.close) held[v]!.trill = neighbour(c.h.key, c.h.voices, p, 1).m;
          }
          at += dur;
        }
      });
    });
  }
  return lines;
}
