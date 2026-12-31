<script lang="ts">
  // A round of Satzmodelle by ear: name the model and its bass, then see what was mixed up.
  import { onDestroy, onMount } from 'svelte';
  import DegreeKeys from './DegreeKeys.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Score from './Score.svelte';
  import { heardSeconds } from '../lib/cadence';
  import { slim } from '../lib/examples';
  import { SAME, hiddenModel, partOf } from '../lib/hidden';
  import { timeText } from '../lib/labels';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, now, silence, sound, type Playable } from '../lib/listening.svelte';
  import { beatIn } from '../lib/metre';
  import { arrange, bassInFront, continuo, joined, mix } from '../lib/mix';
  import { MODELS, TEMPI, checkModel, modelQuestion, modelRound, nextModel, withLead, overBass, slice, spelled, type LineNote, type ModelAnswer, type ModelId, type ModelQuestion } from '../lib/models';
  import { comeBack } from '../lib/need';
  import { noteOf, withBass } from '../lib/ownbass';
  import { PACE, excerpt } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { needs } from '../lib/weak';

  let { setup, level, speed = false, run, onleave }: { setup: HearingSetup; level: Difficulty; /** one play, answered as soon as possible */ speed?: boolean; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  /** `early`: against the clock, tapped while the chords before the model still sounded */
  type Answer = ModelAnswer & { seconds: number | null; early: boolean };
  const s = $derived(setup.models);
  const kind = $derived(speed ? 'speed' as const : 'model' as const);
  const FOLLOWING = 5;

  let slot = $state(0);
  let front = $state(false), plain = $state(false);
  /** the model in the score: the right one, or one tapped to compare */
  let compared = $state.raw<ModelQuestion | null>(null);

  /** seconds of a bass note */
  const beatOf = (x: ModelQuestion) => beatIn(x.phrase, (x.phrase ? PACE : TEMPI)[s.tempo]);
  /** the whole question, in the solution as the switches say */
  const music = (x: ModelQuestion, solved: boolean): Playable => ({ lines: solved ? loud(x.phrase && plain ? x.phrase.plain : x.lines) : x.lines, beat: beatOf(x) });
  const loud = (lines: LineNote[]) => (front ? bassInFront(lines) : lines);

  // svelte-ignore state_referenced_locally
  const round = new Round<ModelQuestion, Answer>({ kind, level, setup, music, key: (x) => x.key, auto: true, opened: () => { slot = Math.max(0, round.a?.bass.indexOf(null) ?? 0); front = plain = false; compared = null; } });
  const q = $derived(round.q), a = $derived(round.a), checked = $derived(round.checked);
  const shown = $derived(compared ?? q);
  const times = $derived([...new Set(shown?.lines.map((n) => n.start))].sort((x, y) => x - y));
  /** a tap before the model began is a guess */
  const judge = (i: number) => { const x = round.answers[i], r = checkModel(round.list[i], x, s.bass); return x.early ? { ...r, model: false, all: false } : r; };
  const result = $derived(q && a ? judge(round.at) : null);
  const complete = $derived(!!a && a.model !== null && (!s.bass || a.bass.every((d) => d !== null)));
  const degrees = $derived([1, 2, 3, 4, ...(s.models.includes('monte') ? [4.5] : []), 5, 6, 7]);
  const name = (d: number) => (d === 4.5 ? '♯4' : String(d));
  const model = (m: ModelId) => t(`mod.${m}`);
  const chosen = $derived(MODELS.filter((m) => s.models.includes(m)));

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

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
  const empty = (x: ModelQuestion): Answer => ({ model: null, bass: x.bass.map(() => null), seconds: null, early: false });
  function start() {
    const list = modelRound($state.snapshot(s), setup.degrees.mode, setup.degrees.newKey, Math.random, 10, settings.focus ? needs(lib.rounds, kind) : undefined).map((x) => voiced(hidden(x)));
    round.begin(list, list.map(empty));
  }
  /** Five more with the model that was missed, some with what it was taken for. */
  function follow() {
    if (!q || !a) return;
    const other = a.model && a.model !== q.model ? a.model : null;
    const list = modelRound({ ...$state.snapshot(s), models: other ? [q.model, other] : [q.model] }, q.key.minor ? 'minor' : 'major', setup.degrees.newKey, Math.random, FOLLOWING, { [q.model]: 3, ...(other ? { [other]: 2 } : {}) }).map((x) => voiced(hidden(x)));
    round.follow(list, list.map(empty));
  }

  const play = (lines: LineNote[], x: ModelQuestion, offset = 0) => sound({ lines: loud(lines), beat: beatOf(x), offset });
  /** the model without what comes before and after it */
  function playItself(x: ModelQuestion) {
    const p = x.phrase && partOf(x.phrase, x.model);
    if (p) play(excerpt(x.phrase!, p.from, p.to, !plain), x, x.phrase!.harmonies[p.from].at);
    else play(slice(x.lines, x.lead!, Infinity), x, x.lead);
  }
  /** the bass that was answered, under the same voices */
  function playOwn() {
    if (!q || !a) return;
    const k = spelled(q.key), bass = q.lines.filter((n) => n.role === 'bass').slice(q.lead ?? 0);
    play(withBass(q.lines, q.bass.map((d, i) => ({ from: bass[i].start, to: bass[i].start + bass[i].dur, given: a.bass[i] === d ? null : noteOf(k, a.bass[i]!, q.key.minor && a.bass[i] === 7) }))), q);
  }

  function chooseModel(m: ModelId) {
    if (!q || !a) return;
    if (checked) {
      compared = m === q.model ? null : modelQuestion(m, m === 'monte' ? { ...q.key, minor: false } : q.key);
      if (compared) play(compared.lines, compared);
      else if (q.phrase) playItself(q);
      else play(q.lines, q);
    } else if (speed) {
      const heard = heardSeconds();
      if (heard !== null && heard < 0) return; // the cadence is still sounding
      a.model = m;
      // the time runs from the first chord of the model
      const own = heard === null ? null : heard - (q.lead ?? 0) * beatOf(q);
      a.early = own !== null && own < 0;
      a.seconds = a.early ? null : own;
      silence();
      solve();
    } else a.model = m;
  }
  function chooseDegree(d: number) {
    if (!a) return;
    a.bass[slot] = d;
    const free = a.bass.findIndex((x, i) => x === null && i > slot);
    slot = free >= 0 ? free : a.bass.includes(null) ? a.bass.indexOf(null) : Math.min(slot + 1, a.bass.length - 1);
  }

  const results = $derived(round.list.slice(0, round.done).map((_, i) => judge(i)));
  const right = $derived(results.filter((r) => r.all).length);
  const basses = $derived(results.filter((r) => r.bass.every(Boolean)).length);
  const items = $derived(tally(results.map((r, i) => ({ id: round.list[i].model, ok: r.model, given: round.answers[i].model, time: round.answers[i].seconds }))));
  function solve() {
    if (!q || !a) return;
    round.checked = true;
    const ok = judge(round.at);
    round.save({ ok: right, ...(s.bass ? { bass: basses } : {}), items: $state.snapshot(items) as HearingRound['items'], by: tally(results.map((r, i) => ({ id: round.list[i].key.minor ? 'minor' : 'major', ok: r.all }))) },
      { kind: 'model', question: q.phrase ? { ...q, lines: [], phrase: slim(q.phrase) } : q, beat: beatOf(q), right: ok.all, model: a.model, bass: s.bass ? $state.snapshot(a.bass) : [] });
    if (settings.focus && !ok.model) {
      const i = comeBack(round.list.map((x) => x.model), round.at, round.back), { model: m, key } = q;
      if (i === null) return;
      const x = voiced(hidden((s.lead ? withLead : modelQuestion)(m, setup.degrees.newKey ? { ...key, pc: Math.floor(Math.random() * 12) } : key)));
      round.replace(i, x, empty(x));
    }
  }
  const secure = $derived(right >= round.list.length * 0.9);
  const more = $derived(secure && level === 'own' ? nextModel(s.models) : undefined);
  function add(m: ModelId) {
    settings.models.models = [...s.models, m];
    saveSettings();
    start();
  }
</script>

{#if q && a}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })}</span>
    {#if speed && !checked}
      <p class="muted">{t('speed.rule')}</p>
    {:else}
      <PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]}>
        {#if checked && q.lead}<button class="btn big" onclick={() => playItself(q)}>{t('mod.lead.only')}</button>{/if}
      </PlayBar>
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
            onclick={() => (checked ? play(overBass(q, i), q) : (slot = i))}>{d ? name(d) : '·'}</button>
        {/each}
      </div>
      {#if !checked}<DegreeKeys {degrees} {name} small onchoose={chooseDegree} />{/if}
    {/if}

    {#if checked && result}
      <div class="feedback" role="status">
        <strong class:goodText={result.all} class:badText={!result.all}>{result.all ? t('deg.right') : t('deg.wrong.progression')}</strong>
        <span>{t('mod.solution', { model: model(q.model), list: q.bass.map(name).join(' – ') })}</span>
        {#if q.lead && !q.phrase}<span>{t('mod.lead.solution', { n: q.lead })}</span>{/if}
        {#if a.early}<span>{t('mod.lead.early')}</span>{/if}
        {#if a.seconds !== null}<span>{t('speed.taken', { s: timeText([{ id: '', n: 1, ok: 1, mixed: {}, time: a.seconds }]), i: Math.min(q.bass.length, Math.floor(a.seconds / (beatOf(q) * (q.phrase ? q.phrase.long : 1))) + 1), n: q.bass.length })}</span>{/if}
        <span>{t(`mod.${q.model}.hint`)}</span>
        <span class="muted small">{t(s.bass ? 'mod.compare.bass' : 'mod.compare')}</span>
      </div>
      {#if !result.all}
        <div class="row">
          {#if s.bass && !result.bass.every(Boolean)}<button class="btn" onclick={playOwn}>{t('own.hear')}</button>{/if}
          {#if !result.model && round.mayFollow}<button class="btn" onclick={follow}>{t('more.like', { n: FOLLOWING })}</button>{/if}
        </div>
      {/if}
      {#if q.phrase && !compared}
        <PhraseScore p={q.phrase} decorated beat={beatOf(q)} name={{ id: SAME[q.model], text: model(q.model) }} bind:plain bind:front />
      {:else if shown}
        <label class="check"><input type="checkbox" bind:checked={front} />{t('mix.front')}</label>
        <div>
          <strong>{model(shown.model)}</strong>
          <Score notes={shown.lines} {times} begins={shown.lead} key={spelled(shown.key)} now={now.time} onplay={(i) => play(slice(shown.lines, times[i], times[i + 1] ?? times[i] + 2), shown, times[i])} />
          <span class="muted small">{t('score.legend')}</span>
        </div>
      {/if}
      <button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button>
    {:else if !speed}
      <button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: right, n: round.list.length })} {kind} {level} {secure} {items} onstart={start} {onleave}
    more={more && { suggest: t('mod.suggest', { model: model(more) }), add: t('mod.add', { model: model(more) }), onadd: () => add(more) }}>
    {#if timeText(items)}<p>{t('speed.mean', { s: timeText(items) })}</p>{/if}
    {#if s.bass}<p>{t('phr.result.bass', { ok: basses, n: round.list.length })}</p>{/if}
  </RoundEnd>
{/if}
