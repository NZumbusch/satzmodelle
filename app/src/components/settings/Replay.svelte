<script lang="ts">
  // Playing back by ear: which help there is, and how the recording plays.
  import Choice from '../Choice.svelte';
  import Info from '../Info.svelte';
  import Toggle from '../Toggle.svelte';
  import { saveSettings, settings, t } from '../../lib/state.svelte';
  import type { HintId } from '../../lib/types';

  function move(id: HintId, dir: -1 | 1) {
    const o = [...settings.hints.order];
    const i = o.indexOf(id), j = i + dir;
    if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    settings.hints.order = o;
    saveSettings();
  }
</script>

<div class="part">
  <Info about={t('hint.title')} text={t('set.hints.desc')}><h3>{t('hint.title')}</h3></Info>
  <ol>
    {#each settings.hints.order as id, i (id)}
      <li>
        <span class="order">
          <button class="chip" disabled={i === 0} onclick={() => move(id, -1)} aria-label={`${t(`hint.${id}`)}: ${t('set.up')}`}>↑</button>
          <button class="chip" disabled={i === settings.hints.order.length - 1} onclick={() => move(id, 1)} aria-label={`${t(`hint.${id}`)}: ${t('set.down')}`}>↓</button>
        </span>
        <div><Toggle label={t(`hint.${id}`)} info={t(`hint.desc.${id}`)} bind:checked={settings.hints.enabled[id]} onchange={saveSettings} /></div>
      </li>
    {/each}
  </ol>
  <Toggle label={t('set.blind')} info={t('set.blind.desc')} bind:checked={settings.blind} onchange={saveSettings} />
</div>
<div class="part">
  <h3>{t('player.title')}</h3>
  <label class="field"><span>{t('set.defaultSpeed')}</span>
    <select bind:value={settings.defaultSpeed} onchange={saveSettings}>
      {#each [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1] as s}<option value={s}>{Math.round(s * 100)} %</option>{/each}
    </select></label>
  <Toggle label={t('set.rememberSpeed')} bind:checked={settings.rememberSpeed} onchange={saveSettings} />
  <Choice label={t('set.audioSource')} info={t('set.audioSource.generated.desc')} value={settings.audioSource} options={(['recordings', 'generated'] as const).map((x) => ({ id: x, text: t(`set.audioSource.${x}`) }))} onpick={(x) => { settings.audioSource = x; saveSettings(); }} />
</div>

<style>
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 12px; padding: 4px 0; border-bottom: 1px solid var(--line); }
  li > div { flex: 1; min-width: 0; }
  .order { display: flex; gap: 4px; }
  .field { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 44px; }
</style>
