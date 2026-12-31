// Which of several versions of a passage sounds most like Vivaldi. The critic looks at four bars at a time and compares
// what a listener would notice (how much a line leaps, repeats, rests, reaches over the half bar, how many rhythms it
// has …) with fast movements of opp. 6 and 8. The numbers were learned from that comparison (critic-weights.ts). Pure.
import type { LineNote } from './models';
import { WEIGHTS } from './critic-weights';
import { METRES, type Metre } from './metre';

export const FEATURES = ['repeats', 'steps', 'leaps', 'octaves', 'range', 'density', 'rhythms', 'silence', 'across', 'late', 'spans', 'turning', 'again', 'together', 'bassRepeats', 'bassSteps', 'bassDensity', 'drive', 'kept', 'seam'] as const;

/** What the ear notices in some bars, from `from` to `to` in minims; `unit`: how long a figure is, half a bar of common time; null if hardly anything happens there. */
export function heard(lines: LineNote[], from: number, to: number, unit = 1): number[] | null {
  const of = (role: LineNote['role']) => lines.filter((n) => n.role === role && n.start >= from - 1e-6 && n.start < to - 1e-6).sort((a, b) => a.start - b.start);
  const top = of('top'), alto = of('alto'), bass = of('bass'), size = to - from;
  if (top.length < 6 || bass.length < 3) return null;
  const moves = (v: LineNote[]) => v.slice(1).map((n, i) => n.l - v[i].l), share = (v: number[], f: (x: number) => boolean) => v.filter(f).length / Math.max(1, v.length);
  const m = moves(top), b = moves(bass), key = (x: number) => Math.round(x * 48);
  const halves = Array.from({ length: Math.round(size / unit) }, (_, i) => top.filter((n) => n.start >= from + i * unit - 1e-6 && n.start < from + (i + 1) * unit - 1e-6)), l = top.map((n) => n.l);
  const rhythm = halves.map((h, i) => h.map((n) => key(n.start - from - i * unit)).join()), starts = (v: LineNote[]) => new Set(v.map((n) => key(n.start)));
  let across = 0, late = 0, drive = 0;
  for (let i = 1; i < halves.length; i++) {
    const at = from + i * unit;
    if (!top.some((n) => Math.abs(n.start - at) < 1e-6)) if (top.some((n) => n.start < at && n.start + n.dur > at + 1e-6)) across++; else late++;
    const h = halves[i - 1], second = h.filter((n) => n.start >= at - unit / 2 - 1e-6).length;
    drive += Math.sign(second - (h.length - second));
  }
  const spans = halves.filter((h) => h.length > 2).map((h) => Math.max(...h.map((n) => n.l)) - Math.min(...h.map((n) => n.l)));
  // a rhythm that comes back within a bar: does its contour come with it; and how far apart are the notes where the rhythm changes
  const way = halves.map((h) => h.slice(1).map((n, i) => Math.sign(n.l - h[i].l)).join());
  let back = 0, kept = 0, seams = 0, seam = 0;
  for (let i = 1; i < halves.length; i++) {
    const h = halves[i], j = [i - 1, i - 2].find((x) => x >= 0 && h.length > 2 && rhythm[x] === rhythm[i]);
    if (j !== undefined) { back++; if (way[j] === way[i]) kept++; }
    if (rhythm[i] !== rhythm[i - 1] && h.length && halves[i - 1].length) { seams++; seam += Math.min(7, Math.abs(h[0].l - halves[i - 1].at(-1)!.l)); }
  }
  const s = starts(top), a = starts(alto), both = [...s].filter((x) => a.has(x)).length;
  return [
    share(m, (x) => x === 0), share(m, (x) => Math.abs(x) === 1), share(m, (x) => Math.abs(x) >= 3), share(m, (x) => Math.abs(x) >= 7),
    Math.max(...l) - Math.min(...l), top.length / size, new Set(rhythm).size / rhythm.length,
    1 - Math.min(1, top.reduce((n, x) => n + x.dur, 0) / size), across / halves.length, late / halves.length,
    spans.reduce((n, x) => n + x, 0) / Math.max(1, spans.length), m.filter((x, i) => i > 0 && x * m[i - 1] < 0).length / Math.max(1, m.length),
    rhythm.filter((x, i) => i > 1 && x === rhythm[i - 2] && x !== rhythm[i - 1]).length / rhythm.length,
    both / Math.max(1, s.size + a.size - both), share(b, (x) => x === 0), share(b, (x) => Math.abs(x) === 1), bass.length / size, drive / halves.length, back ? kept / back : 0.65, seams ? seam / seams : 2,
  ];
}

/** Higher is closer to Vivaldi; the mean over all four bars of a passage. */
export function likeness(lines: LineNote[], form: 'tutti' | 'solo', metre: Metre): number {
  const { mean, sd, line, square, alone } = (WEIGHTS[METRES[metre].family] ?? WEIGHTS.common)[form], end = Math.max(...lines.map((n) => n.start + n.dur)), unit = METRES[metre].cell / 8, size = 8 * unit;
  let sum = 0, n = 0;
  for (let from = 0; from + size / 2 < end; from += size) {
    const x = heard(lines, from, Math.min(end, from + size), unit);
    if (!x) continue;
    sum += x.reduce((s, y, i) => { const z = Math.max(-2, Math.min(2, (y - mean[i]) / sd[i])); return s + line[i] * z + square[i] * z * z; }, alone);
    n++;
  }
  return n ? sum / n : -10;
}
