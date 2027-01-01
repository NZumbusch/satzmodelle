<script lang="ts">
  // Passages like in a Vivaldi concerto: listen, write the bass on paper, then compare it with the solution.
  import { onDestroy, onMount } from 'svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import { slim, type Grade } from '../lib/examples';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, silence } from '../lib/listening.svelte';
  import { beatIn } from '../lib/metre';
  import { arrange, bassInFront } from '../lib/mix';
  import { PACE, phraseRound, spelledKeyName, type Phrase } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { lib, settings, t } from '../lib/state.svelte';
  import { tunedNeed } from '../lib/tune';

  let { setup, level, run, onleave }: { setup: HearingSetup; level: Difficulty; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  const s = $derived(setup.phrases), beat = $derived(PACE[s.tempo]);
  const GRADES: Grade[] = ['all', 'some', 'none'];
  const FOLLOWING = 5;
  let plain = $state(false), front = $state(false);

  // svelte-ignore state_referenced_locally
  const round = new Round<Phrase, { bass: Grade | null; models: Grade | null }>({
    kind: 'phrase', level, setup, key: (x) => x.key, auto: false, opened: () => { plain = front = false; },
    music: (x, solved) => { const lines = solved && plain ? x.plain : x.lines; return { lines: solved && front ? bassInFront(lines) : lines, beat: beatIn(x, beat) }; },
  });
  const p = $derived(round.q), g = $derived(round.a);
  const isSequence = (x: string): x is SequenceId => (SEQUENCES as readonly string[]).includes(x);
  const sequences = (x: Phrase) => [...new Set(x.parts.map((y) => y.id).filter(isSequence))];

  onMount(() => (run ? round.resume(run, true) : start()));
  onDestroy(silence);

  // the plain version keeps an even balance, so that everything can be heard
  const played = (x: Phrase) => ({ ...x, lines: arrange(x, setup.mix, s.decoration, settings.synthVoice === 'ensemble') });
  function start() {
    const list = phraseRound({ ...$state.snapshot(s), need: settings.focus ? tunedNeed(lib.rounds, 'phrase') : undefined }, setup.degrees.mode).map(played);
    round.begin(list, list.map(() => ({ bass: null, models: null })));
  }
  /** Five more of the same form with the sequences of this one. */
  function follow() {
    if (!p) return;
    const models = sequences(p), list = phraseRound({ ...$state.snapshot(s), form: p.form, ordinary: !models.length, whole: false, ...(models.length ? { models } : {}) }, p.key.minor ? 'minor' : 'major', Math.random, FOLLOWING).map(played);
    round.follow(list, list.map(() => ({ bass: null, models: null })));
  }
  function solve() {
    silence();
    round.checked = true;
    round.keep();
  }

  const whole = (y: { bass: Grade | null; models: Grade | null }) => y.bass === 'all' && y.models === 'all';
  function grade(k: 'bass' | 'models', x: Grade) {
    if (!g || !p) return;
    g[k] = x;
    round.keep();
    if (!g.bass || !g.models) return;
    const done = round.answers.slice(0, round.done), of = (i: number) => round.list[i];
    round.save({
      ok: done.filter(whole).length, bass: done.filter((y) => y.bass === 'all').length, plays: round.plays.slice(0, round.done).reduce((a, n) => a + n, 0),
      items: tally(done.flatMap((y, i) => of(i).parts.filter((z) => isSequence(z.id)).map((z) => ({ id: z.id, ok: y.models === 'all' })))) as HearingRound['items'],
      by: tally(done.flatMap((y, i) => [of(i).key.minor ? 'minor' : 'major', of(i).form].map((id) => ({ id, ok: whole(y) })))),
    }, { kind: 'phrase', phrase: slim(p), decorated: s.decoration !== 'none', beat: beatIn(p, beat), right: whole(g), bass: g.bass, models: g.models });
  }

  const count = (k: 'bass' | 'models') => round.answers.filter((x) => x[k] === 'all').length;
  /** sequences of passages in which not all were recognised */
  const again = $derived([...new Set(round.list.flatMap((x, i) => (round.answers[i]?.models === 'all' ? [] : sequences(x))))]);
</script>

{#if p && g}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })} · {t(`phr.form.${p.form}`)} · {t('phr.starts', { key: spelledKeyName(p.key) })}</span>
    {#key round.at}<PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={round.checked ? undefined : round.plays[round.at]} />{/key}
    {#if !round.checked}
      <h2>{t(p.form === 'tutti' ? 'phr.ask.tutti' : 'phr.ask.solo')}</h2>
      <div class="foot"><button class="btn primary big" disabled={!round.plays[round.at]} onclick={solve}>{t('phr.solve')}</button></div>
    {:else}
      <h2>{t('phr.solution')}</h2>
      {#if p.form === 'solo'}<p>{t('phr.keys', { from: spelledKeyName(p.key), to: spelledKeyName(p.end) })}</p>{/if}
      <PhraseScore {p} decorated={s.decoration !== 'none'} beat={beatIn(p, beat)} bind:plain bind:front />
      {#if g.bass && g.models && !whole(g) && round.mayFollow}<button class="btn" onclick={follow}>{t('more.like', { n: FOLLOWING })}</button>{/if}
      <!-- stays in reach while the score is compared -->
      <div class="foot grades">
        {#each ['bass', 'models'] as const as k}
          <div role="group" aria-label={t(`phr.grade.${k}`)}>
            <span>{t(`phr.grade.${k}`)}</span>
            {#each GRADES as x}<button class="chip" class:on={g[k] === x} aria-pressed={g[k] === x} onclick={() => grade(k, x)}>{t(`phr.grade.${x}`)}</button>{/each}
          </div>
        {/each}
        {#if g.bass && g.models}<button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button>{/if}
      </div>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('phr.result')} kind="phrase" {level} secure={round.answers.filter(whole).length >= round.list.length * 0.9} onstart={start} {onleave}>
    <p>{t('phr.result.bass', { ok: count('bass'), n: round.list.length })}<br />{t('phr.result.models', { ok: count('models'), n: round.list.length })}</p>
    {#if again.length}<p class="muted">{t('phr.result.again', { list: again.map((x) => t(`seq.${x}`)).join(', ') })}</p>{/if}
  </RoundEnd>
{/if}

<style>
  .grades { flex-direction: column; }
  .grades > div { display: flex; align-items: center; gap: 6px; }
  .grades span { flex: 1; font-size: 14px; }
</style>
