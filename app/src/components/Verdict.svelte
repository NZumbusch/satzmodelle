<script lang="ts" module>
  /** one thing that was asked: the answer beside the solution, each can be heard */
  export interface AnswerRow { label: string; given: string; good: string; ok: boolean; hearGiven?: () => void; hearGood?: () => void }
</script>

<script lang="ts">
  // The top of every solution: right or not, what it was, then the own answer beside the solution where they differ.
  import { onMount, type Snippet } from 'svelte';
  import { t } from '../lib/state.svelte';

  let { right, partly = false, title, text, rows = [], children }: {
    right: boolean; /** something of it was right */ partly?: boolean; /** the solution in a few words */ title?: string; /** how to recognise it */ text?: string; rows?: AnswerRow[]; /** the degrees, notes on the mistake */ children?: Snippet;
  } = $props();
  // the answer may have been given further down
  onMount(() => scrollTo(0, 0));
</script>

{#snippet tile(text: string, good: boolean, hear?: () => void)}
  {#if hear}<button class="tile" class:good class:bad={!good} aria-label={t('phr.hear', { part: text })} onclick={hear}><span>{text}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button>
  {:else}<div class="tile" class:good class:bad={!good}><span>{text}</span></div>{/if}
{/snippet}

<div class="verdict" role="status">
  <div class="head" class:right>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={right ? 'M9.5 16.6 5 12.1l-1.4 1.4 5.9 5.9L20.6 8.3l-1.4-1.4z' : 'M18.3 7.1 16.9 5.7 12 10.6 7.1 5.7 5.7 7.1l4.9 4.9-4.9 4.9 1.4 1.4 4.9-4.9 4.9 4.9 1.4-1.4-4.9-4.9z'} /></svg>
    <div><strong>{t(right ? 'deg.right' : partly ? 'deg.wrong.progression' : 'sol.wrong')}</strong>{#if title}<h2>{title}</h2>{/if}</div>
  </div>
  {#if text}<p>{text}</p>{/if}
  {#if !right && rows.some((x) => !x.ok)}
    <div class="table">
      <span class="muted">{t('sol.yours')}</span><span class="muted">{t('phr.solution')}</span>
      {#each rows as row (row.label)}
        <div class="pair" role="group" aria-label={row.label}>
          {@render tile(row.given, row.ok, row.ok ? undefined : row.hearGiven)}
          {@render tile(row.good, true, row.ok ? undefined : row.hearGood)}
        </div>
      {/each}
    </div>
  {/if}
  {@render children?.()}
</div>

<style>
  .verdict { display: flex; flex-direction: column; gap: 14px; }
  .head { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 12px; color: var(--bad); background: var(--surface-2); background: color-mix(in srgb, var(--bad) 11%, var(--surface)); }
  .head.right { color: var(--good); background: var(--surface-2); background: color-mix(in srgb, var(--good) 13%, var(--surface)); }
  .head svg { flex: none; width: 30px; height: 30px; fill: currentColor; }
  .head div { min-width: 0; }
  strong { font-size: 15px; line-height: 1.3; }
  h2 { margin: 0; text-wrap: balance; font-size: 21px; line-height: 1.25; color: var(--text); }
  .table { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 8px; font-size: 13px; }
  .pair { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .tile { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; min-height: 46px; padding: 6px 10px 6px 12px; border: 2px solid; border-radius: 10px; background: none; font: inherit; font-size: 15px; font-weight: 600; line-height: 1.2; text-align: left; hyphens: auto; }
  button.tile { cursor: pointer; }
  .tile.good { border-color: var(--good); color: var(--good); }
  .tile.bad { border-color: var(--bad); color: var(--bad); }
  .tile svg { flex: none; width: 20px; height: 20px; fill: currentColor; }
</style>
