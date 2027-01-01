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
  import StyleSwitch from './components/StyleSwitch.svelte';
  import { nav, back, home, lib, reloadLibrary, settings, t } from './lib/state.svelte';
  import { initNative } from './lib/native';
  import { onAttemptsChanged } from './lib/attempts.svelte';
  import { answer } from './lib/dialog.svelte';
  import { restoreSession } from './lib/practice.svelte';
  import { scheduleSync } from './lib/sync.svelte';

  const route = $derived(nav.stack[nav.stack.length - 1]);
  const TABS = ['start', 'history', 'stats', 'settings'] as const;
  /** where the style decides what is offered */
  const styled = $derived(route.name === 'start' || route.name === 'concerts' || (route.name === 'degrees' && !nav.round));
  const tab = $derived(TABS.find((x) => x !== 'start' && nav.stack.some((r) => r.name === x)) ?? 'start');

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
    {#each TABS.slice(0, 3) as x}
      <button class="tab" class:on={tab === x} onclick={() => home(x)}>{t(`nav.${x}`)}</button>
    {/each}
    <button class="tab" class:on={tab === 'settings'} onclick={() => home('settings')} aria-label={t('nav.settings')}>
      <span class="word">{t('nav.settings')}</span>
      <svg class="gear" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" /></svg>
    </button>
  </nav>
  {#if styled}<div class="style"><StyleSwitch /></div>{/if}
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
  .style { order: 1; }
  nav { order: 2; display: flex; gap: 4px; margin-left: auto; }
  .tab { border: 0; background: none; color: var(--muted); font: inherit; font-weight: 500; padding: 10px 12px; border-radius: 10px; min-height: 44px; cursor: pointer; }
  .tab.on { color: var(--text); background: var(--surface-2); }
  main { padding: 16px 16px calc(env(safe-area-inset-bottom) + 24px); max-width: 1200px; margin: 0 auto; }
  .muted { color: var(--muted); }
  .gear { display: none; width: 22px; height: 22px; fill: currentColor; vertical-align: middle; }
  @media (max-width: 760px) {
    .top { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; }
    .style { order: 3; grid-column: 1 / -1; display: flex; justify-content: center; }
  }
  @media (max-width: 620px) {
    .word { display: none; }
    .gear { display: inline; }
  }
  @media (max-width: 520px) {
    .tab { padding: 8px 10px; }
    h1 { display: none; }
  }
</style>
