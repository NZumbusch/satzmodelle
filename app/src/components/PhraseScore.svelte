<script lang="ts">
  // The solution of a passage: its parts with their scores, each can be heard.
  import Info from './Info.svelte';
  import Score from './Score.svelte';
  import { now, sound } from '../lib/listening.svelte';
  import { bassInFront } from '../lib/mix';
  import { metreOf } from '../lib/metre';
  import type { LineNote } from '../lib/models';
  import { barLines, excerpt, type Part, type Phrase } from '../lib/phrases';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { t } from '../lib/state.svelte';

  let { p, beat, decorated, until, onswitch, name, plain = $bindable(false), front = $bindable(false) }: {
    p: Phrase; /** seconds of a half note */ beat: number; /** there are figures that can be left out */ decorated: boolean; /** the last chord that was heard */ until?: number; /** after a change of the two switches */ onswitch?: () => void; /** another name for a sequence */ name?: { id: SequenceId; text: string }; plain?: boolean; front?: boolean;
  } = $props();

  const stop = $derived(until === undefined ? p.harmonies.length : until + 1);
  const isSequence = (x: string): x is SequenceId => (SEQUENCES as readonly string[]).includes(x);
  const partName = (x: Part) => x.id === name?.id ? name.text : t(isSequence(x.id) ? `seq.${x.id}` : `phr.part.${x.id}`);
  const place = (i: number) => {
    const last = p.parts.length - 1;
    if (p.form === 'tutti') return t(!i || (i === 1 && p.parts[1].again) ? 'phr.place.vordersatz' : i === last || p.parts[i].id === 'confirm' ? 'phr.place.epilog' : 'phr.place.fortspinnung');
    return t(i === 0 ? 'phr.place.old' : i >= last - 1 ? 'phr.place.new' : 'phr.place.modulation');
  };
  const play = (lines: LineNote[], offset: number) => sound({ lines: front ? bassInFront(lines) : lines, beat, offset });
</script>

{#snippet named(part: Part)}
  <Info about={partName(part)} text={isSequence(part.id) ? t(`seq.${part.id}.hint`) : undefined}><strong>{partName(part)}</strong></Info>
{/snippet}

<Info about={t('phr.score')} text={`${t('score.legend')}${p.parts.length > 1 ? ` ${t('phr.pale')}` : ''}`} first="score">
  <div class="how">
    {#if decorated}<label class="chip pick"><input type="checkbox" bind:checked={plain} onchange={onswitch} />{t('phr.plain')}</label>{/if}
    <label class="chip pick"><input type="checkbox" bind:checked={front} onchange={onswitch} />{t('mix.front')}</label>
  </div>
</Info>
{#each p.parts as part, i}{#if !part.again && part.from < stop}
  {@const end = Math.min(part.to, stop)}
  {@const to = Math.min(part.to + 1, stop)}
  {@const from = p.harmonies[part.from].at}
  <div class="part">
    <div class="head">
      {#if p.parts.length > 1}<span><span class="muted small">{place(i)}</span>{@render named(part)}{#if p.parts[i + 1]?.again}<span class="muted small">{t('phr.twice')}</span>{/if}</span>{:else}<strong>{t('phr.score')}</strong>{/if}
      <button class="btn" aria-label={t('phr.hear', { part: partName(part) })} onclick={() => play(excerpt(p, part.from, end, !plain), from)}>
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
      </button>
    </div>
    <Score notes={excerpt(p, part.from, to, !plain)} times={p.harmonies.slice(part.from, to).map((h) => h.at - from)} key={part.key} split bars={barLines(p, from)} metre={decorated ? metreOf(p) : undefined}
      ends={to > end ? p.harmonies[end].at - from : undefined} now={now.time !== null && now.time < p.harmonies[end - 1].at + p.harmonies[end - 1].dur ? now.time - from : null} onplay={(k) => play(excerpt(p, part.from + k, part.from + k + 1, false), p.harmonies[part.from + k].at)} />
  </div>
{/if}{/each}

<style>
  .icon { width: 24px; height: 24px; fill: currentColor; }
  .part { border-top: 1px solid var(--line); padding-top: 12px; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .head > span { display: flex; flex-direction: column; }
  .how { display: flex; flex-wrap: wrap; gap: 6px; }
  .how .chip { padding: 0 10px; }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
