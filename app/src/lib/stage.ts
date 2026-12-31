// Where the players sit and the hall they play in. The halls are real: impulse responses recorded with a loudspeaker on
// each of several places of the stage (public/samples/README.md), of the concert hall in Detmold, of the chamber hall of the
// violin museum in Cremona and of a baroque church there.
import type { SampleSet } from './sampledata';
import type { Quality } from './quality';
import { roomOf, tuneOf, type Hall, type Room, type Tune } from './room';
import type { Voice } from './sampler';

/** The place where an instrument sounds; `desk`: further players of a group beside the first ones, null where the device is too slow for them. */
export type Stage = (set: SampleSet, desk?: number) => AudioNode | null;

/** From left (-1) to right (1) as the audience sees it, and the measured place on the stage. First and second violins sit opposite each other, as was usual. */
const SEATS: Partial<Record<SampleSet, { pan: number; place: number; /** dB below 200 Hz, for a recording made close to the strings */ warm?: number }>> = {
  violin1: { pan: -0.6, place: 1 },
  solo: { pan: -0.3, place: 2 }, flute: { pan: -0.3, place: 2 }, recorder: { pan: -0.3, place: 2 },
  cello: { pan: 0.05, place: 6 }, solocello: { pan: 0.2, place: 6, warm: 5 }, violone: { pan: 0.1, place: 7 },
  harpsichord: { pan: 0, place: 6 }, italian: { pan: 0, place: 6 }, lute: { pan: 0.15, place: 7 }, positive: { pan: 0.1, place: 7 },
  viola: { pan: 0.3, place: 3 }, bassoon: { pan: 0.35, place: 8 }, violin2: { pan: 0.6, place: 4 },
};
/** The usual seating of today: all violins on the left, the low strings on the right. */
const TOGETHER: Partial<Record<SampleSet, { pan: number; place: number }>> = {
  violin2: { pan: -0.25, place: 2 }, viola: { pan: 0.25, place: 3 }, cello: { pan: 0.55, place: 4 }, violone: { pan: 0.7, place: 8 }, bassoon: { pan: 0.4, place: 8 },
};
const MIDDLE = { pan: 0, place: 6, warm: undefined };
/** The places on the stage in Detmold, from which the others take the nearest file; `loud`: the files are so much louder than they sound, for precision; `level`: makes all halls about equally loud; `much`: how much of the hall is heard, `low` and `body`: dB below 200 Hz of the hall alone and of everything. The church as it was measured blurs the bass, so less of it is heard. */
export const FILES: Record<Hall, { folder: string; at: Record<number, string>; loud: number; level: number; much: number; low: number; body: number }> = {
  concert: { folder: 'hall', at: { 1: '1', 2: '2', 3: '3', 4: '4', 6: '6', 7: '7', 8: '8' }, loud: 6, level: 1.05, much: 1, low: 0, body: 0.7 },
  chamber: { folder: 'hall/chamber', at: { 1: '1', 2: '2', 3: '3', 4: '4', 6: '0', 7: '3', 8: '4' }, loud: 3, level: 1.1, much: 1, low: 0, body: 0.7 },
  church: { folder: 'hall/church', at: { 1: 'L', 2: 'L', 3: 'R', 4: 'R', 6: 'C', 7: 'C', 8: 'R' }, loud: 3, level: 1.4, much: 0.55, low: -4, body: 3.5 },
};
/** The hall compared with the instruments themselves, heard from the first rows or from further back, where the players also seem closer together. */
const HEARD: Record<Room['from'], { wet: number; wide: number; level: number }> = { near: { wet: 0.68, wide: 1, level: 1 }, far: { wet: 0.95, wide: 0.7, level: 0.72 } };
/** How far the desks of a group sit apart. */
const APART = 0.15;
/**
 * The tone of the whole, by comparison with eleven recorded concertos: the samples were recorded close, so they have less
 * body and more edge than an orchestra in a hall.
 */
const LOW = 180;
const TONE: [type: BiquadFilterType, hertz: number, db: number, q: number][] = [['lowshelf', LOW, 3, 0.7], ['peaking', 260, 2, 0.8], ['peaking', 750, -2, 1], ['peaking', 1400, -2.5, 0.7], ['highshelf', 5000, 3.5, 0.7]];
/** Leaves room for the peaks of a whole orchestra. */
const LEVEL = 0.6;

/** Only the strings and the ensemble play in the hall. */
export const hasHall = (voice: Voice) => voice === 'strings' || voice === 'ensemble';

/** The files of a hall at one sample rate, which has to be that of the context that uses them. */
type Responses = Map<string, AudioBuffer>;
const halls = new Map<string, Promise<Responses>>(), ready = new Map<string, Responses>(), nameOf = (ctx: BaseAudioContext, hall: Hall) => `${hall} ${ctx.sampleRate}`;
export const hallReady = (ctx: BaseAudioContext, hall: Hall) => ready.has(nameOf(ctx, hall));
export function loadHall(ctx: BaseAudioContext, hall: Hall): Promise<unknown> {
  const name = nameOf(ctx, hall), { folder, at } = FILES[hall];
  let p = halls.get(name);
  if (!p) {
    const one = async (file: string) => {
      const r = await fetch(`samples/${folder}/${file}.flac`);
      if (!r.ok) throw new Error(`${r.status}`);
      return [file, await ctx.decodeAudioData(await r.arrayBuffer())] as const;
    };
    p = Promise.all([...new Set(Object.values(at))].map(one)).then((x) => {
      const m = new Map(x);
      ready.set(name, m);
      return m;
    });
    halls.set(name, p);
  }
  // without it they play in a dry room
  return p.catch((e) => { console.warn('hall missing', e); halls.delete(name); });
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

/**
 * What the floor and the desks near the players throw back in the first 30 ms, different for each ear. Panned instruments
 * alone reach both ears with the same sound; in recordings left and right have less in common. Only one for the whole stage.
 */
const NEAR = { much: 0.9, count: 24, from: 0.0015, to: 0.0285, fades: 0.012 }, floors = new Map<number, AudioBuffer>();
function floor(ctx: BaseAudioContext): AudioBuffer {
  const known = floors.get(ctx.sampleRate);
  if (known) return known;
  const b = ctx.createBuffer(2, Math.round(0.03 * ctx.sampleRate), ctx.sampleRate), whole = Math.sqrt(1 + NEAR.much ** 2);
  let seed = 5;
  const next = () => (seed = (seed * 16807) % 2147483647);
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c);
    for (let i = 0; i < NEAR.count; i++) {
      const t = NEAR.from + ((NEAR.to - NEAR.from) * (i + next() / 2147483647)) / NEAR.count;
      x[Math.round(t * ctx.sampleRate)] += (next() % 2 ? 1 : -1) * Math.exp(-t / NEAR.fades);
    }
    const loud = Math.sqrt(x.reduce((a, y) => a + y * y, 0));
    x.forEach((y, i) => { x[i] = (y * NEAR.much) / loud / whole; });
    x[0] = 1 / whole;
  }
  floors.set(ctx.sampleRate, b);
  return b;
}

/** Everybody in one place, for instruments that need no hall. */
export const dry = (out: AudioNode): Stage => (_, desk = 0) => (desk ? null : out);

/** Builds the stage; a place is only set up when somebody plays there. */
export function stage(ctx: BaseAudioContext, out: AudioNode, voice: Voice, quality: Quality = 'full', where: Room = roomOf(), tune: Tune = tuneOf(where.hall)): Stage {
  if (!hasHall(voice)) return dry(out);
  const all = ctx.createGain();
  all.gain.value = LEVEL * FILES[where.hall].level * HEARD[where.from].level;
  TONE.reduce<AudioNode>((from, [type, hertz, db, q]) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hertz;
    f.gain.value = db + (hertz === LOW ? FILES[where.hall].body : 0);
    f.Q.value = q;
    return from.connect(f);
  }, all).connect(out);
  const direct = ctx.createConvolver();
  direct.normalize = false;
  direct.channelCount = 2;
  direct.channelCountMode = 'explicit';
  direct.buffer = floor(ctx);
  direct.connect(all);
  const responses = ready.get(nameOf(ctx, where.hall)), { at: files, loud, much: share, low } = FILES[where.hall], { wet: much, wide } = HEARD[where.from], rooms = new Map<string, AudioNode>(), seats = new Map<string, AudioNode>();
  const room = (wanted: number): AudioNode | null => {
    const file = files[quality === 'full' ? wanted : MIDDLE.place];
    const have = rooms.get(file), response = responses?.get(file);
    if (have || !response) return have ?? null;
    const input = ctx.createConvolver(), wet = ctx.createGain();
    input.normalize = false;
    input.buffer = quality === 'light' ? short(ctx, response) : response;
    wet.gain.value = (much * share * tune.wet) / 100 / loud;
    input.connect(wet);
    if (low) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowshelf';
      f.frequency.value = 250;
      f.gain.value = low;
      wet.connect(f).connect(all);
    } else wet.connect(all);
    rooms.set(file, input);
    return input;
  };
  return (set, desk = 0) => {
    if (desk && quality !== 'full') return null;
    const id = `${set} ${desk}`;
    let seat = seats.get(id);
    if (!seat) {
      const { pan, place, warm } = { ...(SEATS[set] ?? MIDDLE), ...(where.seats === 'together' ? TOGETHER[set] : {}) }, at = ctx.createStereoPanner(), hall = room(place);
      at.pan.value = Math.max(-1, Math.min(1, wide * pan + (desk % 2 ? 1 : -1) * Math.ceil(desk / 2) * APART));
      at.connect(direct);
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
      seats.set(id, seat);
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
