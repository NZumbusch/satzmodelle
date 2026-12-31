<script lang="ts">
  // Record, listen, discard, choose. Shows only the takes of this attempt, never earlier recordings.
  import Info from '../Info.svelte';
  import Player from '../Player.svelte';
  import { fmtTime } from '../../lib/player';
  import { t } from '../../lib/state.svelte';
  import type { TakeRecorder } from '../../lib/recorder.svelte';

  let { recorder, count, tally = false, title }: {
    recorder: TakeRecorder; /** recordings started so far */ count: number; /** exam: show every recording started */ tally?: boolean; title: string;
  } = $props();

  const tracks = $derived(recorder.take ? [{ label: t('take.n', { n: recorder.take.n }), source: { kind: 'blob' as const, blob: recorder.take.blob } }] : []);
</script>

<section class="card takes">
  <div class="head">
    <Info about={t('take.title')} text={recorder.unavailable ? undefined : t(tally ? 'take.intro.exam' : 'take.intro')} first={tally ? 'take.exam' : 'take'}><h2>{t('take.title')}</h2></Info>
    {#if tally && count}
      <span class="tally" title={t('take.count', { n: count })} aria-label={t('take.count', { n: count })}>
        {#each { length: Math.ceil(count / 5) } as _, g}
          <span class="five" class:full={count >= (g + 1) * 5} aria-hidden="true">{#each { length: Math.min(count - g * 5, 5) - (count >= (g + 1) * 5 ? 1 : 0) } as _}<i></i>{/each}</span>
        {/each}
      </span>
    {/if}
  </div>

  {#if recorder.state === 'recording'}
    <button class="btn big rec live" onclick={() => recorder.stop()}><span class="dot"></span>{t('take.stop')} · {fmtTime(recorder.elapsed)}</button>
  {:else}
    <button class="btn big rec" disabled={recorder.state === 'requesting'} onclick={() => recorder.start()}>
      <span class="dot"></span>{recorder.state === 'requesting' ? t('take.requesting') : recorder.takes.length ? t('take.again') : t('take.start')}</button>
  {/if}
  {#if recorder.unavailable}
    <p class="small warn">{t(`take.${recorder.state as 'denied' | 'unsupported' | 'failed'}`)}</p>
  {/if}

  {#if recorder.takes.length}
    <ul>
      {#each recorder.takes as x (x.id)}
        <li class:on={recorder.selected === x.id}>
          <label>
            <input type="radio" name="take" value={x.id} bind:group={recorder.selected} />
            <span>{t('take.n', { n: x.n })}</span><span class="muted time">{fmtTime(x.duration)}</span>
          </label>
          <button class="chip" onclick={() => recorder.discard(x.id)} aria-label={t('take.discard', { n: x.n })} title={t('take.discard', { n: x.n })}>✕</button>
        </li>
      {/each}
    </ul>
    {#key recorder.selected}{#if tracks.length}<Player {tracks} compact remember={false} {title} />{/if}{/key}
  {/if}
</section>

<style>
  .takes { display: flex; flex-direction: column; gap: 12px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  h2 { margin: 0; font-size: 17px; }
  .rec { width: 100%; font-variant-numeric: tabular-nums; }
  .rec .dot { background: var(--bad); width: 14px; height: 14px; border-radius: 7px; }
  .live { border-color: var(--bad); color: var(--bad); }
  .live .dot { border-radius: 3px; animation: blink 1s infinite; }
  @keyframes blink { 50% { opacity: 0.2; } }
  ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
  li { display: flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 10px; padding: 2px 4px 2px 12px; }
  li.on { border-color: var(--accent); }
  label { flex: 1; display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; outline: none; }
  label input { width: 20px; height: 20px; accent-color: var(--accent); }
  li .chip { border-color: transparent; background: none; color: var(--muted); }
  .time { margin-left: auto; font-variant-numeric: tabular-nums; }
  /* tally marks: four strokes, the fifth crosses them */
  .tally { display: inline-flex; gap: 10px; }
  .five { display: inline-flex; gap: 4px; position: relative; }
  .five i { width: 2px; height: 18px; background: var(--accent); border-radius: 1px; }
  .full::after { content: ''; position: absolute; left: -3px; right: -3px; top: 8px; height: 2px; background: var(--accent); transform: rotate(-24deg); }
  .small { font-size: 13px; margin: 0; }
  .muted { color: var(--muted); }
  .warn { color: var(--bad); }
</style>
