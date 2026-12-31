<script lang="ts">
  // A round of degrees: single bass notes, chords or progressions after a cadence.
  import { onDestroy, onMount } from 'svelte';
  import DegreeKeys from './DegreeKeys.svelte';
  import Info from './Info.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import WhySaid from './WhySaid.svelte';
  import type { Sound } from '../lib/cadence';
  import { ROUND, again, bassDegrees, check, degreeName, degreePc, emptyAnswer, example, makeRound, measured, nextDegree, paceOf, targetKey, targets, type Answer, type Question } from '../lib/degrees';
  import { drillRound } from '../lib/drills';
  import { keyName } from '../lib/keys';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, silence, sound } from '../lib/listening.svelte';
  import { judgeProgression } from '../lib/mistakes';
  import { beatIn } from '../lib/metre';
  import { arrange, bassInFront } from '../lib/mix';
  import { spelled } from '../lib/models';
  import { comeBack } from '../lib/need';
  import { noteOf, withBass } from '../lib/ownbass';
  import { excerpt, goalId, spelledKeyName } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { partner, tunedRound } from '../lib/tune';

  let { setup, level, run, onleave }: { setup: HearingSetup; level: Difficulty; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'], ALL = [1, 2, 3, 4, 5, 6, 7];
  const FIGURES = { root: '', sixth: '6', seventh: '7', sixfive: '6/5', second: '4/2' };
  const FOLLOWING = 5, BACK = 2;
  const u = $derived(setup.degrees), beat = $derived(paceOf(u));
  // svelte-ignore state_referenced_locally
  const kind = setup.degrees.kind;
  let slot = $state(0);
  /** in the solution: the bass louder than the rest */
  let front = $state(false), plain = $state(false);

  // svelte-ignore state_referenced_locally
  const round = new Round<Question, Answer>({
    kind, level, setup, key: (x) => x.key, auto: true, opened: () => { slot = Math.max(0, round.a?.degrees.indexOf(null) ?? 0); front = plain = false; },
    music: (x, solved) => {
      const loud = solved && front;
      if (!x.phrase) return { sounds: x.chords.map((notes, i): Sound => ({ notes, front: loud, seconds: i === x.chords.length - 1 ? 2.2 : 1.3 })) };
      const lines = solved && plain ? x.phrase.plain : x.phrase.lines;
      return { lines: loud ? bassInFront(lines) : lines, beat: beatIn(x.phrase, beat) };
    },
  });
  const q = $derived(round.q), a = $derived(round.a), checked = $derived(round.checked);
  const modulation = $derived(kind === 'progression' && u.modulation);
  const result = $derived(q && a ? check(q, a, modulation) : null);
  const complete = $derived(!!a && a.degrees.every((d) => d !== null) && (!modulation || a.target !== null));
  // a modulation can bring in any degree
  const choices = $derived(kind === 'progression' ? bassDegrees(modulation ? { ...u, degrees: ALL } : u) : u.degrees);
  /** a bass note as a number, a chord as a Roman numeral */
  const name = (d: number) => (kind === 'chord' ? ROMAN[d] : degreeName(d));
  const listed = (x: number[][]) => x.map((y) => y.map(name).join('=')).join(' – ');

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

  const played = (x: Question): Question => (x.phrase ? { ...x, phrase: { ...x.phrase, lines: arrange(x.phrase, setup.mix, u.decoration ?? 'none', settings.synthVoice === 'ensemble') } } : x);
  function start() {
    const list = (setup.drill ? drillRound(setup.drill, $state.snapshot(u)) : settings.focus ? tunedRound($state.snapshot(u), lib.rounds) : makeRound($state.snapshot(u), Math.random, ROUND)).map(played);
    round.begin(list, list.map(emptyAnswer));
  }
  /** Five more with what was missed: the degree and what it was taken for, or progressions with the missed degrees or a modulation. */
  function follow() {
    if (!q || !a || !result) return;
    const asked = measured(q, a), missed = asked.accepted.flatMap(([d], i) => (result.degrees[i] ? [] : [d])), own = $state.snapshot(u);
    const mode = q.key.minor ? 'minor' as const : 'major' as const, need = Object.fromEntries(missed.map((d) => [d, 12]));
    const both = [...new Set([...missed, ...(a.degrees.filter((d) => d && u.degrees.includes(d)) as number[])])];
    const list = (kind === 'progression'
      ? result.target ? makeRound({ ...own, mode }, Math.random, FOLLOWING, need) : makeRound({ ...own, mode }, Math.random, FOLLOWING * 2, need).filter((x) => !!x.target === !!q.target).slice(0, FOLLOWING)
      : makeRound({ ...own, mode, degrees: both.length > 1 ? both : own.degrees }, Math.random, FOLLOWING, need)).map(played);
    round.follow(list, list.map(emptyAnswer));
  }

  const hearChord = (x: Question, i: number) => x.phrase && sound({ lines: loud(excerpt(x.phrase, i, i + 1, false)), beat: beatIn(x.phrase, beat), offset: x.phrase.harmonies[i].at });
  const loud = (lines: Parameters<typeof bassInFront>[0]) => (front ? bassInFront(lines) : lines);
  /** the bass that was answered, under the same chords */
  function playOwn() {
    if (!q?.phrase || !a || !result) return;
    const m = measured(q, a), home = q.phrase.key ?? spelled(q.key), to = m === q ? q.phrase.end : q.phrase.harmonies.at(-1)!.key, lines = excerpt(q.phrase, 0, q.phrase.harmonies.length, false);
    sound({ lines: withBass(lines, q.phrase.harmonies.map((h, i) => {
      const k = m.newFrom !== undefined && i >= m.newFrom ? to : home, d = a.degrees[i]!;
      return { from: h.at, to: h.at + h.dur, given: result.degrees[i] ? null : noteOf(k, d, !u.leaps) };
    })), beat });
  }

  const judged = (x: Question, y: Answer) => judgeProgression(x, y, modulation, !!u.leaps);
  const said = $derived(kind === 'progression' && checked && q && a ? judged(q, a).said : undefined);

  function solve() {
    if (!q || !a) return;
    round.checked = true;
    const by = tally(round.list.slice(0, round.done).flatMap((x, i) => {
      const ok = check(x, round.answers[i], modulation).all, inverted = x.chords[0][0] % 12 !== degreePc(x.key, x.accepted[0][0]);
      return [{ id: x.key.minor ? 'minor' : 'major', ok }, ...(x.kind === 'chord' ? [{ id: inverted ? 'inverted' : 'root', ok }] : [])];
    }));
    round.save({ ok: right, items: $state.snapshot(items) as HearingRound['items'], by, ...(kind === 'progression' ? { why: tally(round.list.slice(0, round.done).flatMap((x, i) => judged(x, round.answers[i]).why)) } : {}) });
    const missed = kind === 'progression' && settings.focus && !setup.drill ? judged(q, a).why.find((x) => !x.ok) : undefined;
    if (missed) {
      // the same trap again a few questions later, in other clothes
      const i = comeBack(round.list.map((_, k) => k), round.at, round.back);
      if (i !== null && round.back.length < BACK) { const x = played(partner(q, { id: missed.id, share: 0.5, pairs: missed.given ? [missed.given.split('>') as [string, string]] : [] }, $state.snapshot(u))); round.replace(i, x, emptyAnswer(x)); }
    }
    if (settings.focus && kind !== 'progression' && !check(q, a, modulation).all) {
      const i = comeBack(round.list.map((x) => x.accepted[0][0]), round.at, round.back), x = again(q, $state.snapshot(u));
      if (i !== null) round.replace(i, x, emptyAnswer(x));
    }
  }

  function choose(d: number) {
    if (!q || !a) return;
    if (checked) {
      if (q.kind !== 'progression') sound({ sounds: [{ notes: example(q, d), front, seconds: 1.8 }] });
      return;
    }
    a.degrees[slot] = d;
    if (q.kind !== 'progression') return solve();
    const free = a.degrees.findIndex((x, i) => x === null && i > slot);
    slot = free >= 0 ? free : a.degrees.includes(null) ? a.degrees.indexOf(null) : Math.min(slot + 1, a.degrees.length - 1);
  }

  /* ---- result: right answers and mix-ups per degree */
  const right = $derived(round.list.slice(0, round.done).filter((x, i) => check(x, round.answers[i], modulation).all).length);
  const items = $derived(tally(round.list.slice(0, round.done).flatMap((x, i) => {
    const ok = check(x, round.answers[i], modulation).degrees;
    // a right note counted in the wrong key says nothing against the ear for degrees
    const y = round.answers[i], m = measured(x, y), counts = x.phrase ? judged(x, y).counts : ok.map(() => true), goal = (d: number | null) => (d ? goalId(x.key.minor, d - 1) : 'home');
    return [...m.accepted.flatMap(([d], k): Parameters<typeof tally>[0] => (counts[k] ? [{ id: d, ok: ok[k], given: y.degrees[k] }] : [])),
      ...(modulation && !x.told ? [{ id: m.target ? 'away' : 'home', ok: !!y.target === !!m.target, given: m.target ? 'home' : goal(y.target) }, ...(m.target ? [{ id: goal(m.target), ok: y.target === m.target, given: goal(y.target) }] : [])] : [])];
  })));
  const secure = $derived(right >= round.list.length * 0.9);
  const more = $derived(secure && level === 'own' ? nextDegree(settings.degrees.degrees) : undefined);
  function add(d: number) {
    settings.degrees.degrees = [...settings.degrees.degrees, d].sort((x, y) => x - y);
    saveSettings();
    start();
  }
</script>

{#if q && a}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })}</span>
    <PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]} />

    <Info about={t(`deg.ask.${q.kind}`)} text={q.kind === 'progression' && u.leaps ? t('deg.leading') : undefined} first="leading"><h2>{t(`deg.ask.${q.kind}`)}</h2></Info>
    {#if q.told && !checked}<p class="told">{t('deg.told', { d: ROMAN[q.target], key: spelledKeyName(q.phrase!.end) })}</p>{/if}
    {#if q.kind === 'progression'}
      <div class="slots">
        {#each a.degrees as d, i}
          <button class="slot" class:on={!checked && slot === i} class:good={checked && result?.degrees[i]} class:bad={checked && !result?.degrees[i]}
            aria-label={checked ? t('deg.slot.play', { i: i + 1 }) : d ? t('deg.slot.of', { i: i + 1, d: name(d) }) : t('deg.slot', { i: i + 1 })}
            onclick={() => (checked ? hearChord(q, i) : (slot = i))}>{d ? name(d) : '·'}</button>
        {/each}
      </div>
    {/if}
    {#if !(checked && q.kind === 'progression')}
      {#key round.at}<DegreeKeys degrees={choices} {name} signs={q.kind === 'progression' && !!u.leaps} given={checked ? a.degrees[0] : null} good={checked ? q.accepted[0][0] : undefined} onchoose={choose} />{/key}
    {/if}
    {#if modulation && !q.told && !checked}
      <div role="group" aria-label={t('deg.mod.ask')}>
        <span class="muted small">{t('deg.mod.ask')}</span>
        <div class="row">
          {#each [0, ...targets(q.key)] as d}
            <button class="chip" class:on={a.target === d} aria-pressed={a.target === d} onclick={() => (a.target = d)}>{d ? t('deg.mod.to', { d: ROMAN[d] }) : t('deg.mod.no')}</button>
          {/each}
        </div>
      </div>
    {/if}

    {#if checked && result}
      <div class="feedback" role="status">
        <Info about={t('mod.compare.about')} text={t(q.kind === 'progression' ? 'deg.compare.progression' : 'deg.compare')} first="deg.compare"><strong class:goodText={result.all} class:badText={!result.all}>
          {result.all ? t('deg.right') : q.kind === 'progression' ? t('deg.wrong.progression') : t('deg.wrong', { d: name(q.accepted[0][0]) })}
        </strong></Info>
        {#if q.kind === 'progression'}
          {#if said}<WhySaid {said} home={q.phrase!.key} to={measured(q, a).target ? measured(q, a).target - 1 : 0} />{/if}
          <span>{t('deg.solution', { list: listed(q.accepted) })}</span>
          {#if q.chordDegrees}<span class="muted">{t('deg.sol.chords', { list: q.chordDegrees.map((x) => x.applied ? `(V${FIGURES[x.shape]})` : x.borrowed ? `iv${FIGURES[x.shape]}` : x.degrees.map((d) => ROMAN[d] + FIGURES[x.shape]).join('=')).join(' – ') })}</span>{/if}
          {#if modulation}
            <span>{q.target ? t('deg.sol.mod', { d: ROMAN[q.target], key: q.phrase ? spelledKeyName(q.phrase.end) : keyName(targetKey(q.key, q.target)) }) : t('deg.sol.stay')}</span>
            {#if q.also}<span>{t('deg.sol.also', { list: listed(q.also.accepted), d: ROMAN[q.also.target], key: keyName(targetKey(q.key, q.also.target)) })}</span>{/if}
          {/if}
        {/if}
      </div>
      {#if !result.all}
        <div class="row">
          {#if q.phrase && !result.degrees.every(Boolean)}<button class="btn" onclick={playOwn}>{t('own.hear')}</button>{/if}
          {#if round.mayFollow}<button class="btn" onclick={follow}>{t('more.like', { n: FOLLOWING })}</button>{/if}
        </div>
      {/if}
      {#if q.phrase}<PhraseScore p={q.phrase} decorated={!!u.decoration && u.decoration !== 'none'} beat={beatIn(q.phrase, beat)} onswitch={() => round.hear(false)} bind:plain bind:front />
      {:else if q.kind === 'chord'}<div class="row"><label class="chip pick"><input type="checkbox" bind:checked={front} onchange={() => round.hear(false)} />{t('mix.front')}</label></div>{/if}
      <div class="foot"><button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button></div>
    {:else if q.kind === 'progression'}
      <div class="foot"><button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button></div>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: right, n: round.list.length })} {kind} {level} {secure} {items} onstart={start} {onleave}
    more={!more ? null : { suggest: t('deg.suggest', { d: kind === 'bass' ? more : ROMAN[more] }), add: t('deg.add', { d: kind === 'bass' ? more : ROMAN[more] }), onadd: () => add(more) }}>
    <h3>{t('deg.per')}</h3>
  </RoundEnd>
{/if}

<style>
  h3 { margin: 0; font-size: 16px; }
  .told { margin: 0; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--accent); }
</style>
