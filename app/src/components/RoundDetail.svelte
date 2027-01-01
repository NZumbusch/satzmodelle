<script lang="ts">
  import { degreeName } from '../lib/degrees';
  // The questions of an earlier listening round: how each was answered, and its score.
  import { onDestroy } from 'svelte';
  import PlayBar from './PlayBar.svelte';
  import PianoScore from './PianoScore.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import Score from './Score.svelte';
  import { keySounds } from '../lib/cadence';
  import { modelName } from '../lib/labels';
  import { now, silence, sound } from '../lib/listening.svelte';
  import { examplesOf } from '../lib/db';
  import type { Example } from '../lib/examples';
  import { sameAs } from '../lib/hidden';
  import type { Key } from '../lib/keys';
  import { familyGiven, familyOf, slice, spelled, type LineNote } from '../lib/models';
  import { relatedKey, spelledKeyName } from '../lib/phrases';
  import { pianoXml } from '../lib/pianoxml';
  import { lib, settings, t } from '../lib/state.svelte';

  let { id }: { id: string } = $props();
  const r = $derived(lib.rounds.find((x) => x.id === id));
  let list = $state.raw<Example[]>([]);
  let open = $state<number | null>(null);
  $effect(() => { if (r) examplesOf(r).then((x) => (list = x)); });
  onDestroy(silence);

  const when = $derived(r ? new Date(r.startedAt).toLocaleString(settings.lang, { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const step = (d: number | null) => (d === null ? '·' : degreeName(d));
  const keyOf = (x: Example) => (x.kind === 'model' || x.kind === 'galant' ? spelled(x.question.key) : x.phrase.key);
  function title(x: Example): string {
    if (x.kind === 'model') return modelName(x.question);
    if (x.kind === 'galant') return x.question.models.map((m) => t(`gal.${m}`)).join(' – ');
    if (x.kind === 'goal') return t('goal.end', { key: spelledKeyName(x.phrase.end) });
    if (x.kind === 'where') return [x, ...(x.also ? [x.also] : [])].map((r) => t('where.solution', { d: degreeName(r.degree), key: spelledKeyName(r.key) })).join(` ${t('where.or')} `);
    return t(`phr.form.${x.phrase.form}`);
  }
  /** the wrong key; earlier rounds only asked whether it is a new one */
  function keyGiven(x: Extract<Example, { kind: 'where' }>): string {
    const { target, away } = x.given;
    if (target) { const k = relatedKey(x.phrase.key, target); return k.pc === x.key.pc && k.minor === x.key.minor ? '' : spelledKeyName(k); }
    return away === null || away === x.away ? '' : t(away ? 'where.away' : 'where.home');
  }
  function modelGiven(x: Extract<Example, { kind: 'model' }>): string {
    const { question: q, model } = x, family = familyGiven(x);
    if (model) return model !== q.model || !!x.chromatic !== !!q.chromatic ? modelName({ model, chromatic: x.chromatic }) : '';
    return family && family !== familyOf(q.model) ? t(`mod.${family}`) : '';
  }
  function answer(x: Example): string {
    if (x.kind === 'phrase') return `${t('phr.grade.bass')} ${t(`phr.grade.${x.bass}`)} · ${t('phr.grade.models')} ${t(`phr.grade.${x.models}`)}`;
    if (x.right) return '';
    if (x.kind === 'galant') return t('round.given', { x: x.given.map((m) => (m ? t(`gal.${m}`) : '–')).join(' – ') });
    if (x.kind === 'goal') return t('round.given', { x: spelledKeyName(x.given ? relatedKey(x.phrase.key, x.given) : x.phrase.key) });
    const parts = x.kind === 'model'
      ? [modelGiven(x), x.bass.length && x.bass.some((d, i) => d !== x.question.bass[i]) ? x.bass.map(step).join(' – ') : '']
      : [x.given.degree !== x.degree ? t('deg.degree', { d: step(x.given.degree) }) : '', keyGiven(x)];
    return t('round.given', { x: parts.filter(Boolean).join(', ') });
  }
  const play = (x: Example, lines: LineNote[], cadence?: Key, offset = 0) => sound({ ...(x.kind === 'galant' ? { voice: 'piano' as const } : {}), sounds: cadence ? keySounds(cadence) : [], lines, beat: x.beat, offset });
  function show(i: number) {
    silence();
    open = open === i ? null : i;
  }
</script>

{#if r}
  <section class="card">
    <h2>{t(`deg.kind.${r.kind}`)}</h2>
    <p class="muted">{when} · {t(`lvl.${r.level}`)} · {t('deg.result', { ok: r.ok, n: r.n })}</p>
    <ul>
      {#each list as x, i}
        <li>
          <button class="row" aria-expanded={open === i} onclick={() => show(i)}>
            <span class="muted">{i + 1}</span>
            <span class="what"><strong>{title(x)}</strong><span class="muted small">{t('phr.starts', { key: spelledKeyName(keyOf(x)) })}{answer(x) ? ` · ${answer(x)}` : ''}</span></span>
            <span class:good={x.right} class:bad={!x.right}>{t(x.right ? 'deg.right' : 'deg.wrong.progression')}</span>
          </button>
          {#if open === i}
            {@const lines = x.kind === 'model' ? (x.question.phrase ?? x.question).lines : x.kind === 'galant' ? x.question.lines : x.phrase.lines}
            <div class="body round">
              <PlayBar onplay={(c) => play(x, lines, c ? (x.kind === 'model' || x.kind === 'galant' ? x.question.key : x.phrase.key) : undefined)} />
              {#if x.kind === 'galant'}
                <PianoScore xml={pianoXml(x.question.piece, spelled(x.question.key), x.question.degrees)} />
              {:else if x.kind === 'model' && x.question.phrase}
                <PhraseScore p={x.question.phrase} decorated beat={x.beat} name={{ id: sameAs(x.question), text: title(x) }} />
              {:else if x.kind === 'model'}
                {#if x.question.lead}<span class="muted">{t('mod.lead.solution', { n: x.question.lead })}</span>{/if}
                {@const times = [...new Set(lines.map((n) => n.start))].sort((a, b) => a - b)}
                <span>{t('mod.solution', { model: title(x), list: x.question.bass.map(step).join(' – ') })}</span>
                <Score notes={lines} {times} begins={x.question.lead} key={spelled(x.question.key)} now={now.time} onplay={(k) => play(x, slice(lines, times[k], times[k + 1] ?? times[k] + 2), undefined, times[k])} />
              {:else}
                <PhraseScore p={x.phrase} decorated={x.decorated} beat={x.beat} until={x.kind === 'where' ? x.stop : undefined} />
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .card { max-width: 640px; margin: 0 auto; }
  h2 { margin: 0; font-size: 20px; }
  p { margin: 4px 0 8px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-top: 1px solid var(--line); }
  li > .row { width: 100%; display: grid; grid-template-columns: 1.6em minmax(0, 1fr) auto; gap: 10px; align-items: center; min-height: 56px; padding: 8px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .what { display: flex; flex-direction: column; }
  .body { display: flex; flex-direction: column; gap: 14px; padding: 4px 0 16px; }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
