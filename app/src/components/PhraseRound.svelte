<script lang="ts">
  // Passages like in a Vivaldi concerto: listen, write the bass on paper, then compare it with the solution.
  import { onDestroy, onMount } from 'svelte';
  import Score from './Score.svelte';
  import { cadenceSounds, playSounds, stopCadence } from '../lib/cadence';
  import { TEMPI, type LineNote } from '../lib/models';
  import { excerpt, phraseRound, spelledKeyName, type Part, type Phrase } from '../lib/phrases';
  import { bassInFront, continuo, mix } from '../lib/mix';
  import { pauseActive } from '../lib/playback';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { settings, t } from '../lib/state.svelte';

  let { onleave }: { onleave: () => void } = $props();
  const s = settings.phrases;
  const GRADES = ['all', 'some', 'none'] as const;
  type Grade = (typeof GRADES)[number];

  let round = $state.raw<Phrase[]>([]);
  let grades = $state<{ bass: Grade | null; models: Grade | null }[]>([]);
  let at = $state(0);
  let plays = $state(0);
  let open = $state(false);
  let plain = $state(false);
  let front = $state(false);

  const p = $derived<Phrase | undefined>(round[at]);
  const g = $derived(grades[at]);
  const isSequence = (x: string): x is SequenceId => (SEQUENCES as readonly string[]).includes(x);
  const partName = (x: Part) => t(isSequence(x.id) ? `seq.${x.id}` : `phr.part.${x.id}`);
  const place = (x: Phrase, i: number) => {
    const last = x.parts.length - 1;
    if (x.form === 'tutti') return t(i === 0 ? 'phr.place.vordersatz' : i === last ? 'phr.place.epilog' : 'phr.place.fortspinnung');
    return t(i === 0 ? 'phr.place.old' : i >= last - 1 ? 'phr.place.new' : 'phr.place.modulation');
  };

  onMount(start);
  onDestroy(stopCadence);

  function play(lines: LineNote[], cadence?: Phrase) {
    pauseActive();
    if (open && front) lines = bassInFront(lines);
    playSounds(cadence ? [...cadenceSounds(cadence.key), { notes: [], seconds: 0.6 }] : [], settings.synthVoice, 1, { lines, beat: TEMPI[s.tempo] });
  }
  function hear(cadence: boolean) {
    if (!p) return;
    if (!open) plays++;
    play(open && plain ? p.plain : p.lines, cadence ? p : undefined);
  }
  function start() {
    // the plain version keeps an even balance, so that everything can be heard
    round = phraseRound($state.snapshot(s), settings.degrees.mode)
      .map((x) => {
        const parts = x.parts.map((y) => ({ from: x.harmonies[y.from].at, inner: x.form === 'solo' && isSequence(y.id) }));
        const played = settings.synthVoice === 'ensemble' ? continuo(x.lines, settings.mix.continuo, parts, s.decoration === 'upper' || s.decoration === 'both') : x.lines;
        return { ...x, lines: mix(played, settings.mix, x.form, parts.map((y) => y.from)) };
      });
    grades = round.map(() => ({ bass: null, models: null }));
    show(0);
  }
  function show(i: number) {
    at = i;
    plays = 0;
    open = plain = front = false;
    stopCadence();
    scrollTo(0, 0);
  }
  function solve() {
    stopCadence();
    open = true;
  }

  const count = (k: 'bass' | 'models') => grades.filter((x) => x[k] === 'all').length;
  /** sequences of passages in which not all were recognised */
  const again = $derived([...new Set(round.flatMap((x, i) => (grades[i]?.models === 'all' ? [] : x.parts.map((y) => y.id).filter(isSequence))))]);
</script>

{#if p && g}
  <section class="card task">
    <span class="muted">{t('deg.of', { i: at + 1, n: round.length })} · {t(`phr.form.${p.form}`)} · {t('phr.starts', { key: spelledKeyName(p.key) })}</span>
    <div class="row">
      <button class="btn primary big" onclick={() => hear(true)}>
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play')}
      </button>
      <button class="btn big" onclick={() => hear(false)}>{t('deg.playOnly')}</button>
      <button class="btn big" onclick={stopCadence}>{t('phr.stop')}</button>
    </div>

    {#if !open}
      <h2>{t(p.form === 'tutti' ? 'phr.ask.tutti' : 'phr.ask.solo')}</h2>
      <p class="muted">{t('phr.plays', { n: plays })}</p>
      <button class="btn primary big" disabled={!plays} onclick={solve}>{t('phr.solve')}</button>
    {:else}
      <h2>{t('phr.solution')}</h2>
      {#if p.form === 'solo'}<p>{t('phr.keys', { from: spelledKeyName(p.key), to: spelledKeyName(p.end) })}</p>{/if}
      {#if s.decoration !== 'none'}
        <label class="check"><input type="checkbox" bind:checked={plain} />{t('phr.plain')}</label>
      {/if}
      <label class="check"><input type="checkbox" bind:checked={front} />{t('mix.front')}</label>
      {#each p.parts as part, i}
        {@const to = Math.min(part.to + 1, p.harmonies.length)}
        {@const from = p.harmonies[part.from].at}
        <div class="part">
          <div class="head">
            <span><span class="muted small">{place(p, i)}</span><strong>{partName(part)}</strong></span>
            <button class="btn" aria-label={t('phr.hear', { part: partName(part) })} onclick={() => play(excerpt(p, part.from, part.to, !plain))}>
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            </button>
          </div>
          <Score notes={excerpt(p, part.from, to, !plain)} times={p.harmonies.slice(part.from, to).map((h) => h.at - from)} key={part.key}
            ends={to > part.to ? p.harmonies[part.to].at - from : undefined} onplay={(k) => play(excerpt(p, part.from + k, part.from + k + 1, false))} />
          {#if isSequence(part.id)}<p class="muted small">{t(`seq.${part.id}.hint`)}</p>{/if}
        </div>
      {/each}
      <p class="muted small">{t('score.legend')} {t('phr.pale')}</p>
      {#each ['bass', 'models'] as const as k}
        <div role="group" aria-label={t(`phr.grade.${k}`)}>
          <span class="lbl">{t(`phr.grade.${k}`)}</span>
          <div class="row">
            {#each GRADES as x}<button class="chip" class:on={g[k] === x} aria-pressed={g[k] === x} onclick={() => (g[k] = x)}>{t(`phr.grade.${x}`)}</button>{/each}
          </div>
        </div>
      {/each}
      <button class="btn primary big" disabled={!g.bass || !g.models} onclick={() => show(at + 1)}>{t(at + 1 < round.length ? 'deg.next' : 'deg.finish')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.length}
  <section class="card task">
    <h2>{t('phr.result')}</h2>
    <p>{t('phr.result.bass', { ok: count('bass'), n: round.length })}<br />{t('phr.result.models', { ok: count('models'), n: round.length })}</p>
    {#if again.length}<p class="muted">{t('phr.result.again', { list: again.map((x) => t(`seq.${x}`)).join(', ') })}</p>{/if}
    <div class="row">
      <button class="btn primary big" onclick={start}>{t('deg.again')}</button>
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
  .icon { width: 24px; height: 24px; fill: currentColor; }
  .part { border-top: 1px solid var(--line); padding-top: 12px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .head > span { display: flex; flex-direction: column; }
  .check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
  .check input { width: 20px; height: 20px; accent-color: var(--accent); flex: none; }
  .lbl { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
