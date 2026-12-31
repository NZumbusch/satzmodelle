declare module 'soundtouchjs' {
  interface Samples {
    readonly frameCount: number;
    putSamples(samples: Float32Array, position: number, numFrames: number): void;
    receiveSamples(output: Float32Array, numFrames: number): void;
  }
  export class SoundTouch {
    tempo: number;
    pitchSemitones: number;
    readonly inputBuffer: Samples;
    readonly outputBuffer: Samples;
    readonly stretch: { quickSeek: boolean; /** milliseconds; 0 = by the tempo */ setParameters(sampleRate: number, sequence: number, seekWindow: number, overlap: number): void };
    process(): void;
    clear(): void;
  }
}
