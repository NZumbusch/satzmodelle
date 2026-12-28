// A short cadence (I–IV–V–I, minor: i–iv–V–i) to hear the key, and other chords, played live with the synth's timbre.
import { audioContext } from './player';
import { parseKey, type Key } from './keys';
import { HARMONICS, type Voice } from './synth';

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

let current: { gain: GainNode; end: number } | null = null;

export function stopCadence() {
  if (!current) return;
  const ctx = audioContext();
  current.gain.gain.cancelScheduledValues(ctx.currentTime);
  current.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  current = null;
}

export function cadencePlaying() {
  return !!current && audioContext().currentTime < current.end;
}

const CADENCE_LENGTHS = [0.75, 0.75, 0.75, 1.6];
export interface Sound { notes: number[]; seconds: number }
/** The cadence as sounds; an empty chord is a rest. */
export const cadenceSounds = (k: Key): Sound[] => cadence(k).map((notes, i) => ({ notes, seconds: CADENCE_LENGTHS[i] }));

/** Plays the cadence for a German key name ("fis-Moll"); returns its length in seconds, 0 if the key is unknown. */
export function playCadence(keyName: string, voice: Voice = 'piano', volume = 1): number {
  const k = parseKey(keyName);
  return k ? playSounds(cadenceSounds(k), voice, volume) : 0;
}

/** Plays chords one after the other; returns the length in seconds. */
export function playSounds(sounds: Sound[], voice: Voice = 'piano', volume = 1): number {
  stopCadence();
  const ctx = audioContext();
  void ctx.resume();
  const h = HARMONICS[voice];
  const wave = ctx.createPeriodicWave(new Float32Array(h), new Float32Array(h.length));
  const master = ctx.createGain();
  master.gain.value = 0.7 * volume;
  master.connect(ctx.destination);
  let t = ctx.currentTime + 0.05;
  for (const { notes, seconds: len } of sounds) {
    for (const midi of notes) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(wave);
      o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      const g = ctx.createGain();
      const level = 0.16;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + (voice === 'organ' ? 0.02 : 0.005));
      if (voice !== 'organ') g.gain.setTargetAtTime(level * 0.35, t + 0.005, 0.4);
      g.gain.setTargetAtTime(0, t + len - 0.04, 0.05);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + len + 0.4);
    }
    t += len;
  }
  current = { gain: master, end: t };
  return t - ctx.currentTime;
}
