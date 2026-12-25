import { describe, expect, it } from 'vitest';
import { FILE_NAME, LEGACY_ARCHIVE, LEGACY_FILE, NewerFormat, syncAttempts, type Fetch } from './drive';
import { attempt } from './testing';

/** A tiny Drive: names, contents, and the calls made. */
function mockDrive() {
  const files = new Map<string, { name: string; body: string }>();
  const calls: string[] = [];
  let n = 0;
  const f: Fetch = async (input, init) => {
    const url = decodeURIComponent(String(input));
    const method = init?.method ?? 'GET';
    const id = url.split('/files/')[1]?.split('?')[0];
    calls.push(`${method} ${url.split('?')[0]}`);
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    if (method === 'GET' && !id) {
      const name = url.match(/name='([^']+)'/)![1];
      return new Response(JSON.stringify({ files: [...files].filter(([, x]) => x.name === name).map(([i]) => ({ id: i })) }));
    }
    if (method === 'GET') return new Response(files.get(id)!.body);
    if (method === 'DELETE') { files.delete(id); return new Response(null, { status: 204 }); }
    if (method === 'POST') {
      const [, meta, body] = String(init?.body).split('\r\n\r\n');
      files.set(`f${++n}`, { name: JSON.parse(meta.split('\r\n--')[0]).name, body: body.split('\r\n--')[0] });
      return new Response(JSON.stringify({ id: `f${n}` }));
    }
    if (url.includes('uploadType')) files.get(id)!.body = String(init?.body);
    else files.get(id)!.name = JSON.parse(String(init?.body)).name;
    return new Response('{}');
  };
  const put = (id: string, name: string, x: unknown) => files.set(id, { name, body: JSON.stringify(x) });
  const names = () => [...files.values()].map((x) => x.name).sort();
  return { f, files, calls, put, names };
}
const old = (at: string, modelId = 'S1') => ({
  schema: 1, updatedAt: at, entries: { [modelId]: { info: { title: 'T', category: '01.1' }, attempts: [{ at, rating: 'yes', hintsUsed: 1 }] } },
});

describe('syncAttempts (mock Drive)', () => {
  it('creates the file, then merges a second device without losing anything', async () => {
    const d = mockDrive();
    const r1 = await syncAttempts(d.f, 'tok', [attempt('a1', '2026-01-01T10:00:00.000Z')]);
    expect(r1.uploaded).toBe(true);
    const r2 = await syncAttempts(d.f, 'tok', [attempt('a2', '2026-01-05T10:00:00.000Z')]);
    expect(r2.attempts.map((a) => a.id)).toEqual(['a1', 'a2']);
    const before = d.calls.length;
    const r3 = await syncAttempts(d.f, 'tok', r2.attempts);
    expect(r3.uploaded).toBe(false);
    expect(d.calls.slice(before).every((c) => c.startsWith('GET'))).toBe(true);
    expect(d.names()).toEqual([FILE_NAME]);
  });
  it('keeps running attempts on the device', async () => {
    const d = mockDrive();
    const r = await syncAttempts(d.f, 'tok', [attempt('a1', '2026-01-01T10:00:00.000Z', { state: 'practising', rating: undefined })]);
    expect(r.attempts).toEqual([]);
  });
  it('takes over progress.json, archives it, and does so again if an old device writes a new one', async () => {
    const d = mockDrive();
    d.put('old1', LEGACY_FILE, old('2026-11-20T10:00:00.000Z'));
    const r1 = await syncAttempts(d.f, 'tok', []);
    expect(r1).toMatchObject({ converted: true, uploaded: true });
    expect(r1.attempts).toHaveLength(1);
    expect(d.names()).toEqual([FILE_NAME, LEGACY_ARCHIVE].sort());
    // the old app does not find its file and creates it again, with one more rating
    const j = old('2026-11-20T10:00:00.000Z');
    j.entries.S1.attempts.push({ at: '2026-11-21T10:00:00.000Z', rating: 'yes', hintsUsed: 0 });
    d.put('old2', LEGACY_FILE, j);
    const r2 = await syncAttempts(d.f, 'tok', r1.attempts);
    expect(r2.attempts.map((a) => a.endedAt)).toEqual(['2026-11-20T10:00:00.000Z', '2026-11-21T10:00:00.000Z']);
  });
  it('does not archive the old file when the upload fails', async () => {
    const d = mockDrive();
    d.put('old1', LEGACY_FILE, old('2026-11-20T10:00:00.000Z'));
    const broken: Fetch = async (u, i) => (i?.method === 'POST' ? new Response('', { status: 500 }) : d.f(u, i));
    await expect(syncAttempts(broken, 'tok', [])).rejects.toThrow();
    expect(d.names()).toEqual([LEGACY_FILE]);
  });
  it('merges two files created at the same moment', async () => {
    const d = mockDrive();
    const file = (id: string, at: string) => ({ schema: 2, updatedAt: at, attempts: [attempt(id, at)] });
    d.put('x', FILE_NAME, file('a1', '2026-01-01T10:00:00.000Z'));
    d.put('y', FILE_NAME, file('a2', '2026-01-02T10:00:00.000Z'));
    const r = await syncAttempts(d.f, 'tok', []);
    expect(r.attempts.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(d.names()).toEqual([FILE_NAME]);
  });
  it('leaves the data of a newer app version alone', async () => {
    const d = mockDrive();
    d.put('x', FILE_NAME, { schema: 3 });
    await expect(syncAttempts(d.f, 'tok', [])).rejects.toBeInstanceOf(NewerFormat);
  });
});
