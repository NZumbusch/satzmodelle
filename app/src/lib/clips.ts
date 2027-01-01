// Music calculated before it is heard. Playing many notes live is too much for slower phones, above all in the
// background, and then it crackles. So a clip is rendered in parts of a few seconds, one after the other, and only
// finished sound is played; notes that go on longer than their part overlap with the next one.
import type { LineNote } from './models';
import { chordal, orchestrate, playedInRole, strings } from './ensemble';
import { kept, measured, quality } from './quality';
import { roomOf, tuneOf, type Room, type Tune } from './room';
import type { SampleSet } from './sampledata';
import { playChord, playInRole, type Instrument, type Voice } from './sampler';
import { hasHall, stage, type Stage } from './stage';

export interface Sound { notes: number[]; seconds: number; /** the bass stands out */ front?: boolean }
export interface Music { sounds: Sound[]; lines: LineNote[]; /** seconds of a half note in the lines */ beat: number }

/** The instruments that play some music. */
export function playersOf(voice: Voice, { sounds, lines }: Pick<Music, 'sounds' | 'lines'>): SampleSet[] {
  if (voice !== 'strings' && voice !== 'ensemble') return [voice];
  const played = [
    ...sounds.flatMap(({ notes }) => (voice === 'strings' ? strings(notes) : orchestrate(notes).played)),
    ...lines.filter((n) => n.level !== 0).flatMap((n) => [
      ...playedInRole(n.midi + (n.shift ?? 0), n.role, voice, n.by, !n.hand, n.player),
      ...(voice === 'ensemble' && n.hand ? chordal(n.hand.notes, n.by ?? 'harpsichord') : []),
    ]),
  ];
  return [...new Set(played.filter((p) => !p.extra || quality(true) !== 'light').map((p) => p.set))].sort();
}

/** Something to play: when it begins and ends, in seconds from the beginning. */
interface Event { at: number; end: number; play: (ctx: BaseAudioContext, out: Stage, at: number) => void }

/**
 * Seconds each voice is ahead or behind at a moment: groups float around the common beat and find each other again,
 * the melody a little ahead. Quartets are 24 to 28 ms apart even in quick music (Wing et al. 2014); the tempo itself is strict.
 */
const FLOAT = 0.009, AHEAD = 0.005, PHASE: Record<LineNote['role'], number> = { top: 0.4, alto: 2.1, tenor: 3.6, bass: 5.2 };
export const float = (role: LineNote['role'], t: number) => FLOAT * (Math.sin(t * 1.9 + PHASE[role]) + Math.sin(t * 0.73 + 2.7 * PHASE[role])) - (role === 'top' ? AHEAD : 0);

/** What the setting for the bass, in dB, does to a voice: only the instruments in the hall have one. */
export const tuned = (voice: Voice, role: LineNote['role'], db: number) => (role === 'bass' && hasHall(voice) ? 10 ** (db / 20) : 1);

/** Chords one after the other, then the lines; `from` is where the lines begin; `bass`: dB for the bass line, where there is a hall. */
export function events(inst: Instrument, { sounds, lines, beat }: Music, bass = 0): { list: Event[]; from: number; end: number } {
  const list: Event[] = [];
  let t = 0, hand: number[] = [];
  for (const { notes, seconds, front } of sounds) {
    if (notes.length) list.push({ at: t, end: t + seconds, play: (ctx, out, at) => (hand = playChord(ctx, out, inst, notes, at, seconds, hand, front)) });
    t += seconds;
  }
  const from = t, together = !hasHall(inst.voice);
  for (const n of [...lines].filter((x) => x.level !== 0).sort((a, b) => a.start - b.start)) {
    const seconds = n.dur * (n.gate ?? 1) * beat, held = n.hand ? n.hand.dur * beat : 0;
    list.push({
      at: from + n.start * beat, end: from + n.start * beat + Math.max(n.dur * beat, seconds, held),
      play: (ctx, out, at) => playInRole(ctx, out, inst, n.midi + (n.shift ?? 0), n.role, at + (together ? 0 : float(n.role, n.start * beat)), seconds, 0.65 * (n.level ?? 1) * tuned(inst.voice, n.role, bass), n.by, n.hand && { notes: n.hand.notes, seconds: held, level: 0.65 * (n.hand.level ?? 1), broken: n.hand.broken }, n.player, n),
    });
  }
  return { list, from, end: Math.max(from, ...list.map((e) => e.end)) };
}

/** Seconds of music in one part, and after its last note: the release and the hall. */
export const PART = 3, TAIL = 2.6;
/** The notes that begin in each part; empty parts are left out. */
export function split(list: Event[]): { at: number; seconds: number; events: Event[] }[] {
  const parts = new Map<number, Event[]>();
  for (const e of list) {
    const i = Math.floor(e.at / PART + 1e-6);
    parts.set(i, [...(parts.get(i) ?? []), e]);
  }
  return [...parts].sort((a, b) => a[0] - b[0]).map(([i, x]) => ({ at: i * PART, seconds: Math.max(...x.map((e) => e.end)) - i * PART + TAIL, events: x }));
}

interface Clip { parts: { at: number; sound: Promise<AudioBuffer> }[]; /** computing time for a second of music */ cost: () => number }

const clips = new Map<string, Clip>();
/** So few notes, like a chord that was tapped, are no work and sound at once. */
export const FEW = 12;
const keyOf = (inst: Instrument, m: Music, rate: number, room: Room, tune: Tune) => JSON.stringify([inst.voice, inst.voice === 'piano' ? inst.parts.piano?.own : '', rate, m, room, tune]);
/** The clip that is heard is calculated first. */
let wanted: string | null = null, working = Promise.resolve();
const waiting: { key: string; run: () => Promise<void> }[] = [];

function work() {
  working = working.then(async () => {
    const i = Math.max(0, waiting.findIndex((x) => x.key === wanted));
    await waiting.splice(i, 1)[0]?.run();
  });
}

/** The sound of some music; what was heard or prepared before is there at once. `now`: it is about to be played. */
export function clip(inst: Instrument, music: Music, rate: number, now: boolean): Clip {
  const room = roomOf(music.lines, now), tune = { ...tuneOf(room.hall) }, key = keyOf(inst, music, rate, room, tune);
  if (now) wanted = key;
  const have = clips.get(key);
  if (have) {
    clips.delete(key);
    clips.set(key, have);
    return have;
  }
  const { list } = events(inst, music, tune.bass), level = quality(!now);
  let spent = 0, made = 0;
  const parts = split(list).map(({ at, seconds, events: own }) => ({ at, sound: new Promise<AudioBuffer>((resolve, reject) => {
    waiting.push({ key, run: async () => {
      const begin = performance.now();
      try {
        const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), out = stage(ctx, ctx.destination, inst.voice, level, room, tune);
        for (const e of own) e.play(ctx, out, e.at - at);
        const sound = await ctx.startRendering();
        spent += (performance.now() - begin) / 1000;
        made += PART;
        if (made === parts.length * PART) measured(spent / made, level);
        resolve(sound);
      } catch (e) {
        clips.delete(key);
        reject(e);
      }
    } });
    work();
  }) }));
  // nobody may be waiting for a prepared clip
  for (const p of parts) p.sound.catch(() => {});
  const result = { parts, cost: () => (made ? spent / made : 0) };
  clips.set(key, result);
  if (clips.size > kept()) clips.delete(clips.keys().next().value!);
  return result;
}

/** How long to wait after the first part, so that the others are always ready in time. */
export const headStart = (cost: number, rest: number) => Math.max(0, cost * 1.3 - 1) * rest;
