<script lang="ts">
  import { onMount } from 'svelte';
  import StartScreen from './components/StartScreen.svelte';
  import Practice from './components/practice/Practice.svelte';
  import ConcertsScreen from './components/ConcertsScreen.svelte';
  import ConcertDictation from './components/ConcertDictation.svelte';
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
  import StatsScreen from './components/StatsScreen.svelte';
  import { nav, back, home, lib, reloadLibrary, settings, t } from './lib/state.svelte';
  import { initNative } from './lib/native';
  import { onAttemptsChanged } from './lib/attempts.svelte';
  import { answer } from './lib/dialog.svelte';
  import { restoreSession } from './lib/practice.svelte';
  import { scheduleSync } from './lib/sync.svelte';

  const route = $derived(nav.stack[nav.stack.length - 1]);
  const tab = $derived(route.name === 'practice' ? 'start' : nav.stack.some((r) => r.name === 'concerts') ? 'concerts' : nav.stack.some((r) => r.name === 'degrees') ? 'degrees' : nav.stack.some((r) => r.name === 'stats') ? 'stats' : nav.stack.some((r) => r.name === 'settings') ? 'settings' : nav.stack.some((r) => r.name === 'library' || r.name === 'model' || r.name === 'editor') ? 'library' : 'start');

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

<header class="top">
  <div class="left">
    {#if nav.stack.length > 1}
      <button class="icon" onclick={() => back()} aria-label={t('nav.back')}>
        <svg viewBox="0 0 24 24"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z" /></svg>
      </button>
    {/if}
    <h1>{t('app.title')}</h1>
  </div>
  <nav>
    <button class="tab" class:on={tab === 'start'} onclick={() => home('start')}>{t('nav.practice')}</button>
    <button class="tab" class:on={tab === 'concerts'} onclick={() => home('concerts')}>{t('nav.concerts')}</button>
    <button class="tab" class:on={tab === 'degrees'} onclick={() => home('degrees')}>{t('nav.degrees')}</button>
    <button class="tab" class:on={tab === 'library'} onclick={() => home('library')}>{t('nav.library')}</button>
    <button class="tab" class:on={tab === 'stats'} onclick={() => home('stats')}>{t('nav.stats')}</button>
    <button class="tab" class:on={tab === 'settings'} onclick={() => home('settings')} aria-label={t('nav.settings')}>
      <span class="word">{t('nav.settings')}</span>
      <svg class="gear" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" /></svg>
    </button>
  </nav>
</header>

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
  {#key nav.stack.length + route.name}
    {#if route.name === 'start'}
      <StartScreen />
    {:else if route.name === 'practice'}
      <Practice />
    {:else if route.name === 'concerts'}
      <ConcertsScreen />
    {:else if route.name === 'concert'}
      <ConcertDictation id={route.id} />
    {:else if route.name === 'degrees'}
      <DegreesScreen />
    {:else if route.name === 'library'}
      <LibraryBrowser />
    {:else if route.name === 'model'}
      <ModelDetail id={route.id} />
    {:else if route.name === 'settings'}
      <Settings />
    {:else if route.name === 'stats'}
      <StatsScreen />
    {:else if route.name === 'attempt'}
      <AttemptDetail id={route.id} />
    {:else if route.name === 'editor'}
      <ExerciseEditor id={route.id} />
    {/if}
  {/key}
  {/if}
</main>

<ImportOverlay />
<BusyOverlay />
<Dialog />

<style>
  .top {
    position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: calc(env(safe-area-inset-top) + 8px) 16px 8px; background: var(--bg); border-bottom: 1px solid var(--line);
  }
  .left { display: flex; align-items: center; gap: 6px; min-width: 0; }
  h1 { font-size: 19px; margin: 0; white-space: nowrap; }
  nav { display: flex; gap: 4px; }
  .tab { border: 0; background: none; color: var(--muted); font: inherit; font-weight: 500; padding: 10px 12px; border-radius: 10px; min-height: 44px; cursor: pointer; }
  .tab.on { color: var(--text); background: var(--surface-2); }
  main { padding: 16px 16px calc(env(safe-area-inset-bottom) + 24px); max-width: 1200px; margin: 0 auto; }
  .muted { color: var(--muted); }
  .gear { display: none; width: 22px; height: 22px; fill: currentColor; vertical-align: middle; }
  @media (max-width: 620px) {
    .word { display: none; }
    .gear { display: inline; }
  }
  @media (max-width: 520px) {
    .tab { padding: 8px; font-size: 14px; }
    h1 { display: none; }
  }
  @media (max-width: 420px) {
    .top { padding-left: 8px; padding-right: 8px; }
    nav { gap: 0; }
    .tab { padding: 8px 5px; font-size: 13px; }
  }
</style>
