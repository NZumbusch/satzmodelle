// Reactive app state (Svelte 5 runes).
import { translate, type I18nKey, type Lang } from './i18n';
import { DEFAULT_FILTER, DEFAULT_HINTS, applyOverride, normalizeHints, type Filter, type HintConfig } from './library';
import { allAttempts, allConcerts, allDictations, allModels, allOverrides, allPacks, allRounds, allSounds, type Pack, type PianoSound } from './db';
import { byModel } from './attempt';
import { compareConcerts, type Dictation, type DictationLimits, type StoredConcert } from './concerts';
import { convertSettings } from './legacy';
import { DEFAULT_DEGREES, type DegreeSettings } from './degrees';
import { DEFAULT_MODELS, type ModelSettings, type Tempo } from './models';
import { chooseRoom, chooseTunes, DEFAULT_ROOM, DEFAULT_TUNES, type RoomChoice, type Tunes } from './room';
import { DEFAULT_MIX, type MixSettings } from './mix';
import { DEFAULT_LEVELS, type Difficulty, type Drill, type HearingKind } from './levels';
import type { Focus, TapLevel } from './movement';
import type { HearingRound } from './rounds';
import { styleOf, type Style } from './style';
import type { SequenceId } from './sequences';
import { DEFAULT_PHRASES, type PhraseSettings } from './phrases';
import { chooseQuality, type QualityChoice } from './quality';
import { choosePiano, type Voice } from './sampler';
import type { Attempt, Category, Conditions, ModelOverride, SessionKind, StoredModel } from './types';

export interface Settings {
  lang: Lang;
  theme: 'system' | 'light' | 'dark';
  /** which exercises and pieces are offered */
  style: Style;
  blind: boolean;
  /** which hints are offered, in the recommended order */
  hints: HintConfig;
  defaultSpeed: number;
  rememberSpeed: boolean;
  audioSource: 'recordings' | 'generated';
  synthVoice: Voice;
  /** the piano sound: '' = the one of the app, otherwise the id of an imported one; belongs to the device */
  piano: string;
  /** how much the device calculates for it, see quality.ts */
  quality: QualityChoice;
  /** the hall, the seats of the players and of the listener */ room: RoomChoice;
  /** reverberation and bass, for each hall */ tunes: Tunes;
  /** the start screen: last way to start, selection, size of a session (0 = all), exam conditions */
  start: SessionKind;
  filter: Filter;
  sessionSize: number;
  exam: Conditions;
  /** plays allowed in a dictation, chosen before it starts */
  concerts: DictationLimits;
  /** tapping along with a whole movement */
  tapping: { level: TapLevel; focus: Focus };
  /** hearing degrees: what is asked */
  degrees: DegreeSettings;
  /** hearing Satzmodelle (kind "model"): which ones, with the bass or not, how fast */
  models: ModelSettings;
  /** passages like in a concerto (kind "phrase") */
  phrases: PhraseSettings & { tempo: Tempo };
  /** balance and dynamics of Satzmodelle and passages */
  mix: MixSettings;
  /** level per listening exercise; degrees, models, phrases and mix above are the own choice */
  levels: Record<HearingKind, Difficulty>;
  /** listening: ask weak spots more often */
  focus: boolean;
  /** listening: how often a question may be heard before it is answered, 0 = as often as one likes */
  plays: number;
  /** browser on iPhone and iPad: how to put the app on the home screen */
  installHint: boolean;
  speeds: Record<string, number>; // per model id, if rememberSpeed
  updates: { auto: boolean; dismissed: number };
  drive: { enabled: boolean; email: string; lastSync: string; resetAt: string; listeningResetAt: string; full: boolean; recordings: boolean; wifiOnly: boolean };
}

const DEFAULTS: Settings = {
  lang: 'de',
  theme: 'system',
  style: 'baroque',
  blind: true,
  hints: DEFAULT_HINTS,
  defaultSpeed: 1,
  rememberSpeed: true,
  audioSource: 'recordings',
  synthVoice: 'piano',
  piano: '',
  quality: 'auto',
  room: DEFAULT_ROOM,
  tunes: DEFAULT_TUNES,
  start: 'today',
  filter: DEFAULT_FILTER,
  sessionSize: 10,
  exam: { plays: 3, timerMin: 0, timerAllow: 'none' },
  concerts: { full: 4, part: 5 },
  tapping: { level: 'easy', focus: { key: true, chord: true, cadence: false } },
  degrees: DEFAULT_DEGREES,
  models: DEFAULT_MODELS,
  phrases: { ...DEFAULT_PHRASES, tempo: 'medium' },
  mix: DEFAULT_MIX,
  levels: DEFAULT_LEVELS,
  focus: true,
  plays: 0,
  installHint: true,
  speeds: {},
  updates: { auto: true, dismissed: 0 },
  drive: { enabled: false, email: '', lastSync: '', resetAt: '', listeningResetAt: '', full: false, recordings: false, wifiOnly: true },
};

const KEY = 'satzmodelle.settings.v2';
const KEY_V1 = 'satzmodelle.settings.v1';

/** Stored settings on top of the defaults: only known keys, nested objects completed. */
function complete(s: Partial<Settings>, base: Settings = DEFAULTS): Settings {
  const out = structuredClone(base) as unknown as Record<string, unknown>;
  for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
    const v = s[k];
    if (v === undefined) continue;
    out[k] = v && typeof v === 'object' ? { ...(out[k] as object), ...(v as object) } : v;
  }
  out.hints = normalizeHints(s.hints ?? base.hints);
  return out as unknown as Settings;
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return complete(JSON.parse(raw));
    const v1 = localStorage.getItem(KEY_V1);
    if (v1) {
      const s = complete(convertSettings(JSON.parse(v1)));
      localStorage.setItem(KEY, JSON.stringify(s));
      localStorage.removeItem(KEY_V1);
      return s;
    }
  } catch {
    /* storage unavailable: defaults */
  }
  return structuredClone(DEFAULTS);
}

export const settings = $state<Settings>(load());
chooseQuality(settings.quality);
chooseRoom(settings.room);
chooseTunes(settings.tunes);
choosePiano(settings.piano);

export function saveSettings() {
  chooseQuality(settings.quality);
  chooseRoom(settings.room);
  chooseTunes(settings.tunes);
  choosePiano(settings.piano);
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    /* ignore */
  }
}

/** Settings from a backup. The Drive connection, the sound quality and the piano sound belong to the device; its own speeds win. */
export function applySettings(s: Record<string, unknown>) {
  const { drive: _drive, quality: _quality, piano: _piano, speeds, ...rest } = s as Partial<Settings>;
  void _drive;
  void _quality;
  void _piano;
  Object.assign(settings, complete(rest, $state.snapshot(settings) as Settings));
  settings.speeds = { ...speeds, ...settings.speeds };
  saveSettings();
}

export function t(key: I18nKey, vars?: Record<string, string | number>) {
  return translate(settings.lang, key, vars);
}

/* ---------------------------------------------------------------- library */

export const lib = $state({
  loaded: false,
  /** the database could not be opened or converted; nothing was changed */
  error: '',
  raw: [] as StoredModel[],
  models: [] as StoredModel[],
  byId: new Map<string, StoredModel>(),
  categories: [] as Category[],
  catMap: new Map<string, Category>(),
  packs: [] as Pack[],
  /** imported piano sounds, without their recordings */
  sounds: [] as Omit<PianoSound, 'notes'>[],
  /** every attempt, oldest first, per piece */
  attempts: new Map<string, Attempt[]>(),
  overrides: new Map<string, ModelOverride>(),
  concerts: [] as StoredConcert[],
  dictations: [] as Dictation[],
  /** listening rounds */
  rounds: [] as HearingRound[],
});

export async function reloadLibrary() {
  let loaded;
  try {
    loaded = await Promise.all([allModels(), allPacks(), allAttempts(), allOverrides(), allConcerts(), allDictations(), allRounds(), allSounds()]);
  } catch (e) {
    lib.error = e instanceof Error ? e.message || e.name : String(e);
    return;
  }
  const [raw, packs, attempts, overrides, concerts, dictations, rounds, sounds] = loaded;
  lib.error = '';
  const ov = new Map(overrides.map((o) => [o.id, o]));
  const models = raw.map((m) => applyOverride(m, ov.get(m.id)));
  const cats = new Map<string, Category>();
  for (const p of [...packs].sort((a, b) => a.importedAt.localeCompare(b.importedAt)))
    for (const c of p.categories) cats.set(c.id, c);
  for (const m of models)
    if (m.category && !cats.has(m.category))
      cats.set(m.category, { id: m.category, title: m.category === 'U' ? translate(settings.lang, 'own.category') : m.category, difficulty_default: null });
  lib.raw = raw;
  lib.models = models;
  lib.byId = new Map(models.map((m) => [m.id, m]));
  lib.categories = [...cats.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  lib.catMap = cats;
  lib.packs = packs;
  lib.sounds = sounds.map(({ notes: _, ...x }) => x);
  if (settings.piano && !sounds.some((x) => x.id === settings.piano)) { settings.piano = ''; saveSettings(); }
  lib.attempts = byModel(attempts);
  lib.overrides = ov;
  lib.concerts = concerts.sort(compareConcerts);
  lib.dictations = dictations.filter((d) => !d.deleted);
  lib.rounds = rounds;
  lib.loaded = true;
}

/* ---------------------------------------------------------------- navigation */

export type SettingsPage = 'sound' | 'replay' | 'look' | 'material' | 'backup' | 'about' | 'erase';
export type Route =
  | { name: 'start' }
  | { name: 'replay' }
  | { name: 'practice' }
  | { name: 'concerts' }
  | { name: 'concert'; id: string }
  | { name: 'degrees'; /** a round at once: passages with this sequence, or progressions that modulate */ aim?: SequenceId | 'modulation'; /** a round on one mistake at once */ drill?: Drill }
  | { name: 'library' }
  | { name: 'model'; id: string }
  | { name: 'attempt'; id: string } | { name: 'round'; id: string }
  | { name: 'settings'; page?: SettingsPage }
  | { name: 'history'; view?: 'replay' | 'hearing' | 'concerts' }
  | { name: 'stats'; view?: 'replay' | 'hearing' | 'concerts' }
  | { name: 'editor'; id?: string };

export const nav = $state({ stack: [{ name: 'start' }] as Route[], /** a listening round is under way */ round: false, /** the drawer with the navigation is open */ menu: false, /** counts the jumps from the navigation, so that the same screen starts afresh */ jump: 0 });

export type Place = 'start' | 'hearing' | 'concerts' | 'replay' | 'history' | 'stats' | 'settings';
/** What can be practised in a style right now: whole pieces and playing back only with material of their own. */
export const areas = (s: Style) => (['hearing', 'concerts', 'replay'] as const).filter((x) => x === 'hearing' || (x === 'concerts' ? lib.concerts.some((c) => styleOf(c) === s) : s === 'baroque' && lib.models.length > 0));
/** Where in the navigation the current screen belongs. */
export function place(): Place {
  const on = (n: Route['name']) => nav.stack.some((r) => r.name === n);
  for (const x of ['history', 'stats', 'settings'] as const) if (on(x)) return x;
  return nav.stack.length < 2 ? 'start' : on('degrees') ? 'hearing' : on('concerts') || on('concert') ? 'concerts' : 'replay';
}

/** Asked before leaving a screen; false = stay. Set by the practice screen. */
let guard: (() => Promise<boolean>) | null = null;
export function setGuard(g: typeof guard) { guard = g; }

let asking = false;
async function leave(then: () => void) {
  if (asking) return;
  if (guard) {
    asking = true;
    try { if (!(await guard())) return; } finally { asking = false; }
    guard = null;
  }
  then();
}

export function go(r: Route) {
  return leave(() => nav.stack.push(r));
}
export function replace(r: Route) {
  return leave(() => (nav.stack[nav.stack.length - 1] = r));
}
/** From the navigation; `also` happens only if the screen may be left. */
export function home(to: Place = 'start', also?: () => void) {
  return leave(() => {
    also?.();
    nav.stack = [{ name: 'start' }];
    if (to !== 'start') nav.stack.push({ name: to === 'hearing' ? 'degrees' : to });
    nav.jump++;
  });
}
/** false if there is nothing to go back to */
export function back(steps = 1): boolean {
  if (nav.menu) { nav.menu = false; return true; }
  if (nav.stack.length <= 1) return false;
  leave(() => { nav.stack = nav.stack.slice(0, Math.max(1, nav.stack.length - steps)); });
  return true;
}
