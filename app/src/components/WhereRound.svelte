<script lang="ts">
  // A passage stops: which degree is in the bass, and is it still the home key?
  import { onDestroy, onMount } from 'svelte';
  import DegreeKeys from './DegreeKeys.svelte';
  import Fold from './Fold.svelte';
  import Info from './Info.svelte';
  import KeyCircle from './KeyCircle.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Score from './Score.svelte';
  import Verdict from './Verdict.svelte';
  import WhySaid from './WhySaid.svelte';
  import { cadenceSounds } from '../lib/cadence';
  import { slim } from '../lib/examples';
  import { degreeName } from '../lib/degrees';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, now, silence, sound } from '../lib/listening.svelte';
  import { judgeWhere } from '../lib/mistakes';
  import { beatIn } from '../lib/metre';
  import { arrange } from '../lib/mix';
  import type { LineNote } from '../lib/models';
  import { comeBack } from '../lib/need';
  import { noteOf, withBass } from '../lib/ownbass';
  import { PACE, excerpt, goalId, relatedKey, spelledKeyName } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { pitch } from '../lib/sequences';
  import { lib, settings, t } from '../lib/state.svelte';
  import { tunedNeed } from '../lib/tune';
  import { readingOf, untilStop, whereRound, type WhereQuestion } from '../lib/where';

  let { setup, level, run, onleave }: { setup: HearingSetup; level: Difficulty; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  type Asked = WhereQuestion & { lines: LineNote[] };
  interface Answer { degree: number | null; away: boolean | null; target: number | null }
  const s = $derived(setup.phrases), beat = $derived(PACE[s.tempo]);
  const modulating = $derived(s.form !== 'tutti');
  const DEGREES = [1, 2, 3, 4, 5, 6, 7], FOLLOWING = 5, BACK = 2;
  /** the whole passage instead of its last chords */
  let whole = $state(false);

  // svelte-ignore state_referenced_locally
  const round = new Round<Asked, Answer>({ kind: 'where', level, setup, key: (x) => x.phrase.key, auto: true, opened: () => { whole = false; }, music: (x) => ({ lines: x.lines, beat: beatIn(x.phrase, beat) }) });
  const q = $derived(round.q), a = $derived(round.a), checked = $derived(round.checked);
  const reading = (i: number) => readingOf(round.list[i], round.answers[i].target);
  const isRight = (i: number) => round.answers[i].degree === reading(i).degree && (!modulating || round.answers[i].target === reading(i).target);
  /** what the answer is compared with, and the other right answer if there is one */
  const sol = $derived(q && a ? reading(round.at) : undefined);
  const other = $derived(q?.also ? (sol === q ? q.also : q) : undefined);
  const right = $derived(!!q && isRight(round.at));
  /** the last chords in the key that is reached, for the score */
  const from = $derived.by(() => {
    let i = q ? q.stop : 0;
    const same = (k: number) => q!.phrase.harmonies[k].key.pc === q!.key.pc && q!.phrase.harmonies[k].key.minor === q!.key.minor;
    while (q && i > 0 && q.stop - i < 4 && same(i - 1)) i--;
    return i;
  });

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

  const heard = (x: WhereQuestion): Asked => ({ ...x, lines: untilStop(arrange(x.phrase, setup.mix, s.decoration, settings.synthVoice === 'ensemble'), x) });
  const empty = (): Answer => ({ degree: null, away: null, target: null });
  function start() {
    const list = whereRound($state.snapshot(s), setup.degrees.mode, Math.random, undefined, settings.focus ? tunedNeed(lib.rounds, 'where') : undefined).map(heard);
    round.begin(list, list.map(empty));
  }
  /** One or more that stop on the same degree or in the same key, whichever was missed. */
  function similar(n: number) {
    const keyMissed = modulating && a!.target !== sol!.target;
    const need = keyMissed ? { [sol!.away ? 'away' : 'home']: 8, [sol!.away ? goalId(q!.phrase.key.minor, sol!.target) : 'home']: 30 } : { [sol!.degree]: 60, [sol!.away ? 'away' : 'home']: 4 };
    return whereRound({ ...$state.snapshot(s), form: q!.phrase.form }, q!.phrase.key.minor ? 'minor' : 'major', Math.random, n, need).map(heard);
  }
  /** Five more that stop on the same degree or in the same key, whichever was missed. */
  function follow() {
    if (!q || !a || !sol) return;
    const list = similar(FOLLOWING);
    round.follow(list, list.map(empty));
  }

  /** seven in minor counts as the leading note unless accidentals are asked */
  const leading = (d: number) => d === 7 && !s.foreign;
  /** the tonic, then a degree */
  function compare(d: number) {
    if (!q || !sol) return;
    const own = d === sol.degree ? q.phrase.harmonies[q.stop].voices[0] : noteOf(sol.key, d, leading(d));
    sound({ sounds: [{ notes: [pitch(sol.key, 0).m], seconds: 1 }, { notes: [own.m], seconds: 1.6 }] });
  }
  /** the passage again, with the answered degree in the bass where it stops */
  function playOwn() {
    if (!q || !a?.degree || !sol) return;
    const key = modulating && a.target !== null ? keyAt(a.target) : sol.key, { at } = q.phrase.harmonies[q.stop];
    sound({ lines: withBass(q.lines, [{ from: at, to: at + 100, given: noteOf(key, a.degree, leading(a.degree)) }]), beat: beatIn(q.phrase, beat) });
  }
  function choose(d: number) {
    if (checked) return compare(d);
    if (!a) return;
    a.degree = d;
    if (!modulating) solve();
  }

  const keyAt = (step: number) => (step ? relatedKey(q!.phrase.key, step) : q!.phrase.key);
  /** afterwards a key can be heard */
  function chooseKey(step: number) {
    if (checked) return sound({ sounds: cadenceSounds(keyAt(step)) });
    if (!a) return;
    a.target = step;
    a.away = step !== 0;
  }

  const judged = (i: number) => judgeWhere(round.list[i], round.answers[i], modulating, !!s.foreign);
  const said = $derived(checked && q ? judged(round.at).said : undefined);

  const asked = $derived(round.list.slice(0, round.done));
  const count = $derived(asked.filter((_, i) => isRight(i)).length);
  const items = $derived(tally(asked.flatMap((x, i) => {
    const r = reading(i), y = round.answers[i], keyRight = !modulating || y.target === r.target;
    const goal = (step: number | null) => (step === null ? null : step ? goalId(x.phrase.key.minor, step) : 'home');
    // counted in the wrong key, a wrong degree says nothing about the ear for degrees
    return [...(judged(i).counts[0] ? [{ id: r.degree, ok: y.degree === r.degree, given: keyRight ? y.degree : null }] : []),
      // first whether the key has changed at all, then which key it is
      ...(modulating ? [{ id: r.away ? 'away' : 'home', ok: y.away === r.away, given: r.away ? 'home' : goal(y.target) }] : []),
      ...(modulating && r.away ? [{ id: goal(r.target)!, ok: keyRight, given: goal(y.target) }] : [])];
  })));
  function solve() {
    if (!q || !a) return;
    round.checked = true;
    const r = reading(round.at), also = q.also ? (r === q ? q.also : q) : undefined;
    const by = tally(round.list.slice(0, round.done).flatMap((x, i) => {
      const ok = isRight(i), h = x.phrase.harmonies[x.stop], y = reading(i);
      return [{ id: y.key.minor ? 'minor' : 'major', ok }, { id: x.phrase.form, ok }, { id: h.root + 1 === x.degree ? 'root' : 'inverted', ok: round.answers[i].degree === y.degree }];
    }));
    round.save({ ok: count, items: $state.snapshot(items) as HearingRound['items'], by, why: tally(round.list.slice(0, round.done).flatMap((_, i) => judged(i).why)) },
      { kind: 'where', phrase: slim({ ...q.phrase, lines: q.lines }), decorated: s.decoration !== 'none', beat: beatIn(q.phrase, beat), right, stop: q.stop, degree: r.degree, away: r.away, key: r.key, ...(also ? { also: { degree: also.degree, key: also.key } } : {}), given: $state.snapshot(a) as Answer });
    const i = right || !settings.focus || round.back.length >= BACK ? null : comeBack(round.list.map((_, k) => k), round.at, round.back);
    if (i !== null) round.replace(i, similar(1)[0], empty());
  }
</script>

{#snippet choices()}
  {#if q && a && sol}
    {#key round.at}<DegreeKeys degrees={DEGREES} signs={!!s.foreign} given={a.degree} good={checked ? sol.degree : undefined} onchoose={choose} />{/key}
    {#if modulating}
      <div role="group" aria-label={t('where.askKey')}>
        <h2>{t('where.askKey')}</h2>
        <KeyCircle home={q.phrase.key} given={a.target} good={checked ? sol.target : undefined} onchoose={chooseKey} />
      </div>
    {/if}
  {/if}
{/snippet}

{#if q && a && sol}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })} · {t('phr.starts', { key: spelledKeyName(q.phrase.key) })}</span>
    {#key round.at}<PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]} />{/key}

    {#if !checked}
      <Info about={t('where.ask')} text={modulating ? `${t('where.count')}${s.foreign ? ` ${t('where.foreign.note')}` : ''}` : undefined} first="where"><h2>{t('where.ask')}</h2></Info>
      {@render choices()}
      {#if modulating}<div class="foot"><button class="btn primary big" disabled={a.degree === null || a.target === null} onclick={solve}>{t('deg.check')}</button></div>{/if}
    {:else}
      <Verdict {right} partly={modulating && (a.degree === sol.degree || a.target === sol.target)} title={t('where.solution', { d: degreeName(sol.degree), key: spelledKeyName(sol.key) })}
        rows={[{ label: t('where.ask'), given: t('deg.degree', { d: a.degree ? degreeName(a.degree) : '–' }), good: t('deg.degree', { d: degreeName(sol.degree) }), ok: a.degree === sol.degree, hearGiven: () => compare(a.degree!), hearGood: () => compare(sol.degree) },
          ...(modulating ? [{ label: t('where.askKey'), given: spelledKeyName(keyAt(a.target ?? 0)), good: spelledKeyName(sol.key), ok: a.target === sol.target, hearGiven: () => chooseKey(a.target ?? 0), hearGood: () => chooseKey(sol.target) }] : [])]}>
        {#if said}<WhySaid {said} home={q.phrase.key} to={sol.target} />{/if}
        {#if other}<p class="muted">{t('where.both', { other: t('where.solution', { d: degreeName(other.degree), key: spelledKeyName(other.key) }) })}</p>{/if}
      </Verdict>
      {#if a.degree !== sol.degree}<div class="row"><button class="btn" onclick={playOwn}>{t('own.hear')}</button></div>{/if}
      <div>
        {#if from > 0}<div class="row"><label class="chip pick"><input type="checkbox" bind:checked={whole} />{t('where.whole')}</label></div>{/if}
        {#if !whole}<strong>{t('where.last')}</strong>
        <Score notes={excerpt(q.phrase, from, q.stop + 1, false)} times={q.phrase.harmonies.slice(from, q.stop + 1).map((h) => h.at - q.phrase.harmonies[from].at)} key={q.key} split
          now={now.time === null ? null : now.time - q.phrase.harmonies[from].at}
          onplay={(i) => sound({ lines: excerpt(q.phrase, from + i, from + i + 1, false), beat: beatIn(q.phrase, beat), offset: q.phrase.harmonies[from + i].at })} />{/if}
      </div>
      {#if whole}<PhraseScore p={{ ...q.phrase, lines: q.lines }} decorated={s.decoration !== 'none'} beat={beatIn(q.phrase, beat)} until={q.stop} />{/if}
      <Fold title={t(modulating ? 'sol.other.both' : 'sol.other.degrees')}>{@render choices()}</Fold>
      <div class="foot">{#if !right && round.mayFollow}<button class="btn big more" aria-label={t('more.like', { n: FOLLOWING })} onclick={follow}>{t('more.like.short', { n: FOLLOWING })}</button>{/if}<button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button></div>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: count, n: round.list.length })} kind="where" {level} secure={count >= round.list.length * 0.9} {items} onstart={start} {onleave} />
{/if}
