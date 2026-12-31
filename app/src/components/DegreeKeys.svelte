<script lang="ts">
  // The degrees as buttons. With `signs` a long press (or the right mouse button) offers a degree lowered or raised.
  import { LOWERED, RAISED, degreeName } from '../lib/degrees';
  import { t } from '../lib/state.svelte';

  let { degrees, name = degreeName, signs = false, small = false, given = null, good, onchoose }: {
    degrees: number[]; name?: (d: number) => string; signs?: boolean; /** lower buttons */ small?: boolean; /** the answer, marked */ given?: number | null; /** the solution, once it may be seen */ good?: number; onchoose: (d: number) => void;
  } = $props();
  /** the degree whose accidentals are shown */
  let shown = $state(0);
  let timer: ReturnType<typeof setTimeout> | undefined, held = false;
  /** what a button stands for: the solution or the answer on its degree, with their accidental */
  const on = (d: number) => [good, given].find((x) => x && x % 10 === d) ?? d;

  function press(d: number) {
    held = false;
    clearTimeout(timer);
    if (signs) timer = setTimeout(() => { held = true; shown = d; }, 400);
  }
  const release = () => clearTimeout(timer);
  function choose(d: number) {
    shown = 0;
    onchoose(d);
  }
</script>

<div class="keys" style:--n={degrees.length} class:small role="group" aria-label={t('deg.degrees')}>
  {#each degrees as d (d)}
    {@const x = on(d)}
    <button class="key" class:on={good === undefined && x === given} class:good={x === good} class:bad={good !== undefined && x === given && x !== good}
      aria-label={t('deg.degree', { d: name(x) })} aria-pressed={x === given}
      onclick={() => { if (held) held = false; else choose(good === undefined ? d : x); }}
      onpointerdown={() => press(d)} onpointerup={release} onpointerleave={release} onpointercancel={release}
      oncontextmenu={(e) => { if (signs) { e.preventDefault(); release(); shown = d; } }}>{name(x)}</button>
  {/each}
</div>
{#if signs}
  {#if shown}
    <div class="keys signs" role="group" aria-label={t('deg.signs')}>
      {#each [LOWERED + shown, shown, RAISED + shown] as d (d)}
        <button class="key" aria-label={t('deg.degree', { d: name(d) })} onclick={() => choose(d)}>{name(d)}</button>
      {/each}
    </div>
  {:else}<p>{t('deg.signs.note')}</p>{/if}
{/if}

<style>
  .keys { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 6px; }
  .signs { grid-template-columns: repeat(3, 1fr); padding: 8px; border: 1px solid var(--line); border-radius: 14px; }
  .key { font: inherit; font-size: 22px; font-weight: 600; color: var(--text); background: var(--surface-2); border: 2px solid transparent; border-radius: 12px; min-height: 64px; cursor: pointer; padding: 0;
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: manipulation; }
  .small .key { font-size: 20px; min-height: 52px; }
  .on { border-color: var(--accent); }
  .good { border-color: var(--good); color: var(--good); }
  .bad { border-color: var(--bad); color: var(--bad); }
  p { font-size: 13px; color: var(--muted); margin: 0; }
</style>
