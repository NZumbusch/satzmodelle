// A backup of everything in one zip:
//   backup.json            meta, settings, attempts, dictations
//   units/<key>.zip        every unit (library packs, own exercises, edits, recordings), see units.ts
// Library packs inside are normal library zips, so the material can also be re-imported on its own.
import { BlobZip } from './zipwriter';
import { unzipStream, zipEntryNames } from './importer';
import type { Dictation } from './concerts';
import type { HearingRound } from './rounds';
import { allAttempts, allDictations, allRecordings, deleteAllData, allRounds, mergeStoredAttempts, mergeStoredListening } from './db';
import { exportUnit, importUnit, listLocalUnits } from './units';
import { toFile, type AttemptFile } from './attempt';
import { convertProgressFile, convertSettings, linkRecordings, type LegacyProgressFile } from './legacy';
import type { Attempt } from './types';

export interface BackupMeta {
  schema: 2;
  app: 'satzmodelle';
  version: string;
  createdAt: string;
  units: { key: string; name: string; updatedAt: string }[];
  attempts: AttemptFile;
  /** missing in backups made before concerts existed */
  dictations?: Dictation[];
  /** missing in backups made before rounds were stored */
  rounds?: HearingRound[];
  settings: Record<string, unknown>;
}

export interface BackupProgress { done: number; total: number; current: string }

const unitPath = (key: string) => `units/${encodeURIComponent(key)}.zip`;

export async function createBackup(settings: Record<string, unknown>, version: string, onProgress?: (p: BackupProgress) => void): Promise<Blob> {
  const units = await listLocalUnits({ recordings: true });
  const { drive: _drive, ...portable } = settings;
  void _drive;
  const meta: BackupMeta = {
    schema: 2, app: 'satzmodelle', version, createdAt: new Date().toISOString(),
    units: units.map((u) => ({ key: u.key, name: u.name, updatedAt: u.updatedAt })),
    attempts: toFile(await allAttempts()), dictations: await allDictations(), rounds: await allRounds(), settings: portable,
  };
  const z = new BlobZip();
  await z.add('backup.json', JSON.stringify(meta), true);
  for (const [i, u] of units.entries()) {
    onProgress?.({ done: i, total: units.length, current: u.name });
    await z.add(unitPath(u.key), await exportUnit(u.key));
  }
  onProgress?.({ done: units.length, total: units.length, current: '' });
  return z.finish();
}

export class BackupError extends Error {
  constructor(public code: 'notBackup' | 'newer' | 'incomplete') { super(code); }
}

/** Read and check the whole table of contents before anything is changed on the device. */
async function readMeta(blob: Blob): Promise<{ meta: BackupMeta; converted: boolean }> {
  const names = new Set(await zipEntryNames(blob).catch(() => { throw new BackupError('notBackup'); }));
  if (!names.has('backup.json')) throw new BackupError('notBackup');
  let raw: Record<string, unknown> | null = null;
  for await (const e of unzipStream(blob)) {
    if (e.path !== 'backup.json') continue;
    raw = JSON.parse(await e.data.text());
    break;
  }
  if (raw?.app !== 'satzmodelle') throw new BackupError('notBackup');
  let meta: BackupMeta, converted = false;
  if (raw.schema === 2) meta = raw as unknown as BackupMeta;
  else if (raw.schema === 1) {
    const { progress, ...rest } = raw as unknown as { progress: LegacyProgressFile } & Omit<BackupMeta, 'attempts' | 'schema'>;
    meta = { ...rest, schema: 2, attempts: toFile(convertProgressFile(progress)), settings: convertSettings(rest.settings ?? {}) };
    converted = true;
  } else throw new BackupError('newer');
  if (meta.units.some((u) => !names.has(unitPath(u.key)))) throw new BackupError('incomplete');
  return { meta, converted };
}

/**
 * Restore a backup. 'merge' keeps what is on the device (units in the backup replace the same ones,
 * attempts are merged); 'replace' deletes everything first. Returns the backup's settings.
 */
export async function restoreBackup(blob: Blob, mode: 'merge' | 'replace', onProgress?: (p: BackupProgress) => void, resetAt?: string): Promise<BackupMeta> {
  const { meta, converted } = await readMeta(blob);
  if (mode === 'replace') await deleteAllData();
  let done = 0;
  for await (const e of unzipStream(blob)) {
    const m = e.path.match(/^units\/(.+)\.zip$/);
    if (!m) continue;
    const key = decodeURIComponent(m[1]);
    onProgress?.({ done, total: meta.units.length, current: meta.units.find((u) => u.key === key)?.name ?? key });
    await importUnit(key, e.data);
    done++;
  }
  // restored on purpose: an earlier "reset progress" must not delete them again with the next sync
  const now = new Date().toISOString();
  const attempts: Attempt[] = meta.attempts.attempts.map((a) => (resetAt && a.updatedAt <= resetAt ? { ...a, updatedAt: now } : a));
  await mergeStoredAttempts(attempts);
  // the same for dictations deleted one by one
  const gone = new Set((await allDictations()).filter((d) => d.deleted).map((d) => d.id));
  await mergeStoredListening({
    dictations: (meta.dictations ?? []).map((d) => ((resetAt && d.updatedAt <= resetAt) || (gone.has(d.id) && !d.deleted) ? { ...d, updatedAt: now } : d)),
    rounds: (meta.rounds ?? []).map((r) => (resetAt && r.updatedAt <= resetAt ? { ...r, updatedAt: now } : r)),
  });
  if (converted) await mergeStoredAttempts(linkRecordings(await allAttempts(), await allRecordings()));
  onProgress?.({ done, total: done, current: '' });
  return meta;
}

export function backupFileName(d = new Date()) {
  return `satzmodelle-sicherung-${d.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.zip`;
}
