<script lang="ts">
  // The degrees in one row, and below them a band with the key that counts there. A dot below a number begins a new key there, the
  // edge between two keys can be dragged, and choosing the same key again joins them. It looks the same whether a progression
  // modulates or not.
  import { tick } from 'svelte';
  import { THREE_KEYS, degreeName, marksOf, targets, type Answer, type Mark, type Question } from '../lib/degrees';
  import { relatedKey, spelledKeyName } from '../lib/phrases';
  import { t } from '../lib/state.svelte';

  let { q, a, slot = $bindable(), modulation }: { q: Question; a: Answer; slot: number; modulation: boolean } = $props();
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  let band = $state<HTMLElement>(), list = $state<HTMLElement>(), width = $state(0);
  /** the new key whose menu is open */
  let open = $state<number | null>(null);
  /** the edge that is dragged, and where it is */
  let drag = $state<{ k: number; to: number } | null>(null);
  const n = $derived(a.degrees.length), most = $derived(n >= THREE_KEYS && !q.told ? 2 : 1);
  /** with two changes a degree could be counted from either key before: only names are clear */
  const three = $derived(most > 1);
  const marks = $derived(marksOf(a).map((m, k) => (drag?.k === k ? { ...m, from: drag.to } : m)));
  const nameOf = (d: number) => spelledKeyName(d > 1 ? relatedKey(q.phrase!.key, d - 1) : q.phrase!.key);
  /** G for G major, g for G minor */
  const tonic = (name: string) => name.split('-')[0];
  const goals = $derived([1, ...(q.told ? [q.target] : targets(q.key))]);
  /** the home key and the new ones with their number of chords; the name is shortened to its tonic where it would cover the next dot */
  const parts = $derived([{ target: 1 as number | null, from: 0 }, ...marks].map((m, k) => {
    const size = (marks[k]?.from ?? n) - m.from, room = width ? (width / n) * Math.min(size - 0.3, 1.45) : 99, name = nameOf(m.target ?? 1);
    return { ...m, size, name, full: room > name.length * 7 + (!k ? 10 : three ? 8 : 34) };
  }));

  /** Keys that follow themselves are one. */
  function write(to: Mark[]) {
    const all = to.filter((m, k) => m.from < n && (m.target === null || m.target !== (to[k - 1]?.target ?? 1)));
    a.from = all[0]?.from ?? null;
    if (!q.told) a.target = all[0]?.target ?? null;
    a.second = all[1] ?? null;
  }
  function begin(i: number) {
    const now = marksOf(a), at = now.filter((m) => m.from < i).length;
    slot = i;
    if (now.length < most) {
      write([...now.slice(0, at), { target: q.told ? q.target : null, from: i }, ...now.slice(at)]);
      if (!q.told) show(at);
    } else {
      // no more keys: the nearest one moves here
      const k = now.reduce((b, m, x) => (Math.abs(m.from - i) < Math.abs(now[b].from - i) ? x : b), 0);
      write(now.map((m, x) => (x === k ? { ...m, from: i } : m)));
    }
  }
  async function show(k: number) {
    open = k;
    await tick();
    (list?.querySelector<HTMLElement>('[aria-checked=true]') ?? list?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
    list?.scrollIntoView({ block: 'nearest' });
  }
  function pick(d: number) {
    write(marksOf(a).map((m, k) => (k === open ? { ...m, target: d } : m)));
    open = null;
  }
  /** closed without a choice: nothing has changed */
  function close() {
    open = null;
    write(marksOf(a).filter((m) => m.target));
  }
  /** Up to the next key: then this one is gone. */
  function place(k: number, i: number) {
    const now = marksOf(a), end = now[k + 1]?.from ?? n;
    if (i < end) slot = i;
    write(i >= end ? now.filter((_, x) => x !== k) : now.map((m, x) => (x === k ? { ...m, from: i } : m)));
  }
  const within = (k: number, i: number) => { const now = marksOf(a); return Math.min(now[k + 1]?.from ?? n, Math.max((now[k - 1]?.from ?? 0) + 1, i)); };
  function grab(e: PointerEvent & { currentTarget: HTMLElement }, k: number) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { k, to: marks[k].from };
  }
  function pull(e: PointerEvent) {
    if (!drag || !band) return;
    const box = band.getBoundingClientRect();
    drag = { k: drag.k, to: within(drag.k, Math.round(((e.clientX - box.left) / box.width) * n)) };
  }
  function drop() {
    if (!drag) return;
    const { k, to } = drag;
    drag = null;
    if (to !== marksOf(a)[k].from) place(k, to);
  }
  function key(e: KeyboardEvent, k: number) {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (by) { e.preventDefault(); place(k, within(k, marks[k].from + by)); }
  }
</script>

<svelte:window onkeydown={(e) => { if (open !== null && e.key === 'Escape') close(); }} />

<div class="both">
  <div class="slots" style:--n={n}>
    {#each a.degrees as d, i}
      <button class="slot" class:on={slot === i} aria-label={d ? t('deg.slot.of', { i: i + 1, d: degreeName(d) }) : t('deg.slot', { i: i + 1 })} onclick={() => (slot = i)}>{d ? degreeName(d) : ''}</button>
    {/each}
  </div>
  {#if modulation}
    <div class="band" style:--n={n} bind:this={band} bind:clientWidth={width}>
      {#each parts as p, k (k)}
        {#if !k}<span class="part" class:tight={p.size === 1} style:grid-column="1 / span {p.size}">{p.full ? p.name : tonic(p.name)}</span>
        {:else if p.size}
          <button class="part new" class:third={k > 1} class:tight={p.size === 1} style:grid-column="{p.from + 1} / span {p.size}" aria-haspopup="menu" aria-expanded={open === k - 1}
            aria-label={p.target ? t('deg.band.key', { i: p.from + 1, key: p.name }) : t('deg.band.pick')} onclick={() => show(k - 1)}>
            {#if !p.target}<b>?</b>{:else if three}<span>{p.full ? p.name : tonic(p.name)}</span>{:else}<b>{ROMAN[p.target]}</b>{#if p.full}<span>{p.name}</span>{/if}{/if}{#if !three}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>{/if}
          </button>
        {/if}
      {/each}
      {#each a.degrees.slice(1) as _, k (k)}
        {#if !marks.some((m) => m.from === k + 1)}<button class="dot" class:old={k + 1 < (marks[0]?.from ?? n)} style:grid-column={k + 2} aria-label={t('deg.band.begin', { i: k + 2 })} onclick={() => begin(k + 1)}></button>{/if}
      {/each}
      {#each marks as m, k (k)}
        <div class="edge" style:left="{(m.from / n) * 100}%" role="slider" tabindex="0" aria-label={t('deg.band.edge', { key: m.target ? nameOf(m.target) : '?' })} aria-valuemin="2" aria-valuemax={n} aria-valuenow={Math.min(n, m.from + 1)}
          onpointerdown={(e) => grab(e, k)} onpointermove={pull} onpointerup={drop} onpointercancel={() => (drag = null)} onkeydown={(e) => key(e, k)}></div>
      {/each}
    </div>
    {#if open !== null}
      <button class="veil" aria-label={t('common.cancel')} tabindex="-1" onclick={close}></button>
      <div class="menu" role="menu" aria-label={t('deg.band.pick')} bind:this={list}>
        {#if three}<p>{t('deg.band.degrees', { key: nameOf(1) })}</p>{/if}
        {#each goals as d (d)}
          <button role="menuitemradio" aria-checked={d === marks[open]?.target} aria-label={d === 1 ? t('deg.band.stay', { key: nameOf(1) }) : t('deg.band.to', { d: ROMAN[d], key: nameOf(d) })} onclick={() => pick(d)}><b>{ROMAN[d]}</b>{nameOf(d)}</button>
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
  .third { background: color-mix(in srgb, var(--accent) 32%, var(--surface)); }
  .new.tight { font-size: 13px; }
  .new svg { flex: none; width: 10px; height: 6px; margin-left: auto; fill: none; stroke: currentColor; stroke-width: 1.6; }
  .new.tight svg { margin-left: 0; }
  /* in the band, right below the number; where a key begins its name stands instead */
  .dot { position: relative; grid-row: 1; justify-self: center; width: 26px; height: 30px; padding: 0; border: 0; border-radius: 0; background: none; cursor: pointer; }
  /* in the old key the whole place below the number belongs to it */
  .old { width: 100%; }
  .dot::before { content: ''; position: absolute; inset: -3px -3px -11px; }
  .dot::after { content: ''; position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: currentColor; opacity: 0.4; }
  .dot:not(.old) { color: var(--accent); }
  .edge { position: absolute; top: -3px; bottom: -11px; width: 30px; margin-left: -15px; cursor: ew-resize; touch-action: none; }
  .edge::after { content: ''; position: absolute; left: 50%; top: 9px; width: 4px; height: 18px; margin-left: -2px; border-radius: 2px; background: var(--accent); }
  .veil { position: fixed; inset: 0; z-index: 20; border: 0; background: none; }
  .menu { position: absolute; z-index: 21; top: 100%; right: 0; margin-top: 6px; min-width: 156px; padding: 5px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); scroll-margin: 90px; }
  .menu p { margin: 0; padding: 7px 10px 5px; font-size: 12.5px; color: var(--muted); white-space: nowrap; }
  .menu button { display: grid; grid-template-columns: 32px 1fr; align-items: center; width: 100%; min-height: 40px; padding: 0 10px; border: 0; border-radius: 8px; background: none; color: var(--text); font: inherit; font-size: 15px; text-align: left; cursor: pointer; }
  .menu button[aria-checked='true'] { background: color-mix(in srgb, var(--accent) 14%, var(--surface)); color: var(--accent); }
</style>
