<script lang="ts">
  // The degrees of a solution in columns: the chord, the right degree (one line per key), below it the own one. Each column can be heard.
  import { t } from '../lib/state.svelte';

  let { good, lines, given, ok, chords, say, onplay }: { good: string[]; /** one line per key, empty where the key does not count */ lines?: { key: string; good: string[] }[]; given: string[]; ok: boolean[]; /** above the degrees */ chords?: string[]; /** name of a column */ say: (i: number) => string; onplay: (i: number) => void } = $props();
  const rows = $derived(lines ?? [{ key: t('deg.solution'), good }]);
  const all = $derived(ok.every(Boolean));
  const cols = $derived(good.length > 9 ? Math.ceil(good.length / 2) : good.length);
</script>

<div class="steps">
  <div class="names" aria-hidden="true">{#if chords}<span class="chord">{t('deg.sol.chords')}</span>{/if}{#each rows as r}<span class="good">{r.key}</span>{/each}{#if !all}<span class="own">{t('sol.you')}</span>{/if}</div>
  <div class="cols" style:--n={cols}>
    {#each good as x, i}
      <button class:wrong={!ok[i]} aria-label={say(i)} data-good={x} data-ok={ok[i]} onclick={() => onplay(i)}>
        {#if chords}<span class="chord">{chords[i]}</span>{/if}
        {#each rows as r}<span class="good" class:long={r.good[i].length > 2}>{r.good[i]}</span>{/each}
        {#if !all}<span class="own">{ok[i] ? '✓' : given[i]}</span>{/if}
      </button>
    {/each}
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
  button .good.long { font-size: 13px; }
  .own { height: 26px; }
  button .own { font-size: 16px; font-weight: 600; color: var(--good); }
  .wrong { background: color-mix(in srgb, var(--bad) 11%, var(--surface)); }
  .wrong .own { color: var(--bad); }
</style>
