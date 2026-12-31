<script lang="ts">
  // Two ways to keep everything: Google Drive, which goes on by itself, and a file.
  import Choice from '../Choice.svelte';
  import Fold from '../Fold.svelte';
  import Info from '../Info.svelte';
  import Toggle from '../Toggle.svelte';
  import { backupToDrive, backupToFile, driveBackups, restoreFromDrive, restoreFromFile } from '../../lib/backupUi.svelte';
  import { ask } from '../../lib/dialog.svelte';
  import type { DriveFile } from '../../lib/drive';
  import { formatBytes } from '../../lib/i18n';
  import { saveSettings, settings, t } from '../../lib/state.svelte';
  import { connect, disconnect, syncNow, syncUi } from '../../lib/sync.svelte';

  const drive = $derived(syncUi.available && settings.drive.enabled);
  let mode = $state<'merge' | 'replace'>('merge');
  let remote = $state<DriveFile[] | null>(null);
  async function showRemote() {
    try { remote = await driveBackups(); } catch (e) { syncUi.error = e instanceof Error ? e.message : String(e); }
  }
  async function sure(): Promise<boolean> {
    return mode === 'merge' || ask({ text: t('backup.replace.confirm'), ok: 'backup.mode.replace', danger: true });
  }
  async function toggleFull(ev: Event & { currentTarget: HTMLInputElement }) {
    const box = ev.currentTarget;
    if (!settings.drive.full && !(await ask({ text: t('sync.full.confirm'), ok: 'common.yes' }))) {
      box.checked = false;
      return;
    }
    settings.drive.full = !settings.drive.full;
    saveSettings();
    if (settings.drive.full) syncNow(false);
  }
</script>

<div class="part">
  <Info about={t('sync.title')} text={t('sync.desc')}><h3>{t('sync.title')}</h3></Info>
  {#if !syncUi.available}
    <p class="muted small">{t('sync.onlyAndroid')}</p>
  {:else if settings.drive.enabled}
    <p class="small">{t('sync.connected', { email: settings.drive.email || 'Google' })}<br /><span class="muted">{settings.drive.lastSync ? t('sync.last', { when: new Date(settings.drive.lastSync).toLocaleString(settings.lang) }) : t('sync.never')}</span></p>
    <button class="btn" disabled={syncUi.busy} onclick={() => syncNow(true)}>{syncUi.busy ? t('sync.busy') : t('sync.now')}</button>
    <div>
      <Toggle label={t('sync.full')} info={t('sync.full.desc')} checked={settings.drive.full} onchange={toggleFull} />
      {#if settings.drive.full}
        <Toggle label={t('sync.recordings')} bind:checked={settings.drive.recordings} onchange={saveSettings} />
        <Toggle label={t('sync.wifiOnly')} bind:checked={settings.drive.wifiOnly} onchange={saveSettings} />
      {/if}
    </div>
    {#if syncUi.full}
      <p class="muted small">{t('sync.fullProgress', { done: syncUi.full.done, total: syncUi.full.total, mb: (syncUi.full.bytes / 1048576).toFixed(1) })}</p>
      <progress max={syncUi.full.total || 1} value={syncUi.full.done}></progress>
    {/if}
    {#if syncUi.note === 'wifi'}<p class="muted small">{t('sync.waitingWifi')}</p>{/if}
  {:else}
    <button class="btn primary" onclick={connect}>{t('sync.connect')}</button>
  {/if}
  {#if syncUi.error}<p class="err small">{t('sync.error', { msg: syncUi.error })}</p>{/if}
  {#if syncUi.configHint}
    <div class="hint small">
      <p>{t('sync.hint.intro')}</p>
      <dl>
        <dt>{t('sync.hint.package')}</dt><dd><code>{syncUi.configHint.packageName}</code></dd>
        <dt>SHA-1</dt><dd><code>{syncUi.configHint.sha1}</code></dd>
      </dl>
      <p class="muted">{t('sync.hint.steps')}</p>
    </div>
  {/if}
  {#if drive}<button class="btn" onclick={disconnect}>{t('sync.disconnect')}</button>{/if}
</div>

<div class="part">
  <Info about={t('backup.title')} text={`${t('backup.desc')} ${t('backup.private')}`}><h3>{t('backup.title')}</h3></Info>
  <button class="btn" onclick={backupToFile}>{t('backup.toFile')}</button>
  {#if drive}<button class="btn" onclick={backupToDrive}>{t('backup.toDrive')}</button>{/if}
  <Fold title={t('backup.restore')} value={t('backup.restore.value')}>
    <Choice label={t('backup.mode')} info={t('backup.mode.info')} value={mode} options={(['merge', 'replace'] as const).map((x) => ({ id: x, text: t(`backup.mode.${x}`) }))} onpick={(x) => (mode = x)} />
    <button class="btn" onclick={async () => { if (await sure()) restoreFromFile(mode); }}>{t('backup.fromFile')}</button>
    {#if drive}<button class="btn" onclick={showRemote}>{t('backup.fromDrive')}</button>{/if}
    {#if remote}
      {#if !remote.length}<p class="muted small">{t('backup.noneDrive')}</p>{/if}
      <ul>
        {#each remote as b (b.id)}
          <li>
            <span>{new Date(b.appProperties?.createdAt ?? b.modifiedTime ?? '').toLocaleString(settings.lang)} <span class="muted small">{formatBytes(Number(b.size ?? 0))}</span></span>
            <button class="chip" onclick={async () => { if (await sure()) restoreFromDrive(b.id, mode); }}>{t('backup.restoreThis')}</button>
          </li>
        {/each}
      </ul>
    {/if}
  </Fold>
</div>

<style>
  .hint { background: var(--surface-2); border-radius: 10px; padding: 10px 12px; }
  .hint dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 10px; margin: 6px 0; }
  .hint dd { margin: 0; overflow-wrap: anywhere; }
  .hint code { user-select: all; font-size: 12px; }
</style>
