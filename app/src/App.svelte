<script lang="ts">
  import { onMount } from 'svelte';
  import StartScreen from './components/StartScreen.svelte';
  import ReplayScreen from './components/ReplayScreen.svelte';
  import HistoryList from './components/HistoryList.svelte';
  import Practice from './components/practice/Practice.svelte';
  import ConcertsScreen from './components/ConcertsScreen.svelte';
  import ConcertDictation from './components/ConcertDictation.svelte';
  import Movement from './components/Movement.svelte';
  import DegreesScreen from './components/DegreesScreen.svelte';
  import LibraryBrowser from './components/LibraryBrowser.svelte';
  import ModelDetail from './components/ModelDetail.svelte';
  import Settings from './components/Settings.svelte';
  import ImportOverlay from './components/ImportOverlay.svelte';
  import ExerciseEditor from './components/ExerciseEditor.svelte';
  import BusyOverlay from './components/BusyOverlay.svelte';
  import AttemptDetail from './components/AttemptDetail.svelte';
  import Dialog from './components/Dialog.svelte';
  import UpdateCard from './components/UpdateCard.svelte';
  import RoundDetail from './components/RoundDetail.svelte';
  import StatsScreen from './components/StatsScreen.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import Icon from './components/Icon.svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { nav, back, lib, place, reloadLibrary, settings, t } from './lib/state.svelte';
  import { initNative } from './lib/native';
  import { onAttemptsChanged } from './lib/attempts.svelte';
  import { answer } from './lib/dialog.svelte';
  import { restoreSession } from './lib/practice.svelte';
  import { scheduleSync } from './lib/sync.svelte';

  const route = $derived(nav.stack[nav.stack.length - 1]);
  const room = new MediaQuery('min-width: 1000px');
  /** the navigation stays open, except where notes and player need the width */
  const fixed = $derived(room.current && route.name !== 'practice' && route.name !== 'concert');
  /** not reached from the navigation directly: there is a way back */
  const deep = $derived(nav.stack.length > 2 || nav.round || ['practice', 'concert', 'library', 'model', 'editor'].includes(route.name));
  const here = $derived(place());
  $effect(() => { if (room.current) nav.menu = false; });

  $effect(() => { document.documentElement.lang = settings.lang; });
  $effect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.dataset.theme = settings.theme;
    // status bar / browser chrome follow the page background
    requestAnimationFrame(() => {
      const bg = getComputedStyle(document.body).backgroundColor;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    });
  });

  let started = false;
  async function start() {
    await reloadLibrary();
    if (!lib.error) await restoreSession();
    // also after an error: an update may be what repairs it
    if (!started) initNative();
    started = true;
  }

  onMount(() => {
    start();
    onAttemptsChanged(scheduleSync);
    // keep the browser back button in step with the in-app stack
    const onPop = () => {
      if (!answer(false)) back();
      history.pushState(null, '');
    };
    history.pushState(null, '');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });
</script>

<div class="shell" class:fixed>
<Sidebar {fixed} />
{#if !fixed || deep}
  <header class="top">
    {#if deep}<button class="icon" onclick={() => back()} aria-label={t('nav.back')}><Icon name="back" /></button>
    {:else}<button class="icon" onclick={() => (nav.menu = true)} aria-label={t('nav.menu')} aria-expanded={nav.menu}><Icon name="menu" /></button>{/if}
    <h1>{here === 'history' || here === 'stats' || here === 'settings' ? t(`nav.${here}`) : t(`style.${settings.style}`)}</h1>
  </header>
{/if}

<main>
  {#if lib.error}
    <section class="card">
      <h2>{t('err.db.title')}</h2>
      <p>{t('err.db.text')}</p>
      <p class="muted">{lib.error}</p>
      <button class="btn primary" onclick={start}>{t('err.db.retry')}</button>
      <UpdateCard />
    </section>
  {:else}
  {#key `${nav.jump} ${nav.stack.length} ${route.name}`}
    {#if route.name === 'start'}
      <StartScreen />
    {:else if route.name === 'replay'}
      <ReplayScreen />
    {:else if route.name === 'practice'}
      <Practice />
    {:else if route.name === 'concerts'}
      <ConcertsScreen />
    {:else if route.name === 'concert'}
      {@const c = lib.concerts.find((x) => x.id === route.id)}
      {#if c?.analysis}{#key c.id}<Movement concert={c} />{/key}{:else}<ConcertDictation id={route.id} />{/if}
    {:else if route.name === 'degrees'}
      <DegreesScreen aim={route.aim} drill={route.drill} />
    {:else if route.name === 'library'}
      <LibraryBrowser />
    {:else if route.name === 'model'}
      <ModelDetail id={route.id} />
    {:else if route.name === 'settings'}
      <Settings page={route.page} />
    {:else if route.name === 'history'}
      <HistoryList />
    {:else if route.name === 'stats'}
      <StatsScreen />
    {:else if route.name === 'attempt'}
      <AttemptDetail id={route.id} />
    {:else if route.name === 'round'}
      <RoundDetail id={route.id} />
    {:else if route.name === 'editor'}
      <ExerciseEditor id={route.id} />
    {/if}
  {/key}
  {/if}
</main>
</div>

<ImportOverlay />
<BusyOverlay />
<Dialog />

<style>
  .shell { --top: 76px; }
  .shell.fixed { --top: 16px; padding-left: 248px; }
  .top {
    position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 8px;
    padding: calc(env(safe-area-inset-top) + 6px) 16px 6px 8px; background: var(--bg);
  }
  .fixed .top { position: static; }
  h1 { font-size: 20px; font-weight: 600; margin: 0; white-space: nowrap; }
  .icon :global(svg) { width: 26px; height: 26px; }
  main { padding: 8px 16px calc(env(safe-area-inset-bottom) + 24px); max-width: 1200px; margin: 0 auto; }
  .fixed main { padding-top: calc(env(safe-area-inset-top) + 16px); }
  .muted { color: var(--muted); }
</style>
