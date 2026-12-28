<script lang="ts">
  // The instrument for scores, cadences and degrees; a tap plays a short cadence.
  import { playCadence, stopCadence } from '../lib/cadence';
  import { pauseActive } from '../lib/playback';
  import { VOICES, type Voice } from '../lib/sampler';
  import { saveSettings, settings, t } from '../lib/state.svelte';
  import { onDestroy } from 'svelte';

  let { label }: { label: string } = $props();
  onDestroy(stopCadence);

  function choose(v: Voice) {
    settings.synthVoice = v;
    saveSettings();
    pauseActive();
    playCadence('C-Dur', v);
  }
</script>

<div class="row" role="group" aria-label={label}>
  {#each VOICES as v}
    <button class="chip" class:on={settings.synthVoice === v} aria-pressed={settings.synthVoice === v} onclick={() => choose(v)}>{t(`set.voice.${v}`)}</button>
  {/each}
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
