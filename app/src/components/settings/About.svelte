<script lang="ts">
  import Fold from '../Fold.svelte';
  import Toggle from '../Toggle.svelte';
  import UpdateCard from '../UpdateCard.svelte';
  import { saveSettings, settings, t } from '../../lib/state.svelte';
  import { check, updates } from '../../lib/updates.svelte';
</script>

<p>{t('upd.version', { v: __APP_VERSION__, c: __APP_COMMIT__ })}</p>
{#if updates.available}
  <div class="part">
    <UpdateCard />
    <Toggle label={t('upd.auto')} info={t('upd.auto.desc')} bind:checked={settings.updates.auto} onchange={saveSettings} />
    <button class="btn" disabled={updates.checking} onclick={() => check(true)}>{updates.checking ? t('upd.checking') : t('upd.check')}</button>
    {#if updates.note === 'uptodate'}<p class="muted small">{t('upd.uptodate')}</p>{/if}
    {#if updates.note === 'nothing'}<p class="muted small">{t('upd.nothing')}</p>{/if}
    {#if updates.note === 'error'}<p class="err small">{t('upd.error', { msg: updates.error })}</p>{/if}
  </div>
{/if}
<Fold title={t('set.privacy')} value={t('set.privacy.value')}><p class="small">{t('set.about.text')}</p></Fold>
<Fold title={t('set.licences')} value={t('set.licences.value')}><p class="small">{t('set.credits')}</p></Fold>
