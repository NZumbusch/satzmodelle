<script lang="ts">
  // All stored recordings of a piece: listen and delete. Recording happens while practising.
  import Player from './Player.svelte';
  import { attemptList, removeRecording } from '../lib/attempts.svelte';
  import { getRecording, recordingsFor, type Recording } from '../lib/db';
  import { ask } from '../lib/dialog.svelte';
  import { fmtTime } from '../lib/player';
  import { lib, settings, t } from '../lib/state.svelte';

  let { modelId }: { modelId: string } = $props();

  let list = $state.raw<Recording[]>([]);
  let open = $state<string | null>(null);

  $effect(() => {
    const mine = (lib.attempts.get(modelId) ?? []).flatMap((a) => a.recordingIds);
    const elsewhere = new Set(attemptList().filter((a) => a.modelId !== modelId).flatMap((a) => a.recordingIds));
    let alive = true;
    // the attempt decides where a recording belongs; recordings without one are listed with their piece
    Promise.all([Promise.all(mine.map(getRecording)), recordingsFor(modelId)]).then(([linked, own]) => {
      const all = new Map([...linked.filter((r) => !!r), ...own.filter((r) => !elsewhere.has(r.id))].map((r) => [r.id, r]));
      if (alive) list = [...all.values()].sort((a, b) => b.at.localeCompare(a.at));
    });
    return () => { alive = false; };
  });

  async function remove(id: string) {
    if (await ask({ text: t('rec.delete.confirm'), ok: 'common.delete', danger: true })) {
      await removeRecording(id);
      list = list.filter((r) => r.id !== id);
    }
  }
</script>

{#if list.length}
  <section class="card">
    <h3>{t('rec.title')}</h3>
    <ul>
      {#each list as r (r.id)}
        {@const label = new Date(r.at).toLocaleString(settings.lang, { dateStyle: 'medium', timeStyle: 'short' })}
        <li>
          <div class="row">
            <button class="chip" class:on={open === r.id} aria-expanded={open === r.id} onclick={() => (open = open === r.id ? null : r.id)}>{label} · {fmtTime(r.duration)}</button>
            <button class="chip" onclick={() => remove(r.id)} aria-label={t('rec.delete')} title={t('rec.delete')}>✕</button>
          </div>
          {#if open === r.id}<Player tracks={[{ label, source: { kind: 'blob', blob: r.blob } }]} compact remember={false} />{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  h3 { margin: 0 0 10px; font-size: 17px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { display: flex; flex-direction: column; gap: 8px; }
  .row { display: flex; gap: 6px; }
</style>
