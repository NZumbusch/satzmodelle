// Who plays what in the baroque ensemble: the bass is cello and harpsichord, the harpsichord also realises
// the chord like a figured bass, strings play the middle voices and a flute the top voice.
import type { SampleSet } from './sampledata';

/** One instrument's note; delay in seconds, level 1 = a leading voice. */
export interface Played { set: SampleSet; midi: number; delay: number; level: number }

const RIGHT_HAND = { low: 55, high: 76, middle: 65 };
/** lowest note the flute takes; below it a violin or viola plays */
const FLUTE_FROM = 60;

/**
 * The harpsichord's right hand: the chord's upper notes once each, in close position, placed differently from the
 * voices and near the previous right hand. It adds no note that the voices do not have, so a leading note in
 * the bass is not doubled, and it stays below the top voice.
 */
export function rightHand(chord: number[], previous: number[] = []): number[] {
  const [bass, ...upper] = [...chord].sort((a, b) => a - b);
  const pcs = [...new Set(upper.map((m) => m % 12))];
  if (!pcs.length) return [];
  const top = upper[upper.length - 1];
  const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
  let best: number[] = [], cost = Infinity;
  for (let lowest = RIGHT_HAND.low; lowest <= RIGHT_HAND.high; lowest++) {
    if (!pcs.includes(lowest % 12)) continue;
    const hand = pcs.map((pc) => lowest + ((pc - lowest) % 12 + 12) % 12).sort((a, b) => a - b);
    const highest = hand[hand.length - 1];
    const c = Math.abs(mean(hand) - (previous.length ? mean(previous) : RIGHT_HAND.middle))
      + Math.max(0, highest - RIGHT_HAND.high) * 5
      + Math.max(0, highest - top) * 20
      + (lowest <= bass ? 200 : 0)
      + (hand.length > 1 && hand.every((m) => upper.includes(m)) ? 4 : 0);
    if (c < cost) [best, cost] = [hand, c];
  }
  return best;
}

/** A chord (or a single bass note) for the ensemble. */
export function orchestrate(chord: number[], previous: number[] = []): { played: Played[]; hand: number[] } {
  const notes = [...chord].sort((a, b) => a - b);
  if (!notes.length) return { played: [], hand: previous };
  const [bass, ...upper] = notes;
  const hand = rightHand(notes, previous);
  const played: Played[] = [
    { set: 'strings', midi: bass, delay: 0, level: 1 },
    { set: 'harpsichord', midi: bass, delay: 0, level: 0.8 },
    // slightly broken, from the bottom up
    ...hand.map((midi, i): Played => ({ set: 'harpsichord', midi, delay: 0.022 * (i + 1), level: 0.6 })),
    ...upper.map((midi, i): Played => i === upper.length - 1 && midi >= FLUTE_FROM
      ? { set: 'flute', midi, delay: 0, level: 0.75 }
      : { set: 'strings', midi, delay: 0, level: 0.6 }),
  ];
  return { played, hand };
}

export type Role = 'bass' | 'middle' | 'top';

/** One note of a written part: nothing is added, the harpsichord plays along with every voice. */
export function playedInRole(midi: number, role: Role): Played[] {
  const lead: Played = role === 'top' && midi >= FLUTE_FROM
    ? { set: 'flute', midi, delay: 0, level: 0.75 }
    : { set: 'strings', midi, delay: 0, level: role === 'bass' ? 1 : 0.65 };
  return [lead, { set: 'harpsichord', midi, delay: 0, level: role === 'bass' ? 0.8 : 0.5 }];
}

/** Bass, middle and top voice of a score: by part, or by what sounds together if there is only one part. */
export function roles(notes: { part: number; midi: number; start: number; dur: number }[]): Role[] {
  const parts = [...new Set(notes.map((n) => n.part))];
  if (parts.length > 1) {
    const mean = (p: number) => { const x = notes.filter((n) => n.part === p); return x.reduce((a, n) => a + n.midi, 0) / x.length; };
    const order = parts.map((p) => ({ p, m: mean(p) })).sort((a, b) => a.m - b.m);
    const bass = order[0].p, top = order[order.length - 1].p;
    return notes.map((n) => (n.part === bass ? 'bass' : n.part === top ? 'top' : 'middle'));
  }
  return notes.map((n) => {
    const sounding = notes.filter((m) => m.start < n.start + 1e-6 && m.start + m.dur > n.start + 1e-6);
    if (sounding.every((m) => m.midi >= n.midi)) return 'bass';
    return sounding.every((m) => m.midi <= n.midi) ? 'top' : 'middle';
  });
}
