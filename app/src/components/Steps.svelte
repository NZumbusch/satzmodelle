<script lang="ts">
  // The degrees of a solution in columns: the chord, the right degree, below it the own one, and the keys as a band. Each column can be heard.
  import { t } from '../lib/state.svelte';

  let { good, band, given, ok, chords, say, onplay }: { good: string[]; /** the keys and for how many chords each counts */ band?: { key: string; /** where there is no room */ short: string; n: number }[]; given: string[]; ok: boolean[]; /** above the degrees */ chords?: string[]; /** name of a column */ say: (i: number) => string; onplay: (i: number) => void } = $props();
  let width = $state(0);
  const all = $derived(ok.every(Boolean));
  const cols = $derived(good.length > 9 ? Math.ceil(good.length / 2) : good.length);
</script>

<div class="steps">
  <div class="names" aria-hidden="true">{#if chords}<span class="chord">{t('deg.sol.chords')}</span>{/if}<span class="good">{t('deg.solution')}</span>{#if !all}<span class="own">{t('sol.you')}</span>{/if}</div>
  <div class="cols" style:--n={cols} bind:clientWidth={width}>
    {#each good as x, i}
      <button class:wrong={!ok[i]} aria-label={say(i)} data-good={x} data-ok={ok[i]} onclick={() => onplay(i)}>
        {#if chords}<span class="chord">{chords[i]}</span>{/if}
        <span class="good" class:long={x.length > 2}>{x}</span>
        {#if !all}<span class="own">{ok[i] ? '✓' : given[i]}</span>{/if}
      </button>
    {/each}
    {#each band ?? [] as b, k}<span class="key" class:new={k > 0} class:third={k > 1} class:tight={b.n === 1} style:grid-column="span {b.n}">{width && (width / cols) * b.n < b.key.length * 7 + 4 ? b.short : b.key}</span>{/each}
  </div>
</div>

<style>
  .steps { display: flex; gap: 8px; }
  .names { flex: none; display: flex; flex-direction: column; padding: 5px 0; font-size: 12px; color: var(--muted); }
  .cols { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 4px; }
  button { display: flex; flex-direction: column; align-items: center; min-width: 0; padding: 5px 0; border: 0; border-radius: 9px; background: var(--surface-2); color: var(--text); font: inherit; cursor: pointer; }
  span { display: flex; align-items: center; }
  .chord { height: 24px; font-size: 12px; color: var(--muted); }
  button .chord { font-size: 13px; }
  .good { height: 30px; }
  button .good { font-size: 20px; font-weight: 700; }
  button .good.long { font-size: 15px; }
  .key { justify-content: center; height: 26px; min-width: 0; overflow: hidden; border-radius: 7px; background: var(--surface-2); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .key.tight { font-size: 11px; }
  .key.third { background: color-mix(in srgb, var(--accent) 32%, var(--surface)) !important; }
  .key.new { background: color-mix(in srgb, var(--accent) 17%, var(--surface)); color: var(--accent); }
  .own { height: 26px; }
  button .own { font-size: 16px; font-weight: 600; color: var(--good); }
  .wrong { background: color-mix(in srgb, var(--bad) 11%, var(--surface)); }
  .wrong .own { color: var(--bad); }
</style>
