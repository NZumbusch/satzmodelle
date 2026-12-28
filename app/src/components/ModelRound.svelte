<script lang="ts">
  // A round of Satzmodelle by ear: name the model and its bass, then see what was mixed up.
  import { onDestroy, onMount } from 'svelte';
  import Score from './Score.svelte';
  import { cadenceSounds, playSounds, stopCadence } from '../lib/cadence';
  import { MODELS, TEMPI, checkModel, modelQuestion, modelRound, nextModel, overBass, slice, spelled, type LineNote, type ModelAnswer, type ModelId, type ModelQuestion } from '../lib/models';
  import { bassInFront, continuo, mix } from '../lib/mix';
  import { pauseActive } from '../lib/playback';
  import { saveSettings, settings, t } from '../lib/state.svelte';

  let { onleave }: { onleave: () => void } = $props();
  const s = settings.models;

  let round = $state.raw<ModelQuestion[]>([]);
  let answers = $state<ModelAnswer[]>([]);
  let at = $state(0);
  let slot = $state(0);
  let checked = $state(false);
  let front = $state(false);
  /** the model in the score: the right one, or one tapped to compare */
  let compared = $state.raw<ModelQuestion | null>(null);

  const q = $derived<ModelQuestion | undefined>(round[at]);
  const a = $derived(answers[at]);
  const shown = $derived(compared ?? q);
  const times = $derived([...new Set(shown?.lines.map((n) => n.start))].sort((x, y) => x - y));
  const result = $derived(q && a ? checkModel(q, a, s.bass) : null);
  const complete = $derived(!!a && a.model !== null && (!s.bass || a.bass.every((d) => d !== null)));
  const degrees = $derived([1, 2, 3, 4, ...(s.models.includes('monte') ? [4.5] : []), 5, 6, 7]);
  const name = (d: number) => (d === 4.5 ? '♯4' : String(d));
  const model = (m: ModelId) => t(`mod.${m}`);
  const chosen = $derived(MODELS.filter((m) => s.models.includes(m)));

  onMount(start);
  onDestroy(stopCadence);

  function play(lines: LineNote[], withCadence?: ModelQuestion) {
    pauseActive();
    if (checked && front) lines = bassInFront(lines);
    playSounds(withCadence ? [...cadenceSounds(withCadence.key), { notes: [], seconds: 0.6 }] : [], settings.synthVoice, 1, { lines, beat: TEMPI[s.tempo] });
  }
  function start() {
    round = modelRound($state.snapshot(s), settings.degrees.mode, settings.degrees.newKey).map((x) => ({ ...x, lines: mix(settings.synthVoice === 'ensemble' ? continuo(x.lines, settings.mix.continuo, [{ from: 0, inner: true }], false) : x.lines, settings.mix, 'tutti', [0]) }));
    answers = round.map((x) => ({ model: null, bass: x.bass.map(() => null) }));
    open(0);
  }
  function open(i: number) {
    at = i;
    slot = 0;
    checked = front = false;
    compared = null;
    scrollTo(0, 0);
    if (round[i]) play(round[i].lines, round[i]);
    else stopCadence();
  }
  function chooseModel(m: ModelId) {
    if (!q || !a) return;
    if (checked) {
      compared = m === q.model ? null : modelQuestion(m, m === 'monte' ? { ...q.key, minor: false } : q.key);
      play((compared ?? q).lines);
    }
    else a.model = m;
  }
  function chooseDegree(d: number) {
    a.bass[slot] = d;
    const free = a.bass.findIndex((x, i) => x === null && i > slot);
    slot = free >= 0 ? free : a.bass.includes(null) ? a.bass.indexOf(null) : Math.min(slot + 1, a.bass.length - 1);
  }

  const right = $derived(round.filter((x, i) => checkModel(x, answers[i], s.bass).all).length);
  const table = $derived(chosen.map((m) => {
    const mine = round.map((x, i) => ({ x, given: answers[i], r: checkModel(x, answers[i], s.bass) })).filter((y) => y.x.model === m);
    return { m, n: mine.length, ok: mine.filter((y) => y.r.model).length, bass: mine.filter((y) => y.r.bass.every(Boolean)).length,
      mixed: [...new Set(mine.filter((y) => !y.r.model && y.given.model).map((y) => y.given.model!))] };
  }).filter((x) => x.n));
  const more = $derived(right >= round.length * 0.9 ? nextModel(s.models) : undefined);
  function add(m: ModelId) {
    s.models = [...s.models, m];
    saveSettings();
    start();
  }
</script>

{#if q && a}
  <section class="card task">
    <span class="muted">{t('deg.of', { i: at + 1, n: round.length })}</span>
    <div class="row">
      <button class="btn primary big" onclick={() => play(q.lines, q)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play')}
      </button>
      <button class="btn big" onclick={() => play(q.lines)}>{t('deg.playOnly')}</button>
    </div>

    <h2>{t('mod.ask')}</h2>
    <div class="row" role="group" aria-label={t('mod.models')}>
      {#each chosen as m}
        <button class="chip" class:on={!checked && a.model === m} class:good={checked && m === q.model} class:bad={checked && a.model === m && m !== q.model}
          aria-pressed={a.model === m} onclick={() => chooseModel(m)}>{model(m)}</button>
      {/each}
    </div>

    {#if s.bass}
      <h2>{t('mod.ask.bass')}</h2>
      <div class="slots">
        {#each a.bass as d, i}
          <button class="slot" class:on={!checked && slot === i} class:good={checked && result?.bass[i]} class:bad={checked && !result?.bass[i]}
            aria-label={checked ? t('mod.slot.play', { i: i + 1 }) : d ? t('mod.slot.of', { i: i + 1, d: name(d) }) : t('mod.slot', { i: i + 1 })}
            onclick={() => (checked ? play(overBass(q, i)) : (slot = i))}>{d ? name(d) : '·'}</button>
        {/each}
      </div>
      {#if !checked}
        <div class="keys" role="group" aria-label={t('deg.degrees')}>
          {#each degrees as d}
            <button class="key" aria-label={t('deg.degree', { d: name(d) })} onclick={() => chooseDegree(d)}>{name(d)}</button>
          {/each}
        </div>
      {/if}
    {/if}

    {#if checked && result}
      <div class="feedback" role="status">
        <strong class:goodText={result.all} class:badText={!result.all}>{result.all ? t('deg.right') : t('deg.wrong.progression')}</strong>
        <span>{t('mod.solution', { model: model(q.model), list: q.bass.map(name).join(' – ') })}</span>
        <span>{t(`mod.${q.model}.hint`)}</span>
        <span class="muted small">{t(s.bass ? 'mod.compare.bass' : 'mod.compare')}</span>
      </div>
      <label class="check"><input type="checkbox" bind:checked={front} />{t('mix.front')}</label>
      {#if shown}
        <div>
          <strong>{model(shown.model)}</strong>
          <Score notes={shown.lines} {times} key={spelled(shown.key)} onplay={(i) => play(slice(shown.lines, times[i], times[i + 1] ?? times[i] + 2))} />
          <span class="muted small">{t('score.legend')}</span>
        </div>
      {/if}
      <button class="btn primary big" onclick={() => open(at + 1)}>{t(at + 1 < round.length ? 'deg.next' : 'deg.finish')}</button>
    {:else}
      <button class="btn primary big" disabled={!complete} onclick={() => (checked = true)}>{t('deg.check')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.length}
  <section class="card task">
    <h2>{t('deg.result', { ok: right, n: round.length })}</h2>
    <ul>
      {#each table as row (row.m)}
        <li><strong>{model(row.m)}</strong>
          <span>{t('mod.row', { ok: row.ok, n: row.n })}{s.bass ? ` · ${t('mod.row.bass', { ok: row.bass, n: row.n })}` : ''}</span>
          {#if row.mixed.length}<span class="muted small">{t('deg.mixed', { list: row.mixed.map(model).join(', ') })}</span>{/if}</li>
      {/each}
    </ul>
    {#if more}<p>{t('mod.suggest', { model: model(more) })}</p>{/if}
    <div class="row">
      {#if more}<button class="btn primary big" onclick={() => add(more)}>{t('mod.add', { model: model(more) })}</button>{/if}
      <button class="btn big" class:primary={!more} onclick={start}>{t('deg.again')}</button>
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
  .keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 8px; }
  .slots { display: grid; grid-template-columns: repeat(auto-fit, minmax(48px, 1fr)); gap: 6px; }
  .key, .slot { font: inherit; font-size: 20px; font-weight: 600; color: var(--text); background: var(--surface-2); border: 2px solid transparent; border-radius: 12px; min-height: 52px; min-width: 0; cursor: pointer; padding: 0; }
  .slot { background: none; border-color: var(--line); }
  .slot.on { border-color: var(--accent); }
  .good { border-color: var(--good); color: var(--good); }
  .bad { border-color: var(--bad); color: var(--bad); }
  .goodText { color: var(--good); }
  .badText { color: var(--bad); }
  .feedback { display: flex; flex-direction: column; gap: 4px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; flex-direction: column; gap: 2px; padding: 8px 0; }
  li + li { border-top: 1px solid var(--line); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
  .check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
  .check input { width: 20px; height: 20px; accent-color: var(--accent); flex: none; }
</style>
