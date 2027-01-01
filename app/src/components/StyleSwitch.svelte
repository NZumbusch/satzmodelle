<script lang="ts">
  // Which style is practised; the exercises and pieces follow it.
  import { STYLES } from '../lib/style';
  import { saveSettings, settings, t } from '../lib/state.svelte';
</script>

<div class="styles" role="group" aria-label={t('style.title')}>
  {#each STYLES as x}<button aria-pressed={settings.style === x} class:on={settings.style === x} onclick={() => { settings.style = x; saveSettings(); }}>{t(`style.${x}`)}</button>{/each}
</div>

<style>
  .styles { display: inline-flex; padding: 3px; border-radius: 999px; background: var(--surface-2); }
  button { min-height: 38px; padding: 0 16px; border: 0; border-radius: 999px; background: none; color: var(--muted); font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
  .on { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px var(--shadow); }
</style>
