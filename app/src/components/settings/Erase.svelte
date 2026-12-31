<script lang="ts">
  // What cannot be undone has a page of its own, away from everything that is used often.
  import { db, deleteAllData } from '../../lib/db';
  import { ask } from '../../lib/dialog.svelte';
  import { forgetUrls } from '../../lib/media';
  import { clearSession } from '../../lib/practice.svelte';
  import { dropRun } from '../../lib/running';
  import { forgetScores } from '../../lib/sources';
  import { reloadLibrary, saveSettings, settings, t } from '../../lib/state.svelte';
  import { syncNow } from '../../lib/sync.svelte';

  async function wipe() {
    if (!(await ask({ text: t('set.deleteAll.confirm'), ok: 'set.deleteAll', danger: true }))) return;
    await deleteAllData();
    await clearSession();
    dropRun();
    forgetUrls();
    forgetScores();
    await reloadLibrary();
  }

  async function resetProgress() {
    if (!(await ask({ text: t('set.resetProgress.confirm'), ok: 'set.resetProgress', danger: true }))) return;
    await (await db()).clear('attempts');
    await (await db()).clear('dictations');
    await (await db()).clear('rounds');
    await (await db()).clear('examples');
    await clearSession();
    dropRun();
    // so the synced copy drops the old attempts too
    settings.drive.resetAt = settings.drive.listeningResetAt = new Date().toISOString();
    saveSettings();
    await reloadLibrary();
    syncNow(false);
  }
</script>

<div class="part">
  <p>{t('set.resetProgress.what')}</p>
  <button class="btn bad" onclick={resetProgress}>{t('set.resetProgress')}</button>
</div>
<div class="part">
  <p>{t('set.deleteAll.what')}</p>
  <button class="btn bad" onclick={wipe}>{t('set.deleteAll')}</button>
</div>
