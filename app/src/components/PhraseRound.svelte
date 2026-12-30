<script lang="ts">
  // Passages like in a Vivaldi concerto: listen, write the bass on paper, then compare it with the solution.
  import { onDestroy, onMount } from 'svelte';
  import PhraseScore from './PhraseScore.svelte';
  import { keySounds, playSounds, prepareSounds, stopCadence } from '../lib/cadence';
  import type { LineNote } from '../lib/models';
  import { PACE, phraseRound, spelledKeyName, type Phrase } from '../lib/phrases';
  import { arrange, bassInFront } from '../lib/mix';
  import { pauseActive } from '../lib/playback';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';

  import { slim, type Grade } from '../lib/examples';
  import { harder, type Difficulty, type HearingSetup } from '../lib/levels';
  import { needs } from '../lib/weak';
  import { tally, type HearingRound } from '../lib/rounds';
  import { saveRound } from '../lib/rounds.svelte';

  let { setup, level, onleave }: { setup: HearingSetup; level: Difficulty; onleave: () => void } = $props();
  const s = $derived(setup.phrases);
  let id = '', startedAt = '';
  const GRADES: Grade[] = ['all', 'some', 'none'];

  let round = $state.raw<Phrase[]>([]);
  let grades = $state<{ bass: Grade | null; models: Grade | null; plays: number }[]>([]);
  let at = $state(0);
  let open = $state(false);
  let plain = $state(false);
  let front = $state(false);

  const p = $derived<Phrase | undefined>(round[at]);
  const g = $derived(grades[at]);
  const isSequence = (x: string): x is SequenceId => (SEQUENCES as readonly string[]).includes(x);

  onMount(start);
  onDestroy(stopCadence);

  function play(lines: LineNote[], cadence?: Phrase) {
    pauseActive();
    if (open && front) lines = bassInFront(lines);
    playSounds(cadence ? keySounds(cadence.key) : [], settings.synthVoice, 1, { lines, beat: PACE[s.tempo] });
  }
  function hear(cadence: boolean) {
    if (!p) return;
    if (!open) g.plays++;
    play(open && plain ? p.plain : p.lines, cadence ? p : undefined);
  }
  function start() {
    // the plain version keeps an even balance, so that everything can be heard
    round = phraseRound({ ...$state.snapshot(s), need: settings.focus ? needs(lib.rounds, 'phrase') : undefined }, setup.degrees.mode)
      .map((x) => ({ ...x, lines: arrange(x, setup.mix, s.decoration, settings.synthVoice === 'ensemble') }));
    grades = round.map(() => ({ bass: null, models: null, plays: 0 }));
    id = crypto.randomUUID();
    startedAt = new Date().toISOString();
    show(0);
  }
  function show(i: number) {
    at = i;
    open = plain = front = false;
    stopCadence();
    scrollTo(0, 0);
    if (round[i]) prepareSounds(keySounds(round[i].key), settings.synthVoice, { lines: round[i].lines, beat: PACE[s.tempo] });
  }
  function solve() {
    stopCadence();
    open = true;
  }

  function grade(k: 'bass' | 'models', x: Grade) {
    g[k] = x;
    if (!g.bass || !g.models) return;
    const done = grades.slice(0, at + 1), now = new Date().toISOString();
    saveRound({
      id, kind: 'phrase', level, startedAt, endedAt: now, updatedAt: now, of: round.length, n: done.length,
      ok: done.filter((y) => y.bass === 'all' && y.models === 'all').length, bass: done.filter((y) => y.bass === 'all').length,
      plays: done.reduce((n, y) => n + y.plays, 0),
      items: tally(done.flatMap((y, i) => round[i].parts.filter((z) => isSequence(z.id)).map((z) => ({ id: z.id, ok: y.models === 'all' })))) as HearingRound['items'],
      by: tally(done.flatMap((y, i) => [round[i].key.minor ? 'minor' : 'major', round[i].form].map((id) => ({ id, ok: y.bass === 'all' && y.models === 'all' })))),
    }, { kind: 'phrase', phrase: slim(round[at]), decorated: s.decoration !== 'none', beat: PACE[s.tempo], right: g.bass === 'all' && g.models === 'all', bass: g.bass, models: g.models });
  }
  const next = $derived(round.length && grades.filter((x) => x.bass === 'all' && x.models === 'all').length >= round.length * 0.9 ? harder(level, 'phrase') : undefined);
  function raise() {
    if (next) settings.levels.phrase = next;
    saveSettings();
    start();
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
      <p class="muted">{t('phr.plays', { n: g.plays })}</p>
      <button class="btn primary big" disabled={!g.plays} onclick={solve}>{t('phr.solve')}</button>
    {:else}
      <h2>{t('phr.solution')}</h2>
      {#if p.form === 'solo'}<p>{t('phr.keys', { from: spelledKeyName(p.key), to: spelledKeyName(p.end) })}</p>{/if}
      <PhraseScore {p} decorated={s.decoration !== 'none'} beat={PACE[s.tempo]} bind:plain bind:front />
      {#each ['bass', 'models'] as const as k}
        <div role="group" aria-label={t(`phr.grade.${k}`)}>
          <span class="lbl">{t(`phr.grade.${k}`)}</span>
          <div class="row">
            {#each GRADES as x}<button class="chip" class:on={g[k] === x} aria-pressed={g[k] === x} onclick={() => grade(k, x)}>{t(`phr.grade.${x}`)}</button>{/each}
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
  .icon { width: 24px; height: 24px; fill: currentColor; }
  .lbl { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  .muted { color: var(--muted); }
</style>
