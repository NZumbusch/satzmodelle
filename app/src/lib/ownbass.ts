// "Hear your own answer": the voices of a question over the bass that was given instead of the right one. Pure.
import { LOWERED, RAISED } from './degrees';
import type { LineNote } from './models';
import { mod, pitch, type Pitch, type SpelledKey } from './sequences';

const LOWEST = 36;
/** The note of a degree: 1–7, 4.5 for the raised fourth, or with an accidental as in degrees.ts. `leading`: 7 in minor is the leading note. */
export function noteOf(k: SpelledKey, degree: number, leading: boolean): Pitch {
  if (degree === 4.5) return pitch(k, 3, 1);
  return pitch(k, (degree % 10) - 1, degree > LOWERED ? -1 : degree > RAISED || (leading && k.minor && degree === 7) ? 1 : 0);
}

/** One place of the bass: when it begins and ends, and the note that was given; null: the answer was right. */
export interface Place { from: number; to: number; given: Pitch | null }

/** Puts the given notes into the bass, each in the octave nearest to the right note and below the other voices. */
export function withBass(lines: LineNote[], places: Place[]): LineNote[] {
  const upper = lines.filter((n) => n.role !== 'bass'), out: LineNote[] = [];
  for (const n of lines.filter((x) => x.role === 'bass')) {
    const end = n.start + n.dur, cuts = [n.start, ...places.flatMap((p) => [p.from, p.to]).filter((t) => t > n.start + 1e-6 && t < end - 1e-6), end];
    const times = cuts.sort((a, b) => a - b).filter((t, i, all) => !i || t - all[i - 1] > 1e-6);
    times.slice(1).forEach((to, i) => {
      const from = times[i], own = { ...n, start: from, dur: to - from }, given = places.find((p) => p.from < from + 1e-6 && p.to > from + 1e-6)?.given;
      const last = out.at(-1);
      if (!given) {
        // a right note that was only cut stays one note
        if (last && last.midi === n.midi && Math.abs(last.start + last.dur - from) < 1e-6 && i) last.dur += own.dur;
        else out.push(own);
        return;
      }
      const above = Math.min(...upper.filter((u) => u.start < to - 1e-6 && u.start + u.dur > from + 1e-6).map((u) => u.midi), 127);
      const fit = [-3, -2, -1, 0, 1, 2, 3].map((o) => given.m + 12 * (o + Math.floor((n.midi - given.m) / 12))).filter((m) => m >= LOWEST && m < above);
      const m = fit.reduce((a, b) => (Math.abs(b - n.midi) < Math.abs(a - n.midi) ? b : a), fit[0] ?? LOWEST + mod(given.m, 12));
      out.push({ ...own, midi: m, l: given.l + (7 * (m - given.m)) / 12, ...(n.hand ? { hand: { ...n.hand, notes: [] } } : {}) });
    });
  }
  return [...upper, ...out].sort((a, b) => a.start - b.start);
}
