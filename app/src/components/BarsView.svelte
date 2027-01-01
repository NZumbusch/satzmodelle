<script lang="ts">
  // Some bars of a long score; the score is read once and then only redrawn.
  import { onDestroy } from 'svelte';
  import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';
  import { getFile } from '../lib/db';
  import { musicXmlText } from '../lib/musicxml';
  import { t } from '../lib/state.svelte';

  let { path, from, to }: { path: string; /** places of the bars, from 0 */ from: number; to: number } = $props();
  let host: HTMLDivElement | undefined = $state(), status = $state<'loading' | 'ready' | 'error'>('loading');
  let loaded: Promise<OpenSheetMusicDisplay> | null = null, gone = false;
  onDestroy(() => (gone = true));

  async function load(el: HTMLDivElement) {
    const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay');
    const b = await getFile(path);
    if (!b) throw new Error('missing');
    const osmd = new OpenSheetMusicDisplay(el, { autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawCredits: false, drawPartNames: false, drawPartAbbreviations: false, drawMeasureNumbers: true, drawingParameters: 'compacttight' });
    await osmd.load(musicXmlText(new Uint8Array(await b.arrayBuffer())));
    return osmd;
  }
  $effect(() => {
    const el = host, a = from, b = to;
    if (!el) return;
    status = 'loading';
    (loaded ??= load(el)).then((osmd) => {
      if (gone || a !== from || b !== to) return;
      osmd.EngravingRules.MinMeasureToDrawIndex = a;
      osmd.EngravingRules.MaxMeasureToDrawIndex = b;
      osmd.Zoom = el.clientWidth < 500 ? 0.6 : 0.85;
      osmd.updateGraphic();
      osmd.render();
      status = 'ready';
    }).catch(() => (status = 'error'));
  });
</script>

{#if status === 'error'}<p class="muted">{t('score.error')}</p>{:else if status === 'loading'}<p class="muted">{t('player.loading')}</p>{/if}
<div class="bars" bind:this={host}></div>

<style>
  .bars { background: #fff; color: #000; border-radius: 8px; overflow-x: auto; }
  .muted { color: var(--muted); margin: 0 0 6px; }
</style>
