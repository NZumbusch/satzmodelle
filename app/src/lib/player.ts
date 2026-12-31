// Audio engine: decoded recording -> tape.ts on the audio thread (tempo without pitch change, pitch in
// semitones, A-B loop) -> gain -> speakers; count-in clicks.
import type { TapeOrder, TapeReport } from './tape.worklet';
import tapeUrl from './tape.worklet.ts?worker&url';

let sharedCtx: AudioContext | null = null;

export function audioContext(): AudioContext {
  if (!sharedCtx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    // larger buffers: the default is meant for playing live, and slower phones fall behind and crackle
    sharedCtx = new C({ latencyHint: 'playback' });
  }
  return sharedCtx;
}

/** Whether there is a context yet; making one before the first touch would only bring a warning. */
export const audioStarted = () => !!sharedCtx;

/** Decoded recordings by path (the database gives a new blob each time) or, for a new take, by its blob. */
const decoded = new Map<Blob | string, { sound: Promise<AudioBuffer>; seconds: number }>();
/** A minute takes about 20 MB. */
const KEEP = 480;

export function decode(blob: Blob, key: Blob | string = blob): Promise<AudioBuffer> {
  const have = decoded.get(key);
  decoded.delete(key);
  if (have) { decoded.set(key, have); return have.sound; }
  const entry = { sound: blob.arrayBuffer().then((ab) => audioContext().decodeAudioData(ab)), seconds: 0 };
  decoded.set(key, entry);
  entry.sound.then((b) => {
    entry.seconds = b.duration;
    // the ones not used for longest go first
    let sum = 0;
    for (const [k, x] of [...decoded].reverse()) if ((sum += x.seconds) > KEEP && x !== entry) decoded.delete(k);
  }, () => { if (decoded.get(key) === entry) decoded.delete(key); });
  return entry.sound;
}
export const forgetRecordings = () => decoded.clear();

type PlayState = 'stopped' | 'counting' | 'playing';

/** The player's processor, loaded once. */
let ready: Promise<void> | undefined;
const processor = (): Promise<void> => {
  ready ??= audioContext().audioWorklet.addModule(tapeUrl);
  ready.catch(() => { ready = undefined; });
  return ready;
};

export class Engine {
  readonly duration: number;
  state: PlayState = 'stopped';
  /** loop points in seconds; null = none */
  loopA: number | null = null;
  loopB: number | null = null;
  countIn = 0; // number of clicks before playing
  countInInterval = 0.6; // seconds between clicks
  onChange: () => void = () => {};

  private ctx = audioContext();
  private node: AudioWorkletNode;
  private gain: GainNode;
  private base = 0; // the position (s) last known ...
  private since = 0; // ... and when it was heard, in the context's time
  private _speed = 1;
  private _semitones = 0;
  private id = 0;
  private countTimer: number | undefined;

  static async open(buffer: AudioBuffer): Promise<Engine> {
    await processor();
    return new Engine(buffer);
  }

  private constructor(buffer: AudioBuffer) {
    this.duration = buffer.duration;
    this.gain = this.ctx.createGain();
    this.gain.connect(this.ctx.destination);
    this.node = new AudioWorkletNode(this.ctx, 'tape', { numberOfInputs: 0, outputChannelCount: [2] });
    // one copy is handed over to the audio thread, the original stays in the cache; a movement has about 100 MB
    const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i).slice());
    this.order({ channels }, channels.map((c) => c.buffer));
    this.node.port.onmessage = (ev: MessageEvent<TapeReport>) => this.report(ev.data);
    this.node.connect(this.gain);
  }

  private order(o: Omit<TapeOrder, 'id'>, handed: Transferable[] = []) {
    this.node.port.postMessage({ ...o, id: ++this.id } satisfies TapeOrder, handed);
  }

  private report(r: TapeReport) {
    // from before the last order, or after a pause
    if (r.id !== this.id || this.state !== 'playing') return;
    this.set(r.at, r.time);
    if (!r.ended) return;
    this.state = 'stopped';
    this.seek(this.loopA ?? 0);
  }

  private set(at: number, time = this.ctx.currentTime) {
    this.base = at;
    this.since = time;
  }

  get position(): number {
    const gone = this.state === 'playing' ? Math.max(0, this.ctx.currentTime - this.since) * this._speed : 0;
    return Math.min(this.duration, this.base + gone);
  }

  get speed() { return this._speed; }
  set speed(v: number) {
    this.set(this.position);
    this._speed = v;
    this.order({ tempo: v });
  }

  get semitones() { return this._semitones; }
  set semitones(v: number) {
    this._semitones = v;
    this.order({ semitones: v });
  }

  get volume() { return this.gain.gain.value; }
  set volume(v: number) { this.gain.gain.value = v; }

  seek(seconds: number) {
    this.set(Math.max(0, Math.min(this.duration, seconds)));
    this.order({ seek: this.base });
    this.onChange();
  }

  async play() {
    if (this.state !== 'stopped') return;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.position >= this.duration - 0.05) this.seek(this.loopA ?? 0);
    if (this.countIn > 0) {
      this.state = 'counting';
      this.onChange();
      const t0 = this.ctx.currentTime + 0.05;
      for (let i = 0; i < this.countIn; i++) this.click(t0 + i * this.countInInterval, i === 0);
      this.countTimer = window.setTimeout(() => this.start(), (0.05 + this.countIn * this.countInInterval) * 1000);
    } else this.start();
  }

  private start() {
    this.set(this.base);
    this.state = 'playing';
    // from exactly where the display is
    this.order({ seek: this.base, play: true });
    this.onChange();
  }

  pause() {
    clearTimeout(this.countTimer);
    this.set(this.position);
    this.state = 'stopped';
    this.order({ play: false });
    this.onChange();
  }

  toggle() {
    if (this.state === 'stopped') this.play();
    else this.pause();
  }

  setLoop(a: number | null, b: number | null) {
    if (a !== null && b !== null && b < a) [a, b] = [b, a];
    if (a !== null && b !== null && b - a < 0.2) b = Math.min(this.duration, a + 0.2);
    this.loopA = a;
    this.loopB = b;
    this.set(this.position);
    this.order({ loop: a !== null && b !== null ? [a, b] : null });
    this.onChange();
  }

  private click(at: number, accent: boolean) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = accent ? 1760 : 1320;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.5, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    o.connect(g).connect(this.gain);
    o.start(at);
    o.stop(at + 0.08);
  }

  dispose() {
    clearTimeout(this.countTimer);
    this.order({ close: true });
    this.node.port.onmessage = null;
    this.node.disconnect();
    this.gain.disconnect();
  }
}

/** Peak envelope for drawing a waveform. */
export function peaks(buffer: AudioBuffer, buckets: number): Float32Array {
  const out = new Float32Array(buckets);
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / buckets));
  for (let b = 0; b < buckets; b++) {
    let m = 0;
    const end = Math.min(ch.length, (b + 1) * step);
    for (let i = b * step; i < end; i += 4) { const v = Math.abs(ch[i]); if (v > m) m = v; }
    out[b] = m;
  }
  let max = 0;
  for (const v of out) if (v > max) max = v;
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] /= max;
  return out;
}

export function fmtTime(s: number): string {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}
