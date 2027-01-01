<script lang="ts">
  // The same controls in every listening exercise: play (stop while it sounds), how far it is, with or without the cadence, plays left.
  import type { Snippet } from 'svelte';
  import { now, silence } from '../lib/listening.svelte';
  import { settings, t } from '../lib/state.svelte';

  let { onplay, plays, left = Infinity, children }: {
    onplay: (cadence: boolean) => void; /** plays so far, before the answer */ plays?: number; /** plays that are still allowed */ left?: number; children?: Snippet;
  } = $props();
  const id = $props.id();
  let cadence = $state(true);
  const running = $derived(now.share !== null || now.waiting);
</script>

<div class="bar">
  <div class="row">
    {#if running}<button class="play" aria-label={t('phr.stop')} title={t('phr.stop')} onclick={silence}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z" /></svg></button>
    {:else}<button class="play" disabled={!left} aria-label={t(cadence ? 'deg.play' : 'deg.playOnly')} onclick={() => onplay(cadence)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button>{/if}
    <div class="way" class:waiting={now.waiting} role="progressbar" aria-label={t('play.progress')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round((now.share ?? 0) * 100)}>
      <i style:width="{(now.share ?? 0) * 100}%"></i>
    </div>
    <label for={id}>{t('deg.cadence')}<input {id} class="switch" type="checkbox" bind:checked={cadence} /></label>
  </div>
  {@render children?.()}
  {#if plays !== undefined}<p class="muted small">{t('phr.plays', { n: plays })}{#if settings.plays}{' · '}{left ? t('con.left', { n: left, max: settings.plays }) : t('con.none')}{/if}</p>{/if}
</div>

<style>
  .bar { display: flex; flex-direction: column; gap: 10px; }
  .row { flex-wrap: nowrap; gap: 14px; }
  .play { flex: none; display: grid; place-items: center; width: 52px; height: 52px; padding: 0; border: 0; border-radius: 50%; background: var(--accent); color: var(--on-accent); cursor: pointer; }
  .play:disabled { opacity: 0.45; cursor: default; }
  .play svg { width: 26px; height: 26px; fill: currentColor; }
  label { flex: none; display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; color: var(--muted); cursor: pointer; }
  .way { flex: 1; min-width: 0; height: 4px; border-radius: 2px; background: var(--surface-2); overflow: hidden; }
  .way i { display: block; height: 100%; background: var(--accent); }
  .waiting { animation: wait 1.2s ease-in-out infinite; }
  @keyframes wait { 50% { background: var(--accent); } }
  @media (prefers-reduced-motion: reduce) { .waiting { animation: none; background: var(--line); } }
</style>
