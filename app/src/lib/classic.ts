// The classical style: a skeleton of two outer voices becomes piano music, with an accompaniment of broken chords in the left hand
// and a melody of short motifs in the right one. It knows nothing of models; galant.ts and the progressions give it their chords. Pure.
import type { LineNote } from './models';
import type { Random } from './need';
import { NATURAL, SCALES, mod, type Pitch } from './sequences';

/** One harmony of the skeleton. */
export interface Stage {
  bass: Pitch; top: Pitch;
  /** the chord as letters (0 = C) with their pitch classes, the bass included */
  tones: { l: number; pc: number }[];
  /** the scale the ornaments move in: a pitch class for each letter */
  scale: number[];
  /** in quarters */
  dur: number;
  /** ends a section: a long note and no ornament */
  close?: boolean;
  /** dominant before an end: the melody may have a trill */
  trill?: boolean;
  /** begins a new part with its own motifs */
  part?: boolean;
}
export type Metre = '4/4' | '3/4' | '6/8';
export const METRES: Record<Metre, { /** quarters */ bar: number; beats: number; unit: number }> = { '4/4': { bar: 4, beats: 4, unit: 4 }, '3/4': { bar: 3, beats: 3, unit: 4 }, '6/8': { bar: 3, beats: 6, unit: 8 } };
/** plain: the skeleton in chords; simple: few ornaments, slow accompaniment; rich: everything */
export type Dress = 'plain' | 'simple' | 'rich';

/** A written note; at and dur in quarters. Left hand: `hand` 1. */
export interface Written { at: number; dur: number; l: number; m: number; hand: 0 | 1; trill?: boolean; /** the note of the skeleton */ core?: boolean }

/** Pitch classes for the letters C to B of a key; `alter` changes steps of it. */
export function scaleOf(key: { l: number; pc: number; minor: boolean }, alter: Record<number, number> = {}): number[] {
  const out: number[] = [];
  SCALES[key.minor ? 'minor' : 'major'].forEach((s, i) => { out[mod(key.l + i, 7)] = mod(key.pc + s + (alter[i] ?? 0), 12); });
  return out;
}
const at = (scale: number[], l: number): Pitch => {
  const letter = mod(l, 7), natural = 12 * Math.floor(l / 7) + NATURAL[letter];
  return { l, m: natural + mod(scale[letter] - natural + 6, 12) - 6 };
};
/** The note of a chord next to a pitch, `by` places up or down. */
function chordal(s: Stage, from: Pitch, by: number): Pitch {
  let l = from.l, left = Math.abs(by), p = from;
  while (left) {
    l += Math.sign(by);
    const t = s.tones.find((x) => x.l === mod(l, 7));
    if (t) { left--; p = at(Array.from({ length: 7 }, () => t.pc), l); }
  }
  return p;
}

/**
 * Motifs: [sixteenths, tone]. s = tone of the skeleton, s+1 s-1 = its neighbours, x = the semitone below it, c+1 c-1 = next chord tones,
 * n+1 n-1 = a step above or below the next tone of the skeleton, 1 2 3 = on the way to it, r = rest.
 */
type Tone = string;
type Motif = [number, Tone][];
const M = (text: string): Motif => text.split(' ').map((x) => { const [d, t] = x.split(':'); return [Number(d), t]; });
/** by length in sixteenths; the 12 of a 6/8 bar are their own */
const MOTIFS: Record<string, { simple: Motif[]; rich: Motif[] }> = {
  8: {
    simple: ['8:s', '4:s 4:s', '4:s 2:c-1 2:s', '6:s 2:n+1', '4:s+1 4:s', '4:s 4:c-1'].map(M),
    rich: ['3:s 1:s+1 2:s 2:c-1', '4:s 1:s+1 1:s 1:x 1:s', '2:s 2:c-1 2:s 2:n+1', '1:s+1 1:s 1:x 1:s 4:c+1', '4:s 1:1 1:2 1:3 1:4', '2:s 2:s 2:s 2:n+1', '2:s+1 2:s 2:c-1 2:s', '2:r 2:s 2:s 2:s', '4:s+1 2:s 2:n-1', '1:s 1:c-1 1:s 1:c+1 2:s 2:n+1', '3:s 1:x 3:s 1:n+1'].map(M),
  },
  16: {
    simple: ['8:s 4:c-1 4:s', '12:s 4:n+1', '8:s+1 8:s', '6:s 2:c-1 4:s 4:n+1', '6:s 2:s+1 4:s 4:c-1', '4:s 4:c-1 4:s 4:c+1'].map(M),
    rich: ['6:s 1:s+1 1:s 4:c-1 4:s', '4:s 2:s+1 2:s 1:s+1 1:s 1:x 1:s 4:c+1', '2:s 2:c-1 2:s 2:c+1 4:s 2:s+1 2:n+1', '8:s 1:s 1:s+1 1:s 1:x 4:s', '4:s+1 4:s 1:1 1:2 1:3 1:4 1:5 1:6 1:7 1:8', '3:s 1:s+1 4:s 3:c-1 1:s 4:c-1', '2:r 2:s 2:s 2:s 4:s+1 4:s', '4:s 1:s+1 1:s 1:x 1:s 2:c+1 2:s 2:c-1 2:n+1', '6:s 2:c-1 2:s 2:c+1 2:s 2:n-1'].map(M),
  },
  12: {
    simple: ['12:s', '8:s 4:n+1', '4:s 4:c-1 4:s', '4:s 4:s 4:s', '8:s+1 4:s', '6:s 2:s+1 4:s'].map(M),
    rich: ['4:s 2:s+1 2:s 2:c-1 2:s', '6:s 1:s+1 1:s 4:c-1', '4:s+1 4:s 1:1 1:2 1:3 1:4', '4:s 1:s+1 1:s 1:x 1:s 4:c+1', '2:s 2:c-1 2:s 2:c+1 2:s 2:n+1', '3:s 1:s+1 4:s 4:c-1', '2:r 2:s 2:s 2:s 2:s 2:n+1', '8:s 1:1 1:2 1:3 1:4'].map(M),
  },
  12.5: {
    simple: ['12:s', '6:s 6:c-1', '4:s 2:s 4:s 2:n+1', '6:s+1 6:s', '6:s 4:s 2:n+1'].map(M),
    rich: ['3:s 1:s+1 2:s 4:c+1 2:s', '2:s 2:c-1 2:s 2:c+1 2:s 2:n+1', '4:s 2:s+1 2:s 2:x 2:s', '6:s 1:s+1 1:s 1:x 1:s 2:c-1', '4:s 2:c-1 1:1 1:2 1:3 1:4 1:5 1:6', '2:s 2:s 2:s 4:s+1 2:s'].map(M),
  },
};

/** Left hand: [sixteenths, notes]; 0 = bass, 1 2 = the chord above it, r = rest. */
type Figure = [number, number[]][];
const F = (text: string): Figure => text.split(' ').map((x) => { const [d, n] = x.split(':'); return [Number(d), n === 'r' ? [] : [...n].map(Number)]; });
/** One half of a bar in 4/4, a whole one in the others. */
export const TEXTURES: Record<Metre, { simple: Record<string, Figure>; rich: Record<string, Figure> }> = {
  '4/4': {
    simple: { held: F('8:012'), struck: F('4:0 4:12'), alberti: F('2:0 2:2 2:1 2:2') },
    rich: { alberti: F('2:0 2:2 2:1 2:2'), quick: F('1:0 1:2 1:1 1:2 1:0 1:2 1:1 1:2'), drum: F('2:0 2:12 2:12 2:12'), broken: F('2:0 2:1 2:2 2:1') },
  },
  '3/4': {
    simple: { held: F('12:012'), struck: F('4:0 4:12 4:12'), broken: F('2:0 2:1 2:2 2:1 2:2 2:1') },
    rich: { alberti: F('2:0 2:2 2:1 2:2 2:1 2:2'), struck: F('4:0 4:12 4:12'), broken: F('2:0 2:1 2:2 2:1 2:2 2:1'), drum: F('2:0 2:12 2:12 2:12 2:12 2:12') },
  },
  '6/8': {
    simple: { held: F('6:012 6:012'), struck: F('4:0 2:12 4:0 2:12') },
    rich: { broken: F('2:0 2:1 2:2 2:0 2:1 2:2'), turning: F('2:0 2:2 2:1 2:0 2:2 2:1'), drum: F('2:0 2:12 2:12 2:0 2:12 2:12') },
  },
};

/** Two chord tones for the left hand, above the bass and below the melody. Leading notes and sevenths of the melody are not doubled. */
function inner(s: Stage, last: Pitch[] | null): Pitch[] {
  const own = s.tones.filter((t) => t.pc !== mod(s.bass.m, 12)), tense = s.tones.length > 3 || s.tones.some((t) => s.tones.some((u) => mod(t.pc - u.pc, 12) === 6));
  const free = own.filter((t) => !(tense && t.pc === mod(s.top.m, 12))), use = free.length >= 2 ? free : own;
  const above = use.map((t) => { let l = s.bass.l + 1; while (mod(l, 7) !== t.l) l++; return at(Array.from({ length: 7 }, () => t.pc), l); }).filter((p) => p.m < s.top.m - 1);
  // no room: fewer notes rather than crossing the melody
  while (above.length < 2) above.push(above[0] ?? s.bass);
  const pairs = above.flatMap((a, i) => above.slice(i + 1).map((b) => (a.m < b.m ? [a, b] : [b, a])));
  const far = (p: Pitch[]) => (last ? Math.abs(p[0].m - last[0].m) + Math.abs(p[1].m - last[1].m) : 0) + (p[0].m < 48 && p[0].m - s.bass.m < 5 ? 6 : 0);
  return pairs.sort((a, b) => far(a) - far(b))[0];
}

/** The motif on the notes of a stage. */
function sing(m: Motif, s: Stage, next: Stage | undefined, from: number, limit: number): Written[] {
  const aim = next?.top ?? s.top, out: Written[] = [];
  const runs = m.filter(([, t]) => /^\d$/.test(t)).length;
  let t = from;
  for (const [d, tone] of m) {
    const dur = d / 4;
    if (tone !== 'r') {
      let p: Pitch;
      if (tone === 's') p = s.top;
      else if (tone === 'x') { const n = at(s.scale, s.top.l - 1); p = { l: n.l, m: Math.max(n.m, s.top.m - 1) }; }
      else if (tone[0] === 's') p = at(s.scale, s.top.l + Number(tone.slice(1)));
      else if (tone[0] === 'c') p = chordal(s, s.top, Number(tone.slice(1)));
      else if (tone[0] === 'n') p = at(s.scale, aim.l + Number(tone.slice(1)));
      // a run: by step into the next note of the skeleton, from below if that is nearer
      else { const up = aim.l > s.top.l || (aim.l === s.top.l && s.top.l % 2 === 0); p = at(s.scale, aim.l + (up ? -1 : 1) * (runs + 1 - Number(tone))); }
      out.push({ at: t, dur, ...p, hand: 0, ...(tone === 's' ? { core: true } : {}) });
    }
    t += dur;
  }
  // notes that would cross the left hand or climb too high stay on the skeleton
  for (const n of out) if (n.m <= Math.max(limit, 57) || n.m > 88) Object.assign(n, s.top);
  return out;
}

const pick = <T>(list: readonly T[], r: Random) => list[Math.floor(r() * list.length)];
export interface Piece { metre: Metre; notes: Written[]; /** where each stage begins, in quarters */ starts: number[]; length: number }

function attempt(stages: Stage[], metre: Metre, dress: Dress, r: Random): Piece {
  const notes: Written[] = [], starts: number[] = [], rich = dress === 'rich';
  const figures = TEXTURES[metre][rich ? 'rich' : 'simple'], unit = metre === '4/4' ? 2 : 3;
  let figure = pick(Object.values(figures), r), calm = TEXTURES[metre].simple.struck;
  let t = 0, last: Pitch[] | null = null, own = new Map<string, Motif[]>(), order = [0, 1, 0, 1], n = 0;
  const motifs = (len: number) => {
    const id = metre === '6/8' && len === 12 ? '12.5' : String(len), have = own.get(id);
    if (have) return have;
    const bank = MOTIFS[id], list = rich ? (r() < 0.88 ? bank.rich : bank.simple) : bank.simple, a = pick(list, r);
    let b = pick(list, r);
    for (let i = 0; i < 4 && b === a; i++) b = pick(list, r);
    own.set(id, [a, b]);
    return [a, b];
  };
  stages.forEach((s, i) => {
    starts.push(t);
    if (s.part) { own = new Map(); order = pick([[0, 1, 0, 1], [0, 0, 1, 1], [0, 0, 0, 1]], r); n = 0; if (r() < 0.5) figure = pick(Object.values(figures), r); }
    const pair = inner(s, last), next = stages[i + 1];
    last = pair;
    if (dress === 'plain') {
      notes.push({ at: t, dur: s.dur, ...s.top, hand: 0, core: true }, ...[...new Set([s.bass, ...pair])].map((p) => ({ at: t, dur: s.dur, ...p, hand: 1 as const })));
      t += s.dur;
      return;
    }
    // left hand
    if (s.close) notes.push(...[...new Set([s.bass, ...pair])].map((p) => ({ at: t, dur: s.dur, ...p, hand: 1 as const })));
    else for (let x = 0; x < s.dur - 1e-6; x += unit) {
      let k = 0;
      const use = s.dur - x < unit ? [[(s.dur - x) * 4, [0, 1, 2]] as [number, number[]]] : s.trill ? calm : figure;
      for (const [d, which] of use) {
        for (const w of which.length === 2 && pair[0] === pair[1] ? [1] : which) notes.push({ at: t + x + k, dur: d / 4, ...(w === 0 ? s.bass : pair[w - 1]), hand: 1 });
        k += d / 4;
      }
    }
    // right hand
    const len = s.dur * 4;
    if (s.close || !(MOTIFS[len] || len === 24 || len === 32)) notes.push({ at: t, dur: s.dur, ...s.top, hand: 0, core: true });
    else if (s.trill) notes.push({ at: t, dur: s.dur, ...s.top, hand: 0, core: true, trill: rich });
    else {
      // a long stage is made of several motifs, the later ones on other notes of the chord
      const parts = MOTIFS[len] ? [len] : len === 24 ? [12, 12] : [16, 16];
      let x = 0;
      parts.forEach((p, j) => {
        const here: Stage = j ? { ...s, top: chordal(s, s.top, r() < 0.6 || s.top.m > 82 ? -1 : 1) } : s, m = motifs(p)[order[n % 4]];
        notes.push(...sing(m, here, j < parts.length - 1 ? s : next, t + x, pair[1].m).map((w) => (j ? { ...w, core: undefined } : w)));
        x += p / 4;
      });
      n++;
    }
    t += s.dur;
  });
  return { metre, notes: notes.sort((a, b) => a.at - b.at || a.hand - b.hand || a.m - b.m), starts, length: t };
}

/** Faults that one hears: parallel fifths and octaves with the bass, leaps that are hard to sing, notes that do not fit the harmony on a beat. */
export function faults(p: Piece, stages: Stage[]): string[] {
  const out: string[] = [], top = p.notes.filter((n) => !n.hand);
  const bassAt = (t: number) => { let i = p.starts.length - 1; while (i && p.starts[i] > t + 1e-6) i--; return stages[i].bass.m; };
  top.forEach((n, i) => {
    const b = top[i + 1];
    if (!b) return;
    const gap = Math.abs(b.m - n.m), x = bassAt(n.at), y = bassAt(b.at), from = mod(n.m - x, 12), to = mod(b.m - y, 12);
    if (x !== y && n.m !== b.m && from === to && (to === 0 || to === 7) && Math.sign(b.m - n.m) === Math.sign(y - x)) out.push(`parallel ${n.at}`);
    // a new section may begin anywhere within an octave
    const fresh = p.starts.some((x, k) => stages[k].part && Math.abs(x - b.at) < 1e-6);
    if (gap > 12 || (!fresh && (gap === 11 || gap === 10 || (gap === 3 && Math.abs(b.l - n.l) === 1) || (gap === 6 && Math.abs(b.l - n.l) === 3 && p.starts.some((x) => x > n.at + 1e-6 && x <= b.at + 1e-6))))) out.push(`leap ${n.at}`);
    if (n.m === b.m && n.l !== b.l) out.push(`spelling ${n.at}`);
  });
  return out;
}

/** The best of several attempts. */
export function setPiano(stages: Stage[], metre: Metre, dress: Dress, r: Random = Math.random): Piece {
  let best: Piece | null = null, least = Infinity;
  for (let i = 0; i < (dress === 'plain' ? 1 : 24) && least; i++) {
    const p = attempt(stages, metre, dress, r), n = faults(p, stages).length;
    if (n < least) [best, least] = [p, n];
  }
  return best!;
}

/** As it is played: the melody in front, the bass clear, the rest light; times in half notes as everywhere. */
export function linesOf(p: Piece): LineNote[] {
  const bar = METRES[p.metre].bar, lowest = new Map<number, number>();
  for (const n of p.notes) if (n.hand) lowest.set(n.at, Math.min(lowest.get(n.at) ?? 999, n.m));
  return p.notes.flatMap((n): LineNote[] => {
    const strong = n.at % bar < 1e-6, bass = !!n.hand && lowest.get(n.at) === n.m && (n.dur >= 1 || strong || p.starts.some((s) => Math.abs(s - n.at) < 1e-6));
    const base = { midi: n.m, l: n.l, start: n.at / 2, dur: n.dur / 2, role: n.hand ? (bass ? 'bass' as const : 'tenor' as const) : 'top' as const, level: n.hand ? (bass ? 0.72 : 0.4) : strong ? 1 : 0.9, ...(n.dur < 0.3 && !n.hand ? {} : { gate: 0.96 }) };
    if (!n.trill) return [base];
    // from the note above
    const count = Math.max(6, 2 * Math.round(n.dur * 3)), up = upper(n, p);
    return Array.from({ length: count }, (_, i) => ({ ...base, midi: n.m + (i % 2 ? 0 : up), l: n.l + (i % 2 ? 0 : 1), start: (n.at + (n.dur * i) / count) / 2, dur: n.dur / count / 2, level: 0.8 }));
  });
}
/** Semitones to the note above a trill: what the melody has there elsewhere, else a whole tone. */
const upper = (n: Written, p: Piece) => { const x = p.notes.find((y) => mod(y.l - n.l, 7) === 1 && [1, 2].includes(mod(y.m - n.m, 12))); return x ? mod(x.m - n.m, 12) : 2; };

/** Chords that were made elsewhere (voices from low to high, times in half notes) in the dress of this style. */
export function classicLines(list: { key: { l: number; pc: number; minor: boolean }; voices: readonly Pitch[]; dur: number }[], dress: Dress, r: Random = Math.random): LineNote[] {
  const stages = list.map((h, i): Stage => {
    const voices = [...h.voices].sort((a, b) => a.m - b.m), scale = scaleOf(h.key), tones = new Map(voices.map((v) => [mod(v.l, 7), mod(v.m, 12)]));
    for (const [l, pc] of tones) scale[l] = pc;
    return { bass: voices[0], top: voices[voices.length - 1], tones: [...tones].map(([l, pc]) => ({ l, pc })), scale, dur: h.dur * 2, close: i === list.length - 1 };
  });
  return linesOf(setPiano(stages, '4/4', dress, r));
}

/** What lies between two times, in quarters; both are bar lines. */
export const cut = (p: Piece, from: number, to: number): Piece => ({ metre: p.metre, length: to - from, starts: p.starts.filter((s) => s >= from && s < to).map((s) => s - from),
  notes: p.notes.filter((n) => n.at < to - 1e-6 && n.at > from - 1e-6).map((n) => ({ ...n, at: n.at - from, dur: Math.min(n.dur, to - n.at) })) });
