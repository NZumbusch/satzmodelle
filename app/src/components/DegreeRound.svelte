<script lang="ts">
  // A round of degrees: single bass notes, chords or progressions after a cadence.
  import { onDestroy, onMount } from 'svelte';
  import DegreeKeys from './DegreeKeys.svelte';
  import Info from './Info.svelte';
  import KeyBand from './KeyBand.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Steps from './Steps.svelte';
  import Verdict from './Verdict.svelte';
  import WhySaid from './WhySaid.svelte';
  import type { Sound } from '../lib/cadence';
  import { ROUND, again, bassDegrees, changesOf, check, degreeName, degreePc, emptyAnswer, example, makeRound, marksOf, measured, nextDegree, partsOf, solution, paceOf, targetKey, type Answer, type Question } from '../lib/degrees';
  import { classicLines } from '../lib/classic';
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
  import { excerpt, goalId, relatedKey, spelledKeyName } from '../lib/phrases';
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
  const complete = $derived(!!a && a.degrees.every((d) => d !== null) && (!q?.told || a.from != null) && marksOf(a).every((m) => m.target));
  // a modulation can bring in any degree
  const choices = $derived(kind === 'progression' ? bassDegrees(modulation ? { ...u, degrees: ALL } : u) : u.degrees);
  /** a bass note as a number, a chord as a Roman numeral */
  const name = (d: number) => (kind === 'chord' ? ROMAN[d] : degreeName(d));
  /** a reading as it is written: the numbers of each key behind its name */
  function listed(x: Question) {
    const from = x.newFrom ?? x.accepted.length, row = (key: string, list: number[]) => `${key}: ${list.map(name).join(' – ')}`;
    return [row(keyName(x.key), x.accepted.slice(0, from).map((y) => y[0])), ...(x.target ? [row(keyName(targetKey(x.key, x.target)), x.accepted.slice(from).map((y) => y[0]))] : [])].join(', ');
  }

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

  /** classical: broken chords instead of the strings; the score shows the chords */
  const classic = (x: Question): Question => ({ ...x, phrase: { ...x.phrase!, lines: classicLines(x.phrase!.harmonies, level === 'easy' || level === 'medium' ? 'simple' : 'rich') } });
  const played = (x: Question): Question => (x.phrase && setup.style === 'classic' ? classic(x) : x.phrase ? { ...x, phrase: { ...x.phrase, lines: arrange(x.phrase, setup.mix, u.decoration ?? 'none', settings.synthVoice === 'ensemble') } } : x);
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

  const hearChord = (x: Question, i: number) => x.phrase && sound({ voice: round.voice, lines: loud(excerpt(x.phrase, i, i + 1, false)), beat: beatIn(x.phrase, beat), offset: x.phrase.harmonies[i].at });
  const loud = (lines: Parameters<typeof bassInFront>[0]) => (front ? bassInFront(lines) : lines);
  /** the bass that was answered, under the same chords */
  function playOwn() {
    if (!q?.phrase || !a || !result) return;
    const m = measured(q, a), marks = marksOf(a), home = q.phrase.key ?? spelled(q.key), to = m === q ? q.phrase.end : q.phrase.harmonies.at(-1)!.key, lines = excerpt(q.phrase, 0, q.phrase.harmonies.length, false);
    sound({ voice: round.voice, lines: withBass(lines, q.phrase.harmonies.map((h, i) => {
      const k = a.from !== undefined ? relatedKey(home, (marks.findLast((x) => i >= x.from)?.target || 1) - 1) : m.newFrom !== undefined && i >= m.newFrom ? to : home, d = a.degrees[i]!;
      return { from: h.at, to: h.at + h.dur, given: result.degrees[i] ? null : noteOf(k, d, !u.leaps) };
    })), beat });
  }

  const judged = (x: Question, y: Answer) => judgeProgression(x, y, modulation, !!u.leaps);
  const said = $derived(kind === 'progression' && checked && q && a ? judged(q, a).said : undefined);

  /** the reading the answer is measured by, and the other one that is just as right */
  const read = $derived(q && a ? measured(q, a) : undefined);
  const solved = $derived(q && a && checked ? solution(q, a, modulation) : undefined);
  const other = $derived(q?.also ? (read === q ? { ...q, ...q.also } : q) : undefined);
  const goalText = (x: Question) => (x.target ? x.second ? t('deg.sol.two', { one: keyOf(x.target), two: keyOf(x.second.target) }) : t('deg.sol.mod', { d: ROMAN[x.target], key: keyOf(x.target) }) : t('deg.sol.home', { key: x.phrase ? spelledKeyName(x.phrase.key) : keyName(x.key) }));
  const keyOf = (target: number) => spelledKeyName(target ? relatedKey(q!.phrase!.key, target - 1) : q!.phrase!.key);
  const goalName = (list: { target: number | null }[]) => { const to = list.filter((x) => x.target); return to.length ? t('deg.mod.to', { d: to.map((x) => keyOf(x.target!)).join(', ') }) : t('deg.sol.stay'); };
  const places = (list: { from: number }[]) => t('deg.sol.from', { i: list.map((x) => x.from + 1).join(', ') });
  /** the key that counts under each chord */
  const bandOf = (list: { target: number; from: number }[], n: number) => [{ target: 1, from: 0 }, ...list].map((x, i) => ({ key: keyOf(x.target), short: keyOf(x.target).split('-')[0], n: (list[i]?.from ?? n) - x.from }));
  const chordName = (x: NonNullable<Question['chordDegrees']>[number]) => (x.applied ? `(V${FIGURES[x.shape]})` : x.borrowed ? `iv${FIGURES[x.shape]}` : ROMAN[x.degrees[0]] + FIGURES[x.shape]);

  function solve() {
    if (!q || !a) return;
    // no new key was written: it stays
    if (kind === 'progression') a.target ??= 0;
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
      if (q.kind !== 'progression') sound({ voice: round.voice, sounds: [{ notes: example(q, d), front, seconds: 1.8 }] });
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
    const y = round.answers[i], p = partsOf(x, y)[0], goalOfAnswer = p.a.target, m = measured(x, y), counts = x.phrase ? judged(x, y).counts : ok.map(() => true), goal = (d: number | null) => (d ? goalId(x.key.minor, d - 1) : 'home');
    return [...m.accepted.flatMap(([d], k): Parameters<typeof tally>[0] => (counts[k] ? [{ id: d, ok: ok[k], given: y.degrees[k] }] : [])),
      ...(modulation && !x.told ? [{ id: m.target ? 'away' : 'home', ok: !!goalOfAnswer === !!m.target, given: m.target ? 'home' : goal(goalOfAnswer) }, ...(m.target ? [{ id: goal(m.target), ok: goalOfAnswer === m.target, given: goal(goalOfAnswer) }] : [])] : [])];
  })));
  const secure = $derived(right >= round.list.length * 0.9);
  const more = $derived(secure && level === 'own' ? nextDegree(settings.degrees.degrees) : undefined);
  function add(d: number) {
    settings.degrees.degrees = [...settings.degrees.degrees, d].sort((x, y) => x - y);
    saveSettings();
    start();
  }
</script>

{#snippet keys()}
  {#if q && a}{#key round.at}<DegreeKeys degrees={choices} {name} signs={q.kind === 'progression' && !!u.leaps} given={checked ? a.degrees[0] : null} good={checked ? q.accepted[0][0] : undefined} onchoose={choose} />{/key}{/if}
{/snippet}

{#if q && a}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })}</span>
    {#key round.at}<PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]} />{/key}

    {#if !checked}
      <Info about={t(`deg.ask.${q.kind}`)} text={[...(modulation ? [t('deg.band.note')] : []), ...(q.kind === 'progression' && u.leaps ? [t('deg.leading')] : [])].join(' ') || undefined} first={modulation ? 'band' : 'leading'}><h2>{t(`deg.ask.${q.kind}`)}</h2></Info>
      {#if q.told}<p class="told">{t('deg.told', { d: ROMAN[q.target], key: spelledKeyName(q.phrase!.end) })}</p>{/if}
      {#if q.kind === 'progression'}
        {#key round.at}<KeyBand {q} {a} bind:slot {modulation} />{/key}
      {/if}
      {@render keys()}
      {#if q.kind === 'progression'}<div class="foot"><button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button></div>{/if}
    {:else if result && read && solved}
      {#if q.kind === 'progression'}
        <Verdict right={result.all} partly={result.degrees.filter(Boolean).length * 2 >= result.degrees.length || (modulation && !q.told && (a.target ?? 0) === read.target)} title={modulation ? goalText(read) : undefined}
          rows={modulation ? [
            ...(q.told ? [] : [{ label: t('deg.mod.ask'), given: goalName(a.from === undefined ? [{ target: a.target }] : marksOf(a)), good: goalName(changesOf(read)), ok: result.target }]),
            ...(result.place ? [] : [{ label: t('deg.sol.place'), given: places(marksOf(a)), good: places(changesOf(read)), ok: false }])] : []}>
          <Steps good={solved.degrees.map(name)} band={modulation ? bandOf(solved.changes, read.accepted.length) : undefined} given={a.degrees.map((d) => (d ? name(d) : '–'))} ok={result.degrees} chords={solved.chords?.map(chordName)} say={(i) => t('deg.slot.play', { i: i + 1 })} onplay={(i) => hearChord(q, i)} />
          {#if said}<WhySaid {said} home={q.phrase!.key} to={read.target ? read.target - 1 : 0} />{/if}
          {#if other}<p class="muted">{t('deg.sol.also', { list: listed(other) })}</p>{/if}
        </Verdict>
      {:else}
        <Verdict right={result.all} title={t('deg.degree', { d: name(q.accepted[0][0]) })} />
        {@render keys()}
      {/if}
      {#if q.phrase && !result.degrees.every(Boolean)}<div class="row"><button class="btn" onclick={playOwn}>{t('own.hear')}</button></div>{/if}
      {#if q.phrase}<PhraseScore p={q.phrase} decorated={setup.style === 'classic' || (!!u.decoration && u.decoration !== 'none')} beat={beatIn(q.phrase, beat)} onswitch={() => round.hear(false)} bind:plain bind:front />
      {:else if q.kind === 'chord'}<div class="row"><label class="chip pick"><input type="checkbox" bind:checked={front} onchange={() => round.hear(false)} />{t('mix.front')}</label></div>{/if}
      <div class="foot">{#if !result.all && round.mayFollow}<button class="btn big more" aria-label={t('more.like', { n: FOLLOWING })} onclick={follow}>{t('more.like.short', { n: FOLLOWING })}</button>{/if}<button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button></div>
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
