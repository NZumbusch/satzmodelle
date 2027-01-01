import { joinPath, tempoOf, type Playable } from './library';
import { lib, settings, t } from './state.svelte';
import type { Attempt, AudioEntry, ScoreEntry, StoredModel } from './types';
import type { I18nKey } from './i18n';
import type { Track } from './sources';
import { degreeName } from './degrees';
import type { HearingKind } from './levels';
import type { ModelQuestion } from './models';
import { meanTime, mixedUp, type RoundItem } from './rounds';

/** Label for an audio variant. Never contains the key unless showKey (the key is a hint). */
function audioLabel(a: AudioEntry, opts: { showRole?: boolean; showKey?: boolean } = {}): string {
  const parts: string[] = [];
  if (opts.showRole) parts.push(t(`role.${a.role}` as I18nKey));
  const tempo = tempoOf(a);
  if (tempo !== 'normal' || (!a.label && !opts.showRole)) parts.push(t(`tempo.${tempo}` as I18nKey));
  if (a.label) parts.push(a.label);
  if (a.group === 'clips' && a.order !== undefined) parts.push(`#${a.order}`);
  if (opts.showKey && a.key) parts.push(a.key);
  return parts.join(' · ');
}

function scoreLabel(x: ScoreEntry, opts: { showRole?: boolean } = {}): string {
  const parts: string[] = [];
  if (opts.showRole) parts.push(t(`role.${x.role === 'solution' || x.role === 'reference' ? 'other' : x.role}` as I18nKey));
  parts.push(t('player.generated'));
  if (x.label) parts.push(x.label);
  return parts.join(' · ');
}

export function filePath(m: StoredModel, file: string) {
  return file.startsWith('user/') ? file : joinPath(m.dir, file);
}

function dedupe(tracks: Track[]): Track[] {
  const seen = new Map<string, number>();
  return tracks.map((tr) => {
    const n = (seen.get(tr.label) ?? 0) + 1;
    seen.set(tr.label, n);
    return n > 1 ? { ...tr, label: `${tr.label} (${n})` } : tr;
  });
}

export function tracksFor(m: StoredModel, list: AudioEntry[], opts: { showRole?: boolean; showKey?: boolean } = {}): Track[] {
  return dedupe(list.map((a) => ({ id: `a:${a.file}`, label: audioLabel(a, opts), source: { kind: 'file', path: filePath(m, a.file) } })));
}

export function playableTracks(m: StoredModel, list: Playable[], opts: { showRole?: boolean; showKey?: boolean } = {}): Track[] {
  return dedupe(list.map((p) => p.kind === 'audio'
    ? { id: `a:${p.entry.file}`, label: audioLabel(p.entry, opts), source: { kind: 'file', path: filePath(m, p.entry.file) } }
    : { id: `s:${p.entry.file}`, label: scoreLabel(p.entry, opts), source: { kind: 'score', path: filePath(m, p.entry.file) } }));
}

export function scoreTracks(m: StoredModel, list: ScoreEntry[], opts: { showRole?: boolean } = {}): Track[] {
  return dedupe(list.map((x) => ({ id: `s:${x.file}`, label: scoreLabel(x, opts), source: { kind: 'score', path: filePath(m, x.file) } })));
}

/** "Composer: title" of an attempt; also for pieces that left the library. */
export function pieceName(a: Attempt): string {
  const x = lib.byId.get(a.modelId) ?? a.info;
  return `${x.composer ? `${x.composer}: ` : ''}${x.title}`;
}

export function categoryName(a: Attempt): string {
  const c = lib.byId.get(a.modelId)?.category ?? a.info.category;
  return lib.catMap.get(c)?.title ?? a.info.categoryTitle ?? c;
}

/* ---- listening rounds */
export const modelName = (q: Pick<ModelQuestion, 'model' | 'chromatic'>) => (q.chromatic ? t('mod.with.chromatic', { model: t(`mod.${q.model}`) }) : t(`mod.${q.model}`));
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Name of what a round asked for: bass note, chord, model or sequence. */
export function itemName(kind: HearingKind, id: string): string {
  if (kind === 'bass') return degreeName(Number(id));
  if (kind === 'where' || kind === 'goal' || kind === 'progression') {
    const goal = id.match(/^(major|minor)-([1-7])$/);
    return goal ? t(`where.to.${goal[1] as 'major' | 'minor'}`, { d: ROMAN[Number(goal[2])] }) : id === 'home' || id === 'away' ? t(`where.${id}`) : degreeName(Number(id));
  }
  if (kind === 'model' || kind === 'speed') return t(`mod.${id}` as I18nKey);
  if (kind === 'galant' || kind === 'special') return t(`gal.${id}` as I18nKey);
  if (kind === 'phrase') return t(`seq.${id}` as I18nKey);
  return ROMAN[Number(id)] ?? id;
}
/** The same where it stands alone: "Stufe 4". */
export const itemTitle = (kind: HearingKind, id: string) => (/^\d/.test(id) ? t('deg.degree', { d: itemName(kind, id) }) : itemName(kind, id));
/** "von Dur nach II", heard as "VI"; other things by their names. */
export function pairNames(kind: HearingKind, a: string, b?: string): [string, string] {
  const goal = (x: string) => x.match(/^(major|minor)-([1-7])$/), g = goal(a), h = b ? goal(b) : null;
  return [g ? t(`next.goal.${g[1] as 'major' | 'minor'}`, { d: ROMAN[Number(g[2])] }) : itemName(kind, a), !b ? '' : h ? ROMAN[Number(h[2])] : itemName(kind, b)];
}
/** "mistaken for V (3×), VI" */
export function mixedText(kind: HearingKind, x: RoundItem, max = 3): string {
  const list = mixedUp(x).slice(0, max).map(([id, n]) => itemName(kind, id) + (n > 1 ? ` (${n}×)` : ''));
  return list.length ? t('deg.mixed', { list: list.join(', ') }) : '';
}
/** "3,2 s", or nothing */
export function timeText(items: RoundItem[]): string {
  const s = meanTime(items);
  return s === null ? '' : t('speed.seconds', { s: s.toFixed(1).replace('.', settings.lang === 'de' ? ',' : '.') });
}
