<script lang="ts">
  // After submitting: own recording, the task and the original in one player, next to score and piece.
  // Used right after an exercise and on the page of an attempt.
  import { onMount, untrack } from 'svelte';
  import MaterialView from './Material.svelte';
  import Player from '../Player.svelte';
  import { compareTracks } from '../../lib/compare';
  import { hintsFor, modelKey, solutionFor } from '../../lib/library';
  import { lib, settings, t } from '../../lib/state.svelte';
  import type { Track } from '../../lib/sources';
  import type { Attempt, StoredModel } from '../../lib/types';

  let { m, attempt, semitones = $bindable(0), title = '' }: { m: StoredModel; attempt: Attempt; semitones?: number; title?: string } = $props();

  let leftHeight = $state(0);
  // put together once: rating the attempt must not restart the player
  let found = $state.raw<{ tracks: Track[]; missing: boolean } | null>(null);
  onMount(() => { compareTracks(untrack(() => m), untrack(() => attempt)).then((x) => (found = x)); });

  const solution = $derived(solutionFor(m));
  const hints = $derived(hintsFor(m));
  const category = $derived(lib.catMap.get(m.category));
</script>

<div class="split" style:--left="{leftHeight}px">
  <div class="left" bind:clientHeight={leftHeight}>
    <section class="card">
      <h2>{t('compare.title')}</h2>
      <p class="muted small">
        {#if attempt.gaveUp}{t('compare.gaveUp')}
        {:else if attempt.withoutRecording}{t('compare.withoutRecording')}
        {:else if found?.missing}{t('compare.missing')}
        {:else}{t('compare.desc')}{/if}
      </p>
      {#if found}
        <Player tracks={found.tracks} bind:semitones memoryKey={m.id} baseKey={modelKey(m)} showKey {title} main remember={false} />
      {/if}
    </section>
    <section class="card">
      <dl>
        <dt>{t('reveal.piece')}</dt><dd>{m.title}</dd>
        {#if m.composer}<dt>{t('reveal.composer')}</dt><dd>{m.composer}</dd>{/if}
        <dt>{t('reveal.model')}</dt><dd>{category?.title ?? m.category}</dd>
        <dt>{t('reveal.id')}</dt><dd>{m.id}</dd>
      </dl>
    </section>
  </div>
  <div class="right">
    <section class="card">
      <h2>{t('nrole.solution')}</h2>
      {#if solution.notation.length || solution.scores.length}
        <MaterialView {m} material={solution} bind:semitones sound={false} />
      {:else}<p class="muted small">{t('compare.noScore')}</p>{/if}
    </section>
    {#each hints as h (h.id)}
      {#if h.notation.length || h.scores.length}
        <details class="card" open={settings.hints.enabled[h.id] && h.id === 'degrees'}>
          <summary>{t(`hint.${h.id}`)}</summary>
          <MaterialView {m} material={h} bind:semitones sound={false} />
        </details>
      {/if}
    {/each}
  </div>
</div>

<style>
  h2 { margin: 0 0 8px; font-size: 17px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; }
  dt { color: var(--muted); }
  dd { margin: 0; font-weight: 500; }
  summary { cursor: pointer; font-weight: 600; min-height: 28px; }
  details[open] summary { margin-bottom: 10px; }
  .small { font-size: 13px; margin: 0 0 12px; }
  .muted { color: var(--muted); }
</style>
