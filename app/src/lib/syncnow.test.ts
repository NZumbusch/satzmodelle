// The whole sync as the app runs it, with a simulated Drive: what an update finds there must stay.
import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { newDictation } from './concerts';
import { allAttempts, allDictations, allRounds, putAttempts, putDictations, putRounds } from './db';
import { attempt } from './testing';

vi.mock('./native', () => ({ isNative: () => true, DriveAuth: { authorize: async () => ({ accessToken: 'tok' }), info: async () => null, signOut: async () => {} } }));
vi.mock('./media', () => ({ forgetUrls: () => {} }));
vi.mock('./sources', () => ({ forgetScores: () => {} }));
import { settings } from './state.svelte';
import { syncNow, syncUi } from './sync.svelte';

it('keeps old files and old dictations, also after an earlier reset, and even if the new file fails', async () => {
  const reset = '2026-12-20T10:00:00.000Z', early = '2026-12-10T10:00:00.000Z', late = '2026-12-25T10:00:00.000Z';
  const files = new Map<string, { name: string; body: string }>([
    ['att', { name: 'attempts.json', body: JSON.stringify({ schema: 2, updatedAt: late, resetAt: reset, attempts: [attempt('remote', late)] }) }],
    ['bak', { name: 'backup-1.zip', body: 'backup' }], ['unit', { name: 'unit-pack:1.zip', body: 'unit' }],
  ]);
  const deleted: string[] = [];
  let failing = false, n = 0;
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = decodeURIComponent(input), method = init?.method ?? 'GET', id = url.split('/files/')[1]?.split('?')[0];
    if (failing && (url.includes('listening.json') || files.get(id ?? '')?.name === 'listening.json')) return new Response('no', { status: 500 });
    if (method === 'GET' && !id) return new Response(JSON.stringify({ files: [...files].filter(([, x]) => x.name === url.match(/name='([^']+)'/)![1]).map(([i]) => ({ id: i })) }));
    if (method === 'GET') return new Response(files.get(id)!.body);
    if (method === 'DELETE') { deleted.push(id); files.delete(id); return new Response(null, { status: 204 }); }
    if (method === 'POST') {
      const [, meta, body] = String(init?.body).split('\r\n\r\n');
      files.set(`n${++n}`, { name: JSON.parse(meta.split('\r\n--')[0]).name, body: body.split('\r\n--')[0] });
      return new Response(`{"id":"n${n}"}`);
    }
    files.get(id)!.body = String(init?.body);
    return new Response('{}');
  });
  settings.drive.enabled = true;
  await putAttempts([attempt('local', late)]);
  await putDictations([{ ...newDictation({ id: 'K', title: 'K' } as never, { full: 1, part: 1 }, 'early', new Date(early)), endedAt: early }]);

  failing = true;
  await syncNow();
  expect(syncUi.error).toContain('500');
  expect((await allAttempts()).map((a) => a.id).sort()).toEqual(['local', 'remote']);
  expect(await allDictations()).toHaveLength(1);

  failing = false;
  await putRounds([{ id: 'r', kind: 'bass', level: 'easy', startedAt: late, endedAt: late, updatedAt: late, of: 10, n: 10, ok: 9, items: [] }]);
  await syncNow();
  expect(syncUi.error).toBe('');
  expect((await allDictations()).map((d) => d.id)).toEqual(['early']);
  expect(await allRounds()).toHaveLength(1);
  expect(JSON.parse(files.get('att')!.body).attempts.map((a: { id: string }) => a.id).sort()).toEqual(['local', 'remote']);
  expect([files.get('bak')!.body, files.get('unit')!.body, deleted]).toEqual(['backup', 'unit', []]);
  expect([...files.values()].map((x) => x.name).sort()).toEqual(['attempts.json', 'backup-1.zip', 'listening.json', 'unit-pack:1.zip']);
});
