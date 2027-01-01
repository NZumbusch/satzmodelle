<script lang="ts">
  // The imported packages.
  import Info from '../Info.svelte';
  import { deletePack, deleteSound } from '../../lib/db';
  import { ask } from '../../lib/dialog.svelte';
  import { formatBytes } from '../../lib/i18n';
  import { runImport } from '../../lib/importUi.svelte';
  import { forgetUrls } from '../../lib/media';
  import { lib, reloadLibrary, settings, t } from '../../lib/state.svelte';
  import { syncNow } from '../../lib/sync.svelte';

  async function removePack(id: string) {
    if (!(await ask({ text: t('set.deletePack.confirm'), ok: 'set.deletePack', danger: true }))) return;
    await deletePack(id);
    forgetUrls();
    await reloadLibrary();
    syncNow(false);
  }
  async function removeSound(id: string) {
    if (!(await ask({ text: t('set.deletePack.confirm'), ok: 'set.deletePack', danger: true }))) return;
    await deleteSound(id);
    await reloadLibrary();
  }
  const hasFolderPicker = 'webkitdirectory' in document.createElement('input') && !/Android/i.test(navigator.userAgent);
  const pieces = (id: string) => [...lib.raw, ...lib.concerts].filter((m) => (m as { pack?: string }).pack === id).length;
</script>

{#if lib.packs.length || lib.sounds.length}
  <div class="part">
    <h3>{t('set.packs')}</h3>
    <ul>
      {#each lib.packs as p (p.id)}
        <li>
          <span class="two"><b>{p.name}</b><span class="muted small">{new Date(p.importedAt).toLocaleDateString(settings.lang)} · {t(pieces(p.id) === 1 ? 'set.pieces1' : 'set.pieces', { n: pieces(p.id) })} · {formatBytes(p.bytes)}</span></span>
          <button class="chip" onclick={() => removePack(p.id)}>{t('set.deletePack')}</button>
        </li>
      {/each}
      {#each lib.sounds as s (s.id)}
        <li>
          <span class="two"><b>{s.name}</b><span class="muted small">{new Date(s.importedAt).toLocaleDateString(settings.lang)} · {t('set.piano')} · {formatBytes(s.bytes)}</span></span>
          <button class="chip" onclick={() => removeSound(s.id)}>{t('set.deletePack')}</button>
        </li>
      {/each}
    </ul>
  </div>
{/if}
<div class="part">
  <Info about={t('set.import')} text={t('set.import.info')}><h3>{t('set.import')}</h3></Info>
  <button class="btn primary" onclick={() => runImport('add')}>{t('set.import.add')}</button>
  {#if hasFolderPicker}<button class="btn" onclick={() => runImport('add', 'folder')}>{t('set.import.folder')}</button>{/if}
  <button class="btn" onclick={() => runImport('replace')}>{t('set.import.replace')}</button>
</div>

<style>
  .two { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
  .chip { flex: none; }
</style>
