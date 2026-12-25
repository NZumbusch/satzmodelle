// The only place that knows the data formats before "attempts" (database 1-3, backup schema 1,
// Drive file progress.json, settings v1). Everything is converted once, on the way in:
//   db.ts      database upgrade          backup.ts  restoring an old backup
//   drive.ts   progress.json             state.svelte.ts  settings
// Ids are derived from the old data, so converting the same data twice (two devices, a backup) gives
// the same attempts and never duplicates.
import type { Attempt, HintId, PieceInfo, Rating, Recording } from './types';

export interface LegacyRating { at: string; rating: Rating; hintsUsed?: number }
export interface LegacyProgress { id: string; info?: PieceInfo; attempts: LegacyRating[] }
export interface LegacyHistory {
  id: string; modelId: string; info?: PieceInfo; startedAt: string; endedAt?: string;
  outcome: Rating | 'skipped' | 'abandoned' | 'open'; hintsUsed: number; plays?: number; timerMin?: number; exam?: boolean; srs?: boolean;
}
/** progress.json in Drive, and "progress" in a backup of schema 1 */
export interface LegacyProgressFile {
  schema: 1; updatedAt?: string; resetAt?: string;
  entries: Record<string, { info?: PieceInfo; attempts: LegacyRating[] }>;
  history?: LegacyHistory[];
}
export type RecordingMeta = Pick<Recording, 'id' | 'modelId' | 'at' | 'duration'>;

/** The old statistics charged 0.06 per hint, whatever it was: the same in points. */
const POINTS_PER_HINT = 6;
/** rating and history entry of the same exercise were written right after each other */
const SAME_MS = 5000;
const MIN = 60 * 1000;

/** id of an attempt that was only a rating, without a history entry */
export const ratingId = (modelId: string, at: string) => `a-${modelId}-${at}`;
const isRatingOnly = (a: Attempt) => a.id === ratingId(a.modelId, a.startedAt);

const ms = (iso: string) => Date.parse(iso);

function help(count: number) {
  return { hints: count ? null : [] as HintId[], hintCount: count, help: count * POINTS_PER_HINT };
}

function fromHistory(h: LegacyHistory, r: LegacyRating | undefined, info: PieceInfo): Attempt {
  const rated = h.outcome === 'yes' || h.outcome === 'partly' || h.outcome === 'no';
  const endedAt = r?.at ?? h.endedAt;
  return {
    id: h.id, modelId: h.modelId, info, startedAt: h.startedAt, ...(endedAt ? { endedAt } : {}),
    state: rated ? 'rated' : h.outcome === 'skipped' ? 'skipped' : 'abandoned',
    ...(rated ? { rating: h.outcome as Rating } : {}),
    ...help(r?.hintsUsed ?? h.hintsUsed ?? 0),
    playCount: h.plays ?? 0, takeCount: 0, recordingIds: [],
    conditions: { plays: 0, timerMin: h.timerMin ?? 0, timerAllow: 'none' },
    kind: h.exam || h.timerMin ? 'exam' : h.srs ? 'today' : 'free',
    updatedAt: endedAt ?? h.startedAt,
  };
}

function fromRating(modelId: string, r: LegacyRating, info: PieceInfo): Attempt {
  return {
    id: ratingId(modelId, r.at), modelId, info, startedAt: r.at, endedAt: r.at, state: 'rated', rating: r.rating,
    ...help(r.hintsUsed ?? 0), playCount: 0, takeCount: 0, recordingIds: [],
    conditions: { plays: 0, timerMin: 0, timerAllow: 'none' }, kind: 'free', updatedAt: r.at,
  };
}

/** Ratings and history entries -> attempts. A rating without a history entry becomes an attempt of unknown length. */
export function convertAttempts(progress: LegacyProgress[], history: LegacyHistory[]): Attempt[] {
  const infoOf = new Map(progress.map((p) => [p.id, p.info]));
  const openRatings = new Map(progress.map((p) => [p.id, dedupe(p.attempts)]));
  const out: Attempt[] = [];
  for (const h of [...history].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const info = h.info ?? infoOf.get(h.modelId) ?? { title: h.modelId, category: '' };
    const list = openRatings.get(h.modelId) ?? [];
    let r: LegacyRating | undefined;
    if (h.endedAt) {
      const end = ms(h.endedAt);
      r = list.filter((x) => x.rating === h.outcome && Math.abs(ms(x.at) - end) <= SAME_MS)
        .sort((x, y) => Math.abs(ms(x.at) - end) - Math.abs(ms(y.at) - end))[0];
      if (r) list.splice(list.indexOf(r), 1);
    }
    out.push(fromHistory(h, r, info));
  }
  for (const p of progress)
    for (const r of openRatings.get(p.id)!) out.push(fromRating(p.id, r, p.info ?? { title: p.id, category: '' }));
  return out.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
}

function dedupe(list: LegacyRating[]): LegacyRating[] {
  return [...new Map(list.map((r) => [`${r.at}|${r.rating}`, r])).values()];
}

/** Throws unless every old rating and history entry is there afterwards. */
export function checkConversion(progress: LegacyProgress[], history: LegacyHistory[], attempts: Attempt[]) {
  const ids = new Map(attempts.map((a) => [a.id, a]));
  if (ids.size !== attempts.length) throw new Error('conversion: duplicate ids');
  for (const h of history) if (ids.get(h.id)?.modelId !== h.modelId) throw new Error(`conversion: history entry ${h.id} is missing`);
  const rated = new Set(attempts.filter((a) => a.state === 'rated').map((a) => `${a.modelId}|${a.endedAt}|${a.rating}|${a.hintCount}`));
  for (const p of progress) for (const r of dedupe(p.attempts))
    if (!rated.has(`${p.id}|${r.at}|${r.rating}|${r.hintsUsed ?? 0}`)) throw new Error(`conversion: rating ${p.id} ${r.at} is missing`);
}

/**
 * Recordings only knew their piece. Find the attempt by time. The old app filed a recording that was
 * still running when moving on under the next piece: that is recognised by the moment it was stored.
 * Whatever is not clear stays unlinked (it is listed with its piece). Safe to run again.
 */
export function linkRecordings(attempts: Attempt[], recordings: RecordingMeta[]): Attempt[] {
  const linked = new Set(attempts.flatMap((a) => a.recordingIds));
  const add = new Map<string, string[]>();
  const seq = [...attempts].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const timed = seq.filter((a) => !isRatingOnly(a));
  const untimed = seq.filter(isRatingOnly);
  for (const r of [...recordings].sort((a, b) => a.at.localeCompare(b.at))) {
    if (linked.has(r.id)) continue;
    const end = ms(r.at), start = end - r.duration * 1000;
    const hit = findTimed(timed, r, start, end) ?? findUntimed(untimed, r, start, end);
    if (hit) add.set(hit.id, [...(add.get(hit.id) ?? []), r.id]);
  }
  return attempts.map((a) => {
    const more = add.get(a.id);
    if (!more) return a;
    const recordingIds = [...a.recordingIds, ...more];
    return { ...a, recordingIds, takeCount: Math.max(a.takeCount, recordingIds.length) };
  });
}

function findTimed(timed: Attempt[], r: RecordingMeta, start: number, end: number): Attempt | undefined {
  let i = -1;
  while (i + 1 < timed.length && ms(timed[i + 1].startedAt) <= start + 500) i++;
  if (i < 0) return undefined;
  const a = timed[i], next = timed[i + 1] as Attempt | undefined;
  // the exercise stayed open for a while after rating it
  if (start > (a.endedAt ? ms(a.endedAt) : ms(a.startedAt) + 6 * 60 * MIN) + 30 * MIN) return undefined;
  if (a.modelId === r.modelId) return a;
  const movedOn = next && next.modelId === r.modelId && Math.abs(end - ms(next.startedAt)) <= SAME_MS;
  return movedOn ? a : undefined;
}

function findUntimed(untimed: Attempt[], r: RecordingMeta, start: number, end: number): Attempt | undefined {
  // rated while recording, stored under the next piece
  const during = untimed.filter((a) => ms(a.endedAt!) >= start && ms(a.endedAt!) <= end);
  if (during.length) return during.length === 1 ? during[0] : undefined;
  // recorded, then rated, or the other way round while the exercise was still open
  const away = (a: Attempt) => Math.abs(ms(a.endedAt!) - end);
  return untimed.filter((a) => a.modelId === r.modelId && away(a) <= 30 * MIN).sort((a, b) => away(a) - away(b))[0];
}

export function convertProgressFile(f: LegacyProgressFile): Attempt[] {
  const progress = Object.entries(f.entries ?? {}).map(([id, e]) => ({ id, info: e.info, attempts: e.attempts ?? [] }));
  const attempts = convertAttempts(progress, f.history ?? []);
  checkConversion(progress, f.history ?? [], attempts);
  return attempts;
}

export function isLegacyProgressFile(x: unknown): x is LegacyProgressFile {
  const f = x as LegacyProgressFile | null;
  return !!f && typeof f === 'object' && f.schema === 1 && !!f.entries && typeof f.entries === 'object';
}

/* ---------------------------------------------------------------- settings */

/** Settings v1 -> the parts of v2 that changed shape; everything else is copied as it is. */
export function convertSettings(v1: Record<string, unknown>): Record<string, unknown> {
  const { ladder, confirmReveal: _c, practice, filter, ...rest } = v1 as {
    ladder?: { order?: string[]; enabled?: Record<string, boolean> }; confirmReveal?: boolean;
    practice?: { timerMin?: number; timerAllow?: 'none' | 'skeleton'; exam?: boolean; examPlays?: number };
    filter?: Record<string, unknown> & { order?: string };
  } & Record<string, unknown>;
  void _c;
  const out: Record<string, unknown> = { ...rest };
  const isHint = (x: string): x is HintId => x === 'start' || x === 'degrees' || x === 'skeleton';
  if (ladder) {
    out.hints = {
      order: (ladder.order ?? []).filter(isHint),
      enabled: Object.fromEntries(Object.entries(ladder.enabled ?? {}).filter(([k]) => isHint(k))),
    };
  }
  if (filter) out.filter = { ...filter, order: filter.order === 'library' ? 'library' : 'random' };
  if (practice) {
    const timerMin = practice.timerMin ?? 0;
    out.exam = {
      plays: practice.exam ? practice.examPlays ?? 3 : timerMin ? 0 : 3,
      timerMin, timerAllow: practice.timerAllow ?? 'none',
    };
  }
  out.start = filter?.order === 'srs' ? 'today' : practice?.exam || practice?.timerMin ? 'exam' : filter ? 'free' : 'today';
  return out;
}
