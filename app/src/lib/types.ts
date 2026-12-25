// Library format, schema 2 (see docs/library-format.md)

export type AudioRole = 'task' | 'skeleton' | 'original' | 'sample' | 'other';
export type NotationRole = 'start' | 'task_sheet' | 'degrees' | 'degrees_keyed' | 'solution' | 'reference';
export type Tempo = 'slow' | 'normal' | 'fast';
export type Status = 'complete' | 'original-only' | 'skeleton-only' | 'notation-only' | 'sources-only';
export type Kind = 'model' | 'warmup' | 'overview';

export interface AudioEntry {
  file: string; // relative to the model folder
  role: AudioRole;
  tempo?: Tempo;
  key?: string;
  label?: string;
  order?: number;
  group?: string;
  duration_s?: number;
  src?: string;
}

export interface NotationEntry {
  file: string;
  role: NotationRole;
  label?: string;
  src?: string;
}

export type ScoreRole = 'task' | 'skeleton' | 'solution' | 'reference';

/** MusicXML (.musicxml/.xml/.mxl). Rendered as notation and synthesised as audio (schema 2). */
export interface ScoreEntry {
  file: string;
  role: ScoreRole;
  label?: string;
  /** for role task: how many measures the "Anfang" hint shows (default 2) */
  start_measures?: number;
}

export interface ExtraEntry {
  file: string;
  kind: string;
}

export interface ModelManifest {
  schema: number;
  id: string;
  category: string;
  kind: Kind;
  title: string;
  composer?: string;
  key?: string;
  status: Status;
  trainable: boolean;
  difficulty: number | null;
  tags?: string[];
  audio: AudioEntry[];
  notation: NotationEntry[];
  scores?: ScoreEntry[];
  extras?: ExtraEntry[];
  source?: string;
  id_inferred?: boolean;
}

/** A model as stored in the app: manifest + the folder it lives in (inside app storage). */
export interface StoredModel extends ModelManifest {
  dir: string; // path of the model folder inside the stored library, '' = root
  pack?: string; // import pack id; 'user' = made in the app
  updatedAt?: string; // own exercises: last edit (for sync)
}

export interface Category {
  id: string;
  title: string;
  difficulty_default: number | null;
}

export interface LibraryIndex {
  schema: number;
  importedAt: string;
  categories: Category[];
  fileCount: number;
  bytes: number;
}

/** User edits that live outside the imported data and survive re-imports. */
/** A user-placed marker in a recording/score, in seconds of the original (speed 1). */
export interface Marker { t: number; label: string }

export interface ModelOverride {
  id: string;
  updatedAt?: string;
  /** markers per track id (see sources.Track.id) */
  markers?: Record<string, Marker[]>;
  title?: string;
  composer?: string;
  difficulty?: number | null;
  /** audio the user attached in the app, stored under user/<id>/... */
  addedAudio?: AudioEntry[];
}

export type Rating = 'yes' | 'partly' | 'no';

/** Piece details kept with the progress, so pieces removed from the library can be shown as missing. */
export interface PieceInfo {
  title: string;
  composer?: string;
  category: string;
  categoryTitle?: string;
}

/** Help while practising. The solution (score, original, piece) is not a hint: it opens after submitting. */
export type HintId = 'start' | 'degrees' | 'skeleton';

/** today = spaced repetition, free = own selection, exam = with conditions */
export type SessionKind = 'today' | 'free' | 'exam';

/** Fixed when a session starts; every attempt keeps a copy. */
export interface Conditions {
  /** plays of the task allowed; 0 = no limit */
  plays: number;
  /** minutes before hints open and giving up is possible; 0 = none */
  timerMin: number;
  /** hint that stays available during the minimum time */
  timerAllow: 'none' | 'skeleton';
}

/**
 * practising -> submitted (recording handed in, or given up) -> rated
 *            -> skipped | abandoned
 */
export type AttemptState = 'practising' | 'submitted' | 'rated' | 'skipped' | 'abandoned';

/** One opened exercise, from start to rating: the single record behind history, statistics and repetition. */
export interface Attempt {
  id: string;
  modelId: string;
  info: PieceInfo;
  startedAt: string; // ISO date
  /** end of the practising phase; statistics and repetition count from here */
  endedAt?: string;
  state: AttemptState;
  rating?: Rating;
  /** ended without a submission, straight to the solution; the rating is always "no" */
  gaveUp?: boolean;
  /** submitted without a recording because there was no microphone */
  withoutRecording?: boolean;
  /** hints opened, in that order; null = only the number is known */
  hints: HintId[] | null;
  hintCount: number;
  /** help used, in points of 100 (see HINT_POINTS); what statistics and repetition look at */
  help: number;
  playCount: number;
  /** recordings started, including discarded ones */
  takeCount: number;
  /** stored recordings of this attempt (the submitted one) */
  recordingIds: string[];
  conditions: Conditions;
  kind: SessionKind;
  updatedAt: string;
}

/** A recording. It does not know its attempt: attempts point to their recordings. */
export interface Recording {
  id: string;
  /** piece it was recorded for; for recordings of an attempt the attempt decides */
  modelId: string;
  at: string;
  mime: string;
  duration: number;
  blob: Blob;
}

/** The running session, kept on the device so that it can be continued. */
export interface PracticeSession {
  kind: SessionKind;
  conditions: Conditions;
  tempo: Tempo | 'any';
  ids: string[];
  /** index of the current exercise */
  pos: number;
  /** attempts finished in this session, in order */
  done: string[];
  /** running or submitted attempt at `pos` */
  current: string | null;
}
