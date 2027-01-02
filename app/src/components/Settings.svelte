<script lang="ts">
  // A short list that says how everything is set; each line opens its own page. Beside each other where there is room.
  import type { Component } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import About from './settings/About.svelte';
  import Backup from './settings/Backup.svelte';
  import Erase from './settings/Erase.svelte';
  import Look from './settings/Look.svelte';
  import Material from './settings/Material.svelte';
  import Replay from './settings/Replay.svelte';
  import Sound from './settings/Sound.svelte';
  import { estimateStorage } from '../lib/db';
  import { formatBytes } from '../lib/i18n';
  import { hasHall } from '../lib/stage';
  import { go, lib, replace, settings, t, type SettingsPage } from '../lib/state.svelte';
  import { syncUi } from '../lib/sync.svelte';
  import { hasUpdate, updates } from '../lib/updates.svelte';

  let { page }: { page?: SettingsPage } = $props();

  const wide = new MediaQuery('min-width: 860px');
  const PAGES: { id: SettingsPage; icon: string; body: Component }[] = [
    { id: 'sound', body: Sound, icon: 'M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4M14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6' },
    { id: 'replay', body: Replay, icon: 'M12 3v10.6A4 4 0 1 0 14 17V7h4V3z' },
    { id: 'look', body: Look, icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 2v14a7 7 0 0 1 0-14' },
    { id: 'material', body: Material, icon: 'M4 6h6l2 2h8v11H4z' },
    { id: 'backup', body: Backup, icon: 'M19.4 10A7.5 7.5 0 0 0 5.4 8 6 6 0 0 0 6 20h13a5 5 0 0 0 .4-10M13 13v4h-2v-4H8l4-4 4 4z' },
    { id: 'about', body: About, icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m1 15h-2v-6h2zm0-8h-2V7h2z' },
    { id: 'erase', body: Erase, icon: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z' },
  ];
  let usage = $state<number | undefined>();
  $effect(() => {
    void lib.packs.length;
    estimateStorage().then((e) => (usage = e.usage));
  });

  /** how it is set, in a few words */
  function now(id: SettingsPage): string {
    if (id === 'sound') return [t(`set.voice.${settings.synthVoice}`), ...(hasHall(settings.synthVoice) ? [settings.room.hall === 'changing' ? t('set.now.halls') : t(`set.room.hall.${settings.room.hall}`)] : [])].join(' · ');
    if (id === 'replay') return t('set.now.replay', { n: settings.hints.order.filter((h) => settings.hints.enabled[h]).length, p: Math.round(settings.defaultSpeed * 100) });
    if (id === 'look') return `${settings.lang === 'de' ? 'Deutsch' : 'English'} · ${t(`set.theme.${settings.theme}`)}`;
    if (id === 'material') return lib.packs.length ? [t(lib.packs.length === 1 ? 'set.now.pack' : 'set.now.packs', { n: lib.packs.length }), ...(usage === undefined ? [] : [formatBytes(usage)])].join(' · ') : t('set.now.empty');
    if (id === 'backup') {
      if (syncUi.error) return t('set.now.syncError');
      if (!syncUi.available) return t('set.now.file');
      if (!settings.drive.enabled) return t('set.now.noDrive');
      return settings.drive.lastSync ? t('sync.last', { when: new Date(settings.drive.lastSync).toLocaleString(settings.lang, { dateStyle: 'short', timeStyle: 'short' }) }) : t('sync.never');
    }
    if (id === 'about') return hasUpdate() && updates.manifest ? t('upd.available', { v: updates.manifest.versionName }) : `Version ${__APP_VERSION__}`;
    return t('set.now.erase');
  }

  const shown = $derived(page ?? (wide.current ? 'sound' : undefined));
  const Body = $derived(PAGES.find((x) => x.id === shown)?.body);
  $effect(() => { void page; scrollTo(0, 0); });
  function open(id: SettingsPage) {
    if (wide.current) replace({ name: 'settings', page: id });
    else go({ name: 'settings', page: id });
  }
</script>

<div class="settings" class:wide={wide.current}>
  {#if wide.current || !shown}
    <nav class="card" aria-label={t('nav.settings')}>
      {#each PAGES as x (x.id)}
        <button class="line" class:on={shown === x.id} aria-current={shown === x.id ? 'page' : undefined} data-page={x.id} onclick={() => open(x.id)}>
          <svg class="sign" viewBox="0 0 24 24" aria-hidden="true"><path d={x.icon} /></svg>
          <span class="what"><strong>{t(`set.page.${x.id}`)}</strong><span class="now" class:alert={(x.id === 'backup' && !!syncUi.error) || (x.id === 'about' && hasUpdate())}>{now(x.id)}</span></span>
          <svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z" /></svg>
        </button>
      {/each}
    </nav>
  {/if}
  {#if Body && shown}
    <section class="card page">
      <h2>{t(`set.page.${shown}`)}</h2>
      <Body />
    </section>
  {/if}
</div>

<style>
  .settings { max-width: 560px; margin: 0 auto; }
  .wide { max-width: 1000px; display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 16px; align-items: start; }
  nav { padding: 0 6px; overflow: hidden; }
  .wide nav { padding: 0; }
  .wide nav { position: sticky; top: var(--top); }
  .line { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 64px; padding: 8px 10px; border: 0; border-top: 1px solid var(--line); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .line:first-child { border-top-color: transparent; }
  .line.on { background: var(--surface-2); }
  .sign { flex: none; width: 24px; height: 24px; fill: var(--accent); }
  .go { flex: none; width: 22px; height: 22px; fill: var(--muted); }
  .wide .go { display: none; }
  .what { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35; }
  .what strong { font-weight: 600; }
  .now { font-size: 14px; color: var(--muted); }
  .alert { color: var(--accent); font-weight: 500; }
  .page { display: flex; flex-direction: column; gap: 18px; }
  h2 { margin: 0; font-size: 20px; }
  .page :global(h3) { margin: 0; font-size: 16px; }
  .page :global(p) { margin: 0; }
  .page :global(.muted) { color: var(--muted); }
  .page :global(.small) { font-size: 14px; }
  .page :global(.err) { color: var(--bad); }
  .page :global(.row) { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  /* things that belong together */
  .page :global(.part) { display: flex; flex-direction: column; gap: 12px; }
  .page :global(.part + .part) { border-top: 1px solid var(--line); padding-top: 18px; }
  .page :global(ul) { list-style: none; margin: 0; padding: 0; }
  .page :global(ul li) { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 0; }
  .page :global(ul li + li) { border-top: 1px solid var(--line); }
</style>
