<script lang="ts">
  // Piano music that was made here, drawn like a printed score.
  import { onDestroy } from 'svelte';
  import { drawScore } from '../lib/engrave';
  import { t } from '../lib/state.svelte';

  let { xml }: { xml: string } = $props();
  let host: HTMLDivElement | undefined = $state(), status = $state<'loading' | 'ready' | 'error'>('loading'), gone = false;
  onDestroy(() => (gone = true));
  $effect(() => {
    const el = host, text = xml;
    if (!el) return;
    status = 'loading';
    const fresh = document.createElement('div');
    fresh.style.width = `${el.clientWidth}px`;
    el.replaceChildren(fresh);
    drawScore(fresh, text, el.clientWidth < 500 ? 0.62 : 0.85).then(() => { if (!gone && text === xml) status = 'ready'; }).catch(() => (status = 'error'));
  });
</script>

{#if status === 'error'}<p class="muted">{t('score.error')}</p>{:else if status === 'loading'}<p class="muted">{t('player.loading')}</p>{/if}
<div class="sheet" bind:this={host} role="img" aria-label={t('phr.score')}></div>

<style>
  .sheet { background: #fff; color: #000; border-radius: 8px; overflow: hidden; }
  .muted { color: var(--muted); margin: 0 0 6px; }
</style>
