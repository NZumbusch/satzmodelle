import { describe, expect, it } from 'vitest';
import { Tape } from './tape';

const RATE = 44100;
/** two seconds of a tone, louder on the left */
const tone = (hz = 441, s = 2) => [1, 0.5].map((g) => Float32Array.from({ length: s * RATE }, (_, i) => g * 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE)));
const play = (t: Tape, frames: number) => {
  const l = new Float32Array(frames), r = new Float32Array(frames);
  let ended = 0;
  for (let i = 0; i + 128 <= frames; i += 128) if (t.read(l.subarray(i, i + 128), r.subarray(i, i + 128))) ended++;
  return { l, r, ended };
};
const hertz = (x: Float32Array, from: number, to: number) => {
  let n = 0;
  for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) n++;
  return (n * RATE) / (to - from);
};
/** the greatest step from one frame to the next */
const step = (x: Float32Array) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : m), 0);

describe('tape', () => {
  it('plays a recording as it is at its own tempo', () => {
    const c = tone(), t = new Tape(c, RATE);
    t.play();
    const { l, r } = play(t, 12800);
    expect(l.subarray(128)).toEqual(c[0].subarray(128, 12800));
    expect(r.subarray(128)).toEqual(c[1].subarray(128, 12800));
  });

  it.each([[0.5, 0], [0.75, 0], [1.25, 0], [1, 3], [0.8, -4]])('at tempo %s, transposed by %s', (tempo, semitones) => {
    const t = new Tape(tone(), RATE);
    t.set(tempo, semitones);
    t.play();
    const n = 128 * 300, { l } = play(t, n);
    expect(t.at / (n * tempo)).toBeCloseTo(1, 3);
    expect(hertz(l, 2000, n) / (441 * 2 ** (semitones / 12))).toBeCloseTo(1, 1);
    expect(step(l)).toBeLessThan(0.06);
  });

  it('ends once, at the end', () => {
    for (const tempo of [1, 0.5]) {
      const t = new Tape(tone(441, 1), RATE);
      t.set(tempo, 0);
      t.play();
      const { ended, l } = play(t, 128 * 800);
      expect(ended).toBe(1);
      expect(t.playing).toBe(false);
      expect(l.findLastIndex((x) => Math.abs(x) > 0.05) / RATE).toBeCloseTo(1 / tempo, 1);
    }
  });

  it('jumps and repeats without a click', () => {
    for (const tempo of [1, 0.7]) {
      const t = new Tape(tone(), RATE);
      t.set(tempo, 0);
      t.loop = [0.3 * RATE, 0.51234 * RATE];
      t.play();
      t.seek(0.4 * RATE);
      expect(step(play(t, 128 * 500).l)).toBeLessThan(0.06);
      expect(t.at).toBeLessThan(0.52 * RATE);
      expect(t.at).toBeGreaterThan(0.29 * RATE);
      t.loop = null;
      t.seek(RATE);
      const { l } = play(t, 128 * 20);
      expect(step(l)).toBeLessThan(0.06);
      expect(t.at).toBeGreaterThan(RATE);
    }
  });

  it('stops and goes on without a click', () => {
    const t = new Tape(tone(), RATE);
    t.play();
    play(t, 12800);
    t.pause();
    const { l } = play(t, 1280);
    expect(step(l)).toBeLessThan(0.06);
    expect(l[1279]).toBe(0);
    t.seek(RATE); t.play();
    expect(step(play(t, 1280).l)).toBeLessThan(0.06);
    expect(t.at).toBe(RATE + 1280);
  });
});
