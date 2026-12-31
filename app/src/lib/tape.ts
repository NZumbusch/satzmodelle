// What the player's audio thread does: read a recording at any tempo and transposition, jump without
// a click, repeat a section, stop at the end. Kept free of browser objects, so that it can be tested.
import { SoundTouch } from 'soundtouchjs';

/** frames given to the stretcher at once: little enough that no call takes long */
const CHUNK = 1024;
/** a jump fades out and in again over so many frames (2 ms) */
const FADE = 96;

export class Tape {
  /** the next frame to be heard */
  at = 0;
  playing = false;
  private stopping = false;
  loop: [number, number] | null = null;
  private left: Float32Array;
  private right: Float32Array;
  private st = new SoundTouch();
  private tempo = 1;
  private semitones = 0;
  /** the next frame for the stretcher */
  private fed = 0;
  private gain = 0;
  /** where to go on once the sound has faded out */
  private jump: number | null = null;
  private chunk = new Float32Array(CHUNK * 2);
  private out = new Float32Array(256);

  constructor(channels: Float32Array[], rate: number) {
    this.left = channels[0];
    this.right = channels[1] ?? channels[0];
    // longer joints and a full search for the best place: smoother on sustained strings
    this.st.stretch.setParameters(rate, 0, 0, 12);
    this.st.stretch.quickSeek = false;
  }

  get length() { return this.left.length; }
  /** At its own tempo and pitch a recording is played as it is. */
  private get plain() { return this.tempo === 1 && this.semitones === 0; }

  play() { this.playing = true; this.stopping = false; }
  pause() { this.stopping = this.playing; }

  seek(frame: number) {
    const to = Math.max(0, Math.min(this.length, Math.round(frame)));
    if (this.playing && this.gain > 0) this.jump = to;
    else this.go(to);
  }

  private go(to: number) {
    this.jump = null;
    this.gain = 0;
    this.at = this.fed = to;
    this.st.clear();
  }

  set(tempo: number, semitones: number) {
    if (tempo === this.tempo && semitones === this.semitones) return;
    const plain = this.plain, pitch = semitones !== this.semitones;
    this.tempo = tempo;
    this.semitones = semitones;
    this.st.tempo = tempo;
    this.st.pitchSemitones = semitones;
    // the tempo alone may change on the way, everything else starts afresh from here
    if (plain || pitch || this.plain) this.go(this.jump ?? Math.round(this.at));
  }

  /** The next piece of sound; true once the recording has come to its end. */
  read(l: Float32Array, r: Float32Array): boolean {
    const n = l.length;
    if (!this.playing) { l.fill(0); r.fill(0); return false; }
    if (this.plain) {
      const from = Math.round(this.at);
      for (let i = 0; i < n; i++) { l[i] = this.left[from + i] ?? 0; r[i] = this.right[from + i] ?? 0; }
    } else this.stretched(l, r, n);
    const down = this.stopping || this.jump !== null || (this.loop !== null && this.at + n * this.tempo >= this.loop[1] && this.at < this.loop[1]);
    for (let i = 0; i < n; i++) {
      this.gain = Math.max(0, Math.min(1, this.gain + (down ? -1 : 1) / FADE));
      l[i] *= this.gain; r[i] *= this.gain;
    }
    this.at += n * this.tempo;
    if (this.stopping) this.playing = this.stopping = false;
    if (this.jump !== null) this.go(this.jump);
    else if (this.loop && this.at >= this.loop[1]) this.go(this.loop[0]);
    else if (this.at >= this.length) { this.playing = false; return true; }
    return false;
  }

  private stretched(l: Float32Array, r: Float32Array, n: number) {
    const ready = this.st.outputBuffer;
    while (ready.frameCount < n) {
      for (let i = 0; i < CHUNK; i++) {
        this.chunk[2 * i] = this.left[this.fed + i] ?? 0;
        this.chunk[2 * i + 1] = this.right[this.fed + i] ?? 0;
      }
      this.fed += CHUNK;
      this.st.inputBuffer.putSamples(this.chunk, 0, CHUNK);
      this.st.process();
    }
    if (this.out.length !== n * 2) this.out = new Float32Array(n * 2);
    ready.receiveSamples(this.out, n);
    for (let i = 0; i < n; i++) { l[i] = this.out[2 * i]; r[i] = this.out[2 * i + 1]; }
  }
}
