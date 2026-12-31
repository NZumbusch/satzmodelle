// The balance of the voices and the dynamics. Measured in recordings of baroque concertos, the lowest register is
// about 3 dB weaker in solos than in tuttis, in the hardest ones more than 10 dB, and the loudness moves by about
// 13 dB within a movement; plain synthesis is much more even than that. Pure.
import { rightHand, type Continuo } from './ensemble';
import type { LineNote } from './models';
import type { Decoration } from './diminution';
import type { Phrase } from './phrases';
import { METRES, measureOf, metreOf, type Metre } from './metre';
import { nextRoom } from './room';
import { dissonances } from './score';
import { pitch, SEQUENCES } from './sequences';

export const BALANCES = ['clear', 'recording', 'hard', 'mixed'] as const;
export type Balance = (typeof BALANCES)[number];
export interface MixSettings { bass: Balance; /** loud and soft parts, swells inside them */ dynamics: boolean; continuo: ContinuoChoice; /** now and then a bassoon joins the bass or plays the solo */ bassoon: boolean }
export const DEFAULT_MIX: MixSettings = { bass: 'clear', dynamics: false, continuo: 'harpsichord', bassoon: true };

/** Change of the voices in dB: bass, middle voices, top. */
const VOICES: Record<'recording' | 'hard', Record<'tutti' | 'solo', [number, number, number]>> = {
  recording: { tutti: [-0.5, 0, 0], solo: [-1, -2, 0.5] },
  // like the recordings in which the bass is weakest
  hard: { tutti: [-3.5, 0, 0.5], solo: [-4.5, -3, 0.5] },
};
const factor = (db: number) => 10 ** (db / 20);

/** Gives each note its level. `parts` are the times where a new part begins; the levels stay the same when it is heard again. */
export function mix(lines: LineNote[], s: Pick<MixSettings, 'bass' | 'dynamics'>, form: 'tutti' | 'solo', parts: number[], r: () => number = Math.random): LineNote[] {
  const kind = s.bass === 'mixed' ? (['clear', 'recording', 'hard'] as const)[Math.floor(r() * 3)] : s.bass;
  if (kind === 'clear' && !s.dynamics) return lines;
  const [bass, middle, top] = kind === 'clear' ? [0, 0, 0] : VOICES[kind][form];
  const end = Math.max(...lines.map((n) => n.start + n.dur));
  const shapes = parts.map((from, i) => ({
    from, to: parts[i + 1] ?? end,
    // begins and ends loud; in between a part may be an echo, and it swells or fades
    base: !s.dynamics || i === 0 || i === parts.length - 1 ? 0 : [0, -5, -10][Math.floor(r() * 3)],
    swell: s.dynamics ? [-6, 0, 6][Math.floor(r() * 3)] : 0,
    // the bass also comes and goes from part to part
    bass: kind === 'clear' ? 0 : -2 * r(),
  }));
  return lines.map((n) => {
    const p = shapes.findLast((x) => x.from <= n.start + 1e-6) ?? shapes[0];
    const way = (n.start - p.from) / (p.to - p.from);
    const loud = p.base + (p.swell > 0 ? p.swell * (way - 1) : p.swell * way);
    const voice = n.role === 'bass' ? bass + p.bass : n.role === 'top' ? top : middle;
    return { ...n, level: (n.level ?? 1) * factor(loud + voice), ...(loud ? { force: (n.force ?? 0) + loud } : {}), ...(n.hand ? { hand: { ...n.hand, level: (n.hand.level ?? 1) * factor(loud + middle) } } : {}) };
  });
}

export const CONTINUOS = ['harpsichord', 'lute', 'positive', 'viola', 'mixed'] as const;
type ContinuoChoice = (typeof CONTINUOS)[number];

const VIOLA_FROM = 48, HIGHEST = 93;
/** How far bass and upper voices move up so that violas can play the bass; null if they would cross or go too high. */
export function raised(lines: LineNote[]): { bass: number; upper: number } | null {
  const bass = lines.filter((n) => n.role === 'bass'), upper = lines.filter((n) => n.role !== 'bass');
  if (!bass.length || !upper.length) return null;
  const up = Math.min(...bass.map((n) => n.midi)) >= VIOLA_FROM ? 0 : 12;
  const free = (by: number) => bass.every((b) => upper.every((u) => u.start >= b.start + b.dur - 1e-6 || u.start + u.dur <= b.start + 1e-6 || u.midi + by > b.midi + up));
  const by = [0, 12].find(free);
  return by === undefined || Math.max(...upper.map((n) => n.midi)) + by > HIGHEST ? null : { bass: up, upper: by };
}

/**
 * Gives each part its continuo. The viola as bass belongs to the inner parts of a solo (`inner`), where cellos and
 * keyboard are silent; if the voices leave no room for it, the lute plays. `alone`: the solo voice moves enough to
 * go without middle voices.
 */
export function continuo(lines: LineNote[], choice: ContinuoChoice, parts: { from: number; inner: boolean }[], alone: boolean, r: () => number = Math.random): LineNote[] {
  if (choice === 'harpsichord') return lines;
  const end = Math.max(...lines.map((n) => n.start + n.dur));
  // a note held over the start of a part ends there and is struck again by the new players
  const cut = lines.flatMap((n) => {
    const at = [n.start, ...parts.map((p) => p.from).filter((t) => t > n.start + 1e-6 && t < n.start + n.dur - 1e-6), n.start + n.dur];
    return at.slice(1).map((to, i) => ({ ...n, start: at[i], dur: to - at[i] }));
  });
  let last: Continuo | undefined;
  return parts.flatMap(({ from, inner }, i) => {
    const mine = cut.filter((n) => n.start >= from - 1e-6 && n.start < (parts[i + 1]?.from ?? end) - 1e-6);
    const options: Continuo[] = inner ? ['viola', 'lute', 'harpsichord', 'positive'] : ['harpsichord', 'lute', 'positive'];
    const fresh = options.filter((x) => x !== last);
    let by: Continuo = choice === 'mixed' ? fresh[Math.floor(r() * fresh.length)] : choice === 'viola' && !inner ? 'harpsichord' : choice;
    const high = by === 'viola' ? raised(alone ? mine.filter((n) => n.role !== 'tenor') : mine) : null;
    if (by === 'viola' && !high) by = 'lute';
    last = by;
    if (!high) return mine.map((n) => ({ ...n, by }));
    return mine.map((n) => ({ ...n, by, shift: n.role === 'bass' ? high.bass : high.upper, ...(alone && n.role !== 'bass' && n.role !== 'top' ? { level: 0 } : {}) }));
  });
}

/** In some parts a bassoon plays the bass along with the cello, not where a viola has it. */
export function joined(lines: LineNote[], parts: number[], r: () => number = Math.random): LineNote[] {
  const plays = parts.map(() => r() < 0.4);
  return lines.map((n) => (n.role === 'bass' && n.by !== 'viola' && plays[parts.findLastIndex((t) => t <= n.start + 1e-6)] ? { ...n, player: n.player === 'cello' ? 'cello and bassoon' : 'bassoon' } : n));
}

const BASSOON = [36, 76], CELLO_FROM = 36;
/**
 * The solo for a bassoon: an octave lower. Mostly only the bass accompanies; where the solo would meet it, it goes down
 * an octave too. In parts named in `high` violas and violins accompany alone, with the bass an octave higher, so the
 * bassoon plays around or below it. Null if there is no room or the solo leaves the range.
 */
function soloBassoon(lines: LineNote[], parts: number[], high: boolean[] = []): LineNote[] | null {
  const heard = (n: LineNote) => n.midi + (n.shift ?? 0), part = (n: LineNote) => parts.findLastIndex((t) => t <= n.start + 1e-6);
  const ups = parts.map((_, i) => {
    const mine = lines.filter((n) => n.role !== 'top' && n.role !== 'tenor' && part(n) === i), up = high[i] ? raised(mine) : null;
    // the bass must lie on the viola
    return up && mine.every((n) => n.role !== 'bass' || n.midi + up.bass >= VIOLA_FROM) ? up : null;
  });
  let low = lines.map((n): LineNote => {
    const up = ups[part(n)], by = up ? { by: 'viola' as const } : {};
    if (n.role === 'top') return { ...n, ...by, player: 'bassoon', shift: -12 };
    if (up) return n.role === 'tenor' ? { ...n, ...by, level: SILENT } : { ...n, ...by, shift: n.role === 'bass' ? up.bass : up.upper };
    return n.role === 'bass' ? n : { ...n, level: SILENT };
  });
  const top = low.filter((n) => n.role === 'top');
  if (top.some((n) => heard(n) < BASSOON[0] || heard(n) > BASSOON[1])) return null;
  const meeting = () => low.filter((b) => b.role === 'bass' && !ups[part(b)] && top.some((n) => b.start < n.start + n.dur - 1e-6 && b.start + b.dur > n.start + 1e-6 && heard(b) >= heard(n)));
  const deep = new Set(meeting().map(part));
  low = low.map((n) => (n.role === 'bass' && deep.has(part(n)) ? { ...n, shift: -12 } : n));
  return meeting().length || low.some((n) => n.role === 'bass' && deep.has(part(n)) && heard(n) < CELLO_FROM) ? null : low;
}

/** For comparing: the bass in front, everything else behind it. */
export const bassInFront = (lines: LineNote[]): LineNote[] => lines.map((n) => ({ ...n, level: n.role === 'bass' ? 1.4 : 0.35, ...(n.hand ? { hand: { ...n.hand, level: 0.35 } } : {}) }));

/** Without the doubling keyboard the voices are about 2 dB weaker. */
const LOUDER = 1.2;
/** A trill begins with the upper note and comes to rest before the end. */
function trilled(n: LineNote): LineNote[] {
  if (n.trill === undefined) return [n];
  const { trill, ...rest } = n, own: LineNote = { ...rest, quick: { midi: n.midi, trill } }, size = 1 / 16, pairs = Math.floor((n.dur * 0.7) / size / 2);
  const quick = Array.from({ length: pairs * 2 }, (_, i): LineNote => ({ ...own, midi: i % 2 ? n.midi : trill, start: n.start + i * size, dur: size }));
  return [...quick, { ...own, start: n.start + pairs * 2 * size, dur: n.dur - pairs * 2 * size }];
}

/** The sounding share of a bass note that lasts so many minims; before leaps and repeated notes it is shorter. In recordings the low register comes and goes with the strokes. */
const BOWED = (long: number, apart: boolean) => (long < 0.2 ? (apart ? 0.8 : 0.92) : long < 0.31 ? (apart ? 0.5 : 0.72) : long < 0.55 ? (apart ? 0.6 : 0.75) : long < 1.05 ? 0.82 : 0.9);
/** How strongly the stresses below are played, 1 = as written. */
const WEIGH = { bass: 1.5, others: 1.25 };
/**
 * Articulation and stress: repeated and leaping crotchets and quavers are detached, as bows and quills do; semiquavers stay bound.
 * Bar lines weigh most, then the middle of the bar, then crotchets. The written lengths are kept.
 */
export function phrased(lines: LineNote[], metre: Metre = '4/4'): LineNote[] {
  const all = lines.flatMap(trilled), { bar, beat, family, pace } = METRES[metre];
  return all.map((n, i) => {
    // what is detached depends on the tempo of the metre
    const long = n.dur * pace, next = all.slice(i + 1).find((x) => x.role === n.role), apart = next && Math.abs(next.l - n.l) !== 1;
    const gate = n.quick ? 1 : n.role === 'bass' ? BOWED(long, !!apart) : !apart ? (long < 0.2 ? 1 : long < 0.55 ? 0.85 : 0.93) : long < 0.2 ? 0.85 : long < 0.31 ? 0.58 : long > 0.45 && long < 0.55 ? 0.7 : 1;
    const at = (t: number) => Math.abs(n.start / t - Math.round(n.start / t)) < 1e-6;
    const stress = beat === 6
      ? at(bar) ? (family === 'eight' ? 1.26 : 1.34) : at(0.75) ? 1.14 : at(0.25) ? 0.82 : 0.7
      : at(bar) ? 1.34 : family === 'common' && at(1) ? 1.16 : at(0.5) ? 1 : at(0.25) ? 0.79 : 0.7;
    return { ...n, gate, level: (n.level ?? 1) * stress ** (n.role === 'bass' ? WEIGH.bass : WEIGH.others) * LOUDER };
  });
}

/** Voices with the same rhythm agree on how long their notes sound, as desks do. */
export function agreed(lines: LineNote[]): LineNote[] {
  const same = new Map<string, LineNote[]>(), id = (n: LineNote) => `${Math.round(n.start * 48)} ${Math.round(n.dur * 48)}`;
  for (const n of lines) if (!n.quick) same.set(id(n), [...(same.get(id(n)) ?? []), n]);
  return lines.map((n) => { const all = n.quick ? [] : same.get(id(n))!; return all.length < 2 ? n : { ...n, gate: all.reduce((a, x) => a + (x.gate ?? 1), 0) / all.length }; });
}

/** A line grows towards its high notes, about 2.5 dB in an octave (Friberg 1991 has 3). */
function shaped(lines: LineNote[]): LineNote[] {
  const mean = (role: string) => { const own = lines.filter((n) => n.role === role); return own.reduce((a, n) => a + n.midi, 0) / Math.max(1, own.length); };
  const middle = Object.fromEntries([...new Set(lines.map((n) => n.role))].map((x) => [x, mean(x)]));
  return lines.map((n) => ({ ...n, level: (n.level ?? 1) * (1 + Math.max(-0.25, Math.min(0.25, (n.midi - middle[n.role]) * 0.024))) }));
}

/** dB: what leads, what goes along with it, what accompanies on repeated or held notes. */
const PLACES = { lead: 1, along: -1, behind: -3.5 };
/**
 * Balance by texture, for each part: the voice that moves most leads, one with the same rhythm goes along, repeated and
 * held notes stay behind. The bass is the subject of these exercises: it may come forward, but never steps back.
 */
export function textured(lines: LineNote[], parts: number[]): LineNote[] {
  const part = (n: LineNote) => parts.findLastIndex((t) => t <= n.start + 1e-6);
  const db = parts.map((_, i) => {
    const mine = lines.filter((n) => part(n) === i && !n.quick), voices = [...new Set(mine.map((n) => n.role))].map((role) => {
      const own = mine.filter((n) => n.role === role).sort((a, b) => a.start - b.start);
      return { role, rhythm: new Set(own.map((n) => Math.round(n.start * 48))), moves: own.filter((n, j) => j && n.midi !== own[j - 1].midi).length };
    });
    const lead = voices.reduce((a, b) => (b.moves > a.moves * (b.role === 'top' ? 1 : 1.3) ? b : a), voices.find((v) => v.role === 'top') ?? voices[0]);
    // in unison nobody leads
    const at = new Map<number, Set<number>>();
    for (const n of mine) { const t = Math.round(n.start * 48); at.set(t, (at.get(t) ?? new Set()).add(n.midi % 12)); }
    if (voices.every((v) => v.rhythm.size === at.size) && [...at.values()].every((x) => x.size === 1)) return {};
    return Object.fromEntries(voices.map((v) => {
      const shared = [...v.rhythm].filter((t) => lead.rhythm.has(t)).length / Math.max(1, new Set([...v.rhythm, ...lead.rhythm]).size);
      const x = v === lead ? PLACES.lead : shared > 0.75 || v.moves > lead.moves * 0.7 ? PLACES.along : PLACES.behind;
      return [v.role, v.role === 'bass' ? Math.max(0, x) : x];
    }));
  }) as Partial<Record<LineNote['role'], number>>[];
  return lines.map((n) => ({ ...n, level: (n.level ?? 1) * factor(db[part(n)]?.[n.role] ?? 0) }));
}

/** dB: how far a part swells and comes back, how far the last one grows to its close, how a suspension weighs and how it resolves. */
const LINE = 2, CLOSE = 2.6, LEAN = 1.8, RELAX = -1.8;
/** dB: keeps the average, and leaves room so that the limiter only meets the rare highest peaks. */
const CALM = -0.9, ROOM = -1.8;
/** dB: a motif played again on the same notes is softer, in a sequence it grows for each step up and eases for each step down, at most so far. */
const ECHOED = -2.5, STEP = 0.6, FARTHEST = 3.5;
/** dB: a new motif is set off by a firm first beat, after a breath: the note before keeps this much of its length. */
const FRESH = 1.4, BREATHE = 0.78, SHORTEST = 0.46;
/**
 * Players show how motifs belong together. For each bar the motif of the top voice is compared with the one before: all
 * grow or ease with a sequence, soften where it is repeated, and begin anew where another one enters.
 */
export function gestures(lines: LineNote[], parts: number[], metre: Metre = '4/4'): LineNote[] {
  // two bars of 3/8 are heard together
  const size = Math.max(1.5, METRES[metre].bar), top = lines.filter((n) => n.role === 'top' && !n.quick).sort((a, b) => a.start - b.start), bars = new Map<number, LineNote[]>();
  for (const n of top) { const i = Math.floor(n.start / size + 1e-6); bars.set(i, [...(bars.get(i) ?? []), n]); }
  const add = new Map<number, number>(), fresh = new Set<number>(), short = new Set<LineNote>();
  let before: { rhythm: string; way: string; high: number; first: number } | null = null, db = 0;
  for (const [i, own] of bars) {
    const now = {
      rhythm: own.map((n) => Math.round((n.start - i * size) * 48)).join(), way: own.slice(1).map((n, j) => Math.sign(n.l - own[j].l)).join(),
      high: own.reduce((a, n) => a + n.l, 0) / own.length, first: own[0].midi,
    };
    if (!before) db = 0;
    else if (now.rhythm !== before.rhythm) {
      db = 0;
      fresh.add(i);
      const last = top[top.indexOf(own[0]) - 1];
      if (last && last.dur < 0.6) short.add(last);
    } else if (now.way !== before.way) db /= 2;
    else if (now.first === before.first && now.high === before.high) db = parts.some((t) => Math.abs(t - i * size) < 1e-6) ? 0 : db + ECHOED;
    else db += Math.max(-2, Math.min(2, now.high - before.high)) * STEP;
    add.set(i, (db = Math.max(-FARTHEST, Math.min(FARTHEST, db))));
    before = now;
  }
  return lines.map((n) => {
    const i = Math.floor(n.start / size + 1e-6), begins = fresh.has(i) && Math.abs(n.start - i * size) < 1e-6;
    return { ...louder(n, (add.get(i) ?? 0) + (begins ? FRESH : 0)), ...(short.has(n) ? { gate: Math.max(SHORTEST, (n.gate ?? 1) * BREATHE) } : {}) };
  });
}
/** So many dB more, for the keyboard too. */
const louder = (n: LineNote, db: number): LineNote => (db ? { ...n, force: Math.round(((n.force ?? 0) + db) * 10) / 10, level: (n.level ?? 1) * factor(db), ...(n.hand ? { hand: { ...n.hand, level: (n.hand.level ?? 1) * factor(db) } } : {}) } : n);
/** dB: a chord with a tritone wants to go on and gets more bow, the one it goes to is lighter. */
const TENSE = 1.1, EASED = -0.9;
function leaning(lines: LineNote[], p: Phrase): LineNote[] {
  const tense = p.harmonies.map((h) => h.voices.some((a) => h.voices.some((b) => mod(a.m - b.m, 12) === 6)));
  return lines.map((n) => {
    const i = p.harmonies.findLastIndex((h) => h.at <= n.start + 1e-6);
    return louder(n, tense[i] ? TENSE : tense[i - 1] ? EASED : 0);
  });
}

/** How the quick notes of a solo are bowed or tongued: all apart, in pairs, or two bound and two apart. */
const BOWINGS = [[], [1, 3], [1]];
/**
 * What players add to the notes: lines grow and come back, a dissonance on the beat weighs and its resolution is
 * light, some semiquavers of a solo that move by step are bound, the last notes ring. The tempo stays strict.
 */
export function expressive(lines: LineNote[], parts: number[], form: Phrase['form'], r: () => number = Math.random, beat = 0.5): LineNote[] {
  const end = Math.max(...lines.map((n) => n.start + n.dur)), part = (n: LineNote) => parts.findLastIndex((t) => t <= n.start + 1e-6);
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6, on = (t: number, unit: number) => near(t / unit, Math.round(t / unit));
  const bowing = parts.map(() => BOWINGS[Math.floor(r() * BOWINGS.length)].concat(beat > 0.5 ? [5] : []));
  // and in some parts its quavers sigh in pairs
  const sighs = parts.map(() => r() < 0.5);
  const weight = new Map<LineNote, number>(), voices = [...new Set(lines.map((n) => n.role))].map((role) => lines.filter((n) => n.role === role).sort((a, b) => a.start - b.start));
  const next = new Map(voices.flatMap((v) => v.slice(1).map((n, i) => [v[i], n] as const))), last = new Map([...next].map(([a, b]) => [b, a]));
  for (const t of new Set(lines.filter((n) => on(n.start, beat)).map((n) => n.start))) {
    const now = lines.filter((n) => n.start < t + 1e-6 && n.start + n.dur > t + 1e-6), bass = now.find((n) => n.role === 'bass');
    if (!bass) continue;
    for (const n of dissonances(bass, now.filter((x) => x !== bass))) {
      const to = next.get(n);
      if (!near(n.start, t) || n.dur < 0.25 - 1e-6 || !to || n.l - to.l !== 1) continue;
      weight.set(n, LEAN);
      weight.set(to, RELAX);
    }
  }
  const slurred = (n: LineNote) => {
    const i = part(n), before = last.get(n), place = Math.round((n.start % beat) / 0.125);
    return form === 'solo' && n.role === 'top' && !n.quick && !!before && !before.quick && near(before.dur, n.dur) && near(before.start + before.dur, n.start) && Math.abs(before.l - n.l) === 1
      && ((near(n.dur, 0.125) && on(n.start, 0.125) && bowing[i].includes(place)) || (near(n.dur, 0.25) && sighs[i] && place === 2));
  };
  return lines.map((n) => {
    const i = part(n), from = parts[i], to = parts[i + 1] ?? end, way = (n.start - from) / (to - from), before = last.get(n);
    const force = (i === parts.length - 1 ? CLOSE * way : LINE * Math.sin(Math.PI * way)) + (weight.get(n) ?? 0) + CALM, shown = Math.round(force * 10) / 10;
    const slur = slurred(n), after = next.get(n);
    return { ...n, force: shown, level: (n.level ?? 1) * factor(force + ROOM), ...(n.hand ? { hand: { ...n.hand, level: (n.hand.level ?? 1) * factor(ROOM) } } : {}), ...(slur ? { slur, bound: before!.midi - n.midi } : {}), ...(after && slurred(after) ? { gate: 1 } : {}), ...(near(n.start + n.dur, end) ? { ring: true } : {}) };
  });
}

/** The keyboard realises the bass, one chord for each harmony, while the other voices have their figures. */
function realised(lines: LineNote[], p: Phrase, r: () => number): LineNote[] {
  let hand: number[] = [];
  // fuller in a tutti: the root once more, below the top voice; in a solo softer, and long chords are sometimes broken
  const full = (h: Phrase['harmonies'][number], notes: number[]) => {
    const root = mod(pitch(h.key, h.root).m, 12), more = notes.filter((m) => m % 12 === root).map((m) => m + 12).filter((m) => m <= HIGH_HAND && m < h.voices[2].m && !notes.includes(m));
    return p.form === 'tutti' ? [...notes, ...more].sort((a, b) => a - b) : notes;
  };
  // where all play the same note the keyboard adds no chord
  const together = (at: number) => { const l = lines.filter((n) => Math.abs(n.start - at) < 1e-6); return l.length > 2 && l.every((n) => (n.midi - l[0].midi) % 12 === 0); };
  const chords = p.harmonies.map((h) => ({ at: h.at, dur: h.dur, notes: together(h.at) ? [] : full(h, (hand = rightHand([...h.voices, ...(h.viola ? [h.viola] : [])].map((v) => v.m), hand))), broken: p.form === 'solo' && h.dur >= 1 && r() < 0.35 }));
  const struck = new Set<number>();
  // the bass strikes it, or where it is held over any other voice
  return [...lines].sort((a, b) => a.start - b.start || Number(b.role === 'bass') - Number(a.role === 'bass')).map((n) => {
    const i = chords.findIndex((c) => Math.abs(c.at - n.start) < 1e-6);
    if (i < 0 || struck.has(i)) return { ...n, hand: { notes: [], dur: 0 } };
    struck.add(i);
    return { ...n, hand: { notes: chords[i].notes, dur: Math.min(2, chords[i].dur), ...(p.form === 'solo' ? { level: factor(-1.5) } : {}), ...(chords[i].broken ? { broken: true } : {}) } };
  });
}

/**
 * dB for bass with its keyboard and for the top voice in the ensemble. Cello, keyboard and bassoon together are louder
 * than one melody instrument; measured by ear weighting, the melody is then in front in a tutti and far in front in a solo.
 */
const MELODY: Record<Phrase['form'], { bass: number; top: number }> = { tutti: { bass: -7.4, top: 3.5 }, solo: { bass: -7.8, top: 3 } };
function melodic(lines: LineNote[], form: Phrase['form']): LineNote[] {
  const { bass, top } = MELODY[form];
  return lines.map((n) => ({
    ...n, level: (n.level ?? 1) * factor(n.role === 'bass' ? bass : n.role === 'top' ? top : 1),
    ...(n.hand ? { hand: { ...n.hand, level: (n.hand.level ?? 1) * factor(bass) } } : {}),
  }));
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
/** highest note of the keyboard's chords */
const HIGH_HAND = 77;
/** Not heard, but a chord of the keyboard that begins with the note still is. */
const SILENT = 1e-4;
const ECHO = 0.5;
/** dB: an echo in a soft part that fades would be lost on a phone. */
const SOFTEST = -9;
/** A passage as it is played: articulation, continuo, balance and dynamics, and the room. */
export function arrange(p: Phrase, s: MixSettings, decoration: Decoration, ensemble: boolean, r: () => number = Math.random): LineNote[] {
  const parts = p.parts.map((y) => ({ from: p.harmonies[y.from].at, inner: p.form === 'solo' && (SEQUENCES as readonly string[]).includes(y.id) }));
  const upper = decoration === 'upper' || decoration === 'both';
  let lines = decoration === 'none' ? p.lines : textured(shaped(agreed(phrased(p.lines, metreOf(p)))), parts.map((y) => y.from));
  // now and then a bassoon solo; in about half of its sequences only high strings accompany
  const solo = ensemble && upper && s.bassoon && p.form === 'solo' && r() < 0.4
    ? soloBassoon(realised(continuo(lines, s.continuo === 'viola' ? 'harpsichord' : s.continuo, parts.map((y) => ({ ...y, inner: false })), true, r), p, r), parts.map((y) => y.from), parts.map((y) => y.inner && (s.continuo === 'viola' || r() < 0.5)))
    : null;
  if (solo) lines = solo;
  else if (ensemble) lines = continuo(lines, s.continuo, parts, upper, r);
  if (ensemble && upper && !solo) {
    lines = realised(lines, p, r);
    // violins lead a tutti; a solo belongs to one of them, to a recorder or to the flute
    const x = r(), player = p.form === 'tutti' ? 'violins' : x < 0.5 ? 'violin' : x < 0.8 ? 'recorder' : undefined;
    lines = lines.map((n) => (n.role === 'top' ? { ...n, player } : n));
    // in about half of a solo only the bass and the keyboard accompany; its chords already hold the middle voice
    const bare = parts.map(() => p.form === 'solo' && r() < 0.5);
    lines = lines.map((n) => ((n.role === 'alto' || n.role === 'tenor') && bare[parts.findLastIndex((y) => y.from <= n.start + 1e-6)] ? { ...n, level: SILENT } : n));
  }
  if (ensemble) {
    // one cello accompanies a solo; each passage has its own harpsichord
    if (p.form === 'solo') lines = lines.map((n) => (n.role === 'bass' ? { ...n, player: 'cello' } : n));
    if (r() < 0.5) lines = lines.map((n) => ((n.by ?? 'harpsichord') === 'harpsichord' ? { ...n, by: 'italian' } : n));
  }
  if (ensemble && s.bassoon && !solo) lines = joined(lines, parts.map((y) => y.from), r);
  if (ensemble) lines = melodic(lines, p.form);
  if (decoration !== 'none') lines = leaning(gestures(expressive(lines, parts.map((y) => y.from), p.form, r, measureOf(p).beat / 8), parts.map((y) => y.from), metreOf(p)), p);
  // what comes a second time is an echo
  if (s.dynamics) for (const y of p.parts.filter((x) => x.again)) {
    const from = p.harmonies[y.from].at - 1e-6, last = p.harmonies[y.to - 1];
    lines = lines.map((n) => (n.start >= from && n.start < last.at + last.dur - 1e-6 ? { ...n, level: (n.level ?? 1) * ECHO, force: (n.force ?? 0) - 6 } : n));
  }
  const lift = (n: LineNote) => factor(Math.max(0, SOFTEST - (n.force ?? 0)));
  const room = nextRoom(r);
  return mix(lines, s, p.form, parts.map((y) => y.from), r).map((n) => ({ ...n, room })).map((n) => (lift(n) === 1 ? n : { ...n, level: (n.level ?? 1) * lift(n), force: SOFTEST, ...(n.hand ? { hand: { ...n.hand, level: (n.hand.level ?? 1) * lift(n) } } : {}) }));
}
