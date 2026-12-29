// A short cadence (I–IV–V–I, minor: i–iv–V–i) to hear the key, and other chords, played live.
import { audioContext } from './player';
import { parseKey, type Key } from './keys';
import type { LineNote } from './models';
import { loadInstrument, output, playChord, playInRole, readyInstrument, type Instrument, type Voice } from './sampler';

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

let current: { gain: GainNode; end: number; /** when the voices after the chords begin */ from: number; /** ends the scheduling of notes and frees everything */ done: () => void } | null = null;

/** Seconds of music handed to the audio engine ahead: waiting notes cost computing time too, and a phone that falls behind crackles. */
const AHEAD = 4;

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

export function cadencePlaying() {
  return !!current && audioContext().currentTime < current.end;
}

const CADENCE_LENGTHS = [0.75, 0.75, 0.75, 1.6];
export interface Sound { notes: number[]; seconds: number; /** the bass stands out */ front?: boolean }
/** The cadence as sounds; an empty chord is a rest. */
export const cadenceSounds = (k: Key): Sound[] => cadence(k).map((notes, i) => ({ notes, seconds: CADENCE_LENGTHS[i] }));

/** Plays the cadence for a German key name ("fis-Moll"); returns its length in seconds, 0 if the key is unknown. */
export function playCadence(keyName: string, voice: Voice = 'piano', volume = 1): number {
  const k = parseKey(keyName);
  return k ? playSounds(cadenceSounds(k), voice, volume) : 0;
}

/** Plays chords one after the other, then voices with held notes (`beat`: seconds of a bass note); the instrument is loaded first if necessary. */
export function playSounds(sounds: Sound[], voice: Voice = 'piano', volume = 1, then: { lines: LineNote[]; beat: number } = { lines: [], beat: 1 }): number {
  stopCadence();
  const ctx = audioContext();
  void ctx.resume();
  const { input, gain } = output(ctx, 0.8 * volume, voice);
  let timer: ReturnType<typeof setInterval> | undefined, fill = () => {};
  // silent notes that stay connected would go on costing computing time
  const done = () => { clearInterval(timer); document.removeEventListener('visibilitychange', fill); gain.disconnect(); };
  const mine = (current = { gain, end: Infinity, from: Infinity, done });
  const schedule = (inst: Instrument) => {
    if (current !== mine) return; // stopped or replaced while loading
    let t = ctx.currentTime + 0.05;
    let hand: number[] = [];
    for (const { notes, seconds, front } of sounds) {
      hand = playChord(ctx, input, inst, notes, t, seconds, hand, front);
      t += seconds;
    }
    mine.from = t;
    const waiting = then.lines.filter((n) => n.level !== 0).sort((a, b) => a.start - b.start);
    const play = (n: LineNote) => playInRole(ctx, input, inst, n.midi + (n.shift ?? 0), n.role, t + n.start * then.beat, n.dur * (n.gate ?? 1) * then.beat, 0.65 * (n.level ?? 1), n.by, n.hand && { notes: n.hand.notes, seconds: n.hand.dur * then.beat, level: 0.65 * (n.hand.level ?? 1) }, n.player);
    fill = () => {
      if (current !== mine) return;
      // in the background timers may stand still, so then everything is handed over
      const until = document.hidden ? Infinity : ctx.currentTime + AHEAD;
      while (waiting.length && t + waiting[0].start * then.beat < until) play(waiting.shift()!);
    };
    mine.end = Math.max(t, ...waiting.map((n) => t + (n.start + n.dur) * then.beat));
    fill();
    document.addEventListener('visibilitychange', fill);
    timer = setInterval(() => {
      fill();
      if (ctx.currentTime > mine.end + 3) done();
    }, 500);
  };
  const inst = readyInstrument(voice);
  if (inst) schedule(inst);
  else void loadInstrument(voice, ctx).then(schedule);
  return sounds.reduce((n, x) => n + x.seconds, 0) + Math.max(0, ...then.lines.map((n) => (n.start + n.dur) * then.beat));
}
