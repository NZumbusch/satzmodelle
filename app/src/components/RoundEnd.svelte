<script lang="ts" module>
  import type { Drill } from '../lib/levels';
  export interface DrillContext { /** the mistake this round is on */ now: () => Drill | undefined; start: (d: Drill) => void; normal: () => void }
</script>

<script lang="ts">
  // The end of a listening round: the result, what was mixed up, and how to go on.
  import { getContext, type Snippet } from 'svelte';
  import NextUp from './NextUp.svelte';
  import { itemName, mixedText, timeText } from '../lib/labels';
  import { harder, type Difficulty, type HearingKind } from '../lib/levels';
  import { mainCause } from '../lib/plan';
  import type { HearingRound, RoundItem } from '../lib/rounds';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';

  let { title, kind, level, secure, items = [], more, onstart, onleave, children }: {
    title: string; kind: HearingKind; level: Difficulty; /** nearly all was right */ secure: boolean; items?: RoundItem[];
    /** something to add to the own choice */ more?: { suggest: string; add: string; onadd: () => void } | null; onstart: () => void; onleave: () => void; children?: Snippet;
  } = $props();
  /** set by the screen: rounds on one mistake, and back to an ordinary one */
  const drills = getContext<DrillContext | undefined>('drills');
  const drill = $derived(drills?.now());
  const last = $derived(lib.rounds.filter((r) => r.kind === kind).reduce<HearingRound | undefined>((a, b) => (a && a.startedAt > b.startedAt ? a : b), undefined));
  const cause = $derived(drill || !last ? null : mainCause(last));
  /** in lines of their own what went wrong, or what has a time */
  const open = $derived(items.filter((x) => x.ok < x.n || x.time !== undefined)), good = $derived(items.filter((x) => !open.includes(x)));
  const next = $derived(secure && !drill ? harder(level, kind) : undefined);
  function raise() {
    if (next) settings.levels[kind] = next;
    saveSettings();
    onstart();
  }
</script>

<section class="card round">
  <h2>{title}</h2>
  {#if cause}<div class="cause"><NextUp x={cause} first={!more && !next} onstart={() => drills?.start(cause.drill)} /></div>{/if}
  {#if drill}<p>{t(secure ? 'drill.good' : 'drill.after')}</p>{/if}
  {@render children?.()}
  {#if items.length}
    <ul>
      {#each open as row (row.id)}
        <li><strong>{itemName(kind, row.id)}</strong> <span>{row.ok}/{row.n}{timeText([row]) ? ` · ${timeText([row])}` : ''}</span> <span class="muted small">{mixedText(kind, row)}</span></li>
      {/each}
      {#if good.length}<li><strong>{t('deg.allRight')}</strong> {good.map((x) => itemName(kind, x.id)).join(', ')}</li>{/if}
    </ul>
  {/if}
  {#if next}<p>{t('lvl.suggest', { level: t(`lvl.${next}`) })}</p>{/if}
  {#if more}<p>{more.suggest}</p>{/if}
  <div class="row">
    {#if more}<button class="btn primary big" onclick={more.onadd}>{more.add}</button>{/if}
    {#if next}<button class="btn primary big" onclick={raise}>{t('lvl.next', { level: t(`lvl.${next}`) })}</button>{/if}
    {#if drill}<button class="btn primary big" onclick={() => drills?.normal()}>{t('drill.normal')}</button>{/if}
    <button class="btn big" class:primary={!more && !next && !cause && !drill} onclick={onstart}>{t('deg.again')}</button>
    <button class="btn big" onclick={onleave}>{t('deg.change')}</button>
  </div>
</section>

<style>
  p { margin: 0; }
  .cause { border: 1px solid var(--accent); border-radius: 12px; padding: 14px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 8px 0; }
  li + li { border-top: 1px solid var(--line); }
</style>
