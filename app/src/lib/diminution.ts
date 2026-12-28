// Diminutions: the notes of a voice are broken up into quavers and semiquavers. Each part of a phrase keeps its
// figures, as a sequence needs them; where a figure would make parallel fifths or octaves, a simpler one is taken. Pure.
import type { LineNote } from './models';
import type { Harmony, Part } from './phrases';
import { mod, pitch, up, type Pitch, type SpelledKey } from './sequences';

export type Decoration = 'none' | 'upper' | 'bass' | 'both';
export const DECORATIONS: Decoration[] = ['none', 'upper', 'bass', 'both'];
type Random = () => number;
/** semiquavers in a harmony of length 1 */
const GRID = 8;
/** pitches with their lengths in semiquavers */
type Figure = { p: Pitch; n: number }[];

const TOP = ['broken', 'mixed', 'turn', 'run', 'repeat'] as const;
const BASS = ['octaves', 'broken', 'walk', 'repeat'] as const;
type TopFigure = (typeof TOP)[number] | 'hold';
type BassFigure = (typeof BASS)[number] | 'hold';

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

function topFigure(id: TopFigure, h: Harmony, next: Harmony): Figure {
  const [b, a, t] = h.voices, k = h.key, n = h.dur * GRID, x = next.voices[2];
  // over a suspension the note it resolves to already counts
  const own = next.root === h.root ? around(h, next) : h.voices;
  const fill = (cell: Pitch[]) => each(1, Array.from({ length: n }, (_, i) => cell[i % cell.length]));
  const third = below(b, a);
  switch (id) {
    case 'hold': return [{ p: t, n }];
    case 'repeat': return each(2, Array<Pitch>(n / 2).fill(t));
    case 'broken': return fill([t, a, third, a]);
    case 'mixed': return n < 8 ? fill([t, a, third, a]) : [...each(2, Array<Pitch>(n / 4).fill(t)), ...each(1, Array.from({ length: n / 2 }, (_, i) => [t, third, a, third][i % 4]))];
    case 'turn': return fill([t, neighbour(k, own, t, 1), t, neighbour(k, own, t, -1)]);
    case 'run': {
      if (n < 8) return fill([t, neighbour(k, own, t, 1), t, neighbour(k, own, t, -1)]);
      // the last four notes run into the next one, from the side that is further away
      const d: 1 | -1 = x.m > t.m ? 1 : -1, back = steps(next.key, around(h, next), x, d === 1 ? -1 : 1, 4).reverse();
      const lead: Pitch[] = [t, neighbour(k, own, t, -1), t, neighbour(k, own, t, 1)];
      return each(1, [...Array.from({ length: n - 4 }, (_, i) => lead[i % 4]), ...back]);
    }
  }
}

function bassFigure(id: BassFigure, h: Harmony, next: Harmony): Figure {
  const [b, a, t] = h.voices, n = h.dur * GRID, q = n / 2, x = next.voices[0], k = h.key;
  const far = b.m < 50 ? up(b, 7, 12) : up(b, -7, -12);
  const tones = [a, t].map((p) => below(p, up(b, 7, 12))).filter((p) => p.m > b.m).sort((p, r) => p.m - r.m);
  const fill = (cell: Pitch[]) => each(2, Array.from({ length: q }, (_, i) => cell[i % cell.length]));
  switch (id) {
    case 'hold': return [{ p: b, n }];
    case 'repeat': return fill([b]);
    case 'octaves': return fill(q < 4 ? [b, far] : [b, far, far, b]);
    case 'broken': return tones.length < 2 ? fill([b]) : fill(q < 4 ? [b, tones[0]] : [b, tones[0], tones[1], tones[0]]);
    case 'walk': {
      const gap = x.l - b.l, way = Math.sign(gap) as 1 | -1;
      if (!gap || q < 2) return fill([b]);
      // a passing note over a third, else a leap to the neighbour of the next note
      const last = Math.abs(gap) === 2 ? neighbour(k, h.voices, b, way)
        : Math.abs(gap) === 1 ? (tones[0] ?? b) : neighbour(next.key, around(h, next), x, way === 1 ? -1 : 1);
      const middle = tones.length && q >= 4 ? [b, tones[0], b] : [b, b, b];
      return each(2, [...Array.from({ length: q - 1 }, (_, i) => middle[i % 3]), last]);
    }
  }
}

/** What sounds at every semiquaver, and whether it is struck there. */
const spread = (f: Figure) => f.flatMap(({ p, n }) => Array.from({ length: n }, (_, i) => ({ p, struck: i === 0 })));
const perfect = (a: Pitch, b: Pitch) => { const s = mod(b.m - a.m, 12); return s === 0 || s === 7 ? s + 1 : 0; };

/** Parallel fifths or octaves between neighbouring notes, up to the first notes of the next harmony. */
export function parallels(voices: Figure[], next: Pitch[]): boolean {
  const grid = voices.map((f, v) => [...spread(f), { p: next[v], struck: true }]);
  for (let i = 0; i < grid.length; i++) for (let j = i + 1; j < grid.length; j++) for (let t = 1; t < grid[i].length; t++) {
    const [a0, a1, b0, b1] = [grid[i][t - 1].p, grid[i][t].p, grid[j][t - 1].p, grid[j][t].p];
    if (a0.m === a1.m || b0.m === b1.m) continue;
    const now = perfect(a1, b1);
    if (now && now === perfect(a0, b0)) return true;
  }
  return false;
}

export function decorate(h: Harmony[], parts: Part[], what: Decoration, r: Random): LineNote[] | null {
  if (what === 'none') return null;
  const upper = what !== 'bass', low = what !== 'upper';
  const pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const lines: LineNote[] = [];
  const held: (LineNote | null)[] = [null, null, null];
  for (const part of parts) {
    const sequence = part.id !== 'cadence';
    const top: TopFigure = upper ? pick(sequence ? TOP : ['repeat', 'turn', 'broken']) : 'hold';
    const bass: BassFigure = low ? pick(sequence ? BASS : ['repeat', 'broken', 'walk']) : 'hold';
    for (let i = part.from; i < part.to; i++) {
      const x = h[i], next = h[i + 1];
      const tops: TopFigure[] = upper && next ? [top, 'broken', 'repeat', 'hold'] : ['hold'];
      // a bass note that is held over as a dissonance is not left
      const basses: BassFigure[] = low && next ? (x.bassDissonant || next.bassDissonant ? ['repeat', 'hold'] : [bass, 'repeat', 'hold']) : ['hold'];
      let chosen: Figure[] | null = null;
      for (const b of basses) for (const t of tops) {
        if (chosen) break;
        const f = next ? [bassFigure(b, x, next), topFigure(t, x, next)] : [[{ p: x.voices[0], n: x.dur * GRID }], [{ p: x.voices[2], n: x.dur * GRID }]];
        const all: Figure[] = [f[0], [{ p: x.voices[1], n: x.dur * GRID }], f[1]];
        if (f[1].some(({ p }) => p.m > 89 || p.m < 53) || f[0].some(({ p }) => p.m > 64 || p.m < 33)) continue;
        if (!next || (b === 'hold' && t === 'hold') || !parallels(all, next.voices)) chosen = all;
      }
      (chosen ?? x.voices.map((p) => [{ p, n: x.dur * GRID }])).forEach((figure, v) => {
        let at = x.at;
        for (const { p, n } of figure) {
          const dur = n / GRID, before = held[v];
          // only a voice that is not decorated here is tied
          if (figure.length === 1 && before && before.midi === p.m && Math.abs(before.start + before.dur - at) < 1e-6 && (v > 0 || h[i - 1].root === x.root || x.bassDissonant)) before.dur += dur;
          else { const note: LineNote = { midi: p.m, l: p.l, start: at, dur, role: (['bass', 'alto', 'top'] as const)[v] }; lines.push(note); held[v] = figure.length === 1 ? note : null; }
          at += dur;
        }
      });
    }
  }
  return lines;
}
