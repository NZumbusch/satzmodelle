<script lang="ts">
  // "Verlauf": every opened exercise with start, end and how it ended. Exercises with a minimum time
  // keep piece and solution hidden until that time is over, then link to the solution.
  import { onMount } from 'svelte';
  import { allHistory } from '../lib/db';
  import { displayOutcome, durationMin, groupByDay, hiddenUntil, isHidden } from '../lib/history';
  import { lib, settings, t, go } from '../lib/state.svelte';
  import type { HistoryEntry } from '../lib/types';
  import type { I18nKey } from '../lib/i18n';

  let entries = $state<HistoryEntry[]>([]);
  let limit = $state(100);
  let now = $state(new Date());

  onMount(() => {
    allHistory().then((h) => (entries = h));
    // hidden entries become visible when their time is over
    const timer = window.setInterval(() => (now = new Date()), 30000);
    return () => clearInterval(timer);
  });

  const shown = $derived([...entries].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit));
  const days = $derived(groupByDay(shown));

  const clock = (iso: string) => new Date(iso).toLocaleTimeString(settings.lang, { hour: '2-digit', minute: '2-digit' });
  const dayTitle = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString(settings.lang, { weekday: 'long', day: 'numeric', month: 'long' });

  function name(e: HistoryEntry) {
    const m = lib.byId.get(e.modelId);
    const title = m?.title ?? e.info?.title ?? e.modelId;
    const composer = m?.composer ?? e.info?.composer;
    return `${composer ? composer + ': ' : ''}${title}`;
  }
  function categoryTitle(e: HistoryEntry) {
    const c = lib.byId.get(e.modelId)?.category ?? e.info?.category;
    return c ? (lib.catMap.get(c)?.title ?? e.info?.categoryTitle ?? c) : '';
  }
</script>

{#if !entries.length}
  <section class="card"><p class="muted">{t('hist.empty')}</p></section>
{:else}
  {#each days as d (d.day)}
    <section class="card day">
      <h3>{dayTitle(d.day)}</h3>
      <ul>
        {#each d.entries as e (e.id)}
          {@const hidden = isHidden(e, now)}
          {@const outcome = displayOutcome(e, now)}
          {@const dur = durationMin(e)}
          {@const linked = !hidden && lib.byId.has(e.modelId)}
          <li>
            <svelte:element this={linked ? 'button' : 'div'} class="row" class:linked role={linked ? 'link' : undefined}
              onclick={linked ? () => go({ name: 'model', id: e.modelId }) : undefined}>
              <span class="time">{clock(e.startedAt)}{#if e.endedAt}<span class="muted">{` – ${clock(e.endedAt)}`}</span>{/if}</span>
              <span class="what">
                {#if hidden}
                  <span class="name hiddenname">🔒 {t('hist.hidden', { t: clock(hiddenUntil(e)!.toISOString()) })}</span>
                {:else}
                  <span class="name">{name(e)}</span>
                  <span class="muted small">{categoryTitle(e)}</span>
                {/if}
                <span class="meta small">
                  {#if dur !== null}<span>{t('hist.minutes', { n: dur })}</span>{/if}
                  <span>{e.hintsUsed === 1 ? t('hist.hints1') : t('hist.hints', { n: e.hintsUsed })}</span>
                  {#if e.exam}<span>{e.plays === 1 ? t('hist.plays1') : t('hist.plays', { n: e.plays ?? 0 })}</span><span class="mode">{t('practice.mode.exam')}</span>{/if}
                  {#if e.timerMin}<span class="mode">⏱ {t('practice.mode.timer', { n: e.timerMin })}</span>{/if}
                  {#if e.srs}<span class="mode">{t('filter.order.srs')}</span>{/if}
                </span>
              </span>
              <span class="out {outcome}">{t(`hist.out.${outcome}` as I18nKey)}</span>
            </svelte:element>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#if entries.length > limit}
    <button class="btn" onclick={() => (limit += 100)}>{t('hist.more')}</button>
  {/if}
{/if}

<style>
  .day { margin-bottom: 14px; }
  h3 { margin: 0 0 6px; font-size: 15px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
  .row { width: 100%; display: grid; grid-template-columns: 7.5em minmax(0, 1fr) auto; gap: 4px 12px; align-items: center;
    padding: 10px 4px; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
  .linked { cursor: pointer; }
  @media (hover: hover) { .linked:hover { background: var(--surface-2); border-radius: 8px; } }
  .time { font-variant-numeric: tabular-nums; font-size: 14px; }
  .what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hiddenname { color: var(--muted); }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--muted); }
  .mode { color: var(--accent); }
  .small { font-size: 12px; }
  .muted { color: var(--muted); }
  .out { font-size: 13px; padding: 2px 10px; border-radius: 10px; border: 1px solid var(--line); white-space: nowrap; color: var(--muted); }
  .out.yes { color: var(--good); border-color: var(--good); }
  .out.partly { color: var(--mid); border-color: var(--mid); }
  .out.no { color: var(--bad); border-color: var(--bad); }
  .out.open { color: var(--accent); border-color: var(--accent); }
  @media (max-width: 560px) {
    .row { grid-template-columns: minmax(0, 1fr) auto; }
    .time { grid-column: 1 / -1; font-size: 12px; color: var(--muted); }
  }
</style>
