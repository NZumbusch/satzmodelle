// What all listening exercises share: a round of questions with its answers and plays, the sound with its place in the
// music, questions prepared ahead, and a round that goes on where it was interrupted.
import { untrack } from 'svelte';
import { keySounds, playSounds, position, prepareSounds, stopCadence, type Sound } from './cadence';
import type { Example } from './examples';
import type { Key } from './keys';
import type { Difficulty, HearingKind, HearingSetup } from './levels';
import type { LineNote } from './models';
import { pauseActive } from './playback';
import { ahead } from './quality';
import type { HearingRound } from './rounds';
import { saveRound } from './rounds.svelte';
import { dropRun, saveRun, type Run } from './running';
import type { Voice } from './sampler';
import { settings } from './state.svelte';

/* ---- sound */

/** What sounds now: the share that is over (null: nothing), and the time in the music in half notes (null: a cadence or single notes). `waiting`: it is still calculated. */
export const now = $state<{ share: number | null; time: number | null; waiting: boolean }>({ share: null, time: null, waiting: false });
let ticking: ReturnType<typeof setInterval> | undefined;

/** Music that can be played: lines with their pace; `offset`: where they begin in the passage they are cut from. */
export interface Playable { sounds?: Sound[]; lines?: LineNote[]; /** seconds of a half note */ beat?: number; offset?: number; /** an instrument of its own instead of the chosen one */ voice?: Voice }

export function sound({ sounds = [], lines = [], beat = 1, offset = 0, voice = settings.synthVoice }: Playable) {
  pauseActive();
  playSounds(sounds, voice, 1, { lines, beat });
  clearInterval(ticking);
  const tick = () => {
    const p = position();
    now.waiting = !!p && !p.length;
    now.share = p && p.length ? p.at / p.length : null;
    now.time = p && lines.length && p.lines >= 0 ? offset + p.lines / beat : null;
    if (!p) clearInterval(ticking);
  };
  ticking = setInterval(tick, 60);
  tick();
}
export function silence() {
  stopCadence();
  clearInterval(ticking);
  Object.assign(now, { share: null, time: null, waiting: false });
}

/* ---- rounds */

interface Options<Q> {
  kind: HearingKind; level: Difficulty; setup: HearingSetup;
  /** what is heard of a question, now or later; `solved`: its solution is open, with its switches */
  music: (q: Q, solved: boolean) => Playable; key: (q: Q) => Key;
  /** played as soon as a question opens */
  auto: boolean;
  /** called when a question opens */
  opened?: (i: number) => void;
}

export class Round<Q, A> {
  list = $state.raw<Q[]>([]);
  answers = $state<A[]>([]);
  /** plays before the answer, per question */
  plays = $state<number[]>([]);
  at = $state(0);
  checked = $state(false);
  /** questions that repeat a mistake */
  back: number[] = [];
  private id = '';
  private startedAt = '';
  /** questions that already have others like them behind them */
  private followed = $state<number[]>([]);

  /** Belongs to a component: every change of an answer is kept while it is there. */
  constructor(private o: Options<Q>) {
    $effect(() => {
      $state.snapshot(this.answers);
      untrack(() => { if (this.id) this.keep(); });
    });
  }

  get q(): Q | undefined { return this.list[this.at]; }
  get a(): A | undefined { return this.answers[this.at]; }
  private get style() { return this.o.setup.style ?? 'baroque'; }
  /** the classical style is played on the piano */
  get voice(): Voice | undefined { return this.style === 'classic' ? 'piano' : undefined; }
  /** answered questions */
  get done() { return Math.min(this.list.length, this.at + (this.checked ? 1 : 0)); }
  get left() { return settings.plays && !this.checked ? Math.max(0, settings.plays - (this.plays[this.at] ?? 0)) : Infinity; }

  begin(list: Q[], answers: A[]) {
    this.list = list;
    this.answers = answers;
    this.plays = list.map(() => 0);
    this.back = [];
    this.followed = [];
    this.id = crypto.randomUUID();
    this.startedAt = new Date().toISOString();
    saveRun(this.style, { kind: this.o.kind, level: this.o.level, setup: this.o.setup, id: this.id, startedAt: this.startedAt }, list);
    this.open(0);
  }
  /** Goes on with a round that was left. An answered question is not asked again. */
  resume(r: Run, waits = false) {
    this.list = r.list as Q[];
    this.answers = r.answers as A[];
    [this.plays, this.back, this.followed, this.id, this.startedAt] = [r.plays, r.back, r.followed, r.id, r.startedAt];
    this.open(r.at + (r.checked && !waits ? 1 : 0));
    this.checked = r.checked && waits;
  }
  open(i: number) {
    this.at = i;
    this.checked = false;
    this.o.opened?.(i);
    this.keep();
    scrollTo(0, 0);
    silence();
    if (this.q && this.o.auto) this.hear(true);
    for (let k = this.o.auto ? 1 : 0; k <= ahead(); k++) {
      const x = this.list[i + k];
      if (x) { const m = this.o.music(x, false); prepareSounds([...keySounds(this.o.key(x)), ...(m.sounds ?? [])], this.voice ?? settings.synthVoice, { lines: m.lines ?? [], beat: m.beat ?? 1 }); }
    }
  }
  next() { this.open(this.at + 1); }
  hear(cadence: boolean) {
    if (!this.q || !this.left) return;
    if (!this.checked) {
      this.plays[this.at]++;
      this.keep();
    }
    const m = this.o.music(this.q, this.checked);
    sound({ ...m, ...(this.voice ? { voice: this.voice } : {}), sounds: [...(cadence ? keySounds(this.o.key(this.q)) : []), ...(m.sounds ?? [])] });
  }

  /** Another question in the place of a later one. */
  replace(i: number, q: Q, a: A) {
    this.back.push(i);
    this.list = this.list.with(i, q);
    this.answers[i] = a;
    this.keep(true);
  }
  /** More questions like this one, right after it. */
  get mayFollow() { return this.checked && !this.followed.includes(this.at); }
  follow(list: Q[], answers: A[]) {
    const to = this.at + 1, moved = (i: number) => (i >= to ? i + list.length : i);
    this.list = this.list.toSpliced(to, 0, ...list);
    this.answers.splice(to, 0, ...answers);
    this.plays.splice(to, 0, ...list.map(() => 0));
    this.back = this.back.map(moved);
    this.followed = [...this.followed.map(moved), this.at];
    this.keep(true);
  }

  /** Stores the round with this question answered. */
  save(result: Pick<HearingRound, 'ok' | 'bass' | 'family' | 'plays' | 'items' | 'by' | 'why'>, example?: Example) {
    const time = new Date().toISOString();
    this.keep();
    void saveRound({ id: this.id, kind: this.o.kind, level: this.o.level, startedAt: this.startedAt, endedAt: time, updatedAt: time, of: this.list.length, n: this.done, ...(this.o.setup.drill ? { drill: this.o.setup.drill.id } : {}), ...result }, example);
  }
  /** Keeps what is needed to go on after an interruption. */
  keep(questions = false) {
    if (this.at >= this.list.length) return dropRun(this.style);
    saveRun(this.style, { answers: $state.snapshot(this.answers), plays: $state.snapshot(this.plays), back: this.back, followed: $state.snapshot(this.followed), at: this.at, checked: this.checked, of: this.list.length }, questions ? this.list : undefined);
  }
}
