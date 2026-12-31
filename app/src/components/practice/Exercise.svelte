<script lang="ts">
  // Practising: listen, take hints, record, then submit one recording.
  import { onDestroy, untrack } from 'svelte';
  import Info from '../Info.svelte';
  import Player from '../Player.svelte';
  import Hints from './Hints.svelte';
  import Takes from './Takes.svelte';
  import { isLocked, lockedUntil } from '../../lib/attempt';
  import { playCadence } from '../../lib/cadence';
  import { ask } from '../../lib/dialog.svelte';
  import { parseKey, transposeKey } from '../../lib/keys';
  import { playableTracks } from '../../lib/labels';
  import { modelKey, pickVariant, taskIsOriginal, taskPlayables } from '../../lib/library';
  import { pauseActive } from '../../lib/playback';
  import { countPlay, countTake, giveUp, skip, submit } from '../../lib/practice.svelte';
  import { mic, TakeRecorder } from '../../lib/recorder.svelte';
  import { settings, t } from '../../lib/state.svelte';
  import type { Attempt, StoredModel, Tempo } from '../../lib/types';

  let { m, attempt, tempo, title, semitones = $bindable(0), unsaved = $bindable(false) }: {
    m: StoredModel; attempt: Attempt; tempo: Tempo | 'any'; title: string; semitones?: number;
    /** there are recordings that would be lost */ unsaved?: boolean;
  } = $props();

  let leftHeight = $state(0);
  const recorder = new TakeRecorder(untrack(() => m.id), countTake);
  onDestroy(() => recorder.dispose());
  $effect(() => { unsaved = recorder.active || recorder.takes.length > 0; });

  const playables = $derived(taskPlayables(m, settings.audioSource));
  const tracks = $derived(playableTracks(m, playables));
  const first = untrack(() => playables[0]?.kind === 'score' ? 0
    : Math.max(0, pickVariant(playables.flatMap((p) => (p.kind === 'audio' ? [p.entry] : [])), tempo)));
  let variant = $state(first);

  // the key you hear (follows the transposition); it is part of the exercise, not a hint
  const key = $derived(transposeKey(modelKey(m), semitones) ?? modelKey(m) ?? '');
  function cadence() {
    pauseActive();
    playCadence(key, settings.synthVoice);
  }

  // minimum time
  let now = $state(new Date());
  const locked = $derived(isLocked(attempt, now));
  $effect(() => {
    if (!locked) return;
    const timer = setInterval(() => (now = new Date()), 1000);
    return () => clearInterval(timer);
  });
  const remaining = $derived.by(() => {
    const s = Math.max(0, Math.ceil((lockedUntil(attempt)?.getTime() ?? 0) / 1000 - now.getTime() / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  let error = $state('');
  let busy = $state(false);
  async function run(f: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    error = '';
    try { await f(); } catch (e) { error = t('practice.saveError', { msg: e instanceof Error ? e.message || e.name : String(e) }); } finally { busy = false; }
  }
  const submitTake = () => run(async () => {
    const take = recorder.take;
    if (!take || recorder.active) return;
    pauseActive();
    await submit(take);
  });
  const submitWithout = () => run(async () => {
    if (await ask({ text: t('practice.submitWithout.confirm'), ok: 'practice.submitWithout' })) await submit(null);
  });
  const doGiveUp = () => run(async () => {
    if (await ask({ text: t('practice.giveUp.confirm'), ok: 'practice.giveUp', danger: true })) await giveUp();
  });
  const doSkip = () => run(async () => {
    if (unsaved && !(await ask({ text: t('practice.skip.confirm'), ok: 'practice.skip', danger: true }))) return;
    await skip();
  });
</script>

<svelte:document onvisibilitychange={() => { if (document.hidden) recorder.stop(); }} />

<div class="split" style:--left="{leftHeight}px">
  <div class="left" bind:clientHeight={leftHeight}>
    <section class="card task">
      <Info about={t('practice.exercise')} text={attempt.conditions.plays ? undefined : t('practice.instructions')} first="practice"><h2>{t('practice.exercise')}</h2></Info>
      <p class="sub">
        {#if key && parseKey(key)}
          <button class="keybtn" disabled={mic.busy} onclick={cadence} title={t('practice.cadence', { key })} aria-label={t('practice.cadence', { key })}>{key}<svg
            viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" /></svg></button>
        {:else if key}<span>{key}</span>{/if}
        {#if key && tracks[variant]}<span>·</span>{/if}
        {#if tracks[variant]}<span>{tracks[variant].label}</span>{/if}
      </p>
      {#if attempt.conditions.plays}<p class="muted small">{t('practice.instructions.exam', { n: attempt.conditions.plays })}</p>{/if}
      {#if taskIsOriginal(m)}<p class="muted small">{t('practice.originalAsTask')}</p>{/if}
      <Player {tracks} initial={first} memoryKey={m.id} bind:semitones bind:current={variant} baseKey={modelKey(m)} {title} main
        limit={attempt.conditions.plays} played={attempt.playCount} onplay={countPlay} />
    </section>
    <Takes {recorder} count={attempt.takeCount} tally={attempt.kind === 'exam'} {title} />
  </div>
  <div class="right">
    <Hints {m} {attempt} {now} {remaining} bind:semitones {title} />
  </div>
</div>

<section class="card nextbar">
  <p class="status" class:err={!!error} role="status">
    {#if error}{error}{:else if recorder.take && !recorder.active}{t('practice.ready', { n: recorder.take.n })}{:else}{t('practice.needTake')}{/if}
  </p>
  <div class="btns">
    <button class="btn ghost" disabled={busy || recorder.active} onclick={doSkip}>{t('practice.skip')}</button>
    <button class="btn ghost" disabled={busy || recorder.active || locked} onclick={doGiveUp}>{t('practice.giveUp')}{#if locked}<span class="lock">⏱ {remaining}</span>{/if}</button>
    {#if recorder.unavailable && !recorder.take}
      <button class="btn primary go" disabled={busy} onclick={submitWithout}>{t('practice.submitWithout')}</button>
    {:else}
      <button class="btn primary go" disabled={busy || !recorder.take || recorder.active} onclick={submitTake}>{t('practice.submit')}</button>
    {/if}
  </div>
</section>

<style>
  h2 { margin: 0 0 4px; font-size: 20px; }
  .sub { margin: -2px 0 6px; color: var(--accent); font-weight: 500; font-size: 15px; display: flex; align-items: center; flex-wrap: wrap; gap: 0 6px; min-height: 24px; }
  .keybtn { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; margin: -6px -4px -6px -8px; padding: 0 4px 0 8px;
    background: none; border: 0; border-radius: 8px; color: inherit; font: inherit; cursor: pointer; }
  .keybtn:disabled { opacity: 0.5; cursor: default; }
  .keybtn:hover:not(:disabled) { background: var(--surface-2); }
  .keybtn svg { width: 16px; height: 16px; fill: currentColor; opacity: 0.7; }
  .status { margin: 0; color: var(--muted); font-size: 14px; }
  .status.err { color: var(--bad); }
  .lock { font-size: 13px; font-variant-numeric: tabular-nums; }
  .small { font-size: 13px; margin: 0 0 10px; }
  .muted { color: var(--muted); }
</style>
