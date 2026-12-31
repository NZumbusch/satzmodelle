// Who plays what in the string orchestra (violone, cellos, violas, second and first violins) and in the baroque
// ensemble: there a harpsichord, lute or organ plays the bass too and realises the chords like a figured bass, strings
// play the middle voices, and violins, one violin, a flute, a recorder or a bassoon lead.
import type { SampleSet } from './sampledata';

/** One instrument's note; delay in seconds, level 1 = a leading voice. */
export interface Played { set: SampleSet; midi: number; delay: number; level: number; /** sits with these players */ seat?: SampleSet; /** only makes a group fuller; slower devices leave it out */ extra?: boolean }

const RIGHT_HAND = { low: 55, high: 76, middle: 65 };
/** lowest note the flute takes; below it a violin or viola plays */
const FLUTE_FROM = 60, RECORDER = [60, 89], SOLO_CELLO = [36, 74];

/** Notes outside a section's range go to the next lower or higher one. */
const RANGE = { cello: [0, 71], viola: [48, 77], violin2: [55, 84], violin1: [55, 127] } as const;
export type Section = keyof typeof RANGE;
const SECTIONS = Object.keys(RANGE) as Section[];
export function section(wanted: Section, midi: number): Section {
  if (midi < RANGE[wanted][0]) return midi >= RANGE.viola[0] ? 'viola' : 'cello';
  if (midi > RANGE[wanted][1]) return SECTIONS.slice(SECTIONS.indexOf(wanted)).find((s) => midi <= RANGE[s][1]) ?? 'violin1';
  return wanted;
}

const VIOLONE_FROM = 28;
/** The violone plays the bass an octave lower, as far down as it goes. */
const violone = (midi: number, level: number): Played => ({ set: 'violone', midi: midi - 12 >= VIOLONE_FROM ? midi - 12 : midi, delay: 0, level });
/** Its level next to the cellos: it carries them, but the written octave stays clear. */
const DEEP = 1.3;

/** The sections for the voices above the bass, from the lowest up. */
function upperSections(count: number): Section[] {
  return Array.from({ length: count }, (_, i) => (i === count - 1 ? 'violin1' : i === count - 2 ? 'violin2' : 'viola'));
}

/** A chord (or a single bass note) for the string orchestra. */
export function strings(chord: number[]): Played[] {
  const [bass, ...upper] = [...chord].sort((a, b) => a - b);
  if (bass === undefined) return [];
  const s = upperSections(upper.length);
  return [
    { set: section('cello', bass), midi: bass, delay: 0, level: 1 },
    ...(upper.length ? [violone(bass, DEEP)] : []),
    ...upper.map((midi, i): Played => ({ set: section(s[i], midi), midi, delay: 0, level: 0.85 })),
  ];
}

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
  const flute = upper.length > 0 && upper[upper.length - 1] >= FLUTE_FROM;
  const middle = flute ? upper.slice(0, -1) : upper;
  // violas below, violins above
  const sections = middle.map((_, i): Section => (i === 0 && flute ? 'viola' : i === middle.length - 1 ? 'violin1' : 'violin2'));
  const played: Played[] = [
    { set: section('cello', bass), midi: bass, delay: 0, level: 1 },
    ...(upper.length ? [violone(bass, DEEP)] : []),
    { set: 'harpsichord', midi: bass, delay: 0, level: 0.8 },
    // slightly broken, from the bottom up
    ...hand.map((midi, i): Played => ({ set: 'harpsichord', midi, delay: 0.022 * (i + 1), level: 0.6 })),
    ...middle.map((midi, i): Played => ({ set: section(sections[i], midi), midi, delay: 0, level: 0.6 })),
    ...(flute ? [{ set: 'flute', midi: upper[upper.length - 1], delay: 0, level: 0.75 } as Played] : []),
  ];
  return { played, hand };
}

/** Who plays the bass in the ensemble: a French or an Italian harpsichord, a lute, a small organ; with the viola there is no cello and no keyboard (bassetto). */
export type Continuo = 'harpsichord' | 'italian' | 'lute' | 'positive' | 'viola';
/** Who leads instead of the flute: the violins, one of them, a recorder or a bassoon. In the bass: one cello instead of all, a bassoon with the cellos, or both. */
export type Player = 'violins' | 'violin' | 'recorder' | 'bassoon' | 'cello' | 'cello and bassoon';
export type Role = 'bass' | 'tenor' | 'alto' | 'top';
const SECTION_OF: Record<Role, Section> = { bass: 'cello', tenor: 'viola', alto: 'violin2', top: 'violin1' };
/** the role of the voice at a place counted from the bass */
const roleAt = (place: number, voices: number): Role =>
  place === 0 ? 'bass' : place === voices - 1 ? 'top' : place === voices - 2 ? 'alto' : 'tenor';

/** One note of a written part. Nothing is added; `doubled`: in the ensemble the harpsichord or the lute plays along with every voice, otherwise only with the bass; `player`: who leads instead of the flute, or a bassoon that joins the bass. */
export function playedInRole(midi: number, role: Role, voice: 'strings' | 'ensemble', by: Continuo = 'harpsichord', doubled = true, player?: Player): Played[] {
  const set = section(SECTION_OF[role], midi);
  // one cello alone accompanies a solo; in a tutti the violone joins
  const deep = role === 'bass' && !player?.startsWith('cello') ? [violone(midi, DEEP)] : [];
  if (voice === 'strings') return [{ set, midi, delay: 0, level: role === 'bass' ? 1 : 0.85 }, ...deep];
  if (role === 'top' && player === 'bassoon') return [{ set: 'bassoon', midi, delay: 0, level: 0.95 }];
  const single = role === 'top' && player === 'violin' && midi >= RANGE.violin1[0] ? 'solo'
    : role === 'top' && player === 'recorder' && midi >= RECORDER[0] && midi <= RECORDER[1] ? 'recorder'
      : role === 'bass' && player?.startsWith('cello') && midi >= SOLO_CELLO[0] && midi <= SOLO_CELLO[1] ? 'solocello' : null;
  const lead: Played = single ? { set: single, midi, delay: 0, level: single === 'solocello' ? 1 : single === 'solo' ? 0.95 : 0.8 } : role === 'top' && (!player || player === 'recorder') && midi >= FLUTE_FROM
    ? { set: 'flute', midi, delay: 0, level: 0.75 }
    : { set, midi, delay: 0, level: role === 'bass' ? 1 : role === 'top' ? 0.85 : 0.65 };
  /** In a tutti the soloists play along with their groups, as was usual; that gives the groups an edge. */
  const beside = (one: SampleSet, level: number): Played[] => [{ set: one, midi, delay: 0.004, level, seat: set, extra: true }];
  const along = player?.startsWith('cello') || player === 'violin' ? [] : role === 'bass' && midi >= SOLO_CELLO[0] && midi <= SOLO_CELLO[1] ? beside('solocello', 0.4)
    : role === 'top' && player === 'violins' && midi >= RANGE.violin1[0] ? beside('solo', 0.4) : [];
  if (by === 'viola') return [role === 'bass' ? { ...lead, set: section('viola', midi) } : lead];
  if (!doubled && role !== 'bass') return [lead, ...along];
  const joined: Played[] = role === 'bass' && player?.endsWith('bassoon') ? [{ set: 'bassoon', midi, delay: 0, level: 0.75 }] : [];
  return [lead, ...along, ...deep, ...joined, { set: by, midi, delay: 0, level: role === 'bass' ? 0.8 : 0.5 }];
}

/** The voices of a score, from bass to top: by part, or by what sounds together if there is only one part. */
export function roles(notes: { part: number; midi: number; start: number; dur: number }[]): Role[] {
  const parts = [...new Set(notes.map((n) => n.part))];
  if (parts.length > 1) {
    const mean = (p: number) => { const x = notes.filter((n) => n.part === p); return x.reduce((a, n) => a + n.midi, 0) / x.length; };
    const order = parts.map((p) => ({ p, m: mean(p) })).sort((a, b) => a.m - b.m).map((x) => x.p);
    return notes.map((n) => roleAt(order.indexOf(n.part), order.length));
  }
  return notes.map((n) => {
    const sounding = notes.filter((m) => m.start < n.start + 1e-6 && m.start + m.dur > n.start + 1e-6);
    return roleAt(sounding.filter((m) => m.midi < n.midi).length, sounding.length);
  });
}

/** The right hand of a figured bass, slightly broken from the bottom up; `slow`: clearly broken. */
export const chordal = (notes: number[], by: Continuo, slow = false): Played[] =>
  by === 'viola' ? [] : notes.map((midi, i) => ({ set: by, midi, delay: ({ lute: 0.03, positive: 0 }[by as string] ?? 0.018) * (slow ? 2.6 : 1) * i, level: by === 'positive' ? 0.3 : 0.42 }));
