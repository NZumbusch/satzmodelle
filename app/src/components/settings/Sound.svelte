<script lang="ts">
  // The instrument, the room it plays in, and how much the device may calculate for it.
  import Choice from '../Choice.svelte';
  import Fold from '../Fold.svelte';
  import HallTuner from '../HallTuner.svelte';
  import Info from '../Info.svelte';
  import PianoPicker from '../PianoPicker.svelte';
  import VoicePicker from '../VoicePicker.svelte';
  import { playCadence } from '../../lib/cadence';
  import type { I18nKey } from '../../lib/i18n';
  import { QUALITIES } from '../../lib/quality';
  import { AS_BUILT, DISTANCES, HALLS, SEATINGS } from '../../lib/room';
  import { hasHall } from '../../lib/stage';
  import { lib, saveSettings, settings, t } from '../../lib/state.svelte';

  const ROOM = [['hall', HALLS], ['seats', SEATINGS], ['from', DISTANCES]] as const;
  const tuned = $derived(HALLS.filter((h) => settings.tunes[h].wet !== AS_BUILT.wet || settings.tunes[h].bass !== AS_BUILT.bass));
</script>

<div class="part">
  <Info about={t('set.voice')} text={t('set.voice.info')}><h3>{t('set.voice')}</h3></Info>
  <VoicePicker label={t('set.voice')} />
</div>
{#if lib.sounds.length}<div class="part"><PianoPicker /></div>{/if}
{#if hasHall(settings.synthVoice)}
  <div class="part">
    <Info about={t('set.room')} text={t('set.room.desc')}><h3>{t('set.room')}</h3></Info>
    {#each ROOM as [key, all]}
      <Choice label={t(`set.room.${key}`)} value={settings.room[key] as string} options={['changing', ...all].map((x) => ({ id: x, text: t(`set.room.${key}.${x}` as I18nKey) }))}
        onpick={(x) => { Object.assign(settings.room, { [key]: x }); saveSettings(); playCadence('C-Dur', settings.synthVoice); }} />
    {/each}
    <Fold title={t('set.tune')} value={tuned.length ? t('set.tune.changed', { list: tuned.map((h) => t(`set.room.hall.${h}`)).join(', ') }) : t('set.tune.asBuilt')}><HallTuner /></Fold>
  </div>
{/if}
<div class="part">
  <Choice label={t('set.quality')} info={t('set.quality.desc')} value={settings.quality} options={QUALITIES.map((q) => ({ id: q, text: t(`set.quality.${q}`) }))} onpick={(q) => { settings.quality = q; saveSettings(); }} />
</div>
