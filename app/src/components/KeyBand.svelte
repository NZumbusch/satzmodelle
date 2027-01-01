<script lang="ts">
  // The degrees in one row, and below them a band with the key that counts there. The dot in a field begins a new key there, the
  // edge between two keys can be dragged, and choosing the same key again joins them. It looks the same whether a progression
  // modulates or not.
  import { tick } from 'svelte';
  import { degreeName, targets, type Answer, type Question } from '../lib/degrees';
  import { relatedKey, spelledKeyName } from '../lib/phrases';
  import { t } from '../lib/state.svelte';

  let { q, a, slot = $bindable(), modulation }: { q: Question; a: Answer; slot: number; modulation: boolean } = $props();
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  let band = $state<HTMLElement>(), list = $state<HTMLElement>(), open = $state(false);
  /** where the edge is while it is dragged; the number of chords: the keys are joined */
  let drag = $state<number | null>(null);
  const n = $derived(a.degrees.length), from = $derived(drag ?? a.from ?? n);
  const nameOf = (d: number) => spelledKeyName(d > 1 ? relatedKey(q.phrase!.key, d - 1) : q.phrase!.key);
  const goals = $derived([1, ...(q.told ? [q.target] : targets(q.key))]);

  function begin(i: number) {
    a.from = slot = i;
    // a key that is chosen already only moves
    if (a.target && !q.told) return;
    if (q.told) a.target = q.target;
    else show();
  }
  async function show() {
    open = true;
    await tick();
    (list?.querySelector<HTMLElement>('[aria-checked=true]') ?? list?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
    list?.scrollIntoView({ block: 'nearest' });
  }
  function join() {
    a.from = null;
    if (!q.told) a.target = null;
  }
  function pick(d: number) {
    if (d === 1) join();
    else a.target = d;
    open = false;
  }
  /** closed without a choice: nothing has changed */
  function close() {
    open = false;
    if (!a.target) join();
  }
  function place(i: number) {
    if (i >= n) join();
    else a.from = slot = Math.max(1, i);
  }
  function grab(e: PointerEvent & { currentTarget: HTMLElement }) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = a.from!;
  }
  function pull(e: PointerEvent) {
    if (drag === null || !band) return;
    const box = band.getBoundingClientRect();
    drag = Math.min(n, Math.max(1, Math.round(((e.clientX - box.left) / box.width) * n)));
  }
  function drop() {
    if (drag === null) return;
    const to = drag;
    drag = null;
    if (to !== a.from) place(to);
  }
  function key(e: KeyboardEvent) {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (by) { e.preventDefault(); place(a.from! + by); }
  }
</script>

<svelte:window onkeydown={(e) => { if (open && e.key === 'Escape') close(); }} />

<div class="both">
  <div class="slots" style:--n={n}>
    {#each a.degrees as d, i}
      <button class="slot" class:on={slot === i} aria-label={d ? t('deg.slot.of', { i: i + 1, d: degreeName(d) }) : t('deg.slot', { i: i + 1 })} onclick={() => (slot = i)}>{d ? degreeName(d) : ''}</button>
    {/each}
  </div>
  {#if modulation}
    <div class="band" style:--n={n} bind:this={band}>
      <span class="part" class:tight={from === 1} style:grid-column="1 / {from + 1}">{nameOf(1)}</span>
      <i class="dot start" style:grid-column="1"></i>
      {#if from < n}
        <button class="part new" class:tight={from === n - 1} style:grid-column="{from + 1} / -1" aria-haspopup="menu" aria-expanded={open}
          aria-label={a.target ? t('deg.band.key', { i: from + 1, key: nameOf(a.target) }) : t('deg.band.pick')} onclick={show}>
          {#if a.target}<b>{ROMAN[a.target]}</b>{#if from < n - 1}<span>{nameOf(a.target)}</span>{/if}{:else}<b>?</b>{/if}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
        </button>
      {/if}
      {#each a.degrees.slice(1) as _, k (k)}
        <button class="dot" class:start={from === k + 1} class:old={k + 1 < from} style:grid-column={k + 2} aria-label={t('deg.band.begin', { i: k + 2 })} onclick={() => begin(k + 1)}></button>
      {/each}
      {#if drag !== null || a.from != null}
        <div class="edge" style:left="{(from / n) * 100}%" role="slider" tabindex="0" aria-label={t('deg.band.edge')} aria-valuemin="2" aria-valuemax={n} aria-valuenow={Math.min(n, from + 1)}
          onpointerdown={grab} onpointermove={pull} onpointerup={drop} onpointercancel={() => (drag = null)} onkeydown={key}></div>
      {/if}
    </div>
    {#if open}
      <button class="veil" aria-label={t('common.cancel')} tabindex="-1" onclick={close}></button>
      <div class="menu" role="menu" aria-label={t('deg.band.pick')} bind:this={list}>
        {#each goals as d (d)}
          <button role="menuitemradio" aria-checked={d === a.target} aria-label={d === 1 ? t('deg.band.stay', { key: nameOf(1) }) : t('deg.band.to', { d: ROMAN[d], key: nameOf(d) })} onclick={() => pick(d)}><b>{ROMAN[d]}</b>{nameOf(d)}</button>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .both { position: relative; display: grid; gap: 6px; }
  .band { position: relative; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); column-gap: 6px; }
  .part { grid-row: 1; height: 30px; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 0 10px; border: 0; border-radius: 8px; overflow: hidden; background: var(--surface-2); color: var(--text); font: inherit; font-size: 13px; font-weight: 600; white-space: nowrap; }
  .tight { padding: 0 3px; justify-content: center; font-size: 11px; }
  .new { background: color-mix(in srgb, var(--accent) 17%, var(--surface)); color: var(--accent); cursor: pointer; }
  .new.tight { font-size: 13px; }
  .new svg { flex: none; width: 10px; height: 6px; margin-left: auto; fill: none; stroke: currentColor; stroke-width: 1.6; }
  .new.tight svg { margin-left: 0; }
  /* in the field above, below its number; filled where a key begins */
  .dot { position: relative; grid-row: 1; align-self: start; width: 100%; min-width: 0; height: 20px; margin: -26px 0 0; padding: 0; border: 0; background: none; cursor: pointer; }
  i.dot { pointer-events: none; }
  /* easier to hit than it looks: in the old key the band below belongs to it */
  .old::before { content: ''; position: absolute; inset: 0 -3px -42px; }
  .dot::after { content: ''; position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--muted); opacity: 0.45; }
  .start::after { width: 7px; height: 7px; margin: -3.5px; background: var(--accent); opacity: 1; }
  .edge { position: absolute; top: -3px; bottom: -11px; width: 30px; margin-left: -15px; cursor: ew-resize; touch-action: none; }
  .edge::after { content: ''; position: absolute; left: 50%; top: 9px; width: 4px; height: 18px; margin-left: -2px; border-radius: 2px; background: var(--accent); }
  .veil { position: fixed; inset: 0; z-index: 20; border: 0; background: none; }
  .menu { position: absolute; z-index: 21; top: 100%; right: 0; margin-top: 6px; min-width: 156px; padding: 5px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); scroll-margin: 90px; }
  .menu button { display: grid; grid-template-columns: 32px 1fr; align-items: center; width: 100%; min-height: 40px; padding: 0 10px; border: 0; border-radius: 8px; background: none; color: var(--text); font: inherit; font-size: 15px; text-align: left; cursor: pointer; }
  .menu button[aria-checked='true'] { background: color-mix(in srgb, var(--accent) 14%, var(--surface)); color: var(--accent); }
</style>
