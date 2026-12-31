// Where the players sit and the hall they play in. The hall is real: the impulse responses of the concert hall in
// Detmold, recorded with one loudspeaker on each of eight places of an orchestra (public/samples/README.md).
import type { SampleSet } from './sampledata';
import type { Quality } from './quality';
import type { Voice } from './sampler';

/** The place where an instrument sounds. */
export type Stage = (set: SampleSet) => AudioNode;

/** From left (-1) to right (1) as the audience sees it, and the measured place on the stage. First and second violins sit opposite each other, as was usual. */
const SEATS: Partial<Record<SampleSet, { pan: number; place: number; /** dB below 200 Hz, for a recording made close to the strings */ warm?: number }>> = {
  violin1: { pan: -0.6, place: 1 },
  solo: { pan: -0.3, place: 2 }, flute: { pan: -0.3, place: 2 }, recorder: { pan: -0.3, place: 2 },
  cello: { pan: 0.05, place: 6 }, solocello: { pan: 0.2, place: 6, warm: 5 }, violone: { pan: 0.1, place: 7 },
  harpsichord: { pan: 0, place: 6 }, italian: { pan: 0, place: 6 }, lute: { pan: 0.15, place: 7 }, positive: { pan: 0.1, place: 7 },
  viola: { pan: 0.3, place: 3 }, bassoon: { pan: 0.35, place: 8 }, violin2: { pan: 0.6, place: 4 },
};
const MIDDLE = { pan: 0, place: 6, warm: undefined };
export const PLACES = [...new Set(Object.values(SEATS).map((s) => s.place))];
/** The hall compared with the instruments themselves: heard from the first rows. */
const WET = 0.45;
/** The files are this much louder, for precision. */
const STORED = 6;

/** Leaves room for the peaks of a whole orchestra. */
const LEVEL = 0.8;

/** Only the strings and the ensemble play in the hall. */
export const hasHall = (voice: Voice) => voice === 'strings' || voice === 'ensemble';

/** An impulse response has to have the sample rate of the context that uses it. */
const halls = new Map<number, Promise<Map<number, AudioBuffer>>>(), ready = new Map<number, Map<number, AudioBuffer>>();
export const hallReady = (ctx: BaseAudioContext) => ready.has(ctx.sampleRate);
export function loadHall(ctx: BaseAudioContext): Promise<unknown> {
  const rate = ctx.sampleRate;
  let p = halls.get(rate);
  if (!p) {
    const one = async (place: number) => {
      const r = await fetch(`samples/hall/${place}.flac`);
      if (!r.ok) throw new Error(`${r.status}`);
      return [place, await ctx.decodeAudioData(await r.arrayBuffer())] as const;
    };
    p = Promise.all(PLACES.map(one)).then((x) => {
      const m = new Map(x);
      ready.set(rate, m);
      return m;
    });
    halls.set(rate, p);
  }
  // without it they play in a dry room
  return p.catch((e) => { console.warn('hall missing', e); halls.delete(rate); });
}

/** The first half second of the hall: early reflections and the beginning of the reverberation. */
const SHORT = 0.5, shortened = new WeakMap<AudioBuffer, AudioBuffer>();
function short(ctx: BaseAudioContext, full: AudioBuffer): AudioBuffer {
  let b = shortened.get(full);
  if (!b) {
    b = ctx.createBuffer(full.numberOfChannels, Math.round(SHORT * full.sampleRate), full.sampleRate);
    for (let c = 0; c < full.numberOfChannels; c++) {
      const x = b.getChannelData(c);
      full.getChannelData(c).slice(0, x.length).forEach((y, i) => { x[i] = y * Math.min(1, (2 * (x.length - i)) / x.length); });
    }
    shortened.set(full, b);
  }
  return b;
}

/** Everybody in one place, for instruments that need no hall. */
export const dry = (out: AudioNode): Stage => () => out;

/** Builds the stage; a place is only set up when somebody plays there. */
export function stage(ctx: BaseAudioContext, out: AudioNode, voice: Voice, quality: Quality = 'full'): Stage {
  if (!hasHall(voice)) return dry(out);
  const all = ctx.createGain();
  all.gain.value = LEVEL;
  all.connect(out);
  const responses = ready.get(ctx.sampleRate), rooms = new Map<number, AudioNode>(), seats = new Map<SampleSet, AudioNode>();
  const room = (wanted: number): AudioNode | null => {
    const place = quality === 'full' ? wanted : MIDDLE.place;
    const have = rooms.get(place), response = responses?.get(place);
    if (have || !response) return have ?? null;
    const input = ctx.createConvolver(), wet = ctx.createGain();
    input.normalize = false;
    input.buffer = quality === 'light' ? short(ctx, response) : response;
    wet.gain.value = WET / STORED;
    input.connect(wet).connect(all);
    rooms.set(place, input);
    return input;
  };
  return (set) => {
    let seat = seats.get(set);
    if (!seat) {
      const { pan, place, warm } = SEATS[set] ?? MIDDLE, at = ctx.createStereoPanner(), hall = room(place);
      at.pan.value = pan;
      at.connect(all);
      if (hall) at.connect(hall);
      seat = at;
      if (warm) {
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 200;
        low.gain.value = warm;
        low.connect(at);
        seat = low;
      }
      seats.set(set, seat);
    }
    return seat;
  };
}

/** Browsers make a compressor's output louder by 0.6 of what it takes from a full signal; this takes it back. */
const MAKEUP = 10 ** ((-4 * (1 - 1 / 20) * 0.6) / 20);

/** Everything goes through here on its way to the speakers: a limiter that only acts on the rare highest peaks. */
export function output(ctx: BaseAudioContext, volume = 0.9): { input: AudioNode; gain: GainNode } {
  const limiter = ctx.createDynamicsCompressor(), gain = ctx.createGain(), back = ctx.createGain();
  limiter.threshold.value = -4;
  limiter.knee.value = 3;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.2;
  gain.gain.value = volume;
  back.gain.value = MAKEUP;
  gain.connect(limiter).connect(back).connect(ctx.destination);
  return { input: gain, gain };
}
