<script lang="ts">
  // Reverberation and bass of each hall, with a passage to hear what they do.
  import { onDestroy } from 'svelte';
  import { now, silence, sound } from '../lib/listening.svelte';
  import { DEFAULT_MIX, arrange } from '../lib/mix';
  import type { LineNote } from '../lib/models';
  import { PACE, makePhrase } from '../lib/phrases';
  import { AS_BUILT, HALLS, TUNE_RANGE, type Hall, type Tune } from '../lib/room';
  import { saveSettings, settings, t } from '../lib/state.svelte';

  let hall = $state<Hall>(settings.room.hall === 'changing' ? 'concert' : settings.room.hall);
  const tune = $derived(settings.tunes[hall]);
  const changed = $derived(tune.wet !== AS_BUILT.wet || tune.bass !== AS_BUILT.bass);
  const shown = (k: keyof Tune) => (k === 'wet' ? `${tune.wet} %` : `${tune.bass > 0 ? '+' : ''}${tune.bass} dB`);

  /** the same passage all the time, so that only the sound changes */
  let sample: LineNote[] | undefined, played = false;
  function hear() {
    sample ??= arrange(makePhrase({ form: 'tutti', models: ['fifths7'], decoration: 'both', ordinary: false }, 'tutti', false)!, { ...DEFAULT_MIX, bass: 'recording' }, 'both', settings.synthVoice === 'ensemble');
    const { seats, from } = settings.room, room = { hall, seats: seats === 'changing' ? 'opposite' : seats, from: from === 'changing' ? 'near' : from } as const;
    played = true;
    sound({ lines: sample.map((n) => ({ ...n, room })), beat: PACE.medium });
  }
  function set(k: keyof Tune, x: number) {
    settings.tunes[hall] = { ...tune, [k]: x };
  }
  function done() {
    saveSettings();
    if (played) hear();
  }
  onDestroy(silence);
</script>

<h2 class="sub">{t('set.tune')}</h2>
<div class="row" role="group" aria-label={t('set.tune')}>
  {#each HALLS as h}
    <button class="chip" class:on={hall === h} aria-pressed={hall === h} onclick={() => { hall = h; hear(); }}>{t(`set.room.hall.${h}`)}</button>
  {/each}
</div>
{#each ['wet', 'bass'] as const as k}
  {@const [min, max, step] = TUNE_RANGE[k]}
  <label><span>{t(`set.tune.${k}`)}</span>
    <input type="range" {min} {max} {step} value={tune[k]} aria-valuetext={shown(k)} oninput={(e) => set(k, Number(e.currentTarget.value))} onchange={done} />
    <output>{shown(k)}</output></label>
{/each}
<div class="row">
  <button class="btn" onclick={() => (now.share === null && !now.waiting ? hear() : silence())}>{t(now.share === null && !now.waiting ? 'set.tune.hear' : 'take.stop')}</button>
  <button class="btn" disabled={!changed} onclick={() => { settings.tunes[hall] = { ...AS_BUILT }; done(); }}>{t('set.tune.reset')}</button>
</div>
<p class="muted small">{t('set.tune.desc')}</p>

<style>
  h2 { margin: 16px 0 10px; font-size: 17px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
  label { display: grid; grid-template-columns: 3.5em minmax(0, 1fr) 4em; gap: 12px; align-items: center; min-height: 48px; max-width: 460px; }
  input { width: 100%; accent-color: var(--accent); }
  output { text-align: right; font-variant-numeric: tabular-nums; }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
  p { margin: 8px 0 0; }
</style>
