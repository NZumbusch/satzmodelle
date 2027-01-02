import 'fake-indexeddb/auto';
import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allSounds, deleteAllData } from './db';
import { choosePiano, loadInstrument } from './sampler';
import { importSound, isSoundZip } from './sounds';

const zip = (files: Record<string, string>) => new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))) as BlobPart]);
const about = (id: string) => JSON.stringify({ format: 1, id, name: id.toUpperCase() });
/** "decodes" a file to its size */
const ctx = { decodeAudioData: async (b: ArrayBuffer) => ({ length: b.byteLength, numberOfChannels: 1 }) } as unknown as BaseAudioContext;
const notes = async () => (await loadInstrument('piano', ctx)).parts.piano!.samples?.map((s) => s.midi);

describe('piano sounds of one\'s own', () => {
  beforeEach(async () => { await deleteAllData(); choosePiano(''); });
  it('are stored from a zip, and only from a complete one', async () => {
    const good = zip({ 'sound.json': about('a'), '60.mp3': 'x', '48.mp3': 'yy', 'readme.txt': '' });
    expect(await isSoundZip(good)).toBe(true);
    expect(await isSoundZip(zip({ 'library.json': '{}' }))).toBe(false);
    await importSound(good);
    await expect(importSound(zip({ 'sound.json': about('b') }))).rejects.toThrow();
    await expect(importSound(zip({ 'sound.json': '{"format":2,"id":"c","name":"c"}', '60.mp3': 'x' }))).rejects.toThrow();
    expect((await allSounds()).map((s) => [s.id, s.name, s.bytes, s.notes.map((n) => n.midi)])).toEqual([['a', 'A', 3, [48, 60]]]);
  });
  it('bring recordings of softer strokes, if they are there', async () => {
    const files = { '60.mp3': 'x', '60-1.mp3': 'xxx', '48-2.mp3': 'xx' }, pack = (touch: unknown) => zip({ 'sound.json': JSON.stringify({ format: 1, id: 'a', name: 'A', touch }), ...files });
    await importSound(pack([0.5, 0.85]));
    choosePiano('a');
    const p = (await loadInstrument('piano', ctx)).parts.piano!;
    expect([p.samples!.map((s) => s.midi), p.softer!.map((x) => [x.below, x.samples.map((s) => [s.midi, s.buffer.length])])]).toEqual([[60], [[0.5, [[60, 3]]], [0.85, [[48, 2]]]]]);
    // not all of them: none
    for (const bad of [[0.5, 0.7, 0.9], 'x', undefined]) expect((await importSound(pack(bad))).touch).toBeUndefined();
    await expect(importSound(zip({ 'sound.json': about('b'), '60-1.mp3': 'x' }))).rejects.toThrow();
  });
  it('play when chosen; a missing one is replaced by the piano of the app', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(1)));
    await importSound(zip({ 'sound.json': about('a'), '60.mp3': 'x' }));
    const usual = await notes();
    expect(usual!.length).toBeGreaterThan(20);
    choosePiano('a');
    expect(await notes()).toEqual([60]);
    await importSound(zip({ 'sound.json': JSON.stringify({ format: 1, id: 'r', name: 'R', release: 9, tuning: 'vallotti' }), '60.mp3': 'x' }));
    choosePiano('r');
    expect((await loadInstrument('piano', ctx)).parts.piano).toMatchObject({ release: 0.4, uneven: true });
    choosePiano('gone');
    expect(await notes()).toEqual(usual);
    // chosen while the other one still loads
    choosePiano('a');
    const slow = loadInstrument('piano', ctx);
    choosePiano('');
    await slow;
    expect(await notes()).toEqual(usual);
    vi.unstubAllGlobals();
  });
});
