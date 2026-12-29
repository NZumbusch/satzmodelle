// The microphone for one attempt. Takes live in memory until one of them is submitted. The recorder
// belongs to the attempt it was created for, so a take can never end up with another exercise.
import { pauseActive } from './playback';
import { stopCadence } from './cadence';
import { soundFor } from './web';

export interface Take {
  id: string;
  /** 1, 2, 3 …: which recording of the attempt it was, counting discarded ones */
  n: number;
  at: string;
  mime: string;
  duration: number;
  blob: Blob;
}

export type MicState = 'idle' | 'requesting' | 'recording' | 'denied' | 'unsupported' | 'failed';

/** While true nothing may play: it would end up in the recording. Read by the players. */
export const mic = $state({ busy: false });

function pickMime() {
  for (const m of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'])
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  return '';
}

export class TakeRecorder {
  state = $state<MicState>('idle');
  elapsed = $state(0);
  takes = $state.raw<Take[]>([]);
  selected = $state<string | null>(null);

  #stream: MediaStream | null = null;
  #rec: MediaRecorder | null = null;
  #timer: ReturnType<typeof setInterval> | undefined;
  #stopped: Promise<void> | null = null;
  #gone = false;

  /** @param modelId for the ids; @param onStart counts the recording, returns its number */
  constructor(private modelId: string, private onStart: () => number) {}

  get take(): Take | undefined {
    return this.takes.find((x) => x.id === this.selected);
  }

  /** a recording is running or about to start */
  get active() {
    return this.state === 'recording' || this.state === 'requesting';
  }

  /** submitting without a recording is only offered when there is no way to record */
  get unavailable() {
    return this.state === 'denied' || this.state === 'unsupported' || this.state === 'failed';
  }

  async start() {
    if (this.active || this.#stopped || this.#gone) return; // also guards against a double tap
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.state = 'unsupported';
      return;
    }
    this.state = 'requesting';
    mic.busy = true;
    soundFor('play-and-record');
    pauseActive();
    stopCadence();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
    } catch (e) {
      this.#release();
      this.state = (e as DOMException)?.name === 'NotFoundError' ? 'unsupported' : 'denied';
      return;
    }
    this.#stream = stream;
    if (this.#gone) { this.#release(); return; }
    try {
      this.#record(stream);
    } catch {
      this.#release();
      this.state = 'failed';
    }
  }

  #record(stream: MediaStream) {
    const mime = pickMime();
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 96000 } : undefined);
    const chunks: Blob[] = [];
    let n = 0, started = 0, ended = 0;
    this.#rec = rec;
    this.#stopped = new Promise((done) => {
      const finish = () => {
        rec.onstop = rec.onerror = null;
        ended ||= Date.now();
        const type = rec.mimeType || mime || 'audio/webm';
        const blob = new Blob(chunks, { type });
        this.#release();
        this.#stopped = null;
        if (!this.#gone) {
          this.state = blob.size ? 'idle' : 'failed';
          if (blob.size) {
            const take = { id: `${this.modelId}-${started}-${n}`, n, at: new Date(ended).toISOString(), mime: type, duration: (ended - started) / 1000, blob };
            this.takes = [...this.takes, take];
            this.selected = take.id;
          }
        }
        done();
      };
      rec.onstop = finish;
      rec.onerror = finish;
    });
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    // the microphone was taken away (call, unplugged headset): keep what is there
    stream.getAudioTracks().forEach((t) => (t.onended = () => void this.stop()));
    rec.start(1000);
    started = Date.now();
    n = this.onStart();
    this.elapsed = 0;
    this.state = 'recording';
    this.#timer = setInterval(() => (this.elapsed = (Date.now() - started) / 1000), 250);
  }

  /** Resolves when the take is in the list. */
  async stop() {
    const done = this.#stopped;
    clearInterval(this.#timer);
    if (this.#rec && this.#rec.state !== 'inactive') this.#rec.stop();
    await done;
  }

  discard(id: string) {
    this.takes = this.takes.filter((x) => x.id !== id);
    if (this.selected === id) this.selected = this.takes.at(-1)?.id ?? null;
  }

  /** The exercise is over: nothing is kept, the microphone is released. */
  dispose() {
    this.#gone = true;
    this.takes = [];
    this.selected = null;
    const running = this.#rec && this.#rec.state !== 'inactive';
    void this.stop();
    if (!running) this.#release();
  }

  #release() {
    clearInterval(this.#timer);
    if (!this.#stream && this.state !== 'requesting' && !this.#rec) return;
    this.#stream?.getTracks().forEach((t) => t.stop());
    this.#stream = null;
    this.#rec = null;
    mic.busy = false;
    soundFor('playback');
  }
}
