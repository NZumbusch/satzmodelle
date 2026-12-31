// A small score of held or decorated voices on two staves, so that the voice leading can be read:
// ties, beams, figures under the bass, and the dissonances marked. Lengths: 1 = a minim. Pure.
import type { Glyph } from './glyphs';
import { METRES, type Metre } from './metre';
import type { LineNote } from './models';
import { NATURAL, mod, pitch, type Pitch, type SpelledKey } from './sequences';

export const alteration = (p: Pitch) => p.m - 12 * Math.floor(p.l / 7) - NATURAL[mod(p.l, 7)];
const toPitch = (n: LineNote): Pitch => ({ l: n.l, m: n.midi });
const EPS = 1e-6;
const same = (a: number, b: number) => Math.abs(a - b) < EPS;

/** The signature as alterations per letter, sharps or flats in their usual order. */
const ORDER = { 1: [3, 0, 4, 1, 5, 2, 6], [-1]: [6, 2, 5, 1, 4, 0, 3] } as Record<number, number[]>;
export function signature(k: SpelledKey): { letter: number; alter: number }[] {
  const all = [0, 1, 2, 3, 4, 5, 6].map((s) => pitch(k, s)).map((p) => ({ letter: mod(p.l, 7), alter: alteration(p) })).filter((x) => x.alter);
  return all.length ? all.sort((a, b) => ORDER[Math.sign(a.alter)].indexOf(a.letter) - ORDER[Math.sign(b.alter)].indexOf(b.letter)) : [];
}

const sounding = (notes: LineNote[], t: number) => {
  const now = notes.filter((n) => n.start < t + EPS && n.start + n.dur > t + EPS);
  return { bass: now.find((n) => n.role === 'bass'), upper: now.filter((n) => n.role !== 'bass') };
};

/** The dissonances of a chord: over the bass, between the upper voices, or the bass itself (4/2). */
export function dissonances(bass: LineNote, upper: LineNote[]): LineNote[] {
  const over = upper.map((n) => mod(n.l - bass.l, 7)), has = (n: number) => over.includes(n);
  if (has(1) && (has(3) || has(5))) return [bass];
  if (has(6) && has(3)) return []; // the dominant over a pedal point
  const out = new Set(upper.filter((_, i) => over[i] === 6 || over[i] === 1 || (over[i] === 3 && !has(5))));
  for (const a of upper) for (const b of upper) {
    if (a.midi >= b.midi) continue;
    const gap = mod(b.l - a.l, 7);
    if (gap === 1) out.add(a);
    if (gap === 6) out.add(b);
  }
  return [...out];
}

const SIGN: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '♮', 1: '♯', 2: '×' };
/** Thoroughbass figures for each time; nothing for a plain triad unless a suspension resolves there, "unis." where all begin to play the same. */
export function figures(notes: LineNote[], times: number[], k: SpelledKey): string[][] {
  const sig = signature(k);
  let held: LineNote | undefined, before: string[] = [], together = false;
  return times.map((t) => {
    const { bass, upper } = sounding(notes, t);
    if (!bass) return [];
    const was = together;
    together = upper.length > 1 && upper.every((n) => mod(n.midi - bass.midi, 12) === 0);
    if (together) { held = undefined; before = []; return was ? [] : ['unis.']; }
    const all = new Map<number, number>();
    for (const n of upper) all.set(mod(n.l - bass.l, 7), alteration(toPitch(n)) - (sig.find((x) => x.letter === mod(n.l, 7))?.alter ?? 0) ? alteration(toPitch(n)) : NaN);
    const has = (n: number) => all.has(n);
    const low = has(1) && (has(3) || has(5)), stays = held && held.l === bass.l && held.midi === bass.midi;
    const wanted = (n: number) => {
      if (!Number.isNaN(all.get(n)!)) return true;
      if (n === 0) return !!stays && before.some((x) => x.endsWith('9'));
      if (n === 2) return !!stays && before.some((x) => x.endsWith('4')) && !has(5);
      if (n === 4) return has(5) || (!!stays && before.some((x) => x.endsWith('6')) && !has(6));
      return true;
    };
    const out = [...all.keys()].filter(wanted).map((n) => {
      const size = n === 0 ? 8 : n === 1 ? (low ? 2 : 9) : n + 1, a = all.get(n)!;
      return { size, text: (Number.isNaN(a) ? '' : SIGN[a]) + (n === 2 && !Number.isNaN(a) ? '' : size) };
    }).sort((a, b) => b.size - a.size).map((x) => x.text);
    held = bass;
    before = out;
    return out;
  });
}

const LENGTHS = [3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 1 / 6, 0.125, 1 / 12, 1 / 16];
/** Beams or flags of a note; the quavers of a triplet have one. */
const beamsOf = (dur: number) => (dur < 0.07 ? 3 : dur < 0.15 ? 2 : 1);
const tuplet = (dur: number) => (same(dur, 1 / 6) ? '3' : same(dur, 1 / 12) ? '6' : '');
export interface Piece { note: LineNote; start: number; dur: number; /** tied to the piece before it */ tied: boolean }
/** Notes as they are written: upper voices are cut where the bass moves, so that a suspension shows its tie, and all at the bar lines. */
export function pieces(notes: LineNote[], times: number[], bars: number[] = []): Piece[] {
  const basses = notes.filter((n) => n.role === 'bass').map((n) => n.start).filter((x) => times.some((t) => same(t, x)));
  // a harmony that begins while every voice holds its note still needs a place: the bass shows it with a tie
  const quiet = times.filter((t) => !notes.some((n) => same(n.start, t)));
  const out: Piece[] = [];
  for (const note of notes) {
    const end = note.start + note.dur;
    const cuts = [...new Set([...(note.role === 'bass' ? quiet : basses), ...bars.filter((b) => !(note.role === 'bass' ? quiet : basses).some((x) => same(x, b)))])].filter((x) => x > note.start + EPS && x < end - EPS).sort((a, b) => a - b);
    [note.start, ...cuts].forEach((from, i, all) => {
      let left = (all[i + 1] ?? end) - from, at = from;
      while (left > EPS) {
        const dur = LENGTHS.find((x) => x <= left + EPS) ?? left;
        out.push({ note, start: at, dur, tied: at > note.start + EPS });
        at += dur;
        left -= dur;
      }
    });
  }
  return out;
}

/** Silences of a voice: crotchets on the beat, else quavers. */
export function rests(notes: LineNote[], total: number): { role: LineNote['role']; start: number; dur: number }[] {
  return [...new Set(notes.map((n) => n.role))].flatMap((role) => {
    const mine = notes.filter((n) => n.role === role).sort((a, b) => a.start - b.start);
    return [...mine, { start: total, dur: 0 }].flatMap((n, i) => {
      const from = i ? mine[i - 1].start + mine[i - 1].dur : 0;
      const out = [];
      for (let at = from; n.start - at > 0.25 - EPS;) {
        const dur = same(at * 2, Math.round(at * 2)) && n.start - at > 0.5 - EPS ? 0.5 : 0.25;
        out.push({ role, start: at, dur });
        at += dur;
      }
      return out;
    });
  });
}

/** The quick notes of a trill as the one note that is written. */
export function written(notes: LineNote[]): LineNote[] {
  const out: LineNote[] = [];
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    const before = out.findLast((x) => x.role === n.role);
    if (!n.quick) out.push(n);
    else if (before?.trill === n.quick.trill && before.midi === n.quick.midi && same(before.start + before.dur, n.start)) before.dur += n.dur;
    else { const { quick, ...own } = n; out.push({ ...own, ...quick }); }
  }
  return out;
}

interface Sign { glyph: Glyph; x: number; y: number; marked?: boolean; faded?: boolean }
interface Line { x1: number; y1: number; x2: number; y2: number; w: number; faded?: boolean }
interface System {
  width: number; height: number;
  signs: Sign[]; lines: Line[]; ties: { d: string; faded: boolean }[]; dots: { x: number; y: number; faded: boolean }[];
  texts: { x: number; y: number; text: string; faded: boolean; /** a trill */ trill?: boolean; /** the metre */ time?: boolean }[];
  /** the place of each chord (index in `times`), to be tapped */
  spots: { i: number; x: number; width: number }[];
}

const HALF = 4, HEAD = 9.4, STEM = 27, TREBLE = 45, BASS = 33;
const ACC: Record<number, Glyph> = { [-2]: 'doubleFlat', [-1]: 'flat', 0: 'natural', 1: 'sharp', 2: 'doubleSharp' };
/** Where the signs of a signature stand on the treble staff; the bass staff is two octaves lower. */
const PLACE: Record<number, number[]> = { 1: [42, 43, 44, 45, 46, 40, 41], [-1]: [42, 43, 44, 38, 39, 40, 41] };

/** `ends`: from here on the notes belong to the next part and are drawn pale. `begins`: so are those before. `inner`: a viola is written on the lower staff, not under the violins. `bars`: the times of bar lines. `metre`: written at the beginning; its accents tell how far a beam goes. */
export function layout(played: LineNote[], times: number[], k: SpelledKey, room: number, ends = Infinity, inner = false, begins = 0, bars: number[] = [], metre?: Metre): System[] {
  const notes = written(played);
  const split = inner && notes.some((n) => n.role === 'tenor');
  /** on the lower staff; there the viola's stems go up and those of the bass down */
  const low = (role: string) => role === 'bass' || (split && role === 'tenor');
  const all = pieces(notes, times, bars), sig = signature(k), figure = figures(notes, times, k);
  const total = Math.max(...notes.map((n) => n.start + n.dur)), silent = rests(notes, total);
  const starts = [...new Set([...all, ...silent].map((p) => Math.round(p.start * 1e6) / 1e6))].sort((a, b) => a - b);
  const marked = new Set<Piece>();
  for (const t of times) {
    const { bass, upper } = sounding(notes, t);
    if (bass) for (const n of dissonances(bass, upper)) { const p = all.find((x) => x.note === n && x.start < t + EPS && x.start + x.dur > t + EPS); if (p) marked.add(p); }
  }
  const chordAt = (t: number) => times.findLastIndex((x) => x < t + EPS);

  // accidentals, staff by staff in the order of time
  const accidentals = new Map<Piece, number>();
  for (const lower of [true, false]) {
    const state = new Map<number, { alter: number; chord: number }>();
    for (const p of all.filter((x) => low(x.note.role) === lower && !x.tied).sort((a, b) => a.start - b.start)) {
      const l = p.note.l, alter = alteration(toPitch(p.note)), own = sig.find((x) => x.letter === mod(l, 7))?.alter ?? 0, was = state.get(l), chord = chordAt(p.start);
      if (alter !== own ? !was || was.alter !== alter || was.chord !== chord : !!was && was.alter !== own) accidentals.set(p, alter);
      state.set(l, { alter, chord });
    }
  }

  // heights: enough space for the highest and the lowest notes
  const upper = notes.filter((n) => !low(n.role)), lower = notes.filter((n) => low(n.role));
  const top = STEM + (notes.some((n) => n.trill !== undefined) ? 18 : 12) + Math.max(0, Math.max(...upper.map((n) => n.l)) - 43) * HALF;
  const middle = top + 32 + Math.max(44, (37 - Math.min(...upper.map((n) => n.l))) * HALF + STEM + 10 + Math.max(0, Math.max(...lower.map((n) => n.l)) - BASS + (split ? 5 : 0)) * HALF);
  const y = (n: { l: number; role: string }) => (low(n.role) ? middle + (BASS - n.l) * HALF : top + (TREBLE - n.l) * HALF);
  /** minims from accent to accent, where a beam ends */
  const accent = (metre ? METRES[metre].beat : 4) / 8;
  /** Notes that share a beam from one accent to the next, with the side and the end of their stems. */
  const stems = (list: Piece[], role: string) => {
    const beams: Piece[][] = [];
    for (const p of list.filter((x) => x.note.role === role && x.dur < 2).sort((a, b) => a.start - b.start)) {
      const g = beams.at(-1), q = g?.at(-1);
      if (q && p.dur < 0.5 && q.dur < 0.5 && same(q.start + q.dur, p.start) && Math.floor(q.start / accent + EPS) === Math.floor(p.start / accent + EPS)) g!.push(p);
      else beams.push([p]);
    }
    return beams.map((g) => {
      const mean = g.reduce((n, p) => n + p.note.l, 0) / g.length, ys = g.map((p) => y(p.note));
      const upward = role === 'top' || (split ? role === 'tenor' : role === 'bass' && mean < 29);
      return { g, upward, end: upward ? Math.min(...ys) - STEM : Math.max(...ys) + STEM };
    });
  };
  const deep = Math.max(middle + 32, ...lower.map((n) => y(n) + 6), ...stems(all, 'bass').map((x) => x.end)) + 16;
  const height = deep + Math.max(1, ...figure.map((f) => f.length)) * 12;

  // columns, broken into systems between accents
  const [count, unit] = metre ? metre.split('/') : [], timeAt = 30 + sig.length * 8 + (metre === '12/8' ? 13 : 9);
  const left = 30 + sig.length * 8 + 14 + (metre ? (metre === '12/8' ? 24 : 16) : 0);
  // a quaver between the notes of a triplet takes no room of its own
  const fast = (t: number) => all.some((p) => p.note.role === 'top' && Math.abs(p.start - t) < 1e-5);
  /** A second or a unison of the violins needs two heads side by side. */
  const beside = (p: Piece, o: Piece | undefined) => p.note.role === 'alto' && !!o && (Math.abs(o.note.l - p.note.l) === 1 || (o.note.l === p.note.l && o.dur !== p.dur));
  const partner = (p: Piece, role: string) => all.find((o) => o.note.role === role && same(o.start, p.start));
  const isBar = (t: number | undefined) => t !== undefined && bars.some((b) => same(b, t));
  const widths = starts.map((s, i) => {
    const wide = all.some((p) => same(p.start, s) && beside(p, partner(p, 'top'))) ? HEAD : 0;
    const gap = (starts[i + 1] ?? total) - s;
    const next = all.filter((p) => same(p.start, starts[i + 1] ?? -1) && accidentals.has(p)).length;
    const moved = !split && all.some((p) => same(p.start, starts[i + 1] ?? -1) && p.note.role === 'tenor' && all.some((q) => q.note.role === 'alto' && same(q.start, p.start) && q.note.l - p.note.l === 1));
    return wide + (isBar(starts[i + 1]) ? 10 : 0) + (moved ? HEAD : 0) + (gap < 0.1 && !(fast(s) && fast(s + gap)) ? 8 : gap < 0.2 ? 15 : gap < 0.3 ? 19 : gap < 0.6 ? 27 : 38) + (next ? 9 : 0);
  });
  const groups: number[][] = [];
  starts.forEach((s, i) => { if (!i || same(s / accent, Math.round(s / accent))) groups.push([i]); else groups.at(-1)!.push(i); });
  const rows: number[][] = [[]];
  let used = 0;
  for (const g of groups) {
    const w = g.reduce((n, i) => n + widths[i], 0);
    if (rows.at(-1)!.length && used + w > room - left - 4) { rows.push([]); used = 0; }
    rows.at(-1)!.push(...g);
    used += w;
  }

  // a new line repeats the accidentals that still count
  for (const row of rows) {
    const from = starts[row[0]], to = starts[row.at(-1)!], seen = new Set<string>();
    for (const p of all.filter((x) => x.start > from - EPS && x.start < to + EPS).sort((a, b) => a.start - b.start)) {
      const l = p.note.l, alter = alteration(toPitch(p.note)), at = `${low(p.note.role)} ${l}`;
      if (!seen.has(at) && !p.tied && alter !== (sig.find((x) => x.letter === mod(l, 7))?.alter ?? 0)) accidentals.set(p, alter);
      seen.add(at);
    }
  }

  return rows.map((row, r): System => {
    const natural = row.reduce((n, i) => n + widths[i], 0), stretch = r < rows.length - 1 ? Math.min(1.5, (room - left - 4) / natural) : 1;
    const xs = new Map<number, number>();
    let at = left;
    for (const i of row) { xs.set(starts[i], at); at += widths[i] * stretch; }
    const width = at + 2, from = starts[row[0]], to = starts[row.at(-1)! + 1] ?? total;
    const s: System = { width, height, signs: [], lines: [], ties: [], dots: [], texts: [], spots: [] };
    const xAt = (t: number) => { for (const [k0, x] of xs) if (same(k0, t)) return x; return undefined; };
    for (const base of [top, middle]) for (let i = 0; i < 5; i++) s.lines.push({ x1: 1, x2: width, y1: base + i * 8, y2: base + i * 8, w: 0.8 });
    s.lines.push({ x1: 1, x2: 1, y1: top, y2: middle + 32, w: 1.2 });
    for (const i of row) {
      if (i === row[0] || !isBar(starts[i])) continue;
      const signs = all.some((p) => same(p.start, starts[i]) && accidentals.has(p)), bx = xs.get(starts[i])! - (signs ? 19 : 8);
      s.lines.push({ x1: bx, x2: bx, y1: top, y2: middle + 32, w: 1, faded: starts[i] > ends + EPS });
    }
    if (isBar(to)) s.lines.push({ x1: width - 0.5, x2: width - 0.5, y1: top, y2: middle + 32, w: 1 });
    s.signs.push({ glyph: 'treble', x: 5, y: top + 24 }, { glyph: 'bass', x: 5, y: middle + 8 });
    sig.forEach(({ letter, alter }, i) => {
      const l = PLACE[Math.sign(alter)][letter];
      s.signs.push({ glyph: ACC[alter], x: 30 + i * 8, y: top + (TREBLE - l) * HALF }, { glyph: ACC[alter], x: 30 + i * 8, y: middle + (BASS + 14 - l) * HALF });
    });

    if (count && !r) for (const base of [top, middle]) for (const [text, dy] of [[count, 15.5], [unit, 31.5]] as const) s.texts.push({ x: timeAt, y: base + dy, text, faded: false, time: true });

    const mine = all.filter((p) => p.start > from - EPS && p.start < to - EPS);
    const x = new Map<Piece, number>();
    for (const p of mine) {
      const others = mine.filter((q) => q !== p && same(q.start, p.start) && q.note.role !== 'bass');
      const topNote = others.find((q) => q.note.role === 'top'), alto = others.find((q) => q.note.role === 'alto');
      let shift = 0;
      if (beside(p, topNote)) shift = HEAD;
      const bass = split && p.note.role === 'tenor' && mine.find((q) => q.note.role === 'bass' && same(q.start, p.start));
      if (bass && (p.note.l - bass.note.l === 1 || (p.note.l === bass.note.l && p.dur !== bass.dur))) shift = HEAD;
      if (!split && p.note.role === 'tenor' && alto && alto.note.l - p.note.l === 1) shift = -HEAD;
      x.set(p, xAt(p.start)! + shift);
    }
    const faded = (p: Piece) => p.start > ends - EPS || p.start < begins - EPS;

    for (const p of mine) {
      const px = x.get(p)!, py = y(p.note), pale = faded(p), base = low(p.note.role) ? middle : top;
      s.signs.push({ glyph: p.dur >= 2 ? 'whole' : p.dur >= 1 ? 'half' : 'black', x: px - (p.dur >= 2 ? 2 : 0), y: py, marked: marked.has(p), faded: pale });
      if ([3, 1.5, 0.75, 0.375].some((d) => same(d, p.dur))) s.dots.push({ x: px + HEAD + 5, y: (py - base) % 8 === 0 ? py - 4 : py, faded: pale });
      for (let l = base - 8; l >= py - EPS; l -= 8) s.lines.push({ x1: px - 3, x2: px + HEAD + 3, y1: l, y2: l, w: 0.8, faded: pale });
      for (let l = base + 40; l <= py + EPS; l += 8) s.lines.push({ x1: px - 3, x2: px + HEAD + 3, y1: l, y2: l, w: 0.8, faded: pale });
      const alter = accidentals.get(p);
      if (alter !== undefined) {
        const near = mine.some((q) => q !== p && same(q.start, p.start) && accidentals.has(q) && y(q.note) < py && py - y(q.note) < 22 && low(q.note.role) === low(p.note.role));
        // clear of a note beside it that had to move to the left
        const free = Math.min(xAt(p.start)!, ...mine.filter((q) => same(q.start, p.start) && low(q.note.role) === low(p.note.role) && Math.abs(y(q.note) - py) < 16).map((q) => x.get(q)!));
        s.signs.push({ glyph: ACC[alter], x: free - 10 - (near ? 8 : 0), y: py, marked: marked.has(p), faded: pale });
      }
      if (p.note.trill !== undefined && !p.tied) s.texts.push({ x: px + HEAD / 2, y: py - STEM - 6, text: 'tr', faded: pale, trill: true });
      // ties, also over the end of a line
      const arc = (x1: number, x2: number) => {
        const d = p.note.role === 'top' || (split && p.note.role === 'tenor') ? -1 : 1, ay = py + d * 7;
        s.ties.push({ d: `M${x1} ${ay}Q${(x1 + x2) / 2} ${ay + d * 8} ${x2} ${ay}Q${(x1 + x2) / 2} ${ay + d * 5.5} ${x1} ${ay}Z`, faded: pale });
      };
      const next = all.find((q) => q.note === p.note && same(q.start, p.start + p.dur));
      if (next) arc(px + HEAD - 1, x.has(next) ? x.get(next)! + 1 : width);
      if (p.tied && same(p.start, from)) arc(px - 14, px + 1);
    }

    for (const { role, start, dur } of silent) {
      const px = xAt(start);
      if (px === undefined || (split && role === 'tenor')) continue;
      const alone = role === 'bass' || silent.some((q) => q.role !== role && q.role !== 'bass' && same(q.start, start));
      if (role === 'alto' && alone) continue; // one sign for both upper voices
      s.signs.push({ glyph: dur > 0.3 ? 'restCrotchet' : 'rest', x: px, y: (role === 'bass' ? middle : top) + 16 + (alone ? 0 : role === 'top' ? -8 : 16), faded: start > ends - EPS });
    }

    // stems, beams and flags
    for (const role of ['bass', 'tenor', 'alto', 'top'] as const) {
      for (const { g, upward, end } of stems(mine, role)) {
        const pale = faded(g[0]);
        const stem = (p: Piece) => x.get(p)! + (upward ? HEAD - 0.5 : 0.5);
        for (const p of g) s.lines.push({ x1: stem(p), x2: stem(p), y1: y(p.note) + (upward ? -1.5 : 1.5), y2: end, w: 1, faded: pale });
        if (g.length === 1) {
          if (g[0].dur < 0.5) s.signs.push({ glyph: beamsOf(g[0].dur) > 1 ? (upward ? 'flag2Up' : 'flag2Down') : upward ? 'flagUp' : 'flagDown', x: stem(g[0]) - 0.5, y: end, faded: pale });
          continue;
        }
        const d = upward ? 1 : -1;
        s.lines.push({ x1: stem(g[0]) - 0.5, x2: stem(g.at(-1)!) + 0.5, y1: end + 2 * d, y2: end + 2 * d, w: 4, faded: pale });
        const sign = tuplet(g.at(-1)!.dur);
        if (sign) s.texts.push({ x: (stem(g[0]) + stem(g.at(-1)!)) / 2, y: end + (upward ? -5 : 13), text: sign, faded: pale });
        for (const level of [2, 3]) g.forEach((p, i) => {
          if (beamsOf(p.dur) < level) return;
          const n = g[i + 1], b = g[i - 1], at = end + (6 * level - 4) * d;
          if (n && beamsOf(n.dur) >= level) s.lines.push({ x1: stem(p) - 0.5, x2: stem(n) + 0.5, y1: at, y2: at, w: 4, faded: pale });
          else if (!b || beamsOf(b.dur) < level) s.lines.push({ x1: stem(p), x2: stem(p) + (b ? -7 : 7), y1: at, y2: at, w: 4, faded: pale });
        });
      }
    }

    times.forEach((t, i) => {
      const px = xAt(t);
      if (px === undefined) return;
      const next = times.slice(i + 1).map(xAt).find((v) => v !== undefined);
      s.spots.push({ i, x: px - 8, width: (next ?? width + 8) - px });
      figure[i].forEach((text, row0) => s.texts.push({ x: px + HEAD / 2, y: deep + row0 * 12, text, faded: t > ends - EPS }));
    });
    return s;
  });
}
