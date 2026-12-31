<script lang="ts">
  // Something that is seldom needed: closed it says in a few words how it is set.
  import type { Snippet } from 'svelte';

  let { title, value, open = $bindable(false), children }: { title: string; value?: string; open?: boolean; children: Snippet } = $props();
</script>

<details class="fold" bind:open>
  <summary><span class="what"><span class="name">{title}</span>{#if value}<span class="value">{value}</span>{/if}</span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z" /></svg></summary>
  <div class="in">{@render children()}</div>
</details>

<style>
  .fold { border: 1px solid var(--line); border-radius: 12px; }
  summary { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 52px; padding: 6px 10px 6px 14px; cursor: pointer; }
  summary::-webkit-details-marker { display: none; }
  .what { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
  .name { font-weight: 500; }
  .value { font-size: 13px; color: var(--muted); }
  svg { flex: none; width: 24px; height: 24px; fill: var(--muted); transition: transform 0.15s; }
  .fold[open] svg { transform: rotate(180deg); }
  .in { display: flex; flex-direction: column; gap: 14px; padding: 4px 14px 14px; }
  @media (prefers-reduced-motion: reduce) { svg { transition: none; } }
</style>
