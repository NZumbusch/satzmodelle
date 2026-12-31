<script lang="ts">
  // The same controls in every listening exercise: play with or without the cadence, stop, how far it is, plays left.
  import type { Snippet } from 'svelte';
  import { now, silence } from '../lib/listening.svelte';
  import { settings, t } from '../lib/state.svelte';

  let { onplay, plays, left = Infinity, children }: {
    onplay: (cadence: boolean) => void; /** plays so far, before the answer */ plays?: number; /** plays that are still allowed */ left?: number; children?: Snippet;
  } = $props();
  const running = $derived(now.share !== null || now.waiting);
</script>

<div class="bar">
  <div class="row">
    <button class="btn primary big with" disabled={!left} aria-label={t('deg.play')} onclick={() => onplay(true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play.short')}
    </button>
    <button class="btn big without" disabled={!left} onclick={() => onplay(false)}>{t('deg.playOnly')}</button>
    <button class="btn big stop" disabled={!running} aria-label={t('phr.stop')} title={t('phr.stop')} onclick={silence}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12v12H6z" /></svg></button>
  </div>
  {@render children?.()}
  <div class="way" class:waiting={now.waiting} role="progressbar" aria-label={t('play.progress')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round((now.share ?? 0) * 100)}>
    <i style:width="{(now.share ?? 0) * 100}%"></i>
  </div>
  {#if plays !== undefined}<p class="muted small">{t('phr.plays', { n: plays })}{#if settings.plays}{' · '}{left ? t('con.left', { n: left, max: settings.plays }) : t('con.none')}{/if}</p>{/if}
</div>

<style>
  .bar { display: flex; flex-direction: column; gap: 10px; }
  .row { flex-wrap: nowrap; }
  .with, .without { flex: 1 1 auto; padding: 0 10px; white-space: nowrap; }
  .stop { flex: none; width: 54px; padding: 0; }
  @media (max-width: 400px) { .row { gap: 6px; } .with, .without { padding: 0 6px; font-size: 15px; } .with { gap: 4px; } .stop { width: 46px; } }
  .btn svg { width: 24px; height: 24px; fill: currentColor; }
  .way { height: 4px; border-radius: 2px; background: var(--surface-2); overflow: hidden; }
  .way i { display: block; height: 100%; background: var(--accent); }
  .waiting { animation: wait 1.2s ease-in-out infinite; }
  @keyframes wait { 50% { background: var(--accent); } }
  @media (prefers-reduced-motion: reduce) { .waiting { animation: none; background: var(--line); } }
</style>
