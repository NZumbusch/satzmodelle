<script lang="ts">
  // Notes and recordings of a hint or of the solution.
  import Notation from '../Notation.svelte';
  import Player from '../Player.svelte';
  import ScoreView from '../ScoreView.svelte';
  import { transposeKey } from '../../lib/keys';
  import { filePath, scoreTracks, tracksFor } from '../../lib/labels';
  import { modelKey, type Material } from '../../lib/library';
  import { t } from '../../lib/state.svelte';
  import type { I18nKey } from '../../lib/i18n';
  import type { StoredModel } from '../../lib/types';

  let { m, material, semitones = $bindable(0), sound = true, title = '' }: {
    m: StoredModel; material: Material; semitones?: number; /** offer the recordings, too */ sound?: boolean; title?: string;
  } = $props();

  const tracks = $derived(sound
    ? [...tracksFor(m, material.audio), ...scoreTracks(m, material.scores.filter((x) => x.play).map((x) => x.entry))] : []);
  // pictures cannot be transposed; scores can
  const heard = $derived(transposeKey(modelKey(m), semitones));
  const wrongKey = $derived(semitones % 12 !== 0 && material.notation.some((n) => n.role !== 'degrees'));
</script>

<div class="material">
  {#if tracks.length}
    <Player {tracks} bind:semitones compact {title} memoryKey={m.id} baseKey={modelKey(m)} />
  {/if}
  {#each material.scores as sc (sc.entry.file + sc.mode)}
    <ScoreView path={filePath(m, sc.entry.file)} measures={sc.mode === 'start' ? (sc.entry.start_measures ?? 2) : 0} {semitones} />
  {/each}
  {#if wrongKey}
    <p class="note">{heard ? t('notes.otherKey', { from: modelKey(m)!, to: heard }) : t('notes.originalKey')}</p>
  {/if}
  {#each material.notation as n (n.file)}
    <div>
      {#if material.notation.length > 1}<span class="muted small">{t(`nrole.${n.role}` as I18nKey)}</span>{/if}
      <Notation path={filePath(m, n.file)} alt={t(`nrole.${n.role}` as I18nKey)} />
    </div>
  {/each}
</div>

<style>
  .material { display: flex; flex-direction: column; gap: 12px; }
  .note { margin: 0; font-size: 14px; color: var(--accent); }
  .small { font-size: 13px; }
  .muted { color: var(--muted); }
</style>
