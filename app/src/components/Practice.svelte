<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import Player from './Player.svelte';
  import Notation from './Notation.svelte';
  import ScoreView from './ScoreView.svelte';
  import Recorder from './Recorder.svelte';
  import { buildLadder, buildSession, modelKey, pickVariant, taskIsOriginal, taskPlayables, type LadderStep, type StepId } from '../lib/library';
  import { lib, settings, t, back, reloadLibrary } from '../lib/state.svelte';
  import { putHistory, putProgress } from '../lib/db';
  import { tracksFor, filePath, playableTracks, scoreTracks } from '../lib/labels';
  import { pieceInfo } from '../lib/progress';
  import { scheduleSync } from '../lib/sync.svelte';
  import { newEntryId } from '../lib/history';
  import { parseKey, transposeKey } from '../lib/keys';
  import { playCadence } from '../lib/cadence';
  import { pauseActive } from '../lib/playback';
  import type { I18nKey } from '../lib/i18n';
  import type { HistoryEntry, Outcome, Rating } from '../lib/types';
  import { srsPlan } from '../lib/session';
  import { continueSession } from '../lib/srs';

  let { ids: initialIds, srs = false }: { ids: string[]; srs?: boolean } = $props();

  let ids = $state(untrack(() => [...initialIds]));
  let idx = $state(0);
  /** hint steps opened so far (shown in ladder order) */
  let opened = $state<StepId[]>([]);
  let results = $state<Record<string, Rating>>({});
  let finished = $state(false);
  let confirming = $state<LadderStep | null>(null);
  /** after rating: the exercise stays open to check it against the solution; the rating is already saved */
  let reviewed = $state<Outcome | null>(null);
  let semitones = $state(0);
  let variant = $state(0);

  /** the running exercise in the history; rules are fixed when it starts */
  let entry = $state<HistoryEntry | null>(null);
  let rules = $state({ timerMin: 0, timerAllow: 'none' as 'none' | 'skeleton', exam: 0 });
  let now = $state(Date.now());

  const model = $derived(lib.byId.get(ids[idx]));
  const ladder = $derived(model ? buildLadder(model, settings.ladder) : []);
  const playables = $derived(model ? taskPlayables(model, settings.audioSource) : []);
  const tracks = $derived(model ? playableTracks(model, playables) : []);
  const startVariant = $derived.by(() => {
    if (playables[0]?.kind === 'score') return 0;
    const audio = playables.filter((p) => p.kind === 'audio').map((p) => p.entry);
    return pickVariant(audio as never, settings.filter.tempo);
  });
  const notifTitle = $derived(t('practice.task', { i: idx + 1, n: ids.length }));
  const category = $derived(model ? lib.catMap.get(model.category) : undefined);

  // key line under "Aufgabe": the key you hear (follows transposition) and the version
  const keyText = $derived(model ? (transposeKey(modelKey(model), semitones) ?? modelKey(model) ?? '') : '');
  const variantLabel = $derived(tracks[variant]?.label ?? '');
  const canCadence = $derived(!!parseKey(keyText));
  function cadenceNow() {
    pauseActive();
    playCadence(keyText, settings.synthVoice);
  }

  // minimum time: until it has passed, hints are locked (or all but the skeleton)
  const lockUntil = $derived(entry && rules.timerMin ? Date.parse(entry.startedAt) + rules.timerMin * 60000 : 0);
  const locked = $derived(now < lockUntil);
  const remaining = $derived(Math.max(0, Math.ceil((lockUntil - now) / 1000)));
  const allowedNow = (id: StepId) => !locked || (rules.timerAllow === 'skeleton' && id === 'skeleton');
  const shownSteps = $derived(ladder.filter((s) => opened.includes(s.id)));
  const nextStep = $derived(ladder.find((s) => !opened.includes(s.id) && allowedNow(s.id)));
  const pendingLocked = $derived(locked && ladder.some((s) => !opened.includes(s.id)));
  const allRevealed = $derived(ladder.every((s) => opened.includes(s.id)));
  const showModelName = $derived(!settings.blind || allRevealed);

  let tick: number | undefined;
  $effect(() => {
    if (!locked) return;
    tick = window.setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(tick);
  });

  function stepName(id: string) {
    return t(`step.${id}` as I18nKey);
  }

  function fmtRemaining(sec: number) {
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  /* ---------------------------------------------------------------- history */

  // a new history entry whenever a new exercise appears
  let lastKey = '';
  $effect(() => {
    const m = model;
    const key = `${idx}|${ids[idx]}|${finished}`;
    if (!m || finished || key === lastKey) return;
    lastKey = key;
    untrack(() => begin());
  });

  function begin() {
    const m = model;
    if (!m) return;
    const p = settings.practice;
    rules = { timerMin: p.timerMin, timerAllow: p.timerAllow, exam: p.exam ? p.examPlays : 0 };
    now = Date.now();
    entry = {
      id: newEntryId(), modelId: m.id, info: pieceInfo(m, category), startedAt: new Date().toISOString(),
      outcome: 'open', hintsUsed: 0, plays: 0,
      ...(rules.timerMin ? { timerMin: rules.timerMin } : {}), ...(rules.exam ? { exam: true } : {}), ...(srs ? { srs: true } : {}),
    };
    putHistory($state.snapshot(entry));
  }

  function finishEntry(outcome: Outcome) {
    if (!entry || entry.outcome !== 'open') return;
    entry.outcome = outcome;
    entry.endedAt = new Date().toISOString();
    entry.hintsUsed = opened.length;
    putHistory($state.snapshot(entry));
    scheduleSync();
  }

  // leaving the exercise without rating it (back, another tab, settings) counts as abandoned
  onDestroy(() => finishEntry('abandoned'));

  /* ---------------------------------------------------------------- actions */

  function reveal() {
    const s = nextStep;
    if (!s) return;
    if (settings.confirmReveal && (s.id === 'solution' || s.id === 'reveal') && !confirming) {
      confirming = s;
      return;
    }
    confirming = null;
    opened = [...opened, s.id];
    requestAnimationFrame(() => document.getElementById(`step-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  async function rate(r: Rating) {
    if (!model) return;
    const prev = lib.progress.get(model.id);
    const p = {
      id: model.id,
      info: pieceInfo(model, category),
      attempts: [...(prev?.attempts ?? []), { at: new Date().toISOString(), rating: r, hintsUsed: opened.length }],
    };
    await putProgress(p);
    lib.progress.set(model.id, p);
    results[model.id] = r;
    finishEntry(r);
    review(r);
  }

  function skip() {
    finishEntry('skipped');
    review('skipped');
  }

  function review(o: Outcome) {
    confirming = null;
    reviewed = o;
  }

  /** open every remaining step at once: rating and history are already saved, so nothing changes there */
  function showSolution() {
    const first = ladder.find((s) => !opened.includes(s.id));
    opened = ladder.map((s) => s.id);
    if (first) requestAnimationFrame(() => document.getElementById(`step-${first.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function advance() {
    confirming = null;
    reviewed = null;
    opened = [];
    semitones = 0;
    entry = null;
    if (idx + 1 >= ids.length) finished = true;
    else idx++;
    window.scrollTo({ top: 0 });
  }

  function restart(newIds: string[]) {
    ids = newIds;
    idx = 0;
    results = {};
    opened = [];
    finished = false;
    window.scrollTo({ top: 0 });
  }

  function again() {
    restart(buildSession(ids.map((i) => lib.byId.get(i)!).filter(Boolean), settings.filter.order));
  }

  /** spaced repetition: what "Weiter üben" would bring now (due, then new, then the oldest) */
  const nextSrs = $derived(finished && srs ? continueSession(srsPlan(lib.models, lib.catMap, lib.progress, settings.filter)) : null);

  function continueSrs() {
    if (nextSrs?.ids.length) restart(nextSrs.ids);
  }

  async function end() {
    await reloadLibrary();
    back();
  }

  const counts = $derived.by(() => {
    const c = { yes: 0, partly: 0, no: 0 };
    for (const r of Object.values(results)) c[r]++;
    return c;
  });
</script>

{#if finished}
  <section class="card center">
    <h2>{srs ? t('srs.doneToday') : t('practice.done')}</h2>
    <p>{t('practice.summary', counts)}</p>
    <div class="row">
      {#if srs}
        {#if nextSrs?.ids.length}
          <button class="btn primary" onclick={continueSrs}>{t(`srs.continue.${nextSrs.kind}`, { n: nextSrs.ids.length })}</button>
        {/if}
      {:else}
        <button class="btn primary" onclick={again}>{t('practice.again')}</button>
      {/if}
      <button class="btn" onclick={end}>{t('practice.end')}</button>
    </div>
  </section>
{:else if model}
  <div class="practice">
    <header class="phead">
      <span class="count">{t('practice.task', { i: idx + 1, n: ids.length })}
        {#if rules.exam}<span class="mode">{t('practice.mode.exam')}</span>{/if}
        {#if rules.timerMin}<span class="mode">⏱ {t('practice.mode.timer', { n: rules.timerMin })}</span>{/if}</span>
      <span class="cat">{showModelName ? (category?.title ?? model.category) : t('practice.hidden')}</span>
    </header>

    {#key model.id}
      <section class="card task">
        <h2>{t('step.task')}</h2>
        {#if keyText || variantLabel}
          <p class="sub">
            {#if canCadence}<button class="keybtn" onclick={cadenceNow} title={t('practice.cadence', { key: keyText })}
              aria-label={t('practice.cadence', { key: keyText })}>{keyText}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z"/></svg></button>
            {:else if keyText}<span>{keyText}</span>{/if}{#if keyText && variantLabel}<span class="sep">·</span>{/if}{#if variantLabel}<span>{variantLabel}</span>{/if}
          </p>
        {/if}
        <p class="muted small">{rules.exam && !reviewed ? t('practice.instructions.exam', { n: rules.exam }) : t('practice.instructions')}</p>
        {#if taskIsOriginal(model)}<p class="muted small">{t('practice.originalAsTask')}</p>{/if}
        <Player tracks={tracks} initial={Math.max(0, startVariant)} memoryKey={model.id} bind:semitones bind:current={variant}
          baseKey={modelKey(model)} title={notifTitle} exam={reviewed ? 0 : rules.exam} onplay={() => { if (entry) entry.plays = (entry.plays ?? 0) + 1; }} />
      </section>

      {#each shownSteps as step, i (step.id)}
        <section class="card step" id={`step-${step.id}`}>
          <h3><span class="num">{i + 1}</span>{stepName(step.id)}</h3>
          {#each step.scores as sc (sc.entry.file + sc.mode)}
            <div class="note">
              <ScoreView path={filePath(model, sc.entry.file)} measures={sc.mode === 'start' ? (sc.entry.start_measures ?? 2) : 0} {semitones} />
            </div>
          {/each}
          {#if step.scores.some((x) => x.play)}
            <Player tracks={scoreTracks(model, step.scores.filter((x) => x.play).map((x) => x.entry))} bind:semitones compact title={notifTitle} memoryKey={model.id} />
          {/if}
          {#each step.notation as n (n.file)}
            <div class="note">
              {#if step.notation.length > 1}<span class="muted small">{t(`nrole.${n.role}` as I18nKey)}</span>{/if}
              <Notation path={filePath(model, n.file)} alt={t(`nrole.${n.role}` as I18nKey)} />
            </div>
          {/each}
          {#if step.id === 'reveal'}
            <dl class="facts">
              <dt>{t('reveal.model')}</dt><dd>{category?.title ?? model.category}</dd>
              <dt>{t('reveal.piece')}</dt><dd>{model.title}</dd>
              {#if model.composer}<dt>{t('reveal.composer')}</dt><dd>{model.composer}</dd>{/if}
              <dt>{t('reveal.id')}</dt><dd>{model.id}</dd>
            </dl>
          {/if}
          {#if step.audio.length}
            <Player tracks={tracksFor(model, step.audio, { showRole: step.id === 'reveal', showKey: true })} compact={step.id !== 'skeleton'} memoryKey={model.id}
              bind:semitones baseKey={modelKey(model)} title={notifTitle} />
          {/if}
        </section>
      {/each}
      <section class="card">
        <h3>{t('rec.title')}</h3>
        <Recorder modelId={model.id} />
      </section>
    {/key}

    <section class="card actions">
      <!-- one box whose content changes: next hint -> confirmation -> all revealed -->
      {#if reviewed}
        {#if !allRevealed}
          <button class="slot hint" onclick={showSolution}>
            <span class="txt">{t('practice.review.show')}</span>
            <span class="steps">{t(`hist.out.${reviewed}`)}</span>
          </button>
        {:else}
          <div class="slot done">
            <span class="txt">✓ {t('practice.review.rated', { r: t(`hist.out.${reviewed}`) })}</span>
          </div>
        {/if}
      {:else if confirming}
        <div class="slot confirm" role="alertdialog" aria-label={t('practice.confirmReveal')}>
          <span class="txt">{t('practice.confirmReveal')}</span>
          <span class="cbtns">
            <button class="btn" onclick={() => (confirming = null)}>{t('common.no')}</button>
            <button class="btn primary" onclick={reveal}>{t('common.yes')}</button>
          </span>
        </div>
      {:else if nextStep}
        <button class="slot hint" onclick={reveal}>
          <span class="txt">{t('practice.nextHint', { step: stepName(nextStep.id) })}</span>
          <span class="steps">{#if pendingLocked}{`⏱ ${fmtRemaining(remaining)} · `}{/if}{opened.length}/{ladder.length}</span>
        </button>
      {:else if pendingLocked}
        <div class="slot lockedslot" role="timer" aria-live="off">
          <span class="txt">⏱ {opened.length ? t('practice.locked.more', { t: fmtRemaining(remaining) }) : t('practice.locked', { t: fmtRemaining(remaining) })}</span>
          <span class="steps">{opened.length}/{ladder.length}</span>
        </div>
      {:else}
        <div class="slot done">
          <span class="txt">✓ {t('practice.noMoreHints')}</span>
          <span class="steps">{ladder.length}/{ladder.length}</span>
        </div>
      {/if}

      {#if reviewed}
        <div class="rate">
          <button class="btn primary next" onclick={advance}>{idx + 1 >= ids.length ? t('practice.review.finish') : t('practice.next')} →</button>
        </div>
      {:else}
      <div class="rate" role="group" aria-label={t('practice.rate')}>
        <button class="btn yes" onclick={() => rate('yes')}>{t('practice.rate.yes')}</button>
        <button class="btn partly" onclick={() => rate('partly')}>{t('practice.rate.partly')}</button>
        <button class="btn no" onclick={() => rate('no')}>{t('practice.rate.no')}</button>
        <button class="btn ghost" onclick={skip}>{t('practice.skip')}</button>
      </div>
      {/if}
    </section>
  </div>
{/if}

<style>
  .practice { display: flex; flex-direction: column; gap: 14px; }
  .phead { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; flex-wrap: wrap; }
  .count { font-weight: 600; }
  .cat { color: var(--muted); font-size: 14px; }
  h2 { margin: 0 0 4px; font-size: 20px; }
  h3 { margin: 0 0 10px; font-size: 17px; display: flex; align-items: center; gap: 10px; }
  .num { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 13px; background: var(--accent); color: var(--on-accent); font-size: 13px; }
  .sub { margin: -2px 0 6px; color: var(--accent); font-weight: 500; font-size: 15px; display: flex; align-items: center; flex-wrap: wrap; gap: 0 6px; }
  .keybtn { display: inline-flex; align-items: center; gap: 5px; min-height: 36px; margin: -6px -4px -6px -8px; padding: 0 4px 0 8px;
    background: none; border: 0; border-radius: 8px; color: inherit; font: inherit; cursor: pointer; }
  .keybtn:hover, .keybtn:active { background: var(--surface); }
  .keybtn svg { width: 16px; height: 16px; fill: currentColor; opacity: 0.7; }
  .mode { margin-left: 8px; font-size: 12px; font-weight: 500; color: var(--accent); border: 1px solid var(--accent); border-radius: 10px; padding: 1px 8px; }
  .lockedslot { color: var(--muted); background: var(--surface); border-style: dashed; padding-right: 16px; }
  .note { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
  .facts { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0 0 12px; }
  .facts dt { color: var(--muted); }
  .facts dd { margin: 0; font-weight: 500; }
  .actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 14px; align-items: center; padding: 12px 16px; }
  @media (min-height: 700px) and (min-width: 601px) {
    .actions { position: sticky; bottom: 0; z-index: 5; box-shadow: 0 -6px 18px var(--shadow); }
  }
  .slot {
    box-sizing: border-box; width: 100%; min-height: 48px; display: flex; align-items: center; justify-content: space-between;
    gap: 10px; padding: 4px 6px 4px 16px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface-2);
    color: var(--text); font: inherit; font-weight: 500; text-align: left;
  }
  button.slot { cursor: pointer; padding-right: 16px; }
  .slot .txt { min-width: 0; }
  .steps { color: var(--muted); font-size: 13px; font-weight: 400; flex: none; }
  .done { color: var(--muted); padding-right: 16px; }
  .confirm { border-color: var(--accent); background: var(--surface); }
  .cbtns { display: flex; gap: 6px; flex: none; }
  .cbtns .btn { min-height: 38px; padding: 0 16px; }
  .rate { display: flex; gap: 8px; }
  .rate .next { min-width: 220px; }
  /* narrower screens: hint box on its own row, rating buttons share the full width evenly */
  @media (max-width: 1000px) {
    .actions { grid-template-columns: 1fr; }
    .rate { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .rate .btn { padding: 0 6px; }
    .rate .next { grid-column: 1 / -1; }
  }
  @media (max-width: 480px) {
    .rate { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .row { display: flex; flex-wrap: wrap; gap: 8px; }
  .center { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .small { font-size: 13px; margin: 0 0 8px; }
  .muted { color: var(--muted); }
</style>
