<script lang="ts">
  // The end of a listening round: the result, what was mixed up, and how to go on.
  import type { Snippet } from 'svelte';
  import { itemName, mixedText, timeText } from '../lib/labels';
  import { harder, type Difficulty, type HearingKind } from '../lib/levels';
  import type { RoundItem } from '../lib/rounds';
  import { saveSettings, settings, t } from '../lib/state.svelte';

  let { title, kind, level, secure, items = [], more, onstart, onleave, children }: {
    title: string; kind: HearingKind; level: Difficulty; /** nearly all was right */ secure: boolean; items?: RoundItem[];
    /** something to add to the own choice */ more?: { suggest: string; add: string; onadd: () => void } | null; onstart: () => void; onleave: () => void; children?: Snippet;
  } = $props();
  const next = $derived(secure ? harder(level, kind) : undefined);
  function raise() {
    if (next) settings.levels[kind] = next;
    saveSettings();
    onstart();
  }
</script>

<section class="card round">
  <h2>{title}</h2>
  {@render children?.()}
  {#if items.length}
    <ul>
      {#each items as row (row.id)}
        <li><strong>{itemName(kind, row.id)}</strong> <span>{row.ok}/{row.n}{timeText([row]) ? ` · ${timeText([row])}` : ''}</span> <span class="muted small">{mixedText(kind, row)}</span></li>
      {/each}
    </ul>
  {/if}
  {#if next}<p>{t('lvl.suggest', { level: t(`lvl.${next}`) })}</p>{/if}
  {#if more}<p>{more.suggest}</p>{/if}
  <div class="row">
    {#if more}<button class="btn primary big" onclick={more.onadd}>{more.add}</button>{/if}
    {#if next}<button class="btn primary big" onclick={raise}>{t('lvl.next', { level: t(`lvl.${next}`) })}</button>{/if}
    <button class="btn big" class:primary={!more && !next} onclick={onstart}>{t('deg.again')}</button>
    <button class="btn big" onclick={onleave}>{t('deg.change')}</button>
  </div>
</section>

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 8px 0; }
  li + li { border-top: 1px solid var(--line); }
</style>
