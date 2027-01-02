<script lang="ts">
  // The navigation: the styles, the exercises of the chosen one, and what belongs to all of them.
  // Always there where there is room, else a drawer.
  import Icon from './Icon.svelte';
  import { STYLES, type Style } from '../lib/style';
  import { home, nav, place, saveSettings, settings, t, type Place } from '../lib/state.svelte';

  let { fixed }: { /** always open */ fixed: boolean } = $props();
  const open = $derived(fixed || nav.menu);
  const here = $derived(place());
  const areas = (s: Style) => (['hearing', 'concerts', 'replay'] as const).filter((x) => x !== 'replay' || s !== 'classic');

  let box = $state<HTMLElement>();
  $effect(() => {
    if (fixed || !nav.menu) return;
    const before = document.activeElement as HTMLElement | null;
    box?.focus();
    return () => before?.focus?.();
  });

  function to(x: Place) { nav.menu = false; home(x); }
  /** The chosen style leads to its start. Another one opens here; what it does not have is left. */
  function pick(x: Style) {
    if (x === settings.style) return to('start');
    const set = () => { settings.style = x; saveSettings(); };
    const r = nav.stack[nav.stack.length - 1].name;
    if (!nav.round && ['start', 'degrees', 'concerts', 'history', 'stats', 'settings'].includes(r)) set();
    else { nav.menu = false; home('start', set); }
  }
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && nav.menu && !fixed) nav.menu = false; }} />

{#snippet item(x: Exclude<Place, 'start'>)}
  <button class="it" class:on={here === x} aria-current={here === x ? 'page' : undefined} data-nav={x} onclick={() => to(x)}><Icon name={x} />{t(`nav.${x}`)}</button>
{/snippet}

{#if !fixed}<div class="veil" class:open aria-hidden="true" onclick={() => (nav.menu = false)}></div>{/if}
<nav class="side" class:fixed class:open inert={!open} tabindex="-1" bind:this={box} aria-label={t('nav.menu')}>
  <button class="app" data-nav="start" onclick={() => to('start')}>{t('app.title')}</button>
  <div role="group" aria-label={t('style.title')}>
    {#each STYLES as x (x)}
      {@const on = settings.style === x}
      <button class="style" class:chosen={on} class:on={on && here === 'start'} aria-expanded={on} data-style={x} onclick={() => pick(x)}>{t(`style.${x}`)}{#if !on}<Icon name="more" />{/if}</button>
      {#if on}<div class="areas">{#each areas(x) as a (a)}{@render item(a)}{/each}</div>{/if}
    {/each}
  </div>
  <div class="rest">{@render item('history')}{@render item('stats')}{@render item('settings')}</div>
</nav>

<style>
  .side {
    position: fixed; inset: 0 auto 0 0; z-index: 40; width: min(288px, 82vw); box-sizing: border-box; display: flex; flex-direction: column; overflow-y: auto; overscroll-behavior: contain; outline: 0;
    padding: calc(env(safe-area-inset-top) + 14px) 14px calc(env(safe-area-inset-bottom) + 12px) calc(env(safe-area-inset-left) + 14px);
    background: var(--bg); border-radius: 0 20px 20px 0; transform: translateX(-100%); visibility: hidden; transition: transform 0.2s ease-out, visibility 0.2s;
  }
  .side.open { transform: none; visibility: visible; box-shadow: 6px 0 30px rgb(0 0 0 / 0.2); }
  .side.fixed { width: 248px; border-radius: 0; border-right: 1px solid var(--line); box-shadow: none; transition: none; }
  .veil { position: fixed; inset: 0; z-index: 39; background: rgb(20 18 15 / 0.4); opacity: 0; pointer-events: none; transition: opacity 0.2s; }
  .veil.open { opacity: 1; pointer-events: auto; }
  button { display: flex; align-items: center; flex: none; width: 100%; border: 0; border-radius: 12px; background: none; color: var(--muted); font: inherit; text-align: left; cursor: pointer; }
  button :global(svg) { flex: none; width: 22px; height: 22px; fill: currentColor; }
  .app { min-height: 44px; padding: 0 12px; margin-bottom: 14px; color: var(--text); font-size: 18px; font-weight: 600; }
  .style { justify-content: space-between; min-height: 48px; padding: 0 12px; font-size: 20px; font-weight: 600; }
  .style :global(svg) { width: 20px; height: 20px; opacity: 0.7; }
  .chosen { color: var(--text); }
  .areas { margin: 2px 0 10px 12px; padding-left: 8px; border-left: 2px solid var(--accent); }
  .it { gap: 13px; min-height: 44px; padding: 0 12px; font-weight: 500; }
  .on { background: var(--surface-2); color: var(--text); }
  .it.on :global(svg) { fill: var(--accent); }
  .rest { margin-top: auto; padding-top: 20px; }
  @media (hover: hover) { button:hover { color: var(--text); } }
  @media (prefers-reduced-motion: reduce) { .side, .veil { transition: none; } }
</style>
