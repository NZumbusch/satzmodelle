<script lang="ts">
  import { t } from '../../lib/state.svelte';
  import type { Attempt, Rating } from '../../lib/types';

  let { attempt, onrate }: { attempt: Attempt; onrate: (r: Rating) => void } = $props();
</script>

<div class="rate" role="group" aria-label={t('practice.rate')}>
  {#each ['yes', 'partly', 'no'] as const as r}
    <button class="btn {r}" class:on={attempt.rating === r} aria-pressed={attempt.rating === r} disabled={attempt.gaveUp} onclick={() => onrate(r)}>{t(`practice.rate.${r}`)}</button>
  {/each}
</div>

<style>
  .rate { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .btn { padding: 0 12px; white-space: nowrap; }
  @media (max-width: 480px) { .btn { padding: 0 4px; font-size: 15px; } }
  .btn.yes.on { background: var(--good); }
  .btn.partly.on { background: var(--mid); }
  .btn.no.on { background: var(--bad); }
  .btn.on { color: var(--bg); border-color: transparent; }
</style>
