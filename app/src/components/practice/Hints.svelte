<script lang="ts">
  // The hints of an exercise: all visible, each in its fixed place, opened in any order.
  import Info from '../Info.svelte';
  import MaterialView from './Material.svelte';
  import { hintAllowed, isLocked } from '../../lib/attempt';
  import { hintsFor } from '../../lib/library';
  import { openHint } from '../../lib/practice.svelte';
  import { settings, t } from '../../lib/state.svelte';
  import type { Attempt, StoredModel } from '../../lib/types';

  let { m, attempt, now, remaining, semitones = $bindable(0), title }: {
    m: StoredModel; attempt: Attempt; now: Date; /** time until the hints open, as text */ remaining: string; semitones?: number; title: string;
  } = $props();

  const hints = $derived(hintsFor(m, settings.hints));
  const isOpen = (id: (typeof hints)[number]['id']) => !!attempt.hints?.includes(id);
  const recommended = $derived(hints.find((h) => !isOpen(h.id) && hintAllowed(attempt, h.id, now))?.id);
</script>

<section class="hints" aria-label={t('hint.title')}>
  <header>
    <Info about={t('hint.title')} text={hints.length ? t('hint.desc') : undefined}><h2>{t('hint.title')}</h2></Info>
    {#if !hints.length || isLocked(attempt, now)}<p class="muted small">{hints.length ? t('hint.locked', { t: remaining }) : t('hint.none')}</p>{/if}
  </header>
  {#each hints as h (h.id)}
    <article class="card" class:open={isOpen(h.id)} data-hint={h.id}>
      <div class="head">
        <div class="two">
          <h3>{t(`hint.${h.id}`)}{#if h.id === recommended}<span class="badge">{t('hint.recommended')}</span>{/if}</h3>
          {#if !isOpen(h.id)}<span class="muted small">{t(`hint.desc.${h.id}`)}</span>{/if}
        </div>
        {#if !isOpen(h.id)}
          {@const allowed = hintAllowed(attempt, h.id, now)}
          <button class="btn" disabled={!allowed} onclick={() => openHint(h.id)} aria-label={t('hint.open.n', { hint: t(`hint.${h.id}`) })}>
            {allowed ? t('hint.open') : `⏱ ${remaining}`}</button>
        {/if}
      </div>
      {#if isOpen(h.id)}<MaterialView {m} material={h} bind:semitones {title} />{/if}
    </article>
  {/each}
</section>

<style>
  .hints { display: flex; flex-direction: column; gap: 10px; }
  header { padding: 0 2px; }
  h2 { margin: 0; font-size: 17px; }
  h3 { margin: 0; font-size: 16px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .open .head { margin-bottom: 10px; }
  .two { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .badge { color: var(--accent); font-weight: 500; }
  .btn { flex: none; font-variant-numeric: tabular-nums; }
  .small { font-size: 13px; margin: 0; }
  .muted { color: var(--muted); }
</style>
