<script lang="ts">
  // "Verlauf": every opened exercise and how it ended. With a minimum time, a piece that was not
  // submitted stays hidden until that time is over.
  import { onMount } from 'svelte';
  import AttemptRow from './AttemptRow.svelte';
  import { groupByDay } from '../lib/attempt';
  import { attemptList } from '../lib/attempts.svelte';
  import { settings, t } from '../lib/state.svelte';

  let limit = $state(100);
  let unratedOnly = $state(false);
  let now = $state(new Date());
  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 30000);
    return () => clearInterval(timer);
  });

  const all = $derived(attemptList().sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
  const unrated = $derived(all.filter((a) => a.state === 'submitted'));
  const shown = $derived(unratedOnly && unrated.length ? unrated : all);
  const days = $derived(groupByDay(shown.slice(0, limit)));
  const dayTitle = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString(settings.lang, { weekday: 'long', day: 'numeric', month: 'long' });
</script>

{#if !all.length}
  <section class="card"><p class="muted">{t('hist.empty')}</p></section>
{:else}
  {#if unrated.length}
    <button class="chip filter" class:on={unratedOnly} aria-pressed={unratedOnly} onclick={() => (unratedOnly = !unratedOnly)}>
      {t('hist.unrated', { n: unrated.length })}</button>
  {/if}
  {#each days as d (d.day)}
    <section class="card day">
      <h3>{dayTitle(d.day)}</h3>
      <ul>{#each d.attempts as a (a.id)}<li><AttemptRow attempt={a} {now} /></li>{/each}</ul>
    </section>
  {/each}
  {#if shown.length > limit}
    <button class="btn" onclick={() => (limit += 100)}>{t('hist.more')}</button>
  {/if}
{/if}

<style>
  .filter { margin-bottom: 14px; }
  .day { margin-bottom: 14px; }
  h3 { margin: 0 0 6px; font-size: 15px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  .muted { color: var(--muted); margin: 0; }
</style>
