<script lang="ts">
  // The voices on two staves; a tap plays the chord there.
  import { GLYPHS } from '../lib/glyphs';
  import type { Metre } from '../lib/metre';
  import type { LineNote } from '../lib/models';
  import { layout } from '../lib/score';
  import type { SpelledKey } from '../lib/sequences';
  import { t } from '../lib/state.svelte';

  let { notes, times, key, ends, begins, split = false, bars, metre, now = null, onplay }: {
    notes: LineNote[]; times: number[]; key: SpelledKey; /** the notes from here on belong to the next part */ ends?: number; /** and those before this one to what came before */ begins?: number; /** the viola on the lower staff */ split?: boolean; /** times of bar lines */ bars?: number[]; /** written at the beginning */ metre?: Metre; /** the time that sounds now */ now?: number | null; onplay: (i: number) => void;
  } = $props();
  /** the chord that sounds now */
  const sounding = $derived(now === null || now < 0 || now >= Math.max(...notes.map((n) => n.start + n.dur)) ? -1 : times.findLastIndex((x) => x <= now! + 1e-3));
  let width = $state(0);
  const systems = $derived(width ? layout(notes, times, key, width, ends, split, begins, bars, metre) : []);
</script>

<div class="score" bind:clientWidth={width}>
  {#each systems as s}
    <svg width={s.width} height={s.height} viewBox="0 0 {s.width} {s.height}">
      {#each s.lines as l}<line x1={l.x1} x2={l.x2} y1={l.y1} y2={l.y2} stroke-width={l.w} class:faded={l.faded} />{/each}
      {#each s.ties as x}<path d={x.d} class:faded={x.faded} />{/each}
      {#each s.signs as g}<path d={GLYPHS[g.glyph]} transform="translate({g.x} {g.y})" class:marked={g.marked} class:faded={g.faded} />{/each}
      {#each s.dots as d}<circle cx={d.x} cy={d.y} r="1.6" class:faded={d.faded} />{/each}
      {#each s.texts as x}<text x={x.x} y={x.y} class:trill={x.trill} class:time={x.time} class:faded={x.faded}>{x.text}</text>{/each}
      {#each s.spots as p}
        <rect class:sounding={p.i === sounding} x={p.x} y="0" width={p.width} height={s.height} rx="6" role="button" tabindex="0" aria-label={t('score.chord', { n: p.i + 1 })}
          onclick={() => onplay(p.i)} onkeydown={(e) => { if (e.key === 'Enter') onplay(p.i); }} />
      {/each}
    </svg>
  {/each}
</div>

<style>
  .score { width: 100%; }
  svg { display: block; max-width: 100%; color: var(--text); margin-bottom: 6px; }
  line { stroke: currentColor; }
  path, circle, text { fill: currentColor; }
  text { font-size: 12px; text-anchor: middle; }
  .trill { font: italic 700 17px Georgia, 'Noto Serif', 'Times New Roman', serif; }
  .time { font: 700 20px Georgia, 'Noto Serif', 'Times New Roman', serif; }
  .marked { fill: var(--accent); }
  .faded { opacity: 0.4; }
  rect { fill: transparent; cursor: pointer; }
  rect:hover, rect:focus-visible { fill: var(--accent); fill-opacity: 0.12; }
  .sounding { fill: var(--accent); fill-opacity: 0.16; }
  rect:focus { outline: none; }
</style>
