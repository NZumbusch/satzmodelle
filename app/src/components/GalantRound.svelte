<script lang="ts">
  // A round of classical models or special chords by ear: which one is it, or which follow one another; then the solution with its score.
  import { onDestroy, onMount } from 'svelte';
  import Fold from './Fold.svelte';
  import Info from './Info.svelte';
  import PianoScore from './PianoScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Verdict, { type AnswerRow } from './Verdict.svelte';
  import { cut, linesOf } from '../lib/classic';
  import { GALANT, SPECIAL, beatOfGalant, galantQuestion, galantRound, type GalantId, type GalantQuestion } from '../lib/galant';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, silence, sound } from '../lib/listening.svelte';
  import { bassInFront } from '../lib/mix';
  import { slice, spelled, type LineNote } from '../lib/models';
  import { comeBack } from '../lib/need';
  import { pianoXml } from '../lib/pianoxml';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { lib, settings, t } from '../lib/state.svelte';
  import { tunedNeed } from '../lib/tune';

  let { kind, setup, level, run, onleave }: { kind: 'galant' | 'special'; setup: HearingSetup; level: Difficulty; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  interface Answer { models: (GalantId | null)[] }
  const FOLLOWING = 5;
  const s = $derived(setup.galant!);
  let slot = $state(0), plain = $state(false), front = $state(false);
  /** another model in the same key, to compare */
  let compared = $state.raw<GalantQuestion | null>(null);

  /** several in a row: the one whose score is shown */
  let part = $state(0);
  const times = (x: GalantQuestion, i: number): [number, number] => [x.piece.starts[x.spans[i].from], x.piece.starts[x.spans[i].to] ?? x.piece.length];
  const sheet = $derived.by(() => {
    if (!shown) return '';
    const p = plain ? shown.plain : shown.piece, k = spelled(shown.key);
    if (shown.models.length === 1) return pianoXml(p, k, shown.degrees);
    const [from, to] = times(shown, part);
    return pianoXml(cut(p, from, to), k, shown.degrees.filter((d) => d.at >= from && d.at < to).map((d) => ({ ...d, at: d.at - from })));
  });
  const beatOf = (x: GalantQuestion) => beatOfGalant(x, s.quarter);
  const dressed = (x: GalantQuestion, solved: boolean): LineNote[] => { const l = solved && plain ? linesOf(x.plain) : x.lines; return solved && front ? bassInFront(l) : l; };
  // svelte-ignore state_referenced_locally
  const round = new Round<GalantQuestion, Answer>({
    kind, level, setup, auto: true, key: (x) => x.key, music: (x, solved) => ({ lines: dressed(x, solved), beat: beatOf(x) }),
    opened: () => { slot = Math.max(0, round.a?.models.indexOf(null) ?? 0); plain = front = false; part = 0; compared = null; },
  });
  const q = $derived(round.q), a = $derived(round.a), checked = $derived(round.checked), shown = $derived(compared ?? q);
  const row = $derived((q?.models.length ?? 1) > 1);
  const ok = (i: number) => round.list[i].models.map((m, k) => m === round.answers[i].models[k]);
  const result = $derived(q && a ? ok(round.at) : []);
  const offered = $derived(([...GALANT, ...SPECIAL] as GalantId[]).filter((m) => s.models.includes(m)));
  const say = $derived(kind === 'special' ? ({ ask: 'spec.ask', row: 'spec.ask.row', help: 'spec.help', slot: 'spec.slot', others: 'spec.others' } as const) : ({ ask: 'gal.ask', row: 'gal.ask.row', help: 'gal.help', slot: 'gal.slot', others: 'sol.other.models' } as const));
  const name = (m: GalantId | null) => (m ? t(`gal.${m}`) : '–');

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

  const empty = (x: GalantQuestion): Answer => ({ models: x.models.map(() => null) });
  function start() {
    const list = galantRound($state.snapshot(s), setup.degrees.mode, setup.degrees.newKey, Math.random, setup.drill ? 8 : 10, settings.focus && !setup.drill ? tunedNeed(lib.rounds, kind) : undefined);
    round.begin(list, list.map(empty));
  }
  /** Five more with what was missed and what it was taken for. */
  function follow() {
    if (!q || !a) return;
    const models = [...new Set([...q.models, ...a.models].filter((x): x is GalantId => !!x))];
    const list = galantRound({ ...$state.snapshot(s), ...(row ? {} : { models }) }, setup.degrees.mode, true, Math.random, FOLLOWING);
    round.follow(list, list.map(empty));
  }
  function choose(m: GalantId) {
    if (!q || !a) return;
    if (checked) return compare(m);
    a.models[slot] = m;
    if (!row) return solve();
    const free = a.models.indexOf(null);
    slot = free >= 0 ? free : Math.min(slot + 1, a.models.length - 1);
  }
  function compare(m: GalantId) {
    if (!q) return;
    compared = !row && m === q.models[0] ? null : galantQuestion([m], q.key, { dress: s.dress, context: false }, Math.random, q.metre);
    hear();
  }
  const hear = () => { const x = compared ?? q; if (x) sound({ lines: dressed(x, true), beat: beatOf(x), voice: 'piano' }); };
  /** only the model, without what is around it */
  function hearSpan(i: number) {
    if (!q) return;
    compared = null;
    part = i;
    const [from, to] = times(q, i);
    sound({ lines: slice(dressed(q, true), from / 2, to / 2), beat: beatOf(q), voice: 'piano' });
  }
  const rows = $derived.by((): AnswerRow[] => (!q || !a ? [] : q.models.map((m, i) => ({ label: row ? t(say.slot, { i: i + 1 }) : t(say.ask), given: name(a.models[i]), good: name(m), ok: result[i], hearGiven: a.models[i] ? () => compare(a.models[i]!) : undefined, hearGood: () => hearSpan(i) }))));

  const right = $derived(round.list.slice(0, round.done).filter((_, i) => ok(i).every(Boolean)).length);
  const items = $derived(tally(round.list.slice(0, round.done).flatMap((x, i) => x.models.map((m, k) => ({ id: m, ok: ok(i)[k], given: round.answers[i].models[k] })))));
  function solve() {
    if (!q || !a) return;
    round.checked = true;
    const all = result.every(Boolean);
    round.save({ ok: right, items: $state.snapshot(items) as HearingRound['items'], by: tally(round.list.slice(0, round.done).map((x, i) => ({ id: x.key.minor ? 'minor' : 'major', ok: ok(i).every(Boolean) }))) },
      { kind: 'galant', question: q, beat: beatOf(q), right: all, given: $state.snapshot(a.models) as Answer['models'] });
    if (settings.focus && !row && !all) {
      const i = comeBack(round.list.map((x) => x.models[0]), round.at, round.back), x = galantQuestion(q.models, q.key, s);
      if (i !== null) round.replace(i, x, empty(x));
    }
  }
  const secure = $derived(right >= round.list.length * 0.9);
</script>

{#snippet keys()}
  {#if q && a}
    <div class="models" class:long={kind === 'special'} class:three={kind === 'galant' && offered.length % 3 !== 1} role="group" aria-label={t(say.ask)}>
      {#each offered as m (m)}
        <button class="model" class:on={!checked && a.models[slot] === m} class:good={checked && q.models.includes(m)} class:bad={checked && a.models.includes(m) && !q.models.includes(m)} onclick={() => choose(m)}>{name(m)}</button>
      {/each}
    </div>
  {/if}
{/snippet}

{#if q && a}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })}</span>
    {#key round.at}<PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]} />{/key}
    {#if !checked}
      <Info about={t(say.ask)} text={t(say.help)}><h2>{t(row ? say.row : say.ask)}</h2></Info>
      {#if row}<div class="slots" style:--n={a.models.length}>
        {#each a.models as m, i}<button class="slot wide" class:on={slot === i} aria-label={`${t(say.slot, { i: i + 1 })}: ${name(m)}`} onclick={() => (slot = i)}>{m ? name(m) : i + 1}</button>{/each}
      </div>{/if}
      {@render keys()}
      {#if row}<div class="foot"><button class="btn primary big" disabled={a.models.includes(null)} onclick={solve}>{t('deg.check')}</button></div>{/if}
    {:else if shown}
      <Verdict right={result.every(Boolean)} partly={result.some(Boolean)} title={q.models.map(name).join(' – ')} text={row ? undefined : t(`gal.${q.models[0]}.hint`)} {rows} />
      {#if row}<ul>{#each q.models as m, i}<li class:shown={!compared && part === i}><button class="btn" aria-label={t('phr.hear', { part: name(m) })} onclick={() => hearSpan(i)}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></button><span><strong>{name(m)}</strong><span class="muted small">{t(`gal.${m}.hint`)}</span></span></li>{/each}</ul>{/if}
      <div>
        <div class="how">
          <label class="chip pick"><input type="checkbox" bind:checked={plain} onchange={hear} />{t('gal.plain')}</label>
          <label class="chip pick"><input type="checkbox" bind:checked={front} onchange={hear} />{t('mix.front')}</label>
        </div>
        {#if compared || row}<strong>{name((compared ?? q).models[compared ? 0 : part])}</strong>{/if}
        <PianoScore xml={sheet} />
        <p class="muted small">{t('gal.legend')}</p>
      </div>
      <Fold title={t(say.others)}>{@render keys()}</Fold>
      <div class="foot">{#if !result.every(Boolean) && round.mayFollow}<button class="btn big more" aria-label={t('more.like', { n: FOLLOWING })} onclick={follow}>{t('more.like.short', { n: FOLLOWING })}</button>{/if}<button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button></div>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: right, n: round.list.length })} {kind} {level} {secure} {items} onstart={start} {onleave} />
{/if}

<style>
  /* rows of two or three; two that are left over share the last row */
  .models { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
  .model { grid-column: span 3; min-height: 48px; padding: 6px 4px; border: 2px solid transparent; border-radius: 10px; background: var(--surface-2); color: var(--text); font: inherit; font-size: 14px; font-weight: 600; line-height: 1.2; cursor: pointer; touch-action: manipulation; }
  .model:last-child:nth-child(odd) { grid-column: span 6; }
  .long .model { font-size: 13px; }
  .three .model, .three .model:last-child:nth-child(odd) { grid-column: span 2; }
  .three .model:nth-last-child(2):nth-child(3n + 1), .three .model:nth-child(3n + 2):last-child { grid-column: span 3; }
  .on { border-color: var(--accent); }
  .good { border-color: var(--good); }
  .bad { border-color: var(--bad); }
  .wide { font-size: 14px; }
  .how { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { display: flex; align-items: center; gap: 12px; padding: 4px; border-radius: 12px; }
  .shown { background: var(--surface-2); }
  li > span { display: flex; flex-direction: column; }
  .icon { width: 22px; height: 22px; fill: currentColor; }
  p { margin: 6px 0 0; }
</style>
