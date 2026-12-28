// Sync of the attempts with the hidden Google Drive app folder (scope drive.appdata: the app cannot see
// any other file in the user's Drive, and the user does not see these files in the Drive UI).
// Only attempts and piece details are in this file - never library content.
import { canonical, mergeFiles, sameAttempt, toFile, type AttemptFile } from './attempt';
import { convertProgressFile, isLegacyProgressFile } from './legacy';
import { listeningFile, mergeListening, type ListeningFile } from './rounds';
import type { Attempt } from './types';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
export const FILE_NAME = 'attempts.json';
/** Dictations and listening rounds. A file of its own, so that app versions before it leave it alone. */
export const LISTENING_FILE = 'listening.json';
/** Written by app versions before attempts. Taken over, then renamed; the name must differ from
    FILE_NAME because an old version replaces a file it does not understand. */
export const LEGACY_FILE = 'progress.json';
export const LEGACY_ARCHIVE = 'progress-v1-archive.json';

export type Fetch = typeof fetch;

export class DriveError extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}

async function call(f: Fetch, token: string, url: string, init: RequestInit = {}) {
  const r = await f(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new DriveError(r.status, `${r.status} ${await r.text().catch(() => '')}`.slice(0, 200));
  return r;
}

export async function findFiles(f: Fetch, token: string, name: string): Promise<string[]> {
  const q = encodeURIComponent(`name='${name}' and trashed=false`);
  const r = await call(f, token, `${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`);
  const j = (await r.json()) as { files?: { id: string }[] };
  return (j.files ?? []).map((x) => x.id);
}

async function readJson(f: Fetch, token: string, id: string): Promise<unknown> {
  const r = await call(f, token, `${API}/files/${id}?alt=media`);
  try { return await r.json(); } catch { return null; }
}

async function download(f: Fetch, token: string, id: string): Promise<AttemptFile | null> {
  const j = (await readJson(f, token, id)) as AttemptFile | null;
  if (j && typeof j.schema === 'number' && j.schema > 2) throw new NewerFormat();
  return j && j.schema === 2 && Array.isArray(j.attempts) ? j : null;
}

/** Another device already uses a newer version of the app: do not touch its data. */
export class NewerFormat extends Error {
  constructor() { super('newer format'); }
}

async function rename(f: Fetch, token: string, id: string, name: string) {
  await call(f, token, `${API}/files/${id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
  });
}

async function upload(f: Fetch, token: string, id: string | null, name: string, data: unknown): Promise<string> {
  const body = JSON.stringify(data);
  if (id) {
    await call(f, token, `${UPLOAD}/files/${id}?uploadType=media`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body,
    });
    return id;
  }
  const boundary = 'sm' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' });
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const r = await call(f, token, `${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart,
  });
  return ((await r.json()) as { id: string }).id;
}

const same = (a: AttemptFile, b: AttemptFile) =>
  a.resetAt === b.resetAt && a.attempts.length === b.attempts.length && a.attempts.every((x, i) => sameAttempt(x, b.attempts[i]));

export interface SyncResult { attempts: Attempt[]; resetAt?: string; uploaded: boolean; converted: boolean }

/** One sync round: download, merge with local, upload if anything changed. Returns the merged attempts. */
export async function syncAttempts(f: Fetch, token: string, local: Attempt[], resetAt?: string): Promise<SyncResult> {
  const [id, ...extra] = await findFiles(f, token, FILE_NAME);
  const remote = id ? await download(f, token, id) : null;
  let merged = toFile(local, resetAt);
  if (remote) merged = mergeFiles(merged, remote);
  // two devices may have created the file at the same moment
  for (const x of extra) {
    const other = await download(f, token, x);
    if (other) merged = mergeFiles(merged, other);
  }
  // data of an app version before attempts, also if such a device is still in use
  const old: string[] = [];
  for (const x of await findFiles(f, token, LEGACY_FILE)) {
    const j = await readJson(f, token, x);
    if (!isLegacyProgressFile(j)) continue;
    merged = mergeFiles(merged, { schema: 2, updatedAt: j.updatedAt ?? '', resetAt: j.resetAt, attempts: convertProgressFile(j) });
    old.push(x);
  }
  const uploaded = !remote || !same(remote, merged);
  if (uploaded) await upload(f, token, id ?? null, FILE_NAME, merged);
  // only now that everything is safely in the new file
  for (const x of extra) await deleteFile(f, token, x);
  for (const x of old) await rename(f, token, x, LEGACY_ARCHIVE);
  return { attempts: merged.attempts, resetAt: merged.resetAt, uploaded, converted: old.length > 0 };
}

/** The same for dictations and listening rounds. */
export async function syncListening(f: Fetch, token: string, local: ListeningFile): Promise<ListeningFile> {
  const [id, ...extra] = await findFiles(f, token, LISTENING_FILE);
  const read = async (x: string) => {
    const j = (await readJson(f, token, x)) as ListeningFile | null;
    if (j && typeof j.schema === 'number' && j.schema > 1) throw new NewerFormat();
    return j && Array.isArray(j.dictations) && Array.isArray(j.rounds) ? j : null;
  };
  const remote = id ? await read(id) : null;
  let merged = listeningFile(local.dictations, local.rounds, local.resetAt);
  if (remote) merged = mergeListening(merged, remote);
  for (const x of extra) {
    const other = await read(x);
    if (other) merged = mergeListening(merged, other);
  }
  if (remote ? canonical(remote) !== canonical(merged) : merged.dictations.length || merged.rounds.length) await upload(f, token, id ?? null, LISTENING_FILE, merged);
  for (const x of extra) await deleteFile(f, token, x);
  return merged;
}

/* ---------------------------------------------------------------- generic app-folder files */

export interface DriveFile { id: string; name: string; size?: string; appProperties?: Record<string, string>; modifiedTime?: string }

export async function listFiles(f: Fetch, token: string, query = 'trashed=false'): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken = '';
  do {
    const url = `${API}/files?spaces=appDataFolder&pageSize=1000&q=${encodeURIComponent(query)}` +
      `&fields=nextPageToken,files(id,name,size,appProperties,modifiedTime)${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const j = (await (await call(f, token, url)).json()) as { files?: DriveFile[]; nextPageToken?: string };
    out.push(...(j.files ?? []));
    pageToken = j.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

export async function downloadBlob(f: Fetch, token: string, id: string): Promise<Blob> {
  return (await call(f, token, `${API}/files/${id}?alt=media`)).blob();
}

export async function deleteFile(f: Fetch, token: string, id: string) {
  await call(f, token, `${API}/files/${id}`, { method: 'DELETE' });
}

const CHUNK = 8 * 1024 * 1024; // multiple of 256 KiB, as Drive requires

/** Resumable upload in chunks (works for hundreds of MB, reports progress). Creates or replaces. */
export async function uploadBlob(
  f: Fetch, token: string,
  o: { id?: string; name: string; appProperties: Record<string, string>; blob: Blob; mime?: string; onProgress?: (sent: number, total: number) => void },
): Promise<string> {
  const mime = o.mime ?? 'application/zip';
  const meta = o.id ? { appProperties: o.appProperties } : { name: o.name, parents: ['appDataFolder'], mimeType: mime, appProperties: o.appProperties };
  const start = await call(f, token, o.id ? `${UPLOAD}/files/${o.id}?uploadType=resumable&fields=id` : `${UPLOAD}/files?uploadType=resumable&fields=id`, {
    method: o.id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(o.blob.size) },
    body: JSON.stringify(meta),
  });
  const session = start.headers.get('Location');
  if (!session) throw new DriveError(0, 'no upload session');
  const total = o.blob.size;
  if (total === 0) {
    const r = await f(session, { method: 'PUT', headers: { 'Content-Range': 'bytes */0' }, body: new Blob([]) });
    if (!r.ok) throw new DriveError(r.status, 'upload failed');
    return ((await r.json()) as { id: string }).id;
  }
  let sent = 0;
  for (;;) {
    const end = Math.min(total, sent + CHUNK);
    const r = await f(session, { method: 'PUT', headers: { 'Content-Range': `bytes ${sent}-${end - 1}/${total}` }, body: o.blob.slice(sent, end) });
    if (r.status === 308) {
      const range = r.headers.get('Range'); // "bytes=0-1234"
      sent = range ? Number(range.split('-')[1]) + 1 : end;
      o.onProgress?.(sent, total);
      continue;
    }
    if (!r.ok) throw new DriveError(r.status, `upload failed ${r.status}`);
    o.onProgress?.(total, total);
    return ((await r.json()) as { id: string }).id;
  }
}
