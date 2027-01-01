<script lang="ts">
  // "Where does it go?": a progression starts in one key; only the key in which it ends is asked.
  import { onDestroy, onMount } from 'svelte';
  import Fold from './Fold.svelte';
  import Info from './Info.svelte';
  import KeyCircle from './KeyCircle.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Verdict from './Verdict.svelte';
  import { cadenceSounds } from '../lib/cadence';
  import { goalOf, lastChord, makeRound, paceOf, type Question } from '../lib/degrees';
  import { drillRound } from '../lib/drills';
  import { slim } from '../lib/examples';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, silence, sound } from '../lib/listening.svelte';
  import { beatIn } from '../lib/metre';
  import { arrange, bassInFront } from '../lib/mix';
  import { comeBack, shuffle } from '../lib/need';
  import { excerpt, goalId, relatedKey, spelledKeyName, type Phrase } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { pitch } from '../lib/sequences';
  import { lib, settings, t } from '../lib/state.svelte';
  import { partner, tunedRound } from '../lib/tune';

  let { setup, level, run, onleave }: { setup: HearingSetup; level: Difficulty; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  type Asked = Question & { phrase: Phrase };
  const s = $derived(setup.degrees), beat = $derived(paceOf(s));
  const FOLLOWING = 5, BACK = 2;
  let plain = $state(false), front = $state(false);

  // svelte-ignore state_referenced_locally
  const round = new Round<Asked, { step: number | null }>({
    kind: 'goal', level, setup, key: (x) => x.phrase.key, auto: true, opened: () => { plain = front = false; },
    music: (x, solved) => { const lines = solved && plain ? x.phrase.plain : x.phrase.lines; return { lines: solved && front ? bassInFront(lines) : lines, beat: beatIn(x.phrase, beat) }; },
  });
  const q = $derived(round.q), given = $derived(round.a?.step ?? null), checked = $derived(round.checked);
  const decorated = $derived(!!s.decoration && s.decoration !== 'none');
  const right = $derived(!!q && checked && given === goalOf(q));
  const last = $derived(q && lastChord(q.phrase));
  const keyAt = (step: number) => (step ? relatedKey(q!.phrase.key, step) : q!.phrase.key);

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

  /** the old tonic, then the last chord */
  const compare = () => q && sound({ sounds: [{ notes: [pitch(q.phrase.key, 7).m], seconds: 1.4 }], lines: excerpt(q.phrase, q.phrase.harmonies.length - 1, q.phrase.harmonies.length, false), beat: beatIn(q.phrase, beat), offset: q.phrase.harmonies.at(-1)!.at });

  const played = (x: Question): Asked => ({ ...x, phrase: { ...x.phrase!, lines: arrange(x.phrase!, setup.mix, s.decoration ?? 'none', settings.synthVoice === 'ensemble') } });
  function start() {
    const list = (setup.drill ? drillRound(setup.drill, $state.snapshot(s)) : settings.focus ? tunedRound($state.snapshot(s), lib.rounds) : makeRound($state.snapshot(s))).map(played);
    round.begin(list, list.map(() => ({ step: null })));
  }
  /** Five more, most of them to the key that was missed. */
  function follow() {
    if (!q) return;
    const goal = goalOf(q), more = makeRound({ ...$state.snapshot(s), mode: q.phrase.key.minor ? 'minor' : 'major' }, Math.random, 20, { [name(q, goal)]: 5 });
    const same = more.filter((x) => goalOf(x) === goal).slice(0, FOLLOWING - 2), list = shuffle([...same, ...more.filter((x) => goalOf(x) !== goal).slice(0, FOLLOWING - same.length)], Math.random).map(played);
    round.follow(list, list.map(() => ({ step: null })));
  }

  const asked = $derived(round.list.slice(0, round.done));
  const count = $derived(asked.filter((x, i) => round.answers[i].step === goalOf(x)).length);
  const name = (x: Question, step: number) => (step ? goalId(x.key.minor, step) : 'home');
  const items = $derived(tally(asked.map((x, i) => ({ id: name(x, goalOf(x)), ok: round.answers[i].step === goalOf(x), given: name(x, round.answers[i].step!) }))));
  function choose(step: number) {
    // afterwards a key can be heard
    if (checked) return sound({ sounds: cadenceSounds(keyAt(step)) });
    if (!q || !round.a) return;
    round.a.step = step;
    round.checked = true;
    const by = tally(round.list.slice(0, round.done).map((x, i) => ({ id: x.key.minor ? 'minor' : 'major', ok: round.answers[i].step === goalOf(x) })));
    round.save({ ok: count, items: $state.snapshot(items) as HearingRound['items'], by }, { kind: 'goal', phrase: slim(q.phrase), decorated, beat: beatIn(q.phrase, beat), right, given: step });
    if (right || !settings.focus || setup.drill || round.back.length >= BACK) return;
    // a few questions later one that begins alike and goes where this one was taken to go
    const i = comeBack(round.list.map((_, k) => k), round.at, round.back), goal = goalOf(q);
    if (i !== null) round.replace(i, played(partner(q, { id: goal && step ? 'wronggoal' : goal ? 'missed' : 'staying', share: 0.5, pairs: [[name(q, goal), name(q, step)]] }, $state.snapshot(s))), { step: null });
  }
</script>

{#snippet circle()}
  {#if q}<div role="group" aria-label={t('goal.ask')}><KeyCircle home={q.phrase.key} {given} good={checked ? goalOf(q) : undefined} onchoose={choose} /></div>{/if}
{/snippet}

{#if q && last}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })} · {t('phr.starts', { key: spelledKeyName(q.phrase.key) })}</span>
    {#key round.at}<PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]} />{/key}
    {#if !checked}
      <Info about={t('goal.ask')} text={t('goal.tip')} first="goal"><h2>{t('goal.ask')}</h2></Info>
      {@render circle()}
    {:else}
      <Verdict {right} title={t('goal.wrong', { key: spelledKeyName(keyAt(goalOf(q))) })} text={t(`goal.${last.old}`, { mode: t(last.minor ? 'deg.mode.minor' : 'deg.mode.major') })}
        rows={[{ label: t('goal.ask'), given: spelledKeyName(keyAt(given ?? 0)), good: spelledKeyName(keyAt(goalOf(q))), ok: right, hearGiven: () => choose(given ?? 0), hearGood: () => choose(goalOf(q)) }]} />
      <div class="row"><button class="btn" onclick={compare}>{t('goal.hear')}</button></div>
      <PhraseScore p={q.phrase} {decorated} beat={beatIn(q.phrase, beat)} onswitch={() => round.hear(false)} bind:plain bind:front />
      <Fold title={t('sol.other.keys')}>{@render circle()}</Fold>
      <div class="foot">{#if !right && round.mayFollow}<button class="btn big more" aria-label={t('more.like', { n: FOLLOWING })} onclick={follow}>{t('more.like.short', { n: FOLLOWING })}</button>{/if}<button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button></div>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: count, n: round.list.length })} kind="goal" {level} secure={count >= round.list.length * 0.9} {items} onstart={start} {onleave} />
{/if}
