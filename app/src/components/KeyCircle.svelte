<script lang="ts">
  // The home key and its neighbours in the circle of fifths, to say where the music is.
  import { NEIGHBOURS, relatedKey, spelledKeyName } from '../lib/phrases';
  import type { SpelledKey } from '../lib/sequences';
  import { t } from '../lib/state.svelte';

  let { home, given, good, onchoose }: { home: SpelledKey; /** keys as steps of the home key, 0 = home */ given: number | null; /** the solution, once it may be seen */ good?: number; onchoose: (step: number) => void } = $props();
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
</script>

<div class="circle">
  {#each NEIGHBOURS[home.minor ? 'minor' : 'major'].flat() as x (x)}
    <button class="tonality" class:on={good === undefined && given === x} class:good={good === x} class:bad={good !== undefined && given === x && good !== x}
      aria-pressed={given === x} onclick={() => onchoose(x)}>{spelledKeyName(x ? relatedKey(home, x) : home)}<small>{x ? t('where.step', { d: ROMAN[x + 1] }) : t('where.home')}</small></button>
  {/each}
</div>

<style>
  .circle { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
  .tonality { font: inherit; font-size: 17px; font-weight: 600; color: var(--text); background: var(--surface-2); border: 2px solid transparent; border-radius: 12px; cursor: pointer; padding: 0;
    min-height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  small { font-size: 12px; font-weight: 400; color: var(--muted); }
  .on { border-color: var(--accent); }
  .good { border-color: var(--good); color: var(--good); }
  .bad { border-color: var(--bad); color: var(--bad); }
</style>
