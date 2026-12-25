<script lang="ts">
  // The running session: exercise -> comparison -> next exercise -> summary.
  import { onMount, untrack } from 'svelte';
  import Compare from './Compare.svelte';
  import Exercise from './Exercise.svelte';
  import Rating from './Rating.svelte';
  import Summary from './Summary.svelte';
  import { ask } from '../../lib/dialog.svelte';
  import { leave, next, openExercise, practice, rate } from '../../lib/practice.svelte';
  import { isOver } from '../../lib/session';
  import { home, lib, setGuard, settings, t } from '../../lib/state.svelte';

  const session = $derived(practice.session);
  const attempt = $derived(practice.attempt);
  const over = $derived(!session || isOver(session));
  const m = $derived(attempt ? lib.byId.get(attempt.modelId) : undefined);
  const comparing = $derived(!!attempt && attempt.state !== 'practising');
  const last = $derived(!!session && session.pos >= session.ids.length - 1);
  const title = $derived(session ? t('practice.task', { i: session.pos + 1, n: session.ids.length }) : '');

  let semitones = $state(0);
  let unsaved = $state(false);
  let leaving = false;

  // every exercise that comes up starts its own attempt, however the session got here
  $effect(() => {
    if (!session || over || session.current || leaving) return;
    untrack(() => {
      semitones = 0;
      window.scrollTo({ top: 0 });
      openExercise();
    });
  });
  $effect(() => { if (comparing) window.scrollTo({ top: 0 }); });

  onMount(() => {
    if (!practice.session) { home(); return; }
    setGuard(async () => {
      if (practice.attempt?.state === 'practising' && unsaved
        && !(await ask({ text: t('practice.leave.confirm'), ok: 'practice.leave', cancel: 'practice.stay', danger: true }))) return false;
      leaving = true;
      await leave();
      return true;
    });
  });
</script>

{#if session && over}
  <div class="practice"><Summary {session} /></div>
{:else if session && attempt && m}
  <div class="practice">
    <header class="phead">
      <span class="count">{title}
        {#if attempt.kind !== 'free'}<span class="mode">{t(`kind.${attempt.kind}`)}</span>{/if}
        {#if attempt.conditions.timerMin}<span class="mode">⏱ {t('practice.mode.timer', { n: attempt.conditions.timerMin })}</span>{/if}</span>
      <span class="cat">{comparing || !settings.blind ? (lib.catMap.get(m.category)?.title ?? m.category) : t('practice.hidden')}</span>
    </header>
    {#key attempt.id}
      {#if comparing}
        <Compare {m} {attempt} bind:semitones {title} />
        <section class="card nextbar">
          <p class="ask">{attempt.gaveUp ? t('compare.gaveUp') : t('practice.rate')}</p>
          <div class="btns">
            {#if !attempt.gaveUp}<Rating {attempt} onrate={rate} />{/if}
            <button class="btn primary go" disabled={attempt.state !== 'rated'} onclick={() => next()}>{last ? t('practice.finish') : t('practice.next')} →</button>
          </div>
        </section>
      {:else}
        <Exercise {m} {attempt} tempo={session.tempo} {title} bind:semitones bind:unsaved />
      {/if}
    {/key}
  </div>
{/if}

<style>
  .practice { display: flex; flex-direction: column; gap: 14px; }
  .phead { display: flex; justify-content: space-between; gap: 4px 12px; align-items: baseline; flex-wrap: wrap; }
  .count { font-weight: 600; }
  .cat { color: var(--muted); font-size: 14px; }
  .mode { margin-left: 8px; font-size: 12px; font-weight: 500; color: var(--accent); border: 1px solid var(--accent); border-radius: 10px; padding: 1px 8px; }
  .ask { margin: 0; font-weight: 500; }
</style>
