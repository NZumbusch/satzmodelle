<script lang="ts">
  // One attempt in a list: history, summary of a session, page of a piece.
  import { durationMin, isHidden, lockedUntil, outcome } from '../lib/attempt';
  import { categoryName, pieceName } from '../lib/labels';
  import { go, settings, t } from '../lib/state.svelte';
  import type { Attempt } from '../lib/types';

  let { attempt: a, now = new Date(), date = false, piece = true }: {
    attempt: Attempt; now?: Date; /** show the day, not only the time */ date?: boolean; /** show which piece */ piece?: boolean;
  } = $props();

  const hidden = $derived(isHidden(a, now));
  const dur = $derived(durationMin(a));
  const out = $derived(outcome(a));
  const clock = (d: Date) => d.toLocaleTimeString(settings.lang, { hour: '2-digit', minute: '2-digit' });
  const start = $derived(new Date(a.startedAt));
</script>

<button class="arow" disabled={hidden} onclick={() => go({ name: 'attempt', id: a.id })}>
  <span class="time">{#if date}{start.toLocaleDateString(settings.lang, { day: 'numeric', month: 'short', year: '2-digit' })} · {/if}{clock(start)}</span>
  <span class="what">
    {#if hidden}
      <span class="name muted">🔒 {t('hist.hidden', { t: clock(lockedUntil(a)!) })}</span>
    {:else if piece}
      <span class="name">{pieceName(a)}</span>
      <span class="muted small">{categoryName(a)}</span>
    {/if}
    <span class="meta small">
      {#if a.kind !== 'free'}<span class="mode">{t(`kind.${a.kind}`)}</span>{/if}
      {#if dur !== null}<span>{dur ? t('hist.minutes', { n: dur }) : t('hist.minutes0')}</span>{/if}
      <span>{a.hintCount === 1 ? t('hist.hints1') : t('hist.hints', { n: a.hintCount })}</span>
      {#if a.takeCount}<span>{a.takeCount === 1 ? t('hist.takes1') : t('hist.takes', { n: a.takeCount })}</span>{/if}
    </span>
  </span>
  <span class="out {out}">{a.gaveUp ? t('hist.out.gaveUp') : t(`hist.out.${out}`)}</span>
</button>

<style>
  .arow { width: 100%; display: grid; grid-template-columns: max-content minmax(0, 1fr) auto; gap: 4px 14px; align-items: center;
    padding: 10px 4px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .arow:disabled { cursor: default; }
  @media (hover: hover) { .arow:hover:not(:disabled) { background: var(--surface-2); border-radius: 8px; } }
  .time { font-variant-numeric: tabular-nums; font-size: 14px; min-width: 3em; }
  .what { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--muted); }
  .mode { color: var(--accent); }
  .small { font-size: 12px; }
  .muted { color: var(--muted); }
  .out { font-size: 13px; padding: 2px 10px; border-radius: 10px; border: 1px solid var(--line); white-space: nowrap; color: var(--muted); }
  .out.yes { color: var(--good); border-color: var(--good); }
  .out.partly { color: var(--mid); border-color: var(--mid); }
  .out.no { color: var(--bad); border-color: var(--bad); }
  .out.submitted, .out.practising { color: var(--accent); border-color: var(--accent); }
  @media (max-width: 560px) {
    .arow { grid-template-columns: minmax(0, 1fr) auto; }
    .time { grid-column: 1 / -1; font-size: 12px; color: var(--muted); }
  }
</style>
