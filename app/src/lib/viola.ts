// A fourth voice between bass and second violin, laid under a finished passage: it completes the chords, holds notes
// that stay, and takes the seventh of a dominant where it already has the note. Pure.
import type { LineNote } from './models';
import type { Harmony } from './phrases';
import { mod, pitch, type Pitch } from './sequences';

const RANGE = [48, 69], MIDDLE = 58;
/** Where a rule cannot be kept; far above everything else. */
const BROKEN = 60;
interface Choice { p: Pitch | null; cost: number; seventh?: boolean }

const at = (p: Pitch, o: number): Pitch => ({ l: p.l + 7 * o, m: p.m + 12 * o });
const interval = (a: { l: number; m: number }, b: { l: number; m: number }) => { const [x, y] = a.m <= b.m ? [a, b] : [b, a]; return { l: mod(y.l - x.l, 7), m: mod(y.m - x.m, 12) }; };
const rough = (a: Pitch, b: Pitch) => { const i = interval(a, b); return [1, 6].includes(i.l) || [1, 2, 6, 10, 11].includes(i.m); };
const perfect = (a: Pitch, b: Pitch) => { const i = interval(a, b); return i.l === 0 && i.m === 0 ? 12 : i.l === 4 && i.m === 7 ? 7 : 0; };

/** What the viola may play in a chord. */
export function choices(h: Harmony): Choice[] {
  const [bass, alto, top] = h.voices, k = h.key, lead = mod(k.pc + 11, 12);
  const own = pitch(k, h.root, h.root === 6 && k.minor && h.dominant ? 1 : 0);
  const step = (p: Pitch) => mod(p.l - own.l, 7);
  const found = new Map(h.voices.map((p) => [step(p), p])), root = found.get(0) ?? own;
  const held = [...found.keys()].filter((s) => s % 2); // suspensions
  const altered = h.voices.some((p) => { const d = mod(p.l - pitch(k, 0).l, 7); return mod(p.m - pitch(k, d).m, 12) !== 0; });
  const tones: { p: Pitch; cost: number; seventh?: boolean }[] = [];
  const sensitive = (p: Pitch) => mod(p.m, 12) === lead || mod(p.m - pitch(k, mod(p.l - pitch(k, 0).l, 7)).m, 12) !== 0;
  for (const s of [0, 2, 4]) {
    if (held.includes(s + 1)) continue; // the note a suspension goes to
    const there = found.get(s);
    if (there) { if (!sensitive(there)) tones.push({ p: there, cost: [0, 1.5, 0.5][s / 2] }); continue; }
    if (s === 2 && (altered || h.root === 4)) continue;
    const p = s ? pitch(k, h.root + s) : own;
    if (s === 4 && mod(p.m - root.m, 12) !== 7) continue;
    if (!sensitive(p)) tones.push({ p, cost: [-2, -3, -1][s / 2] });
  }
  if (h.root === 4 && h.dominant && !h.bare && !found.has(6) && !held.length) tones.push({ p: pitch(k, h.root + 6), cost: -6, seventh: true });
  const out: Choice[] = [{ p: null, cost: 24 }];
  for (const { p, cost, seventh } of tones) for (let o = -4; o <= 5; o++) {
    const q = at(p, o);
    if (q.m < RANGE[0] || q.m > RANGE[1] || q.m < bass.m || q.m >= top.m || (seventh && q.m === bass.m)) continue;
    // only sevenths and suspensions may rub
    if (!seventh && h.voices.some((x) => step(x) % 2 === 0 && step(x) !== 6 && rough(q, x) && !(h.pedal && x === bass))) continue;
    out.push({ p: q, seventh, cost: cost + Math.abs(q.m - MIDDLE) * 0.08 + (q.m === bass.m || q.m === alto.m ? 3 : 0) + (q.m > alto.m ? 5 : 0) + (q.m - bass.m < 5 ? 1 : 0) });
  }
  return out;
}

/** What each other voice plays just before and right on a new harmony. */
const around = (lines: LineNote[], t: number) => (['bass', 'alto', 'top'] as const).flatMap((role) => {
  const mine = lines.filter((n) => n.role === role), a = mine.find((n) => n.start < t - 1e-6 && n.start + n.dur > t - 1e-6), b = mine.find((n) => n.start < t + 1e-6 && n.start + n.dur > t + 1e-6);
  return a && b ? [[{ l: a.l, m: a.midi }, { l: b.l, m: b.midi }] as [Pitch, Pitch]] : [];
});

function step(a: Choice, b: Choice, one: Harmony, two: Harmony, moves: [Pitch, Pitch][]): number {
  if (!a.p || !b.p) return a.seventh ? BROKEN : b.seventh ? Infinity : 0;
  const move = b.p.m - a.p.m, letters = b.p.l - a.p.l;
  let cost = Math.abs(move) + (Math.abs(letters) > 2 ? 3 : 0) + (Math.abs(move) > 9 ? BROKEN : 0);
  if (move) for (const [x, y] of moves) if (x.m !== y.m && perfect(a.p, x) && perfect(a.p, x) === perfect(b.p, y)) cost += BROKEN;
  if (letters && ([6, 10, 11].includes(Math.abs(move)) || (Math.abs(letters) === 1 && Math.abs(move) > 2))) cost += BROKEN;
  // the seventh is prepared, or passes down from the root, and falls
  if (b.seventh && move && !(letters === -1 && one.root === two.root)) return Infinity;
  if (a.seventh && move && letters !== -1) return Infinity;
  if (a.seventh && !move && !b.seventh && two.root !== one.root && rough(b.p, two.voices[0])) return Infinity;
  return cost;
}

/** The viola's note in each harmony, null where it rests. */
export function violaNotes(hs: Harmony[], plain: LineNote[], lines: LineNote[]): (Pitch | null)[] {
  let front = choices(hs[0]).filter((c) => !c.seventh).map((c) => ({ c, cost: c.cost, way: [c.p] }));
  for (let i = 1; i < hs.length; i++) {
    const moves = [...around(plain, hs[i].at), ...(lines === plain ? [] : around(lines, hs[i].at))];
    front = choices(hs[i]).flatMap((c) => {
      if (c.seventh && i === hs.length - 1) return [];
      const best = front.map((f) => ({ f, cost: f.cost + c.cost + step(f.c, c, hs[i - 1], hs[i], moves) })).reduce((x, y) => (y.cost < x.cost ? y : x));
      return best.cost < Infinity ? [{ c, cost: best.cost, way: [...best.f.way, c.p] }] : [];
    });
  }
  return front.reduce((x, y) => (y.cost < x.cost ? y : x)).way;
}

/** The notes as a line: held over where they stay; under repeated notes it repeats with them, in a unison it joins in. */
export function violaLine(hs: Harmony[], notes: (Pitch | null)[], lines: LineNote[]): LineNote[] {
  const out: LineNote[] = [];
  let last: LineNote | null = null;
  hs.forEach((h, i) => {
    const inside = (role: string) => lines.filter((n) => n.role === role && n.start > h.at - 1e-6 && n.start < h.at + h.dur - 1e-6);
    const bass = inside('bass'), alto = inside('alto'), top = inside('top'), p = notes[i];
    const unison = alto.length > 0 && alto.length === bass.length && alto.length === top.length && alto.every((n, j) => (n.midi - bass[j].midi) % 12 === 0 && (top[j].midi - n.midi) % 12 === 0);
    if (unison) { out.push(...alto.map((n): LineNote => ({ ...n, role: 'tenor', trill: undefined }))); last = null; return; }
    if (!p) { last = null; return; }
    const pulse = [bass, alto].find((l) => l.length > 1 && l.every((n) => n.midi === l[0].midi && n.dur > 0.2) && Math.abs(l[0].start - h.at) < 1e-6);
    if (pulse) { out.push(...pulse.map((n): LineNote => ({ midi: p.m, l: p.l, start: n.start, dur: Math.min(n.dur, h.at + h.dur - n.start), role: 'tenor' }))); last = null; return; }
    if (last && last.midi === p.m) { last.dur += h.dur; return; }
    out.push((last = { midi: p.m, l: p.l, start: h.at, dur: h.dur, role: 'tenor' }));
  });
  return out;
}
