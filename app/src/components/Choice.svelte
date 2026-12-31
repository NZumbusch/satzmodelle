<script lang="ts" generics="T extends string | number">
  // One out of a few: a bar with all answers, the chosen one stands out.
  import Info from './Info.svelte';

  let { label, info, options, value, onpick, hidden = false }: {
    label: string; info?: string; options: { id: T; text: string; /** what a sign stands for */ say?: string; off?: boolean }[]; value: T; onpick: (x: T) => void; /** the label is for screen readers only */ hidden?: boolean;
  } = $props();
</script>

<div>
  {#if !hidden}<Info about={label} text={info}><span class="lbl">{label}</span></Info>{/if}
  <div class="bar" role="group" aria-label={label}>
    {#each options as o (o.id)}<button type="button" class:on={value === o.id} aria-pressed={value === o.id} aria-label={o.say} title={o.say} disabled={o.off} onclick={() => onpick(o.id)}>{o.text}</button>{/each}
  </div>
</div>

<style>
  .lbl { font-size: 14px; color: var(--muted); }
  .bar { display: flex; flex-wrap: wrap; gap: 3px; padding: 3px; margin-top: 6px; border-radius: 12px; background: var(--surface-2); }
  button { flex: 1 1 auto; min-height: 42px; min-width: 38px; padding: 4px 8px; border: 0; border-radius: 9px; background: none; color: var(--text); font: inherit; font-size: 14px; line-height: 1.2; cursor: pointer; }
  .on { background: var(--surface); color: var(--accent); font-weight: 600; box-shadow: 0 1px 3px var(--shadow), 0 0 0 1px var(--line); }
  button:disabled { opacity: 0.4; cursor: default; }
</style>
