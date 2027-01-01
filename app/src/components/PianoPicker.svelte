<script lang="ts">
  // The piano sound, once the user has imported one; a tap plays a short cadence.
  import { onDestroy } from 'svelte';
  import Choice from './Choice.svelte';
  import { playCadence, stopCadence } from '../lib/cadence';
  import { pauseActive } from '../lib/playback';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';

  onDestroy(stopCadence);
  function choose(id: string) {
    settings.piano = id;
    saveSettings();
    pauseActive();
    playCadence('C-Dur', 'piano');
  }
</script>

{#if lib.sounds.length}
  <Choice label={t('set.piano')} value={settings.piano} options={[{ id: '', text: t('set.piano.app') }, ...lib.sounds.map((x) => ({ id: x.id, text: x.name }))]} onpick={choose} />
{/if}
