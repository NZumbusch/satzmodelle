<script lang="ts">
  // The degrees as they are written on paper: one line per key. At first there is only the home key; a new key is begun at
  // the chosen chord and goes on in a line below. Nothing here tells whether the progression modulates.
  import Choice from './Choice.svelte';
  import { degreeName, targets, type Answer, type Question } from '../lib/degrees';
  import { relatedKey, spelledKeyName } from '../lib/phrases';
  import { t } from '../lib/state.svelte';

  let { q, a, slot = $bindable(), asking = $bindable(false), modulation }: { q: Question; a: Answer; slot: number; /** the new key is being chosen */ asking?: boolean; modulation: boolean } = $props();
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const from = $derived(a.from ?? a.degrees.length);
  const home = $derived(spelledKeyName(q.phrase!.key));
  const nameOf = (d: number) => spelledKeyName(relatedKey(q.phrase!.key, d - 1));
  const lines = $derived([{ key: home, own: (i: number) => i < from }, ...(a.from != null && a.target ? [{ key: nameOf(a.target), own: (i: number) => i >= from }] : [])]);

  function begin(target: number) {
    a.target = target;
    a.from = slot;
    asking = false;
  }
  function stay() {
    if (!q.told) a.target = null;
    a.from = null;
    asking = false;
  }
  /** A tap on the other line moves the place where the new key begins. */
  function move(line: number, i: number) {
    slot = i;
    if (line) a.from = i;
    else if (i + 1 < a.degrees.length) a.from = i + 1;
    else stay();
  }
</script>

<div class="lines" class:named={modulation}>
  {#each lines as line, l (l)}
    {#if modulation}<span class="key">{line.key}</span>{/if}
    <div class="slots" style:--n={a.degrees.length}>
      {#each a.degrees as d, i}
        {#if line.own(i)}
          <button class="slot" class:on={slot === i} aria-label={d ? t('deg.slot.of', { i: i + 1, d: degreeName(d) }) : t('deg.slot', { i: i + 1 })} onclick={() => { slot = i; asking = false; }}>{d ? degreeName(d) : '·'}</button>
        {:else if l && !i}<span></span>
        {:else}<button class="other" aria-label={t('deg.line.move', { i: i + 1, key: line.key })} onclick={() => move(l, i)}></button>{/if}
      {/each}
    </div>
  {/each}
</div>
{#if modulation}
  {#if asking}
    <Choice label={t('deg.line.ask', { i: slot + 1 })} value={a.target} options={targets(q.key).map((d) => ({ id: d, text: `${ROMAN[d]}: ${nameOf(d)}`, say: t('deg.line.to', { d: ROMAN[d], key: nameOf(d) }) }))} onpick={begin} />
    <button class="btn" onclick={() => (asking = false)}>{t('common.cancel')}</button>
  {:else if a.from != null}
    <button class="btn" onclick={stay}>{t('deg.line.stay', { key: home })}</button>
  {:else}
    <button class="btn" disabled={!slot} onclick={() => (q.told ? begin(q.target) : (asking = true))}>{q.told ? t('deg.line.told', { i: slot + 1, key: nameOf(q.target) }) : t(slot ? 'deg.line.new' : 'deg.line.first', { i: slot + 1 })}</button>
  {/if}
{/if}

<style>
  .lines { display: grid; gap: 6px; }
  .named { grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 10px; }
  .key { font-size: 14px; font-weight: 600; }
  .other { min-width: 0; min-height: 56px; padding: 0; border: 1px dashed var(--line); border-radius: 12px; background: none; cursor: pointer; }
  .btn { align-self: flex-start; }
</style>
