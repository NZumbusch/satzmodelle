<script lang="ts">
  // A movement from left to right: the keys as a band, chords and cadences as signs below it; with the solution underneath.
  import { segments, type Analysis, type Focus, type Mark } from '../lib/movement';
  import { spelledKeyName } from '../lib/phrases';
  import type { SpelledKey } from '../lib/sequences';
  import { t } from '../lib/state.svelte';

  let { home, length, marks, pos, running, selected, cursor, solution, focus, edit, free, onpoint, onselect, onmove }: {
    home: SpelledKey; length: number; marks: Mark[]; pos: number; running: boolean; selected: string | null; /** the place chosen for a new mark */ cursor: number | null; solution?: Analysis; focus: Focus;
    /** edges can be dragged */ edit: boolean; free: boolean; onpoint?: (at: number) => void; onselect?: (id: string) => void; onmove?: (id: string, at: number) => void;
  } = $props();
  let box: HTMLDivElement | undefined = $state(), width = $state(0);
  /** the edge under the finger and where it is now */
  let drag = $state<{ id: string; at: number; moved: boolean } | null>(null);
  const shown = $derived(drag ? marks.map((m) => (m.id === drag!.id ? { ...m, at: drag!.at } : m)).sort((a, b) => a.at - b.at) : marks);
  const own = $derived(segments(home, shown, length));
  const good = $derived(solution?.keys.map((k, i) => ({ at: k.at, end: solution.keys[i + 1]?.at ?? length, key: k.key })) ?? []);
  const x = (at: number) => `${(at / length) * 100}%`;
  const short = (k: SpelledKey) => spelledKeyName(k).split('-')[0];
  const fits = (s: { at: number; end: number; key: SpelledKey }) => ((s.end - s.at) / length) * width > short(s.key).length * 9 + 3;
  const SIGN = { neapolitan: 'N', augmented: 'Ü', diminished: 'V', full: 'G', half: 'H', deceptive: 'T' } as const;
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const when = (e: { clientX: number }) => { const r = box!.getBoundingClientRect(); return Math.min(length - 0.5, Math.max(0, ((e.clientX - r.left) / r.width) * length)); };

  function down(e: PointerEvent, m: { id: string; at: number }) {
    if (!onmove || running) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { id: m.id, at: m.at, moved: false };
  }
  function slide(e: PointerEvent) {
    if (drag) drag = { id: drag.id, at: Math.max(0.1, when(e)), moved: true };
  }
  function up() {
    if (!drag) return;
    const { id, at, moved } = drag;
    if (moved) onmove?.(id, at);
    onselect?.(id);
    drag = null;
  }
  function keys(e: KeyboardEvent, m: { id: string; at: number }) {
    const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (by) { e.preventDefault(); onmove?.(m.id, m.at + by); }
  }
</script>

{#snippet signs(list: { at: number; kind: string; id?: string }[])}
  {#each list.filter((s) => s.kind in SIGN) as s (s.id ?? s.at + s.kind)}
    {#if s.id && onselect && !running}<button class="sign" class:on={selected === s.id} style:left={x(s.at)} aria-label={`${t(`mv.${s.kind as keyof typeof SIGN}`)}, ${clock(s.at)}`}
        onpointerdown={(e) => down(e, s as { id: string; at: number })} onpointermove={slide} onpointerup={up} onpointercancel={() => (drag = null)} onclick={() => onselect(s.id!)}>{SIGN[s.kind as keyof typeof SIGN]}</button>
    {:else}<span class="sign" style:left={x(s.at)} title={t(`mv.${s.kind as keyof typeof SIGN}`)}>{SIGN[s.kind as keyof typeof SIGN]}</span>{/if}
  {/each}
{/snippet}

<div class="line" class:both={!!solution}>
  {#if solution}<span class="muted small">{t('sol.yours')}</span>{/if}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="track" bind:this={box} bind:clientWidth={width} class:touch={!!onpoint} onclick={(e) => { if (!running || free) onpoint?.(when(e)); }}>
    {#if focus.key}
      <div class="band" data-band="own">
        {#each own as s (s.id ?? 'home')}<div class="seg" class:on={!!s.id && selected === s.id} class:minor={s.key.minor} style:left={x(s.at)} style:width={x(s.end - s.at)}>{fits(s) ? short(s.key) : ''}</div>{/each}
        {#if edit && !running}{#each own.slice(1) as s (s.id)}
          <div class="edge" class:on={selected === s.id} role="slider" tabindex="0" style:left={x(s.at)} aria-label={t('mv.edge', { key: spelledKeyName(s.key) })} aria-valuemin="0" aria-valuemax={Math.round(length)} aria-valuenow={Math.round(s.at)} aria-valuetext={clock(s.at)}
            onclick={(e) => e.stopPropagation()} onfocus={() => onselect?.(s.id!)} onkeydown={(e) => keys(e, { id: s.id!, at: s.at })} onpointerdown={(e) => down(e, { id: s.id!, at: s.at })} onpointermove={slide} onpointerup={up} onpointercancel={() => (drag = null)}><i></i></div>
        {/each}{/if}
      </div>
    {/if}
    {#if focus.chord || focus.cadence || !focus.key}<div class="signs">{@render signs(shown.flatMap((m) => (m.topic === 'key' ? [] : [{ at: m.at, kind: m.kind, id: m.id }])))}</div>{/if}
    {#if pos}<i class="head" style:left={x(pos)}></i>{:else if cursor !== null}<i class="head cursor" style:left={x(cursor)}></i>{/if}
    {#if pos && cursor !== null && !running && Math.abs(cursor - pos) > 0.5}<i class="head cursor" style:left={x(cursor)}></i>{/if}
  </div>
  {#if solution}
    <span class="muted small">{t('phr.solution')}</span>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="track touch" onclick={(e) => onpoint?.(when(e))}>
      {#if focus.key}<div class="band" data-band="good">{#each good as s (s.at)}<div class="seg good" class:minor={s.key.minor} style:left={x(s.at)} style:width={x(s.end - s.at)}>{fits(s) ? short(s.key) : ''}</div>{/each}</div>{/if}
      {#if focus.chord || focus.cadence}<div class="signs">{@render signs([...(focus.chord ? solution.chords : []), ...(focus.cadence ? solution.cadences : [])])}</div>{/if}
      {#if pos}<i class="head" style:left={x(pos)}></i>{/if}
    </div>
  {/if}
</div>

<style>
  .line { display: flex; flex-direction: column; gap: 4px; }
  .track { position: relative; user-select: none; -webkit-user-select: none; }
  .track + span { margin-top: 6px; }
  .touch { cursor: pointer; }
  .band { position: relative; height: 46px; border-radius: 10px; background: var(--surface-2); overflow: hidden; }
  .seg { position: absolute; inset-block: 0; display: grid; place-items: center; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; box-shadow: inset 2px 0 0 var(--surface); background: color-mix(in srgb, var(--accent) 16%, var(--surface)); }
  .seg:first-child { box-shadow: none; }
  .seg.minor { background: color-mix(in srgb, var(--accent) 34%, var(--surface)); }
  .seg.good { background: color-mix(in srgb, var(--good) 16%, var(--surface)); }
  .seg.good.minor { background: color-mix(in srgb, var(--good) 34%, var(--surface)); }
  .seg.on { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 4px; }
  /* a thin line with a target as wide as a finger */
  .edge { position: absolute; inset-block: 0; width: 32px; margin-left: -16px; display: grid; place-items: center; cursor: ew-resize; touch-action: none; }
  .edge i { width: 4px; height: 24px; border-radius: 2px; background: var(--accent); }
  .edge.on i { height: 36px; width: 6px; }
  .signs { position: relative; height: 30px; border-bottom: 1px solid var(--line); }
  .sign { position: absolute; top: 4px; width: 22px; height: 22px; margin-left: -11px; padding: 0; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 6px; background: var(--surface); color: var(--text); font: 600 12px/1 system-ui, sans-serif; touch-action: none; }
  button.sign { cursor: pointer; }
  button.sign::after { content: ''; position: absolute; inset: -6px -5px; }
  .sign.on { background: var(--accent); color: var(--on-accent); }
  .head { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--text); pointer-events: none; }
  .cursor { background: none; border-left: 2px dashed var(--muted); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
