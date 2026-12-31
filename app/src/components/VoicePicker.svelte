<script lang="ts">
  // The instrument for scores, cadences and degrees; a tap plays a short cadence.
  import { onDestroy } from 'svelte';
  import Choice from './Choice.svelte';
  import { playCadence, stopCadence } from '../lib/cadence';
  import { pauseActive } from '../lib/playback';
  import { VOICES, type Voice } from '../lib/sampler';
  import { saveSettings, settings, t } from '../lib/state.svelte';

  let { label }: { label: string } = $props();
  onDestroy(stopCadence);

  function choose(v: Voice) {
    settings.synthVoice = v;
    saveSettings();
    pauseActive();
    playCadence('C-Dur', v);
  }
</script>

<Choice {label} hidden value={settings.synthVoice} options={VOICES.map((v) => ({ id: v, text: t(`set.voice.${v}`) }))} onpick={choose} />
