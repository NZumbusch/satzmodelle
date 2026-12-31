// A short cadence (I–IV–V–I, minor: i–iv–V–i) to hear the key, and other chords, rendered ahead by clips.ts.
import { clip, events, FEW, headStart, PART, playersOf, TAIL, type Music, type Sound } from './clips';
import { audioContext, audioStarted } from './player';
import { parseKey, type Key } from './keys';
import type { LineNote } from './models';
import { loadInstrument, readyInstrument, type Instrument, type Voice } from './sampler';
import { quality } from './quality';
import { roomOf, tuneOf } from './room';
import { output, stage } from './stage';

// upper voices relative to the tonic, close position with smooth voice leading; bass steps
const UPPER = {
  major: [[4, 7, 12], [5, 9, 12], [2, 7, 11], [4, 7, 12]],
  minor: [[3, 7, 12], [5, 8, 12], [2, 7, 11], [3, 7, 12]],
};
const BASS = [0, 5, -5, 0];

/** MIDI chords (bass first) of the cadence; the tonic sits between G3 and F#4. */
export function cadence(k: Key): number[][] {
  let tonic = 60 + k.pc;
  if (tonic > 66) tonic -= 12;
  const upper = k.minor ? UPPER.minor : UPPER.major;
  return upper.map((u, i) => [tonic - 12 + BASS[i], ...u.map((x) => tonic + x)]);
}

let current: { gain: GainNode; /** when it began, Infinity while it is calculated */ begin: number; end: number; /** when the voices after the chords begin */ from: number; /** frees everything */ done: () => void } | null = null;

export function stopCadence() {
  if (!current) return;
  const ctx = audioContext();
  current.gain.gain.cancelScheduledValues(ctx.currentTime);
  current.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  setTimeout(current.done, 300);
  current = null;
}

/** Seconds since the voices began: negative while the cadence sounds or the instrument loads, null when stopped. */
export function heardSeconds(): number | null {
  const ctx = audioContext();
  return current ? ctx.currentTime - (ctx.outputLatency || 0) - current.from : null;
}

/** How far the sound is: seconds of all, and seconds since the voices began. Null when nothing plays; `length` is 0 while it is still calculated. */
export function position(): { at: number; length: number; lines: number } | null {
  if (!current) return null;
  const ctx = audioContext(), now = ctx.currentTime - (ctx.outputLatency || 0);
  if (current.begin === Infinity) return { at: 0, length: 0, lines: -1 };
  return now > current.end ? null : { at: Math.max(0, now - current.begin), length: current.end - current.begin, lines: now - current.from };
}

const CADENCE_LENGTHS = [0.75, 0.75, 0.75, 1.6];
export type { Sound };
/** The cadence as sounds; an empty chord is a rest. */
export const cadenceSounds = (k: Key): Sound[] => cadence(k).map((notes, i) => ({ notes, seconds: CADENCE_LENGTHS[i] }));

/** The cadence before a question, and a breath. */
export const keySounds = (k: Key): Sound[] => [...cadenceSounds(k), { notes: [], seconds: 0.6 }];

/** Plays the cadence for a German key name ("fis-Moll"); returns its length in seconds, 0 if the key is unknown. */
export function playCadence(keyName: string, voice: Voice = 'piano', volume = 1): number {
  const k = parseKey(keyName);
  return k ? playSounds(cadenceSounds(k), voice, volume) : 0;
}

/** Plays chords one after the other, then voices with held notes (`beat`: seconds of a bass note); the instrument is loaded first if necessary. */
export function playSounds(sounds: Sound[], voice: Voice = 'piano', volume = 1, then: { lines: LineNote[]; beat: number } = { lines: [], beat: 1 }): number {
  stopCadence();
  const ctx = audioContext(), music: Music = { sounds, ...then }, room = roomOf(then.lines, true);
  void ctx.resume();
  const { input, gain } = output(ctx, 0.8 * volume);
  const playing: AudioBufferSourceNode[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = () => {
    clearTimeout(timer);
    for (const n of playing) n.stop();
    gain.disconnect();
  };
  const mine = (current = { gain, begin: Infinity, end: Infinity, from: Infinity, done });
  const start = async (inst: Instrument) => {
    if (current !== mine) return; // stopped or replaced while loading
    const begins = (at: number, from: number, end: number) => {
      mine.begin = at;
      mine.from = at + from;
      mine.end = at + end;
      timer = setTimeout(done, (end + TAIL + at - ctx.currentTime + 1) * 1000);
      return at;
    };
    const { list, from, end } = events(inst, music, tuneOf(room.hall).bass);
    if (list.length <= FEW) {
      const begin = begins(ctx.currentTime + 0.05, from, end), out = stage(ctx, input, voice, quality() === 'light' ? 'light' : 'medium', room); // live: one hall for all, as phones crackle otherwise
      for (const e of list) e.play(ctx, out, begin + e.at);
      return;
    }
    const c = clip(inst, music, ctx.sampleRate, true);
    let begin: number | null = null;
    for (const { at, sound } of c.parts) {
      const buffer = await sound;
      if (current !== mine) return;
      begin ??= begins(ctx.currentTime + 0.05 + headStart(c.cost(), end - PART), from, end);
      const n = ctx.createBufferSource(), late = Math.max(0, ctx.currentTime - begin - at);
      n.buffer = buffer;
      n.connect(input);
      n.start(begin + at + late, late);
      playing.push(n);
    }
  };
  const failed = (e: unknown) => {
    console.warn('not playable', e);
    if (current === mine) stopCadence();
  };
  const players = playersOf(voice, music), inst = readyInstrument(voice, ctx, players, room);
  (inst ? start(inst) : loadInstrument(voice, ctx, players, room).then(start)).catch(failed);
  return sounds.reduce((n, x) => n + x.seconds, 0) + Math.max(0, ...then.lines.map((n) => (n.start + n.dur) * then.beat));
}

/** Calculates what will probably be played next; same arguments as `playSounds`. */
export function prepareSounds(sounds: Sound[], voice: Voice, then: { lines: LineNote[]; beat: number }) {
  if (!audioStarted()) return;
  const ctx = audioContext(), music = { sounds, ...then };
  void loadInstrument(voice, ctx, playersOf(voice, music), roomOf(then.lines)).then((inst) => clip(inst, music, ctx.sampleRate, false));
}
