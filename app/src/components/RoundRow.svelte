<script lang="ts">
  // A listening round in the history; a tap shows the single degrees, models or sequences.
  import { hasExamples } from '../lib/db';
  import { itemName, mixedText, timeText } from '../lib/labels';
  import type { HearingRound } from '../lib/rounds';
  import { go, settings, t } from '../lib/state.svelte';

  let { round: r }: { round: HearingRound } = $props();
  let open = $state(false);
  let scores = $state(false);
  async function toggle() {
    open = !open;
    if (open) scores = await hasExamples(r);
  }
  const clock = (d: string) => new Date(d).toLocaleTimeString(settings.lang, { hour: '2-digit', minute: '2-digit' });
  const minutes = $derived(Math.round((Date.parse(r.endedAt) - Date.parse(r.startedAt)) / 60000));
  const share = $derived(r.ok / r.n);
</script>

<button class="arow" aria-expanded={open} onclick={toggle}>
  <span class="time">{clock(r.startedAt)}</span>
  <span class="what">
    <span class="name">{t(`deg.kind.${r.kind}`)}</span>
    <span class="meta">
      <span class="mode">{t(`lvl.${r.level}`)}</span>
      <span>{minutes ? t('hist.minutes', { n: minutes }) : t('hist.minutes0')}</span>
      {#if r.n < r.of}<span>{t('hist.partial', { n: r.n, of: r.of })}</span>{/if}
      {#if r.bass !== undefined}<span>{t('phr.result.bass', { ok: r.bass, n: r.n })}</span>{/if}
      {#if timeText(r.items)}<span>Ø {timeText(r.items)}</span>{/if}
      {#if r.plays}<span>{t('hist.plays', { n: r.plays })}</span>{/if}
    </span>
  </span>
  <span class="out" class:yes={share >= 0.9} class:partly={share < 0.9 && share >= 0.6} class:no={share < 0.6}>{r.ok}/{r.n}</span>
</button>
{#if open}
  <ul>
    {#each r.items as x (x.id)}
      <li><strong>{itemName(r.kind, x.id)}</strong> {x.ok}/{x.n}{timeText([x]) ? ` · ${timeText([x])}` : ''} <span class="muted">{mixedText(r.kind, x)}</span></li>
    {/each}
  </ul>
  {#if scores}<button class="btn look" onclick={() => go({ name: 'round', id: r.id })}>{t('round.open')}</button>{/if}
{/if}

<style>
  .arow { width: 100%; display: grid; grid-template-columns: max-content minmax(0, 1fr) auto; gap: 4px 14px; align-items: center;
    padding: 10px 4px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  @media (hover: hover) { .arow:hover { background: var(--surface-2); border-radius: 8px; } }
  .time { font-variant-numeric: tabular-nums; font-size: 14px; min-width: 3em; }
  .what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--muted); font-size: 12px; }
  .mode { color: var(--accent); }
  .muted { color: var(--muted); }
  .out { font-size: 13px; padding: 2px 10px; border-radius: 10px; border: 1px solid; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .yes { color: var(--good); }
  .partly { color: var(--mid); }
  .no { color: var(--bad); }
  .look { margin: 0 0 12px; }
  ul { list-style: none; margin: 0 0 10px; padding: 0 4px; font-size: 14px; display: flex; flex-direction: column; gap: 4px; }
  @media (max-width: 560px) {
    .arow { grid-template-columns: minmax(0, 1fr) auto; }
    .time { grid-column: 1 / -1; font-size: 12px; color: var(--muted); }
  }
</style>
