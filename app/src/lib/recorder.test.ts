import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mic, TakeRecorder } from './recorder.svelte';

let open = 0; // live microphone streams
let calls = 0;
let last: FakeRecorder | null = null;

class FakeRecorder {
  static isTypeSupported = () => true;
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { last = this; }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    setTimeout(() => { this.ondataavailable?.({ data: new Blob(['x']) }); this.onstop?.(); }, 5);
  }
}
function stream() {
  open++;
  const track = { onended: null as null | (() => void), stop() { open--; } };
  return { getTracks: () => [track], getAudioTracks: () => [track], track };
}
let current: ReturnType<typeof stream>;
const getUserMedia = vi.fn(async () => { calls++; await new Promise((r) => setTimeout(r, 5)); current = stream(); return current; });

beforeEach(() => {
  open = calls = 0;
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
});
afterEach(() => vi.unstubAllGlobals());

const make = () => { let n = 0; return new TakeRecorder('S1', () => ++n); };

describe('TakeRecorder', () => {
  it('records takes, selects the newest, numbers stay after discarding', async () => {
    const r = make();
    await r.start();
    expect([r.state, mic.busy, open]).toEqual(['recording', true, 1]);
    await r.stop();
    expect([r.state, mic.busy, open]).toEqual(['idle', false, 0]);
    await r.start(); await r.stop();
    expect(r.takes.map((t) => t.n)).toEqual([1, 2]);
    expect(r.take?.n).toBe(2);
    r.discard(r.selected!);
    expect(r.take?.n).toBe(1);
    await r.start(); await r.stop();
    expect(r.takes.map((t) => t.n)).toEqual([1, 3]);
  });
  it('a double tap opens the microphone once', async () => {
    const r = make();
    await Promise.all([r.start(), r.start()]);
    expect([calls, open]).toEqual([1, 1]);
    await r.stop();
    expect(open).toBe(0);
  });
  it('leaving releases the microphone, also while permission is being asked', async () => {
    const r = make();
    const p = r.start();
    r.dispose();
    await p;
    expect([open, mic.busy]).toEqual([0, false]);
    const q = make();
    await q.start();
    q.dispose();
    await new Promise((x) => setTimeout(x, 20));
    expect([open, mic.busy, q.takes.length]).toEqual([0, false, 0]);
  });
  it('refused, missing and broken microphones', async () => {
    const r = make();
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotAllowedError' }));
    await r.start();
    expect([r.state, r.unavailable, mic.busy]).toEqual(['denied', true, false]);
    await r.start(); // allowed in the meantime
    expect(r.state).toBe('recording');
    last!.onerror!();
    expect([r.state, open, mic.busy]).toEqual(['failed', 0, false]);
    vi.stubGlobal('MediaRecorder', undefined);
    const q = make();
    await q.start();
    expect(q.state).toBe('unsupported');
  });
  it('keeps the take when the microphone is taken away', async () => {
    const r = make();
    await r.start();
    current.track.onended!();
    await new Promise((x) => setTimeout(x, 20));
    expect([r.state, r.takes.length]).toEqual(['idle', 1]);
  });
});
