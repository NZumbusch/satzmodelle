// Diminutions: every voice gets a motif of quavers and semiquavers for a whole part of the phrase, as a sequence needs
// it. The motifs are those of Vivaldi's concertos: repeated notes answered by broken chords, the two upper voices
// exchanging them, held suspensions that leap away and come back, bariolage in solos, a bass in octaves or repeated
// quavers. Of several motifs the one that fits most chords is taken; where it would make parallel fifths or octaves
// or a harsh clash, a simpler figure steps in. Pure.
import type { LineNote } from './models';
import type { Form, Harmony, Part } from './phrases';
import { mod, pitch, up, type Pitch, type SpelledKey } from './sequences';

export type Decoration = 'none' | 'upper' | 'bass' | 'both';
export const DECORATIONS: Decoration[] = ['none', 'upper', 'bass', 'both'];
type Random = () => number;
/** semiquavers in a harmony of length 1 */
const GRID = 8;
/** Notes with their lengths in semiquavers; no pitch: a rest. `tie`: goes on from the same note before it. */
type Figure = { p: Pitch | null; n: number; tie?: boolean }[];

type Upper = 'offbeat' | 'hold' | 'repeat' | 'broken' | 'mixed' | 'turn' | 'run' | 'corta' | 'sigh' | 'suspend' | 'quavers' | 'bariolage' | 'alternate' | 'wave' | 'climb' | 'close';
type Low = 'hold' | 'repeat' | 'octaves' | 'broken' | 'walk' | 'scale' | 'breath' | 'crotchets';
/** A motif is two figures in turn, with its weight. */
type Motif<T> = [T, T, number];
const TOP: Record<Form, Motif<Upper>[]> = {
  tutti: [['repeat', 'broken', 4], ['broken', 'repeat', 2], ['broken', 'broken', 2], ['mixed', 'mixed', 2], ['corta', 'broken', 3], ['corta', 'corta', 2], ['sigh', 'sigh', 2], ['repeat', 'run', 3], ['turn', 'turn', 2], ['turn', 'run', 2], ['offbeat', 'offbeat', 2], ['offbeat', 'broken', 1]],
  solo: [['bariolage', 'bariolage', 2], ['wave', 'wave', 4], ['alternate', 'alternate', 1], ['broken', 'broken', 2], ['climb', 'bariolage', 3], ['turn', 'broken', 2], ['run', 'run', 3], ['repeat', 'broken', 1]],
};
const CADENCE: Motif<Upper>[] = [['repeat', 'broken', 2], ['corta', 'quavers', 2], ['broken', 'broken', 2], ['turn', 'quavers', 1], ['run', 'run', 1]];
const BASS: Record<Form | 'cadence', Motif<Low>[]> = {
  tutti: [['octaves', 'octaves', 6], ['repeat', 'repeat', 2], ['octaves', 'walk', 2], ['walk', 'walk', 1], ['broken', 'broken', 3], ['scale', 'scale', 2], ['crotchets', 'crotchets', 2]],
  solo: [['crotchets', 'crotchets', 6], ['repeat', 'repeat', 2], ['breath', 'breath', 3], ['octaves', 'octaves', 1], ['walk', 'walk', 1], ['crotchets', 'walk', 3], ['broken', 'broken', 2]],
  cadence: [['octaves', 'walk', 2], ['walk', 'walk', 2], ['repeat', 'repeat', 2], ['octaves', 'crotchets', 2], ['scale', 'scale', 1]],
};
const TRIES = 16;

/** The neighbour in the scale; notes of the chord keep their accidental, no augmented seconds. */
function neighbour(k: SpelledKey, chord: Pitch[], p: Pitch, d: 1 | -1): Pitch {
  const own = chord.find((c) => mod(c.l - p.l - d, 7) === 0);
  const tonic = pitch(k, 0);
  const near = own ?? pitch(k, mod(p.l + d - tonic.l, 7));
  const m = near.m + 12 * Math.round((p.m + d * 1.5 - near.m) / 12);
  const size = Math.abs(m - p.m);
  return { l: p.l + d, m: size === 0 || size > 2 ? p.m + d * (size ? 2 : 1) : m };
}
/** The nearest octave of a chord note below (or above) another one. */
const below = (c: Pitch, p: Pitch): Pitch => { let q = c; while (q.m >= p.m) q = up(q, -7, -12); while (q.m + 12 < p.m) q = up(q, 7, 12); return q; };

const each = (n: number, list: Pitch[]): Figure => list.map((p) => ({ p, n }));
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

/** The two notes of the chord below a voice, from the top; a dissonant bass is not doubled. */
function chordBelow(h: Harmony, p: Pitch): [Pitch, Pitch] {
  const list = h.voices.filter((v, i) => mod(v.l - p.l, 7) && !(i === 0 && h.bassDissonant)).map((v) => below(v, p));
  const tones = [...new Map(list.map((v) => [v.m, v])).values()].sort((a, b) => b.m - a.m);
  // with only two different notes the octave fills the gap
  return [tones[0], tones[1] ?? up(p, -7, -12)];
}

/** In triple time a harmony lasts three crotchets: figures of two get a crotchet in front. */
function upperFigure(id: Upper, cell: Cell, v: 1 | 2, tied: boolean): Figure | null {
  const { h, next, n } = cell;
  if (n === 12 && ['mixed', 'corta', 'sigh', 'wave', 'climb', 'run', 'close'].includes(id)) {
    const rest = upperFigure(id, { ...cell, n: 8 }, v, tied), p = h.voices[v], [c, low] = chordBelow(h, p);
    return rest && [...(id === 'wave' || id === 'run' ? each(1, [p, c, low, c]) : id === 'close' ? each(4, [p]) : each(2, [p, p])), ...rest];
  }
  const t = h.voices[v], k = h.key, x = next.voices[v], [c, low] = chordBelow(h, t);
  // over a suspension the note it resolves to already counts
  const own = next.root === h.root ? around(h, next) : h.voices;
  const near = (p: Pitch, d: 1 | -1) => neighbour(k, own, p, d);
  const fill = (cell: Pitch[], size = 1) => each(size, Array.from({ length: n / size }, (_, i) => cell[i % cell.length]));
  // the next note as an upbeat, unless it contradicts an accidental of this chord
  const soon = h.voices.some((y) => mod(y.l - x.l, 7) === 0 && mod(y.m - x.m, 12)) ? t : x;
  const inChord = (p: Pitch) => h.voices.some((y) => mod(y.l - p.l, 7) === 0);
  switch (id) {
    case 'hold': return [{ p: t, n, tie: true }];
    case 'repeat': return fill([t], 2);
    case 'quavers': return fill([t, c, low, c], 2);
    case 'broken': return fill([t, c, low, c]);
    case 'mixed': return n < 8 ? fill([t, c, low, c]) : [...each(2, [t, t]), ...each(1, [t, c, low, c])];
    case 'turn': return fill([t, near(t, 1), t, near(t, -1)]);
    case 'corta': {
      const [a, b] = steps(k, own, t, 1, 2);
      return n < 8 ? [{ p: t, n: 2 }, { p: a, n: 1 }, { p: t, n: 1 }] : [{ p: t, n: 2 }, ...each(1, [a, b]), ...each(2, [a, t])];
    }
    // two quavers, a breath, and the next note already as an upbeat
    case 'sigh': return n < 8 ? each(2, [t, c]) : [...each(2, [t, c]), { p: null, n: 2 }, { p: soon, n: 2 }];
    // syncopated: the longer notes fall between the beats
    case 'offbeat': return n < 8 ? null : [{ p: t, n: 2 }, { p: t, n: 4 }, ...(n > 8 ? [{ p: c, n: 4 }] : []), { p: n > 8 ? t : c, n: 2 }];
    case 'suspend':
      if (!tied) return [{ p: t, n }];
      return [{ p: t, n: 2, tie: true }, ...each(2, ({ 4: [c], 8: [low, c, t], 12: [low, c, t, c, t] } as Record<number, Pitch[]>)[n] ?? [])];
    case 'bariolage': return fill([t, c, near(c, -1), c]);
    case 'alternate': {
      const above = h.voices.map((y) => up(below(y, t), 7, 12)).filter((y) => y.m > t.m + 2 && y.m <= t.m + 9).sort((a, b) => a.m - b.m)[0];
      return above && above.m <= 88 ? fill([t, above]) : null;
    }
    // down the scale to a note of the chord, then a leap and down again into the next one
    case 'wave': {
      const down = steps(k, own, t, -1, 4);
      if (n < 8) return Math.abs(x.l - down[2].l) <= 2 && x.l !== down[2].l ? each(1, [t, ...down.slice(0, 3)]) : null;
      const back = (from: 1 | -1, count: number) => steps(next.key, around(h, next), x, from, count).reverse();
      if (inChord(down[3])) return each(1, [t, ...down, ...back(1, 3)]);
      const first = inChord(down[2]) ? [t, ...down.slice(0, 3)] : [t, down[0], down[1], low];
      const rest = [back(1, 4), back(-1, 4)].find((y) => inChord(y[0]));
      return rest ? each(1, [...first, ...rest]) : null;
    }
    // up the scale, then two quavers
    case 'climb': {
      const rise = steps(k, own, t, 1, 4), lead = neighbour(next.key, around(h, next), x, 1);
      if (n < 8) return Math.abs(x.l - rise[2].l) <= 2 && x.l !== rise[2].l ? each(1, [t, ...rise.slice(0, 3)]) : null;
      if (inChord(rise[3])) return [...each(1, [t, ...rise.slice(0, 3)]), ...each(2, [rise[3], lead])];
      return inChord(rise[1]) ? [...each(1, [t, rise[0], rise[1], rise[0]]), ...each(2, [rise[1], t])] : null;
    }
    // the note of the last chord comes early
    case 'close': return n < 8 ? null : [{ p: t, n: n - 2 }, { p: soon, n: 2 }];
    case 'run': {
      if (n < 8) return fill([t, near(t, 1), t, near(t, -1)]);
      // the last four notes run into the next one, if possible from the side that is further away
      const d: 1 | -1 = x.m > t.m ? 1 : -1, back = [-d, d].map((y) => steps(next.key, around(h, next), x, y as 1 | -1, 4).reverse());
      return each(1, [t, near(t, -1), t, near(t, 1), ...(back.find((y) => inChord(y[0])) ?? back[0])]);
    }
  }
}

function bassFigure(id: Low, c: Cell): Figure | null {
  const { h, next, n } = c;
  const [b, a, t] = h.voices, q = n / 2, x = next.voices[0], k = h.key;
  const far = b.m < 50 ? up(b, 7, 12) : up(b, -7, -12);
  const tones = [a, t].map((p) => below(p, up(b, 7, 12))).filter((p) => p.m > b.m).sort((p, r) => p.m - r.m);
  const fill = (cell: Pitch[]) => each(2, Array.from({ length: q }, (_, i) => cell[i % cell.length]));
  const gap = x.l - b.l, way = Math.sign(gap) as 1 | -1;
  switch (id) {
    case 'hold': return [{ p: b, n, tie: true }];
    case 'repeat': return fill([b]);
    case 'octaves': return fill(q % 4 ? [b, far] : [b, far, far, b]);
    case 'breath': return q < 4 ? fill([b, far]) : [...(q === 6 ? each(4, [b]) : []), ...each(2, [b, c.k % 2 ? b : far]), { p: null, n: 2 }, { p: b, n: 2 }];
    case 'crotchets': return q < 4 ? [{ p: b, n }] : each(4, q === 6 ? [b, b, far] : c.k % 2 ? [b, far] : [b, b]);
    case 'broken': return tones.length < 2 ? fill([b]) : fill(q === 3 ? [b, tones[0], tones[1]] : q < 4 ? [b, tones[0]] : [b, tones[0], tones[1], tones[0]]);
    // a scale into a fourth or fifth
    case 'scale':
      if (q < 4 || Math.abs(gap) < 3 || Math.abs(gap) > 4) return bassFigure('walk', c);
      return each(2, [...Array<Pitch>(q + 1 - Math.abs(gap)).fill(b), ...steps(k, around(h, next), b, way, Math.abs(gap) - 1)]);
    case 'walk': {
      if (!gap || q < 2) return fill([b]);
      // a passing note over a third, else a leap to the neighbour of the next note
      const last = Math.abs(gap) === 2 ? neighbour(k, h.voices, b, way)
        : Math.abs(gap) === 1 ? (tones[0] ?? b) : neighbour(next.key, around(h, next), x, way === 1 ? -1 : 1);
      const middle = tones.length && q >= 4 ? [b, tones[0], b] : [b, b, b];
      return each(2, [...Array.from({ length: q - 1 }, (_, i) => middle[i % 3]), last]);
    }
  }
}

/** What sounds at every semiquaver. */
const spread = (f: Figure) => f.flatMap(({ p, n }) => Array<Pitch | null>(n).fill(p));
const perfect = (a: Pitch, b: Pitch) => { const s = mod(b.m - a.m, 12); return s === 0 || s === 7 ? s + 1 : 0; };

/** Parallel fifths or octaves between neighbouring notes or from crotchet to crotchet, up to the first notes of the next harmony; an octave leap is no motion. */
export function parallels(voices: Figure[], next: Pitch[]): boolean {
  const grid = voices.map((f, v) => [...spread(f), next[v]]);
  for (let i = 0; i < grid.length; i++) for (let j = i + 1; j < grid.length; j++) for (let t = 1; t < grid[i].length; t++) for (const back of t % 4 ? [1] : [1, 4]) {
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
    if (count && [1, 2, 10, 11].includes(gap) && (count === 2 || t % 4 === 0)) return true;
  }
  return false;
}

export function decorate(h: Harmony[], parts: Part[], what: Decoration, form: Form, triple: boolean, r: Random): LineNote[] | null {
  /** semiquavers of a figure */
  const whole = triple ? 12 : GRID;
  if (what === 'none') return null;
  const upper = what !== 'bass', low = what !== 'upper';
  const pick = <T>(l: readonly Motif<T>[]) => {
    let x = r() * l.reduce((n, m) => n + m[2], 0);
    return l.find((m) => (x -= m[2]) < 0) ?? l[0];
  };
  const lines: LineNote[] = [];
  const held: (LineNote | null)[] = [null, null, null];
  const before = (i: number, v: number) => h[i - 1]?.voices[v].m === h[i].voices[v].m;

  // parts contrast above, while the bass likes to go on as it began
  let above: Motif<Upper> | null = null, beneath: Motif<Low> | null = null;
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
    const closing = part.id === 'cadence' || part.id === 'confirm';
    // suspensions that are held in both upper voices make a motif of their own
    const ties = [1, 2].map((v) => cells.filter((c) => c.first && index(c) > part.from && before(index(c), v)).length);
    const tops: Motif<Upper>[] = closing ? CADENCE : [...TOP[form], ...(Math.min(...ties) > 0 ? [['suspend', 'suspend', form === 'tutti' ? 6 : 3] as Motif<Upper>] : [])];
    const under = (top: Motif<Upper>): Motif<Upper> => {
      const [a, b] = top;
      if (a === 'suspend' || a === 'sigh') return top;
      if (a !== b && [a, b].every((x) => x === 'repeat' || x === 'broken') && r() < 0.75) return [b, a, 1];
      return pick([['repeat', 'repeat', 4], ['quavers', 'quavers', form === 'tutti' ? 2 : 0.5], ['hold', 'hold', form === 'tutti' ? 1.5 : 3], ...(ties[0] > 1 ? [['suspend', 'suspend', 3] as Motif<Upper>] : [])]);
    };
    const simple = (...x: string[]) => x.every((y) => y === 'hold' || y === 'repeat');
    const hold: Motif<'hold'> = ['hold', 'hold', 1];

    const figures = (c: Cell, bass: Low, alto: Upper, top: Upper): Figure[] | null => {
      const i = index(c), tied = (v: number) => c.first && before(i, v);
      const f = [bassFigure(bass, c), upperFigure(alto, c, 1, tied(1)), upperFigure(top, c, 2, tied(2))];
      if (f.some((x) => !x)) return null;
      const all = f as Figure[], fits = (x: Figure, lo: number, hi: number) => x.every(({ p }) => !p || (p.m >= lo && p.m <= hi));
      if (!fits(all[0], 36, 64) && bass !== 'hold' && bass !== 'repeat') return null;
      if ((!fits(all[1], 50, 84) && alto !== 'hold' && alto !== 'repeat') || (!fits(all[2], 55, 89) && top !== 'hold' && top !== 'repeat')) return null;
      // no leap beyond an octave into the next chord, no augmented second
      const awkward = (p: Pitch | null, q: Pitch) => !!p && (Math.abs(p.m - q.m) > 12 || (Math.abs(p.l - q.l) === 1 && Math.abs(p.m - q.m) > 2));
      if (!simple(bass, alto, top) && all.some((x, v) => awkward(x.at(-1)!.p, c.next.voices[v]))) return null;
      return bass === 'hold' && alto === 'hold' && top === 'hold' ? all : parallels(all, c.next.voices) || harsh(all, c.h) ? null : all;
    };
    const wanted = (c: Cell, m: { bass: Motif<Low>; alto: Motif<Upper>; top: Motif<Upper>; close: boolean }): [Low, Upper, Upper] => {
      if (c.n > whole || !h[index(c) + 1]) return ['hold', 'hold', 'hold'];
      // a bass note that is held over as a dissonance is not left
      const fixed = low && (c.h.bassDissonant || c.next.bassDissonant), close = m.close && c.last;
      return [fixed ? 'repeat' : m.bass[c.k % 2], close ? 'repeat' : m.alto[c.k % 2], close ? 'close' : m.top[c.k % 2]] as [Low, Upper, Upper];
    };

    let best: (Figure[] | null)[] = [], motif = null as Parameters<typeof wanted>[1] | null, missing = Infinity;
    for (let i = 0; i < TRIES && missing > cells.length / 6; i++) {
      const fresh = tops.filter((x) => !above || x[0] !== above[0] || x[1] !== above[1]);
      const top = upper ? pick(fresh) : hold, go = beneath && r() < 0.5;
      const m = { bass: low ? go ? beneath! : pick(BASS[closing && form === 'tutti' ? 'cadence' : form]) : hold, top, alto: upper ? under(top) : hold, close: upper && closing && r() < 0.6 };
      const all = cells.map((c) => figures(c, ...wanted(c, m))), miss = all.filter((x) => !x).length;
      if (miss < missing) [best, motif, missing] = [all, m, miss];
    }
    [above, beneath] = [motif!.top, motif!.bass];
    cells.forEach((c, i) => {
      let chosen = best[i];
      if (!chosen) {
        const [b, a, t] = wanted(c, motif!);
        const plain = <T>(x: T, simple: T[]): T[] => (x === 'hold' ? [x] : [x, ...simple]);
        search: for (const bass of plain<Low>(b, ['repeat', 'hold'])) for (const top of plain<Upper>(t, ['broken', 'mixed', 'repeat', 'hold'])) for (const alto of plain<Upper>(a, ['repeat', 'hold']))
          if ((chosen = figures(c, bass, alto, top))) break search;
      }
      (chosen ?? c.h.voices.map((p): Figure => [{ p, n: c.n, tie: true }])).forEach((figure, v) => {
        let at = c.at;
        for (const { p, n, tie } of figure) {
          const dur = n / GRID, last = held[v], j = index(c), early = !h[j + 1] && last && last.start + 1e-6 >= h[j - 1].at + h[j - 1].dur - 0.25;
          if (!p) held[v] = null;
          else if (tie && last && last.midi === p.m && Math.abs(last.start + last.dur - at) < 1e-6 && !early && (v > 0 || !c.first || h[j - 1].root === c.h.root || c.h.bassDissonant)) last.dur += dur;
          else lines.push((held[v] = { midi: p.m, l: p.l, start: at, dur, role: (['bass', 'alto', 'top'] as const)[v] }));
          at += dur;
        }
      });
    });
  }
  return lines;
}
