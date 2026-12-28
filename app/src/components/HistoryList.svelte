<script lang="ts">
  // "Verlauf": everything that was done, from all three exercises. With a minimum time, a piece that
  // was not submitted stays hidden until that time is over.
  import { onMount } from 'svelte';
  import AttemptRow from './AttemptRow.svelte';
  import DictationRow from './DictationRow.svelte';
  import RoundRow from './RoundRow.svelte';
  import { AREAS, activity } from '../lib/activity';
  import { groupByDay } from '../lib/attempt';
  import { attemptList } from '../lib/attempts.svelte';
  import { lib, nav, settings, t, type Route } from '../lib/state.svelte';

  // the filter belongs to the route, so it is still there when coming back from an attempt
  const route = nav.stack[nav.stack.length - 1] as Extract<Route, { name: 'history' }>;
  let limit = $state(100);
  let unratedOnly = $state(false);
  let now = $state(new Date());
  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 30000);
    return () => clearInterval(timer);
  });

  const all = $derived(activity(attemptList(), lib.rounds, lib.dictations));
  const areas = $derived(AREAS.filter((x) => all.some((e) => e.area === x)));
  const mine = $derived(route.view ? all.filter((e) => e.area === route.view) : all);
  const unrated = $derived(mine.filter((e) => e.area === 'replay' && e.item.state === 'submitted'));
  const shown = $derived(unratedOnly && unrated.length ? unrated : mine);
  const days = $derived(groupByDay(shown.slice(0, limit)));
  const dayTitle = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString(settings.lang, { weekday: 'long', day: 'numeric', month: 'long' });
</script>

{#if !all.length}
  <section class="card"><p class="muted">{t('hist.empty')}</p></section>
{:else}
  <div class="filter">
  {#if areas.length > 1}
    <button class="chip" class:on={!route.view} aria-pressed={!route.view} onclick={() => (route.view = undefined)}>{t('hist.all')}</button>
    {#each areas as x}
      <button class="chip" class:on={route.view === x} aria-pressed={route.view === x} onclick={() => (route.view = x)}>{t(`nav.${x}`)}</button>
    {/each}
  {/if}
  {#if unrated.length}
    <button class="chip" class:on={unratedOnly} aria-pressed={unratedOnly} onclick={() => (unratedOnly = !unratedOnly)}>
      {t('hist.unrated', { n: unrated.length })}</button>
  {/if}
  </div>
  {#each days as d (d.day)}
    <section class="card day">
      <h3>{dayTitle(d.day)}</h3>
      <ul>
        {#each d.attempts as e (e.id)}
          <li>
            {#if e.area === 'replay'}<AttemptRow attempt={e.item} {now} />
            {:else if e.area === 'hearing'}<RoundRow round={e.item} />
            {:else}<DictationRow dictation={e.item} />{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#if shown.length > limit}
    <button class="btn" onclick={() => (limit += 100)}>{t('hist.more')}</button>
  {/if}
{/if}

<style>
  .filter { margin-bottom: 14px; display: flex; flex-wrap: wrap; gap: 6px; }
  .filter:empty { display: none; }
  .day { margin-bottom: 14px; }
  h3 { margin: 0 0 6px; font-size: 15px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  .muted { color: var(--muted); margin: 0; }
</style>
