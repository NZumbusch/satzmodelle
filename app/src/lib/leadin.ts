// Chords before a Satzmodell: ordinary ones that could mislead, as some of them begin like a model. They end on the
// dominant, as every model begins on the tonic. The upper voices are searched for the smoothest way. Pure.
import type { ModelId } from './models';

type Random = () => number;
/** Bass and upper voices as steps from the tonic, as in models.ts. */
export interface Step { bass: number; upper: number[]; dominant?: boolean }
/** Bass 0–6, root 0–6. */
interface Harmony { bass: number; root: number; dominant?: boolean }
const h = (bass: number, root = bass): Harmony => ({ bass, root });
const V: Harmony = { bass: 4, root: 4, dominant: true }, V6: Harmony = { bass: 6, root: 4, dominant: true }, vii6: Harmony = { bass: 1, root: 6, dominant: true };
const I = h(0), I6 = h(2, 0);

/** `like`: models that begin the same way; they do not follow their own imitation. */
export const LEADS: { chords: Harmony[]; like: ModelId[] }[] = [
  { chords: [I, V], like: ['parallel', 'parallelSus', 'fifthsUp', 'fourths6'] },
  { chords: [I, V6], like: ['fauxbourdon', 'down76', 'fifths2', 'octaveDown', 'lament'] },
  { chords: [I, h(3), V], like: ['risingFifths', 'thirds6'] },
  { chords: [I, h(3), V6], like: ['fifths7'] },
  { chords: [I, h(5), h(3), V], like: ['fifths65', 'thirds9'] },
  { chords: [I, V, h(5), h(3), V], like: ['parallel', 'parallelSus'] },
  { chords: [I, h(6, 4), h(5, 3), V], like: ['fauxbourdon', 'down76', 'fifths2', 'octaveDown', 'lament'] },
  { chords: [I, vii6, I6, h(3), V], like: ['up56', 'octaveUp', 'scale'] },
  { chords: [I, I6, h(3), V], like: ['monte', 'carousel'] },
];

const mod7 = (n: number) => ((n % 7) + 7) % 7;
const LOWEST = -1, HIGHEST = 9, TOP = 19;

/** All ways to set a harmony with so many upper voices: complete enough, the leading note once. */
function settings(x: Harmony, voices: number, near: number[]): Step[] {
  const chord = [0, 2, 4].map((n) => mod7(x.root + n)), out: Step[] = [];
  const low = Math.min(...near) - 4, high = Math.min(TOP, Math.max(...near) + 3);
  const steps = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((s) => chord.includes(mod7(s)));
  const build = (upper: number[]) => {
    if (upper.length < voices) return steps.filter((s) => !upper.length || s > upper[upper.length - 1]).forEach((s) => build([...upper, s]));
    if (upper[voices - 1] - upper[0] > 9) return;
    for (let bass = LOWEST; bass <= HIGHEST; bass++) {
      if (mod7(bass) !== x.bass || upper[0] <= bass) continue;
      const all = [bass, ...upper].map(mod7);
      // the third says which chord it is; with three upper voices nothing is missing
      if (!all.includes(chord[1]) || !all.includes(chord[0]) || (voices > 2 && !all.includes(chord[2]))) continue;
      if (all.filter((s) => s === 6).length > 1 && x.dominant) continue;
      out.push({ bass, upper, ...(x.dominant ? { dominant: true } : {}) });
    }
  };
  build([]);
  return out;
}

/** How badly one chord leads to the next, or Infinity. */
function cost(a: Step, b: Step, minor: boolean): number {
  const p = [a.bass, ...a.upper], q = [b.bass, ...b.upper];
  let sum = Math.abs(q[0] - p[0]) > 4 ? 6 : 0;
  for (let i = 0; i < p.length; i++) {
    const move = q[i] - p[i];
    if (i) sum += Math.abs(move) + (Math.abs(move) > 2 ? 3 : 0);
    // the leading note rises; in an inner voice it may fall to the fifth
    if (a.dominant && !b.dominant && mod7(p[i]) === 6 && move !== 1) sum += i && i < p.length - 1 && move === -2 ? 2 : 20;
    // no augmented second in minor
    if (minor && ((b.dominant && mod7(q[i]) === 6 && mod7(p[i]) === 5 && move === 1) || (a.dominant && mod7(p[i]) === 6 && mod7(q[i]) === 5 && move === -1))) return Infinity;
    for (let j = i + 1; j < p.length; j++) {
      const now = mod7(q[j] - q[i]);
      if (move && q[j] !== p[j] && (now === 0 || now === 4) && now === mod7(p[j] - p[i])) return Infinity;
      // a voice never goes past the place where its neighbour was
      if (j === i + 1 && (q[i] > p[j] || q[j] < p[i])) sum += 4;
    }
  }
  return sum;
}

/** Sets a lead-in so that it runs into the first chord of the model. */
function setLead(chords: Harmony[], first: Step, minor: boolean): Step[] {
  // from the model backwards: the best way from each setting to it
  let ways: { list: Step[]; sum: number }[] = [{ list: [first], sum: 0 }];
  for (const x of [...chords].reverse()) {
    ways = settings(x, first.upper.length, first.upper).map((s) => {
      const best = ways.map((w) => ({ w, sum: w.sum + cost(s, w.list[0], minor) })).reduce((a, b) => (b.sum < a.sum ? b : a));
      return { list: [s, ...best.w.list], sum: best.sum };
    }).filter((w) => w.sum < Infinity);
  }
  return ways.reduce((a, b) => (b.sum < a.sum ? b : a)).list.slice(0, -1);
}

/** A lead-in for a model; about every fifth time there is none, so that nobody can count on it. */
export function leadIn(model: ModelId, first: Step, minor: boolean, r: Random): Step[] {
  if (r() < 0.2) return [];
  const fit = LEADS.filter((x) => !x.like.includes(model));
  return setLead(fit[Math.floor(r() * fit.length)].chords, first, minor);
}
