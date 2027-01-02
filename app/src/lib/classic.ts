// The classical style: a skeleton of two outer voices becomes piano music, with an accompaniment of broken chords in the left hand
// and a melody of short motifs in the right one, as often and in such an order as they occur in the sonatas of Mozart and Haydn (sonatas.ts). It knows nothing of models; galant.ts and the progressions give it their chords. Pure.
import type { LineNote } from './models';
import { SONATAS } from './sonatas';
import { pickBy, type Random } from './need';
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
  /** pitch classes that must not be doubled, such as the raised fourth */
  lone?: number[];
  /** every note of the chord has to sound */
  whole?: boolean;
}
export type Metre = '4/4' | '3/4' | '6/8';
export const METRES: Record<Metre, { /** quarters */ bar: number; beats: number; unit: number }> = { '4/4': { bar: 4, beats: 4, unit: 4 }, '3/4': { bar: 3, beats: 3, unit: 4 }, '6/8': { bar: 3, beats: 6, unit: 8 } };
/** plain: the skeleton in chords; simple: few ornaments, slow accompaniment; rich: everything */
export type Dress = 'plain' | 'simple' | 'rich';

/** A written note; at and dur in quarters. Left hand: `hand` 1. */
export interface Written { at: number; dur: number; l: number; m: number; hand: 0 | 1; trill?: boolean; /** the note of the skeleton */ core?: boolean; /** a chord note in the right hand below a held melody */ soft?: boolean; /** the left hand has the melody */ lead?: boolean }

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
 * Motifs: [length, tone], lengths in twelfths of a quarter: 3 = sixteenth, 4 = eighth of a triplet. s = tone of the skeleton, s+1 s-1 = its neighbours, x = the semitone below it, c+1 c-1 = next chord tones,
 * d+3 = so many steps of the scale away, r = rest; a third number: the tone is counted from
 * another chord tone, so many away. Left hand: [length, notes]; 0 = bass, 1 2 = the chord above it, r = rest.
 */
type Motif = [number, string, number?][];
const TICKS = 12;
interface Sung { text: Motif; rhythm: string; weight: number; count: number }
interface Figure { text: Motif; weight: number; fit: number[]; count: number; /** of how many voices */ voices: number }
/** as tools/count_sonatas.py writes them */
function parse(text: string): Motif {
  const [first, ...more] = text.split(' | '), own = (x: string): [number, string][] => x.split(' ').map((y) => { const [d, t] = y.split(':'); return [Number(d), t]; });
  return [...own(first), ...more.flatMap((x): Motif => { const at = x.indexOf(' '); return own(x.slice(at + 1)).map(([d, t]) => [d, t, Number(x.slice(0, at))]); })];
}
const rhythmOf = (m: Motif) => m.map(([d, t]) => `${d}${t === 'r' ? 'r' : ''}`).join(' ');
const sounding = (m: Motif) => m.filter(([, t]) => t !== 'r').length;
const sung = (list: [string, number][]): Sung[] => list.map(([x, weight]) => { const text = parse(x); return { text, rhythm: rhythmOf(text), weight, count: sounding(text) }; });
/** Length of a cell: half a bar, in 3/4 a whole one. */
const CELL = { '4/4': 24, '3/4': 36, '6/8': 18 } as const;
type Cell = (typeof CELL)[Metre];
/** Seldom enough in the sonatas that few melodies of the left hand occur twice; it also sings what the right one does. */
const leadsOf = (cell: Cell) => [...sung(SONATAS[cell].leads).map((m) => ({ ...m, weight: 3 * m.weight })), ...sung(SONATAS[cell].right).filter((m) => m.count > 2 && m.text[0][1] === 's' && m.text.every(([, t]) => t !== 'r'))];
const bankOf = (cell: Cell) => ({ right: sung(SONATAS[cell].right), leads: leadsOf(cell), left: SONATAS[cell].left.map(([x, weight, fit]): Figure => { const text = parse(x); return { text, weight, fit, count: sounding(text), voices: new Set(text.flatMap(([, t]) => (t === 'r' ? [] : [...t]))).size }; }) });
export const BANK = { 18: bankOf(18), 24: bankOf(24), 36: bankOf(36) };
/** Triplets in one hand and notes in the other that fall between them, in the same quarter, do not go together. */
const begins = (m: Motif) => { let t = 0; return m.map(([d]) => (t += d) - d); };
const clash = (a: number[], b: number[]) => a.some((x) => x % 3 && b.some((y) => Math.floor(y / TICKS) === Math.floor(x / TICKS) && y % TICKS && !a.includes(y)));
const together = (m: Motif, n: Motif) => { const a = begins(m), b = begins(n); return !clash(a, b) && !clash(b, a); };
/** Held notes and lone chords are as frequent in the sonatas as they can be; where ornaments are to be practised they come less often. */
const PLAIN = 0.25, MOVING = 2;
/** A rhythm that comes again brings the same motif again, or another one of this rhythm. */
const SAME = 0.6;
/** The figure of the left hand stays from one cell to the next. */
const STAYS = 0.85;
/** The left hand takes the melody, and then often what the right one has just sung (in the sonatas half of the time). */
const LEADS = 0.1, ECHO = 0.5;
/** The chord stays and the melody goes on, as counted: on the same tone, a lower or a higher one of the chord. */
const CORE: [number, number][] = [[0, 0.27], [-1, 0.28], [1, 0.45]];

/** Two chord tones for the left hand, above the bass and below the melody. Leading notes and sevenths of the melody are not doubled. */
function inner(s: Stage, last: Pitch[] | null): Pitch[] {
  const own = s.tones.filter((t) => t.pc !== mod(s.bass.m, 12)), tense = s.tones.length > 3 || s.tones.some((t) => s.tones.some((u) => mod(t.pc - u.pc, 12) === 6));
  const free = own.filter((t) => !((tense || s.lone?.includes(t.pc)) && t.pc === mod(s.top.m, 12))), use = free.length >= 2 || (s.lone && free.length) ? free : own;
  const above = use.map((t) => { let l = s.bass.l + 1; while (mod(l, 7) !== t.l) l++; return at(Array.from({ length: 7 }, () => t.pc), l); }).filter((p) => p.m < s.top.m - 1);
  // no room: fewer notes rather than crossing the melody
  while (above.length < 2) above.push(above[0] ?? s.bass);
  const pairs = above.flatMap((a, i) => above.slice(i + 1).map((b) => (a.m < b.m ? [a, b] : [b, a])));
  const far = (p: Pitch[]) => (last ? Math.abs(p[0].m - last[0].m) + Math.abs(p[1].m - last[1].m) : 0) + (p[0].m < 48 && p[0].m - s.bass.m < 5 ? 6 : 0);
  return pairs.sort((a, b) => far(a) - far(b))[0];
}

/** The motif around a tone; what would leave the range stays on that tone. */
function sing(m: Motif, s: Stage, home: Pitch, from: number, low: number, high: number, more: Partial<Written> = {}): Written[] {
  const out: Written[] = [];
  let t = from;
  for (const [d, tone, away] of m) {
    const dur = d / TICKS;
    if (tone !== 'r') {
      const core = away ? chordal(s, home, away) : home;
      let p: Pitch;
      if (tone === 's') p = core;
      else if (tone === 'x') { const n = at(s.scale, core.l - 1); p = { l: n.l, m: Math.max(n.m, core.m - 1) }; }
      else if (tone[0] === 'c') p = chordal(s, core, Number(tone.slice(1)));
      else p = at(s.scale, core.l + Number(tone.slice(1)));
      if (p.m < low || p.m > high) p = core.m < low || core.m > high ? home : core;
      out.push({ at: t, dur, ...p, hand: 0, ...(tone === 's' ? { core: true } : {}), ...more });
    }
    t += dur;
  }
  return out;
}

export interface Piece { metre: Metre; notes: Written[]; /** where each stage begins, in quarters */ starts: number[]; length: number }

/** What belongs together: four cells whose rhythms return as they do in the sonatas, each new one a usual neighbour of the one before. */
function phraseOf(cell: Cell, rich: boolean, r: Random): Sung[] {
  const bank = BANK[cell].right.filter((m) => rich || (m.count < 4 && m.text.every(([, t]) => t !== 'x'))), { follow, order } = SONATAS[cell];
  const weight = (m: Sung) => m.weight * (!rich ? 1 : m.count < 2 ? PLAIN : Math.sqrt(m.count / 3));
  const names: Sung[] = [], kinds = Object.keys(order), kind = pickBy(kinds, (k) => order[k], r);
  return [...kind].map((letter) => {
    const i = letter.charCodeAt(0) - 65;
    if (names[i]) {
      const like = bank.filter((m) => m.rhythm === names[i].rhythm);
      return r() < SAME ? names[i] : pickBy(like, weight, r);
    }
    const after = names[names.length - 1], next = after && follow[after.rhythm], fresh = bank.filter((m) => names.every((n) => n.rhythm !== m.rhythm));
    // never seen after it: seldom, but not impossible
    const m = pickBy(fresh, (x) => weight(x) * (next ? 0.05 + (next[x.rhythm] ?? 0) / bank.filter((y) => y.rhythm === x.rhythm).reduce((a, y) => a + weight(y), 0) : 1), r);
    names.push(m);
    return m;
  });
}
const pick = <T>(list: readonly T[], r: Random) => list[Math.floor(r() * list.length)];
const busy = (n: number) => (n < 2 ? 0 : n < 4 ? 1 : n < 6 ? 2 : 3);
/** A figure for the left hand that goes with what the right one does. */
const figureFor = (cell: Cell, phrase: Sung[], rich: boolean, r: Random, whole = false) => {
  const level = busy(phrase.reduce((a, m) => a + m.count, 0) / phrase.length);
  return pickBy(BANK[cell].left.filter((f) => (rich || f.count < 5) && (!whole || f.voices > 2) && phrase.every((m) => together(m.text, f.text))), (f) => f.weight * f.fit[level] * (rich && f.count > 2 ? MOVING : 1), r);
};

function attempt(stages: Stage[], metre: Metre, dress: Dress, r: Random): Piece {
  const notes: Written[] = [], starts: number[] = [], rich = dress === 'rich', cell = CELL[metre], unit = cell / TICKS;
  let phrase = phraseOf(cell, rich, r), figure = figureFor(cell, phrase, rich, r), n = 0, t = 0, last: Pitch[] | null = null, before: Sung | null = null;
  stages.forEach((s, i) => {
    starts.push(t);
    if (s.part && i) { phrase = phraseOf(cell, rich, r); figure = figureFor(cell, phrase, rich, r); n = 0; before = null; }
    const pair = inner(s, last), chord = [...new Map([s.bass, ...pair].map((p) => [p.m, p])).values()];
    last = pair;
    const block = (from: number, dur: number) => notes.push(...chord.map((p) => ({ at: from, dur, ...p, hand: 1 as const })));
    if (dress === 'plain' || s.close || s.trill || Math.abs((s.dur / unit) % 1) > 1e-6) {
      notes.push({ at: t, dur: s.dur, ...s.top, hand: 0, core: true, ...(s.trill && rich ? { trill: true } : {}) });
      if (s.trill && dress !== 'plain') for (let x = 0; x < s.dur - 1e-6; x++) notes.push(...(x ? pair.filter((p, k) => !k || p.m !== pair[0].m) : [s.bass]).map((p) => ({ at: t + x, dur: Math.min(1, s.dur - x), ...p, hand: 1 as const })));
      else block(t, s.dur);
      t += s.dur;
      return;
    }
    // two voices: the bass and the note that tells most about the chord, not an empty fifth and not what the melody has
    const telling = [...pair].sort((a, b) => dull(a, s) - dull(b, s))[0];
    for (let x = 0; x < s.dur - 1e-6; x += unit, n++) {
      const from = t + x, floor = Math.max(pair[1].m + 1, 58), next = stages[i + 1];
      const other = x ? chordal(s, s.top, s.top.m > 82 ? -1 : pickBy(CORE, (c) => c[1], r)[0]) : s.top, core = other.m < floor ? s.top : other;
      if (n % 4 === 0 && n) figure = figureFor(cell, phrase, rich, r);
      else if (n && r() > STAYS) figure = figureFor(cell, phrase, rich, r);
      // below a held note the left hand sings
      const hand = s.whole && figure.voices < 3 ? figureFor(cell, phrase, rich, r, true) : figure;
      if (rich && before && !s.whole && r() < LEADS && pair[0].m > s.bass.m + 4) {
        const echo: Sung | null = before.count > 2 && before.text[0][1] === 's' && r() < ECHO ? before : null, own: Sung = echo ?? pickBy(BANK[cell].leads, (y) => y.weight, r);
        notes.push(...sing(own.text, s, s.bass, from, 36, s.top.m - 3, { hand: 1, lead: true }));
        notes.push({ at: from, dur: unit, ...s.top, hand: 0, core: !x });
        // the rest of the chord where the right hand can reach it
        const high = Math.max(...notes.filter((y) => y.lead && y.at >= from).map((y) => y.m));
        for (const p of pair) { let { l, m: q } = p; while (q + 12 < s.top.m) { q += 12; l += 7; } if (q > Math.max(high, 57) && s.top.m - q > 2 && s.top.m - q < 13 && !notes.some((y) => y.soft && y.at === from && y.m === q)) notes.push({ at: from, dur: unit, l, m: q, hand: 0, soft: true }); }
        before = null;
        continue;
      }
      let k = 0;
      for (const [d, which] of hand.text) {
        const use = which === 'r' ? [] : [...which].map(Number).map((w) => (!w ? s.bass : hand.voices < 3 ? telling : pair[w - 1]));
        for (const p of new Map(use.map((p) => [p.m, p])).values()) notes.push({ at: from + k, dur: d / TICKS, ...p, hand: 1 });
        k += d / TICKS;
      }
      // the motif whose turn it is, or what comes closest to it and can be sung here
      const melody = notes.filter((w) => !w.hand && !w.soft), prev = melody[melody.length - 1], m = phrase[n % 4];
      const like = () => pick(BANK[cell].right.filter((y) => y.rhythm === m.rhythm), r), held = BANK[cell].right.find((y) => y.count === 1 && y.text.length === 1)!;
      let best: Written[] = [], least = Infinity;
      for (const y of [m, like(), like(), ...phrase, pick(phrase, r), held]) {
        const line = sing(y.text, s, y === held ? s.top : core, from, floor, 88), ahead = x + unit > s.dur - 1e-6 && next ? [{ at: t + s.dur, dur: 1, ...next.top, hand: 0 as const }] : [];
        const wrong = faults({ metre, notes: [...(prev ? [prev] : []), ...line, ...ahead], starts: [...starts, t + s.dur], length: 0 }, [...stages.slice(0, i + 1), next ?? s]).length;
        if (wrong < least) { [best, least, before] = [line, wrong, y]; }
        if (!wrong) break;
      }
      notes.push(...best.map((w) => (x ? { ...w, core: undefined } : w)));
    }
    t += s.dur;
  });
  return { metre, notes: notes.sort((a, b) => a.at - b.at || a.hand - b.hand || a.m - b.m), starts, length: t };
}
/** How little a note says above the bass. */
const dull = (p: Pitch, s: Stage) => { const over = mod(p.m - s.bass.m, 12); return (over === 7 ? 2 : over < 3 ? 3 : 0) + (mod(p.m - s.top.m, 12) ? 0 : 1); };

/** Faults that one hears: parallel fifths and octaves with the bass, leaps that are hard to sing, notes that do not fit the harmony on a beat. */
export function faults(p: Piece, stages: Stage[]): string[] {
  const out: string[] = [], top = p.notes.filter((n) => !n.hand && !n.soft);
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

/** A melody mostly goes on near where it was: in the sonatas fewer than one cell in ten begin more than a sixth away. */
const jumps = (p: Piece) => p.notes.filter((n) => !n.hand && !n.soft).reduce((sum, n, i, all) => sum + (i && Math.abs(n.l - all[i - 1].l) > 5 ? 0.25 : 0), 0);

/** The best of several attempts. */
export function setPiano(stages: Stage[], metre: Metre, dress: Dress, r: Random = Math.random): Piece {
  let best: Piece | null = null, least = Infinity;
  for (let i = 0; i < (dress === 'plain' ? 1 : 24) && least; i++) {
    const p = attempt(stages, metre, dress, r), n = faults(p, stages).length + (dress === 'plain' ? 0 : jumps(p));
    if (n < least) [best, least] = [p, n];
  }
  return best!;
}

/** How strongly a note is struck compared with the others of its voice, as a player shapes a phrase: towards the middle of four bars and
 *  back, more on the beats, with the line up and down, the second of two sighing notes light, and a bar that only repeats the last one softer. */
function touch(p: Piece): (n: Written) => number {
  const bar = METRES[p.metre].bar, top = p.notes.filter((n) => !n.hand && !n.soft), barOf = (t: number) => Math.floor(t / bar + 1e-6);
  const bars = Array.from({ length: Math.ceil(p.length / bar - 1e-6) }, (_, i) => top.filter((n) => barOf(n.at) === i));
  const look = (i: number) => bars[i]?.map((n) => `${(n.at - i * bar).toFixed(2)} ${n.m}`).join() ?? '';
  const middle = (list: Written[]) => list.reduce((sum, n) => sum + n.m, 0) / (list.length || 1);
  const ofBar = bars.map((list, i) => {
    if (list.length > 1 && i && look(i) === look(i - 1)) return 0.78;
    const step = i && list.length && bars[i - 1].length ? middle(list) - middle(bars[i - 1]) : 0;
    return 1 + Math.max(-0.08, Math.min(0.08, step * 0.015));
  });
  const before = new Map(top.map((n, i) => [n, top[i - 1]]));
  return (n) => {
    const within = (n.at / bar) % 4 / 4, place = n.at % bar, arch = 0.93 + 0.14 * Math.sin(Math.PI * within ** 1.3), all = arch * (ofBar[barOf(n.at)] ?? 1);
    if (n.hand && !n.lead) return all;
    const beat = place < 1e-6 ? 1.05 : Math.abs(place - Math.round(place)) < 1e-6 ? 1 : Math.abs(place * 2 - Math.round(place * 2)) < 1e-6 ? 0.92 : 0.87;
    const near = top.filter((x) => Math.abs(x.at - n.at) <= 1), line = 1 + Math.max(-0.1, Math.min(0.1, (n.m - middle(near)) * 0.025));
    const prev = before.get(n), sigh = prev && n.at % 1 && !(prev.at % 1) && prev.m > n.m && prev.m - n.m < 3 && prev.at + prev.dur > n.at - 1e-6 ? 0.85 : 1;
    return all * beat * line * sigh;
  };
}

/** As it is played: the melody in front, the bass clear, the rest light; times in half notes as everywhere. */
export function linesOf(p: Piece): LineNote[] {
  const bar = METRES[p.metre].bar, lowest = new Map<number, number>();
  const shaped = touch(p);
  for (const n of p.notes) if (n.hand) lowest.set(n.at, Math.min(lowest.get(n.at) ?? 999, n.m));
  return p.notes.flatMap((n): LineNote[] => {
    const strong = n.at % bar < 1e-6, bass = !!n.hand && lowest.get(n.at) === n.m && !(n.lead && n.at % 1) && (n.dur >= 1 || strong || p.starts.some((s) => Math.abs(s - n.at) < 1e-6));
    const base = { midi: n.m, l: n.l, start: n.at / 2, dur: n.dur / 2, role: n.soft ? 'tenor' as const : n.hand ? (bass ? 'bass' as const : 'tenor' as const) : 'top' as const, level: (n.lead ? 0.9 : n.soft ? 0.4 : n.hand ? (bass ? 0.72 : 0.4) : 1.03) * shaped(n), ...(n.dur < 0.3 && !n.hand ? {} : { gate: 0.96 }) };
    if (!n.trill) return [base];
    // from the note above
    const count = Math.max(6, 2 * Math.round(n.dur * 3)), up = upper(n, p);
    return Array.from({ length: count }, (_, i) => ({ ...base, midi: n.m + (i % 2 ? 0 : up), l: n.l + (i % 2 ? 0 : 1), start: (n.at + (n.dur * i) / count) / 2, dur: n.dur / count / 2, level: 0.8 * shaped(n) * (i ? 0.95 : 1.05) }));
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
