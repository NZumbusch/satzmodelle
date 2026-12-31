<script lang="ts">
  // A heading or a control with a question mark: the explanation opens on a tap instead of standing there all the time.
  import { onDestroy, untrack, type Snippet } from 'svelte';
  import { t } from '../lib/state.svelte';
  import { isNew, seen } from '../lib/tips';

  let { about, text, first, wide = false, children }: {
    /** what it explains, for screen readers */ about: string; text?: string; /** open by itself the first time, under this name */ first?: string; /** question mark at the right edge */ wide?: boolean; children: Snippet;
  } = $props();
  let open = $state(untrack(() => !!first && isNew(first)));
  onDestroy(() => { if (first && text) seen(first); });
  const id = $props.id();
</script>

<div class="info">
  <div class="line" class:wide>
    {@render children()}
    {#if text}<button type="button" class="why" class:open aria-label={t('info.of', { name: about })} aria-expanded={open} aria-controls={id} onclick={() => (open = !open)}><i aria-hidden="true">?</i></button>{/if}
  </div>
  {#if text && open}<p {id}>{text}</p>{/if}
</div>

<style>
  .info { min-width: 0; }
  .line { display: flex; align-items: center; gap: 2px; min-width: 0; }
  .wide > :global(:first-child) { flex: 1; min-width: 0; }
  /* a small sign with a large target */
  .why { flex: none; width: 40px; height: 40px; margin: -8px 0; padding: 0; border: 0; background: none; display: grid; place-items: center; cursor: pointer; color: var(--muted); }
  i { width: 20px; height: 20px; border: 1.5px solid currentColor; border-radius: 50%; display: grid; place-items: center; font: 600 12px/1 system-ui, sans-serif; }
  .open { color: var(--accent); }
  p { margin: 6px 0; padding-left: 10px; border-left: 3px solid var(--line); font-size: 14px; line-height: 1.4; color: var(--muted); }
</style>
