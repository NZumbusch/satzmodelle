<script lang="ts">
  // A passage stops: which degree is in the bass, and is it still the home key?
  import { onDestroy, onMount } from 'svelte';
  import PhraseScore from './PhraseScore.svelte';
  import Score from './Score.svelte';
  import { cadenceSounds, playSounds, stopCadence, type Sound } from '../lib/cadence';
  import { itemName, mixedText } from '../lib/labels';
  import { slim } from '../lib/examples';
  import { harder, type Difficulty, type HearingSetup } from '../lib/levels';
  import { arrange } from '../lib/mix';
  import type { LineNote } from '../lib/models';
  import { NEIGHBOURS, PACE, excerpt, goalId, relatedKey, spelledKeyName } from '../lib/phrases';
  import { pauseActive } from '../lib/playback';
  import { needs } from '../lib/weak';
  import { tally, type HearingRound } from '../lib/rounds';
  import { saveRound } from '../lib/rounds.svelte';
  import { pitch } from '../lib/sequences';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { readingOf, untilStop, whereRound, type WhereQuestion } from '../lib/where';

  let { setup, level, onleave }: { setup: HearingSetup; level: Difficulty; onleave: () => void } = $props();
  const s = $derived(setup.phrases);
  const modulating = $derived(s.form !== 'tutti');
  let id = '', startedAt = '';
  let round = $state.raw<(WhereQuestion & { lines: LineNote[] })[]>([]);
  let answers = $state<{ degree: number | null; away: boolean | null; target: number | null }[]>([]);
  let at = $state(0);
  let checked = $state(false);
  /** the whole passage instead of its last chords */
  let whole = $state(false);

  const q = $derived(round[at]);
  const a = $derived(answers[at]);
  const reading = (i: number) => readingOf(round[i], answers[i].target);
  const isRight = (i: number) => answers[i].degree === reading(i).degree && (!modulating || answers[i].target === reading(i).target);
  /** what the answer is compared with, and the other right answer if there is one */
  const sol = $derived(q && a ? reading(at) : q);
  const other = $derived(q?.also ? (sol === q ? q.also : q) : undefined);
  const right = $derived(!!q && isRight(at));
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const DEGREES = [1, 2, 3, 4, 5, 6, 7];
  /** the last chords in the key that is reached, for the score */
  const from = $derived.by(() => {
    let i = q ? q.stop : 0;
    while (q && i > 0 && q.stop - i < 4 && q.phrase.harmonies[i - 1].key === q.key) i--;
    return i;
  });

  onMount(start);
  onDestroy(stopCadence);

  function sound(sounds: Sound[], lines: LineNote[] = []) {
    pauseActive();
    playSounds(sounds, settings.synthVoice, 1, { lines, beat: PACE[s.tempo] });
  }
  const hear = (cadence: boolean) => q && sound(cadence ? [...cadenceSounds(q.phrase.key), { notes: [], seconds: 0.6 }] : [], q.lines);
  /** the tonic, then a degree */
  function compare(d: number) {
    const tonic = pitch(sol.key, 0).m;
    const own = d === sol.degree ? q.phrase.harmonies[q.stop].voices[0].m : pitch(sol.key, d - 1, sol.key.minor && d === 7 ? 1 : 0).m;
    sound([{ notes: [tonic], seconds: 1 }, { notes: [own], seconds: 1.6 }]);
  }
  function start() {
    round = whereRound($state.snapshot(s), setup.degrees.mode, Math.random, undefined, settings.focus ? needs(lib.rounds, 'where') : undefined).map((x) => ({ ...x, lines: untilStop(arrange(x.phrase, setup.mix, s.decoration, settings.synthVoice === 'ensemble'), x) }));
    answers = round.map(() => ({ degree: null, away: null, target: null }));
    id = crypto.randomUUID();
    startedAt = new Date().toISOString();
    open(0);
  }
  function open(i: number) {
    at = i;
    checked = whole = false;
    scrollTo(0, 0);
    if (round[i]) hear(true);
    else stopCadence();
  }
  function choose(d: number) {
    if (checked) return compare(d);
    a.degree = d;
    if (!modulating) solve();
  }

  const keyAt = (step: number) => (step ? relatedKey(q.phrase.key, step) : q.phrase.key);
  /** afterwards a key can be heard */
  function chooseKey(step: number) {
    if (checked) return sound(cadenceSounds(keyAt(step)));
    a.target = step;
    a.away = step !== 0;
  }

  const done = $derived(Math.min(round.length, at + (checked ? 1 : 0)));
  const count = $derived(round.slice(0, done).filter((_, i) => isRight(i)).length);
  const items = $derived(tally(round.slice(0, done).flatMap((q, i) => {
    const x = { phrase: q.phrase, ...reading(i) }, y = answers[i], keyRight = !modulating || y.target === x.target;
    const goal = (step: number | null) => (step === null ? null : step ? goalId(x.phrase.key.minor, step) : 'home');
    // counted in the wrong key, a wrong degree says nothing about the ear for degrees
    return [{ id: x.degree, ok: y.degree === x.degree, given: keyRight ? y.degree : null }, 
      // first whether the key has changed at all, then which key it is
      ...(modulating ? [{ id: x.away ? 'away' : 'home', ok: y.away === x.away, given: x.away ? 'home' : goal(y.target) }] : []),
      ...(modulating && x.away ? [{ id: goal(x.target)!, ok: keyRight, given: goal(y.target) }] : [])];
  })));
  function solve() {
    checked = true;
    const now = new Date().toISOString();
    const by = tally(round.slice(0, done).flatMap((q, i) => {
      const ok = isRight(i), h = q.phrase.harmonies[q.stop], x = reading(i);
      return [{ id: x.key.minor ? 'minor' : 'major', ok }, { id: q.phrase.form, ok }, { id: h.root + 1 === q.degree ? 'root' : 'inverted', ok: answers[i].degree === x.degree }];
    }));
    saveRound({ id, kind: 'where', level, startedAt, endedAt: now, updatedAt: now, of: round.length, n: done, ok: count, items: $state.snapshot(items) as HearingRound['items'], by },
      { kind: 'where', phrase: slim({ ...q.phrase, lines: q.lines }), decorated: s.decoration !== 'none', beat: PACE[s.tempo], right, stop: q.stop, degree: sol.degree, away: sol.away, key: sol.key, ...(other ? { also: { degree: other.degree, key: other.key } } : {}), given: $state.snapshot(a) });
  }
  const next = $derived(round.length && count >= round.length * 0.9 ? harder(level, 'where') : undefined);
  function raise() {
    if (next) settings.levels.where = next;
    saveSettings();
    start();
  }
</script>

{#if q && a}
  <section class="card task">
    <span class="muted">{t('deg.of', { i: at + 1, n: round.length })} · {t('phr.starts', { key: spelledKeyName(q.phrase.key) })}</span>
    <div class="row">
      <button class="btn primary big" onclick={() => hear(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play')}
      </button>
      <button class="btn big" onclick={() => hear(false)}>{t('deg.playOnly')}</button>
      <button class="btn big" onclick={stopCadence}>{t('phr.stop')}</button>
    </div>

    <div>
      <h2>{t('where.ask')}</h2>
      {#if modulating}<p class="muted small">{t('where.count')}</p>{/if}
    </div>
    <div class="keys" role="group" aria-label={t('deg.degrees')}>
      {#each DEGREES as d}
        <button class="key" class:on={!checked && a.degree === d} class:good={checked && d === sol.degree} class:bad={checked && d === a.degree && d !== sol.degree}
          aria-pressed={a.degree === d} aria-label={t('deg.degree', { d })} onclick={() => choose(d)}>{d}</button>
      {/each}
    </div>
    {#if modulating}
      <div role="group" aria-label={t('where.askKey')}>
        <h2>{t('where.askKey')}</h2>
        <div class="circle">
          {#each NEIGHBOURS[q.phrase.key.minor ? 'minor' : 'major'].flat() as x (x)}
            <button class="key tonality" class:on={!checked && a.target === x} class:good={checked && sol.target === x} class:bad={checked && a.target === x && sol.target !== x}
              aria-pressed={a.target === x} onclick={() => chooseKey(x)}>{spelledKeyName(keyAt(x))}<small>{x ? t('where.step', { d: ROMAN[x + 1] }) : t('where.home')}</small></button>
          {/each}
        </div>
      </div>
    {/if}

    {#if checked}
      <div class="feedback" role="status">
        <strong class:goodText={right} class:badText={!right}>{t(right ? 'deg.right' : 'deg.wrong.progression')}</strong>
        <span>{[sol, ...(other ? [other] : [])].map((r) => t('where.solution', { d: r.degree, key: spelledKeyName(r.key) })).join(` ${t('where.or')} `)}</span>
        {#if other}<span>{t('where.both')}</span>{/if}
        <span class="muted small">{t(modulating ? 'where.compare.key' : 'where.compare')}</span>
      </div>
      <div>
        {#if from > 0}<label class="check"><input type="checkbox" bind:checked={whole} />{t('where.whole')}</label>{/if}
        {#if !whole}<strong>{t('where.last')}</strong>
        <Score notes={excerpt(q.phrase, from, q.stop + 1, false)} times={q.phrase.harmonies.slice(from, q.stop + 1).map((h) => h.at - q.phrase.harmonies[from].at)} key={q.key} split
          onplay={(i) => sound([], excerpt(q.phrase, from + i, from + i + 1, false))} />{/if}
      </div>
      {#if whole}<PhraseScore p={{ ...q.phrase, lines: q.lines }} decorated={s.decoration !== 'none'} beat={PACE[s.tempo]} until={q.stop} />{/if}
      <button class="btn primary big" onclick={() => open(at + 1)}>{t(at + 1 < round.length ? 'deg.next' : 'deg.finish')}</button>
    {:else if modulating}
      <button class="btn primary big" disabled={a.degree === null || a.target === null} onclick={solve}>{t('deg.check')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.length}
  <section class="card task">
    <h2>{t('deg.result', { ok: count, n: round.length })}</h2>
    <ul>
      {#each items as row (row.id)}
        <li><strong>{itemName('where', row.id)}</strong> <span>{row.ok}/{row.n}</span> <span class="muted small">{mixedText('where', row)}</span></li>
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
  .row { margin-top: 0; }
  .btn svg { width: 24px; height: 24px; fill: currentColor; }
  .keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 8px; }
  .key { font: inherit; font-size: 22px; font-weight: 600; color: var(--text); background: var(--surface-2); border: 2px solid transparent; border-radius: 12px; min-height: 64px; cursor: pointer; padding: 0; }
  .circle { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
  .tonality { font-size: 17px; min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .tonality small { font-size: 12px; font-weight: 400; color: var(--muted); }
  .key.on { border-color: var(--accent); }
  .good { border-color: var(--good); color: var(--good); opacity: 1; }
  .bad { border-color: var(--bad); color: var(--bad); opacity: 1; }
  .goodText { color: var(--good); }
  .badText { color: var(--bad); }
  .feedback { display: flex; flex-direction: column; gap: 4px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 8px 0; }
  li + li { border-top: 1px solid var(--line); }
  .check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
  .check input { width: 20px; height: 20px; accent-color: var(--accent); flex: none; }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
