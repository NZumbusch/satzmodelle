// The audio thread's side of the player (player.ts), so that a busy screen can't interrupt the sound.
import { Tape } from './tape';

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, processor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

export interface TapeOrder { /** the recording, first of all */ channels?: Float32Array[]; play?: boolean; seek?: number; loop?: [number, number] | null; tempo?: number; semitones?: number; close?: boolean; /** counts the orders, so that older reports can be told apart */ id: number }
export interface TapeReport { at: number; time: number; id: number; ended: boolean }

/** calls between two reports of the position */
const EVERY = 16;

registerProcessor('tape', class extends AudioWorkletProcessor {
  private tape = new Tape([new Float32Array(0)], sampleRate);
  private id = 0;
  private calls = 0;
  private open = true;
  private tempo = 1;
  private semitones = 0;

  constructor() {
    super();
    this.port.onmessage = (ev: MessageEvent<TapeOrder>) => this.order(ev.data);
  }

  private order(o: TapeOrder) {
    this.id = o.id;
    if (o.close) { this.open = false; this.tape = new Tape([new Float32Array(0)], sampleRate); return; }
    if (o.channels) this.tape = new Tape(o.channels, sampleRate);
    if (o.loop !== undefined) this.tape.loop = o.loop && [o.loop[0] * sampleRate, o.loop[1] * sampleRate];
    if (o.tempo !== undefined || o.semitones !== undefined) this.tape.set(this.tempo = o.tempo ?? this.tempo, this.semitones = o.semitones ?? this.semitones);
    if (o.play === false) this.tape.pause();
    if (o.seek !== undefined) this.tape.seek(o.seek * sampleRate);
    if (o.play) this.tape.play();
    this.calls = 0;
  }

  process(_: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [l, r] = outputs[0];
    const was = this.tape.playing, ended = this.tape.read(l, r ?? new Float32Array(l.length));
    if (ended || (was && this.calls++ % EVERY === 0)) this.port.postMessage({ at: this.tape.at / sampleRate, time: currentTime + l.length / sampleRate, id: this.id, ended } satisfies TapeReport);
    return this.open;
  }
});
