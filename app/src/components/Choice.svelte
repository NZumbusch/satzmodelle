<script lang="ts" generics="T extends string | number">
  // One out of a few: a bar with all answers, the chosen one stands out. In one row where they fit, otherwise in rows of
  // (nearly) the same number, so that no answer is left alone.
  import Info from './Info.svelte';

  let { label, info, options, value, onpick, hidden = false }: {
    label: string; info?: string; options: { id: T; text: string; /** what a sign stands for */ say?: string; off?: boolean }[]; value: T | null; onpick: (x: T) => void; /** the label is for screen readers only */ hidden?: boolean;
  } = $props();
  let width = $state(0);
  const pen = document.createElement('canvas').getContext('2d');
  function wide(text: string) {
    if (!pen) return text.length * 8 + 18;
    pen.font = '600 14px system-ui, sans-serif';
    return Math.max(38, pen.measureText(text).width + 22);
  }
  /** the longest rows first, never one of a single answer */
  const layout = $derived.by(() => {
    const n = options.length, w = options.map((o) => wide(o.text));
    // three stay side by side, long ones in two lines; where not even their words fit, each has its own line
    if (n === 3 && width && options.reduce((sum, o) => sum + Math.max(...o.text.split(' ').map(wide)), 3) > width) return { rows: [[0], [1], [2]], even: true };
    const most = n > 3 && width ? Math.floor(n / 2) : 1;
    for (let count = 1; ; count++) {
      const rows: number[][] = [];
      for (let k = 0, left = count; k < n; left--) { const size = Math.ceil((n - k) / left); rows.push(options.slice(k, k + size).map((_, x) => k + x)); k += size; }
      if (count < most && rows.some((r) => r.reduce((sum, x) => sum + w[x] + 3, 3) > width)) continue;
      return { rows, even: count > 1 && Math.max(...rows.map((r) => (Math.max(...r.map((x) => w[x])) + 3) * r.length + 3)) <= width };
    }
  });
</script>

<div>
  {#if !hidden}<Info about={label} text={info}><span class="lbl">{label}</span></Info>{/if}
  <div class="bar" class:even={layout.even} role="group" aria-label={label} bind:clientWidth={width}>
    {#each layout.rows as row, i (i)}
      <div>{#each row as k (options[k].id)}{@const o = options[k]}<button type="button" class:on={value === o.id} aria-pressed={value === o.id} aria-label={o.say} title={o.say} disabled={o.off} onclick={() => onpick(o.id)}>{o.text}</button>{/each}</div>
    {/each}
  </div>
</div>

<style>
  .lbl { font-size: 14px; color: var(--muted); }
  .bar { display: flex; flex-direction: column; gap: 3px; padding: 3px; margin-top: 6px; border-radius: 12px; background: var(--surface-2); }
  .bar > div { display: flex; gap: 3px; }
  button { flex: 1 1 auto; min-width: 0; min-height: 42px; padding: 4px 6px; border: 0; border-radius: 9px; background: none; color: var(--text); font: inherit; font-size: 14px; line-height: 1.2; cursor: pointer; }
  .even button { flex-basis: 0; }
  .on { background: var(--surface); color: var(--accent); font-weight: 600; box-shadow: 0 1px 3px var(--shadow), 0 0 0 1px var(--line); }
  button:disabled { opacity: 0.4; cursor: default; }
</style>
