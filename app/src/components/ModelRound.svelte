<script lang="ts">
  // A round of Satzmodelle by ear: name the model and its bass, then see what was mixed up.
  import { onDestroy, onMount } from 'svelte';
  import Score from './Score.svelte';
  import { heardSeconds, keySounds, playSounds, prepareSounds, stopCadence } from '../lib/cadence';
  import { MODELS, TEMPI, checkModel, modelQuestion, modelRound, nextModel, withLead, overBass, slice, spelled, type LineNote, type ModelAnswer, type ModelId, type ModelQuestion } from '../lib/models';
  import { arrange, bassInFront, continuo, joined, mix } from '../lib/mix';
  import PhraseScore from './PhraseScore.svelte';
  import { SAME, hiddenModel, partOf } from '../lib/hidden';
  import { PACE, excerpt } from '../lib/phrases';
  import { slim } from '../lib/examples';
  import { pauseActive } from '../lib/playback';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';

  import { harder, type Difficulty, type HearingSetup } from '../lib/levels';
  import { itemName, mixedText, timeText } from '../lib/labels';
  import { comeBack } from '../lib/need';
  import { needs } from '../lib/weak';
  import { tally, type HearingRound } from '../lib/rounds';
  import { saveRound } from '../lib/rounds.svelte';

  let { setup, level, speed = false, onleave }: { setup: HearingSetup; level: Difficulty; /** one play, answered as soon as possible */ speed?: boolean; onleave: () => void } = $props();
  const s = $derived(setup.models);
  /** questions that repeat a mistake */
  let back: number[] = [];
  let id = '', startedAt = '';
  const kind = $derived(speed ? 'speed' as const : 'model' as const);
  let seconds = $state<(number | null)[]>([]);
  /** against the clock: tapped while the chords before the model still sounded */
  let early = $state<boolean[]>([]);

  let round = $state.raw<ModelQuestion[]>([]);
  let answers = $state<ModelAnswer[]>([]);
  let at = $state(0);
  let slot = $state(0);
  let checked = $state(false);
  let front = $state(false), plain = $state(false);
  /** the model in the score: the right one, or one tapped to compare */
  let compared = $state.raw<ModelQuestion | null>(null);

  const q = $derived<ModelQuestion | undefined>(round[at]);
  const a = $derived(answers[at]);
  const shown = $derived(compared ?? q);
  const times = $derived([...new Set(shown?.lines.map((n) => n.start))].sort((x, y) => x - y));
  /** a tap before the model began is a guess */
  const judge = (i: number) => { const r = checkModel(round[i], answers[i], s.bass); return early[i] ? { ...r, model: false, all: false } : r; };
  const result = $derived(q && a ? judge(at) : null);
  const complete = $derived(!!a && a.model !== null && (!s.bass || a.bass.every((d) => d !== null)));
  const degrees = $derived([1, 2, 3, 4, ...(s.models.includes('monte') ? [4.5] : []), 5, 6, 7]);
  const name = (d: number) => (d === 4.5 ? '♯4' : String(d));
  const model = (m: ModelId) => t(`mod.${m}`);
  const chosen = $derived(MODELS.filter((m) => s.models.includes(m)));

  onMount(start);
  onDestroy(stopCadence);

  /** seconds of a bass note */
  const beatOf = (x: ModelQuestion | undefined) => (x?.phrase ? PACE : TEMPI)[s.tempo];
  function play(lines: LineNote[], withCadence?: ModelQuestion, beat = beatOf(q)) {
    pauseActive();
    if (checked && front) lines = bassInFront(lines);
    playSounds(withCadence ? keySounds(withCadence.key) : [], settings.synthVoice, 1, { lines, beat });
  }
  function players(lines: LineNote[]) {
    if (settings.synthVoice !== 'ensemble') return lines;
    const l = continuo(lines, setup.mix.continuo, [{ from: 0, inner: true }], false);
    return setup.mix.bassoon ? joined(l, [0]) : l;
  }
  function voiced(x: ModelQuestion): ModelQuestion {
    if (!x.phrase) return { ...x, lines: mix(players(x.lines), setup.mix, 'tutti', [0]) };
    const lines = arrange(x.phrase, setup.mix, 'both', settings.synthVoice === 'ensemble');
    return { ...x, lines, phrase: { ...x.phrase, lines } };
  }
  const hidden = (x: ModelQuestion) => (s.hidden && hiddenModel(x.model, x.key)) || x;
  /** the whole question, in the solution as the switches say */
  const whole = (x: ModelQuestion) => (x.phrase && checked && plain ? x.phrase.plain : x.lines);
  /** the model without what comes before and after it */
  const itself = (x: ModelQuestion) => { const p = x.phrase && partOf(x.phrase, x.model); return p ? excerpt(x.phrase!, p.from, p.to, !plain) : slice(x.lines, x.lead!, Infinity); };
  function start() {
    round = modelRound($state.snapshot(s), setup.degrees.mode, setup.degrees.newKey, Math.random, 10, settings.focus ? needs(lib.rounds, kind) : undefined).map((x) => voiced(hidden(x)));
    back = [];
    answers = round.map((x) => ({ model: null, bass: x.bass.map(() => null) }));
    seconds = round.map(() => null);
    early = round.map(() => false);
    id = crypto.randomUUID();
    startedAt = new Date().toISOString();
    open(0);
  }
  function open(i: number) {
    at = i;
    slot = 0;
    checked = front = plain = false;
    compared = null;
    scrollTo(0, 0);
    if (round[i]) play(round[i].lines, round[i]);
    else stopCadence();
    const x = round[i + 1];
    if (x) prepareSounds(keySounds(x.key), settings.synthVoice, { lines: x.lines, beat: beatOf(x) });
  }
  function chooseModel(m: ModelId) {
    if (!q || !a) return;
    if (checked) {
      compared = m === q.model ? null : modelQuestion(m, m === 'monte' ? { ...q.key, minor: false } : q.key);
      if (compared) play(compared.lines, undefined, beatOf(compared));
      else play(q.phrase ? itself(q) : q.lines);
    }
    else if (speed) {
      const s = heardSeconds();
      if (s !== null && s < 0) return; // the cadence is still sounding
      a.model = m;
      // the time runs from the first chord of the model
      const own = s === null ? null : s - (q.lead ?? 0) * beatOf(q);
      early[at] = own !== null && own < 0;
      seconds[at] = early[at] ? null : own;
      stopCadence();
      solve();
    }
    else a.model = m;
  }
  function chooseDegree(d: number) {
    a.bass[slot] = d;
    const free = a.bass.findIndex((x, i) => x === null && i > slot);
    slot = free >= 0 ? free : a.bass.includes(null) ? a.bass.indexOf(null) : Math.min(slot + 1, a.bass.length - 1);
  }

  const done = $derived(Math.min(round.length, at + (checked ? 1 : 0)));
  const results = $derived(round.slice(0, done).map((_, i) => judge(i)));
  const right = $derived(results.filter((r) => r.all).length);
  const basses = $derived(results.filter((r) => r.bass.every(Boolean)).length);
  const items = $derived(tally(results.map((r, i) => ({ id: round[i].model, ok: r.model, given: answers[i].model, time: seconds[i] }))));
  function solve() {
    checked = true;
    const now = new Date().toISOString();
    saveRound({ id, kind, level, startedAt, endedAt: now, updatedAt: now, of: round.length, n: done, ok: right, ...(s.bass ? { bass: basses } : {}), items: $state.snapshot(items) as HearingRound['items'], by: tally(results.map((r, i) => ({ id: round[i].key.minor ? 'minor' : 'major', ok: r.all }))) },
      { kind: 'model', question: q!.phrase ? { ...q!, lines: [], phrase: slim(q!.phrase) } : q!, beat: beatOf(q), right: judge(at).all, model: a.model, bass: s.bass ? $state.snapshot(a.bass) : [] });
    if (settings.focus && !judge(at).model) {
      const i = comeBack(round.map((x) => x.model), at, back), { model, key } = round[at];
      if (i !== null) {
        back.push(i);
        round = round.with(i, voiced(hidden((s.lead ? withLead : modelQuestion)(model, setup.degrees.newKey ? { ...key, pc: Math.floor(Math.random() * 12) } : key))));
        answers[i] = { model: null, bass: round[i].bass.map(() => null) };
      }
    }
  }
  const secure = $derived(right >= round.length * 0.9);
  const more = $derived(secure && level === 'own' ? nextModel(s.models) : undefined);
  const next = $derived(secure ? harder(level, speed ? 'speed' : 'model') : undefined);
  function raise() {
    if (next) settings.levels[kind] = next;
    saveSettings();
    start();
  }
  function add(m: ModelId) {
    settings.models.models = [...s.models, m];
    saveSettings();
    start();
  }
</script>

{#if q && a}
  <section class="card task">
    <span class="muted">{t('deg.of', { i: at + 1, n: round.length })}</span>
    {#if speed && !checked}
      <p class="muted">{t('speed.rule')}</p>
    {:else}
    <div class="row">
      <button class="btn primary big" onclick={() => play(whole(q), q)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play')}
      </button>
      <button class="btn big" onclick={() => play(whole(q))}>{t('deg.playOnly')}</button>
      {#if checked && q.lead}<button class="btn big" onclick={() => play(itself(q))}>{t('mod.lead.only')}</button>{/if}
    </div>
    {/if}
    {#if (s.lead || s.hidden) && !checked}<p class="muted">{t(speed ? 'mod.lead.speed' : 'mod.lead.hint')}</p>{/if}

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
        {#if q.lead && !q.phrase}<span>{t('mod.lead.solution', { n: q.lead })}</span>{/if}
        {#if early[at]}<span>{t('mod.lead.early')}</span>{/if}
        {#if seconds[at] !== null}<span>{t('speed.taken', { s: timeText([{ id: '', n: 1, ok: 1, mixed: {}, time: seconds[at]! }]), i: Math.min(q.bass.length, Math.floor(seconds[at]! / beatOf(q)) + 1), n: q.bass.length })}</span>{/if}
        <span>{t(`mod.${q.model}.hint`)}</span>
        <span class="muted small">{t(s.bass ? 'mod.compare.bass' : 'mod.compare')}</span>
      </div>
      {#if q.phrase && !compared}
        <PhraseScore p={q.phrase} decorated beat={beatOf(q)} name={{ id: SAME[q.model], text: model(q.model) }} bind:plain bind:front />
      {:else if shown}
        <label class="check"><input type="checkbox" bind:checked={front} />{t('mix.front')}</label>
        <div>
          <strong>{model(shown.model)}</strong>
          <Score notes={shown.lines} {times} begins={shown.lead} key={spelled(shown.key)} onplay={(i) => play(slice(shown.lines, times[i], times[i + 1] ?? times[i] + 2), undefined, beatOf(shown))} />
          <span class="muted small">{t('score.legend')}</span>
        </div>
      {/if}
      <button class="btn primary big" onclick={() => open(at + 1)}>{t(at + 1 < round.length ? 'deg.next' : 'deg.finish')}</button>
    {:else if !speed}
      <button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.length}
  <section class="card task">
    <h2>{t('deg.result', { ok: right, n: round.length })}</h2>
    {#if timeText(items)}<p>{t('speed.mean', { s: timeText(items) })}</p>{/if}
    {#if s.bass}<p>{t('phr.result.bass', { ok: basses, n: round.length })}</p>{/if}
    <ul>
      {#each items as row (row.id)}
        <li><strong>{itemName(kind, row.id)}</strong>
          <span>{row.ok}/{row.n}{timeText([row]) ? ` · ${timeText([row])}` : ''}</span>
          {#if mixedText(kind, row)}<span class="muted small">{mixedText(kind, row)}</span>{/if}</li>
      {/each}
    </ul>
    {#if next}<p>{t('lvl.suggest', { level: t(`lvl.${next}`) })}</p>{/if}
    {#if more}<p>{t('mod.suggest', { model: model(more) })}</p>{/if}
    <div class="row">
      {#if more}<button class="btn primary big" onclick={() => add(more)}>{t('mod.add', { model: model(more) })}</button>{/if}
      {#if next}<button class="btn primary big" onclick={raise}>{t('lvl.next', { level: t(`lvl.${next}`) })}</button>{/if}
      <button class="btn big" class:primary={!more && !next} onclick={start}>{t('deg.again')}</button>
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
