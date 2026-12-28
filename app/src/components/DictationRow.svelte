<script lang="ts">
  // A dictation in the history; a tap opens the concert.
  import { playsOf, totalPlays, type Dictation } from '../lib/concerts';
  import { go, lib, settings, t } from '../lib/state.svelte';

  let { dictation: d }: { dictation: Dictation } = $props();
  const concert = $derived(lib.concerts.find((c) => c.id === d.concertId));
  const full = $derived(concert ? playsOf(d, concert.full) : 0);
  const minutes = $derived(d.endedAt ? Math.round((Date.parse(d.endedAt) - Date.parse(d.startedAt)) / 60000) : 0);
  const state = $derived(!d.endedAt ? 'practising' : d.aborted ? 'aborted' : 'done');
</script>

<button class="arow" disabled={!concert} onclick={() => go({ name: 'concert', id: d.concertId })}>
  <span class="time">{new Date(d.startedAt).toLocaleTimeString(settings.lang, { hour: '2-digit', minute: '2-digit' })}</span>
  <span class="what">
    <span class="name">{concert?.title ?? d.title}</span>
    <span class="meta">
      {#if d.endedAt}<span>{minutes ? t('hist.minutes', { n: minutes }) : t('hist.minutes0')}</span>{/if}
      <span>{concert ? t('con.history.plays', { full, parts: totalPlays(d) - full }) : t('hist.plays', { n: totalPlays(d) })}</span>
    </span>
  </span>
  <span class="out {state}">{t(state === 'practising' ? 'con.running' : state === 'aborted' ? 'con.aborted' : 'con.written')}</span>
</button>

<style>
  .arow { width: 100%; display: grid; grid-template-columns: max-content minmax(0, 1fr) auto; gap: 4px 14px; align-items: center;
    padding: 10px 4px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .arow:disabled { cursor: default; }
  @media (hover: hover) { .arow:hover:not(:disabled) { background: var(--surface-2); border-radius: 8px; } }
  .time { font-variant-numeric: tabular-nums; font-size: 14px; min-width: 3em; }
  .what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--muted); font-size: 12px; }
  .out { font-size: 13px; padding: 2px 10px; border-radius: 10px; border: 1px solid var(--line); white-space: nowrap; color: var(--muted); }
  .out.done { color: var(--good); border-color: var(--good); }
  .out.practising { color: var(--accent); border-color: var(--accent); }
  @media (max-width: 560px) {
    .arow { grid-template-columns: minmax(0, 1fr) auto; }
    .time { grid-column: 1 / -1; font-size: 12px; color: var(--muted); }
  }
</style>
