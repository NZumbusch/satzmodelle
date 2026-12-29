<script lang="ts">
  // iPhone and iPad in the browser: only an app on the home screen keeps the progress reliably.
  import { isNative } from '../lib/native';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { isApplePhone, isInstalled } from '../lib/web';

  const show = !isNative() && isApplePhone() && !isInstalled();
  function close() {
    settings.installHint = false;
    saveSettings();
  }
</script>

{#if show && settings.installHint}
  <section class="card hint">
    <h2>{t('web.install.title')}</h2>
    <p>{t('web.install.how')}</p>
    <p class="muted">{t(lib.rounds.length || lib.attempts.size ? 'web.install.move' : 'web.install.why')}</p>
    <button class="btn" onclick={close}>{t('web.install.close')}</button>
  </section>
{/if}

<style>
  .hint { max-width: 640px; margin-bottom: 18px; border-color: var(--accent); }
  h2 { margin: 0 0 6px; font-size: 18px; }
  p { margin: 0 0 10px; }
  .muted { color: var(--muted); }
</style>
