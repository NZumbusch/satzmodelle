<script lang="ts">
  // "Where does it go?": a progression starts in one key; only the key in which it ends is asked.
  import { onDestroy, onMount } from 'svelte';
  import KeyCircle from './KeyCircle.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import { cadenceSounds, keySounds, playSounds, prepareSounds, stopCadence, type Sound } from '../lib/cadence';
  import { goalOf, lastChord, makeRound, paceOf, type Question } from '../lib/degrees';
  import { itemName, mixedText } from '../lib/labels';
  import { harder, type Difficulty, type HearingSetup } from '../lib/levels';
  import { slim } from '../lib/examples';
  import { arrange } from '../lib/mix';
  import type { LineNote } from '../lib/models';
  import { excerpt, goalId, relatedKey, spelledKeyName, type Phrase } from '../lib/phrases';
  import { pauseActive } from '../lib/playback';
  import { tally, type HearingRound } from '../lib/rounds';
  import { saveRound } from '../lib/rounds.svelte';
  import { pitch } from '../lib/sequences';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { needs } from '../lib/weak';

  let { setup, level, onleave }: { setup: HearingSetup; level: Difficulty; onleave: () => void } = $props();
  const s = $derived(setup.degrees);
  let id = '', startedAt = '';
  let round = $state.raw<(Question & { phrase: Phrase })[]>([]);
  let answers = $state<(number | null)[]>([]);
  let at = $state(0);
  let plain = $state(false), front = $state(false);

  const q = $derived(round[at]);
  const given = $derived(answers[at]);
  const checked = $derived(given != null);
  const decorated = $derived(!!s.decoration && s.decoration !== 'none');
  const right = $derived(checked && given === goalOf(q));
  const last = $derived(q && lastChord(q.phrase));
  const keyAt = (step: number) => (step ? relatedKey(q.phrase.key, step) : q.phrase.key);

  onMount(start);
  onDestroy(stopCadence);

  function sound(sounds: Sound[], lines: LineNote[] = []) {
    pauseActive();
    playSounds(sounds, settings.synthVoice, 1, { lines, beat: paceOf(s) });
  }
  const hear = (cadence: boolean) => q && sound(cadence ? keySounds(q.phrase.key) : [], checked && plain ? q.phrase.plain : q.phrase.lines);
  /** the old tonic, then the last chord */
  const compare = () => sound([{ notes: [pitch(q.phrase.key, 7).m], seconds: 1.4 }], excerpt(q.phrase, q.phrase.harmonies.length - 1, q.phrase.harmonies.length, false));

  function start() {
    round = makeRound($state.snapshot(s), Math.random, undefined, settings.focus ? needs(lib.rounds, 'goal') : undefined)
      .map((x) => ({ ...x, phrase: { ...x.phrase!, lines: arrange(x.phrase!, setup.mix, s.decoration ?? 'none', settings.synthVoice === 'ensemble') } }));
    answers = round.map(() => null);
    id = crypto.randomUUID();
    startedAt = new Date().toISOString();
    open(0);
  }
  function open(i: number) {
    at = i;
    plain = front = false;
    scrollTo(0, 0);
    if (round[i]) hear(true);
    else stopCadence();
    const x = round[i + 1];
    if (x) prepareSounds(keySounds(x.phrase.key), settings.synthVoice, { lines: x.phrase.lines, beat: paceOf(s) });
  }

  const done = $derived(Math.min(round.length, at + (checked ? 1 : 0)));
  const count = $derived(round.slice(0, done).filter((x, i) => answers[i] === goalOf(x)).length);
  const name = (x: Question, step: number) => (step ? goalId(x.key.minor, step) : 'home');
  const items = $derived(tally(round.slice(0, done).map((x, i) => ({ id: name(x, goalOf(x)), ok: answers[i] === goalOf(x), given: name(x, answers[i]!) }))));
  function choose(step: number) {
    // afterwards a key can be heard
    if (checked) return sound(cadenceSounds(keyAt(step)));
    answers[at] = step;
    const now = new Date().toISOString();
    const by = tally(round.slice(0, done).map((x, i) => ({ id: x.key.minor ? 'minor' : 'major', ok: answers[i] === goalOf(x) })));
    saveRound({ id, kind: 'goal', level, startedAt, endedAt: now, updatedAt: now, of: round.length, n: done, ok: count, items: $state.snapshot(items) as HearingRound['items'], by },
      { kind: 'goal', phrase: slim(q.phrase), decorated, beat: paceOf(s), right, given: step });
  }
  const next = $derived(round.length && count >= round.length * 0.9 ? harder(level, 'goal') : undefined);
  function raise() {
    if (next) settings.levels.goal = next;
    saveSettings();
    start();
  }
</script>

{#if q}
  <section class="card task">
    <span class="muted">{t('deg.of', { i: at + 1, n: round.length })} · {t('phr.starts', { key: spelledKeyName(q.phrase.key) })}</span>
    <div class="row">
      <button class="btn primary big" onclick={() => hear(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play')}
      </button>
      <button class="btn big" onclick={() => hear(false)}>{t('deg.playOnly')}</button>
    </div>
    <div role="group" aria-label={t('goal.ask')}>
      <h2>{t('goal.ask')}</h2>
      {#if !checked}<p class="muted small">{t('goal.tip')}</p>{/if}
      <KeyCircle home={q.phrase.key} {given} good={checked ? goalOf(q) : undefined} onchoose={choose} />
    </div>
    {#if checked}
      <div class="feedback" role="status">
        <strong class:goodText={right} class:badText={!right}>{t(right ? 'deg.right' : 'goal.wrong', { key: spelledKeyName(keyAt(goalOf(q))) })}</strong>
        <span>{t(`goal.${last.old}`, { mode: t(last.minor ? 'deg.mode.minor' : 'deg.mode.major') })}</span>
        <span class="muted small">{t('goal.compare')}</span>
      </div>
      <button class="btn" onclick={compare}>{t('goal.hear')}</button>
      <PhraseScore p={q.phrase} {decorated} beat={paceOf(s)} onswitch={() => hear(false)} bind:plain bind:front />
      <button class="btn primary big" onclick={() => open(at + 1)}>{t(at + 1 < round.length ? 'deg.next' : 'deg.finish')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.length}
  <section class="card task">
    <h2>{t('deg.result', { ok: count, n: round.length })}</h2>
    <ul>
      {#each items as row (row.id)}
        <li><strong>{itemName('goal', row.id)}</strong> <span>{row.ok}/{row.n}</span> <span class="muted small">{mixedText('goal', row)}</span></li>
      {/each}
    </ul>
    {#if next}<p>{t('lvl.suggest', { level: t(`lvl.${next}`) })}</p>{/if}
    <div class="row">
      {#if next}<button class="btn primary big" onclick={raise}>{t('lvl.next', { level: t(`lvl.${next}`) })}</button>{/if}
      <button class="btn big" class:primary={!next} onclick={start}>{t('deg.again')}</button>
      <button class="btn big" onclick={onleave}>{t('deg.change')}</button>
    </div>
  </section>
{/if}

<style>
  h2 { margin: 0; font-size: 20px; }
  p { margin: 0; }
  .task { max-width: 640px; margin: 0 auto 14px; display: flex; flex-direction: column; gap: 16px; }
  .change { display: flex; margin: 0 auto; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .btn svg { width: 24px; height: 24px; fill: currentColor; }
  .goodText { color: var(--good); }
  .badText { color: var(--bad); }
  .feedback { display: flex; flex-direction: column; gap: 4px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 8px 0; }
  li + li { border-top: 1px solid var(--line); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
