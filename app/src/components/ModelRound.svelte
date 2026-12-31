<script lang="ts">
  // A round of Satzmodelle by ear: say what the bass does, which model it is and its degrees, then see what was mixed up.
  import { onDestroy, onMount } from 'svelte';
  import DegreeKeys from './DegreeKeys.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Score from './Score.svelte';
  import { heardSeconds } from '../lib/cadence';
  import { slim } from '../lib/examples';
  import { hiddenModel, partOf, sameAs } from '../lib/hidden';
  import { degreeName } from '../lib/degrees';
  import { modelName, timeText } from '../lib/labels';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, now, silence, sound, type Playable } from '../lib/listening.svelte';
  import { beatIn } from '../lib/metre';
  import { arrange, bassInFront, continuo, joined, mix } from '../lib/mix';
  import { FAMILIES, FAMILY_IDS, TEMPI, checkModel, familyGiven, familyOf, keyFor, mayBeChromatic, modelQuestion, modelRound, nextModel, withLead, overBass, slice, spelled, type FamilyId, type LineNote, type ModelAnswer, type ModelId, type ModelQuestion } from '../lib/models';
  import { comeBack } from '../lib/need';
  import { noteOf, withBass } from '../lib/ownbass';
  import { PACE, excerpt } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { needs } from '../lib/weak';

  let { setup, level, speed = false, run, onleave }: { setup: HearingSetup; level: Difficulty; /** one play, answered as soon as possible */ speed?: boolean; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  /** `early`: against the clock, tapped while the chords before the model still sounded */
  type Answer = ModelAnswer & { seconds: number | null; early: boolean };
  const s = $derived(setup.models);
  const kind = $derived(speed ? 'speed' as const : 'model' as const);
  const FOLLOWING = 5;

  const families = $derived(FAMILY_IDS.filter((f) => FAMILIES[f].some((m) => s.models.includes(m))));
  const variants = (f: FamilyId) => (FAMILIES[f] as readonly ModelId[]).filter((m) => s.models.includes(m));
  /** only what the bass does is asked */
  const familyOnly = $derived(!!s.family && families.length > 1);

  let slot = $state(0);
  let front = $state(false), plain = $state(false);
  /** the model in the score: the right one, or one tapped to compare */
  let compared = $state.raw<ModelQuestion | null>(null);
  /** once the solution is open: the family whose variants are shown, and whether they are compared with applied dominants */
  let browsed = $state<FamilyId | null>(null), chromatic = $state(false);

  /** seconds of a bass note */
  const beatOf = (x: ModelQuestion) => beatIn(x.phrase, (x.phrase ? PACE : TEMPI)[s.tempo]);
  /** the whole question, in the solution as the switches say */
  const music = (x: ModelQuestion, solved: boolean): Playable => ({ lines: solved ? loud(x.phrase && plain ? x.phrase.plain : x.lines) : x.lines, beat: beatOf(x) });
  const loud = (lines: LineNote[]) => (front ? bassInFront(lines) : lines);

  // svelte-ignore state_referenced_locally
  const round = new Round<ModelQuestion, Answer>({ kind, level, setup, music, key: (x) => x.key, auto: true, opened: () => { slot = Math.max(0, round.a?.bass.indexOf(null) ?? 0); front = plain = false; compared = null; browsed = null; } });
  const q = $derived(round.q), a = $derived(round.a), checked = $derived(round.checked);
  const shown = $derived(compared ?? q);
  const times = $derived([...new Set(shown?.lines.map((n) => n.start))].sort((x, y) => x - y));
  /** a tap before the model began is a guess */
  const judge = (i: number) => { const x = round.answers[i], r = checkModel(round.list[i], x, { bass: s.bass, family: familyOnly }); return x.early ? { ...r, family: false, model: false, all: false } : r; };
  const result = $derived(q && a ? judge(round.at) : null);
  /** the family whose variants are shown */
  const open = $derived(!a || !q ? null : checked ? browsed ?? familyOf(q.model) : families.length === 1 ? families[0] : familyGiven(a));
  const complete = $derived(!!a && (familyOnly ? !!familyGiven(a) : a.model !== null) && (!s.bass || a.bass.every((d) => d !== null)));
  const ALL = [1, 2, 3, 4, 5, 6, 7];
  /** some of the chosen models leave the scale in the bass */
  const signs = $derived(s.models.some((m) => [false, !!s.chromatic].some((c) => modelQuestion(m, keyFor(m, { pc: 0, minor: false }, c), [], c).bass.some((d) => d > 7))));

  onMount(() => (run ? round.resume(run) : start()));
  onDestroy(silence);

  function players(lines: LineNote[]) {
    if (settings.synthVoice !== 'ensemble') return lines;
    const l = continuo(lines, setup.mix.continuo, [{ from: 0, inner: true }], false);
    return setup.mix.bassoon ? joined(l, [0]) : l;
  }
  function voiced(x: ModelQuestion): ModelQuestion {
    if (!x.phrase) return { ...x, lines: mix(players(x.lines), setup.mix, 'tutti', [0]) };
    const lines = arrange(x.phrase, setup.mix, 'both', settings.synthVoice === 'ensemble');
    return { ...x, lines, phrase: { ...x.phrase, lines } };
  }
  const hidden = (x: ModelQuestion) => (s.hidden && hiddenModel(x.model, x.key, Math.random, x.chromatic)) || x;
  const empty = (x: ModelQuestion): Answer => ({ model: null, family: null, bass: x.bass.map(() => null), seconds: null, early: false });
  function start() {
    const list = modelRound($state.snapshot(s), setup.degrees.mode, setup.degrees.newKey, Math.random, 10, settings.focus ? needs(lib.rounds, kind) : undefined).map((x) => voiced(hidden(x)));
    round.begin(list, list.map(empty));
  }
  /** what a question counts as */
  const idOf = (m: ModelId) => (familyOnly ? familyOf(m) : m);
  const given = (x: Answer) => (familyOnly ? familyGiven(x) : x.model);
  /** Five more like the one that was missed, some like what it was taken for. */
  function follow() {
    if (!q || !a) return;
    const own = idOf(q.model), other = given(a) !== own ? given(a) : null;
    const models = familyOnly ? s.models.filter((m) => [own, other].includes(familyOf(m))) : [q.model, ...(other ? [other as ModelId] : [])];
    const list = modelRound({ ...$state.snapshot(s), models }, q.key.minor ? 'minor' : 'major', setup.degrees.newKey, Math.random, FOLLOWING, { [own]: 3, ...(other ? { [other]: 2 } : {}) }).map((x) => voiced(hidden(x)));
    round.follow(list, list.map(empty));
  }

  const play = (lines: LineNote[], x: ModelQuestion, offset = 0) => sound({ lines: loud(lines), beat: beatOf(x), offset });
  /** the model without what comes before and after it */
  function playItself(x: ModelQuestion) {
    const p = x.phrase && partOf(x.phrase, x);
    if (p) play(excerpt(x.phrase!, p.from, p.to, !plain), x, x.phrase!.harmonies[p.from].at);
    else play(slice(x.lines, x.lead!, Infinity), x, x.lead);
  }
  /** the bass that was answered, under the same voices */
  function playOwn() {
    if (!q || !a) return;
    const k = spelled(q.key), bass = q.lines.filter((n) => n.role === 'bass').slice(q.lead ?? 0);
    play(withBass(q.lines, q.bass.map((d, i) => ({ from: bass[i].start, to: bass[i].start + bass[i].dur, given: a.bass[i] === d ? null : noteOf(k, a.bass[i]!, q.key.minor && a.bass[i] === 7 && q.model !== 'lament') }))), q);
  }

  /** plays another model in the key of the question, and shows its score */
  function compare(m: ModelId) {
    if (!q) return;
    const c = chromatic && mayBeChromatic(m);
    compared = m === q.model && c === !!q.chromatic ? null : modelQuestion(m, keyFor(m, q.key, c), [], c);
    if (compared) play(compared.lines, compared);
    else if (q.phrase) playItself(q);
    else play(q.lines, q);
  }
  /** Against the clock: nothing counts while the cadence is still sounding. */
  const tooSoon = () => { const heard = heardSeconds(); return speed && heard !== null && heard < 0; };
  function chooseFamily(f: FamilyId) {
    if (!q || !a) return;
    if (checked) {
      browsed = f;
      if (familyOnly) compare(f === familyOf(q.model) ? q.model : variants(f)[0]);
      return;
    }
    if (tooSoon()) return;
    const own = variants(f);
    if (familyGiven(a) !== f) Object.assign(a, { family: f, model: null, chromatic: false });
    if (familyOnly) { if (speed) finish(); }
    // nothing left to ask
    else if (own.length === 1 && !(s.chromatic && mayBeChromatic(own[0]))) chooseModel(own[0]);
  }
  function chooseModel(m: ModelId) {
    if (!q || !a) return;
    if (checked) return compare(m);
    if (tooSoon()) return;
    Object.assign(a, { model: m, family: familyOf(m) });
    if (speed) finish();
  }
  /** The last tap against the clock. */
  function finish() {
    if (!q || !a) return;
    // the time runs from the first chord of the model
    const heard = heardSeconds(), own = heard === null ? null : heard - (q.lead ?? 0) * beatOf(q);
    a.early = own !== null && own < 0;
    a.seconds = a.early ? null : own;
    silence();
    solve();
  }
  function chooseDegree(d: number) {
    if (!a) return;
    a.bass[slot] = d;
    const free = a.bass.findIndex((x, i) => x === null && i > slot);
    slot = free >= 0 ? free : a.bass.includes(null) ? a.bass.indexOf(null) : Math.min(slot + 1, a.bass.length - 1);
  }

  const results = $derived(round.list.slice(0, round.done).map((_, i) => judge(i)));
  const right = $derived(results.filter((r) => r.all).length);
  const basses = $derived(results.filter((r) => r.bass.every(Boolean)).length);
  const movements = $derived(results.filter((r) => r.family).length);
  const items = $derived(tally(results.map((r, i) => ({ id: idOf(round.list[i].model), ok: familyOnly ? r.family : r.model, given: given(round.answers[i]), time: round.answers[i].seconds }))));
  function solve() {
    if (!q || !a) return;
    round.checked = true;
    chromatic = !!q.chromatic;
    const ok = judge(round.at);
    round.save({ ok: right, ...(s.bass ? { bass: basses } : {}), ...(familyOnly ? {} : { family: movements }), items: $state.snapshot(items) as HearingRound['items'], by: tally(results.map((r, i) => ({ id: round.list[i].key.minor ? 'minor' : 'major', ok: r.all }))) },
      { kind: 'model', question: q.phrase ? { ...q, lines: [], phrase: slim(q.phrase) } : q, beat: beatOf(q), right: ok.all, model: a.model, family: familyGiven(a), chromatic: !!a.model && !!a.chromatic && mayBeChromatic(a.model), bass: s.bass ? $state.snapshot(a.bass) : [] });
    if (settings.focus && !(familyOnly ? ok.family : ok.model)) {
      const i = comeBack(round.list.map((x) => idOf(x.model)), round.at, round.back), { model: m, chromatic: c = false } = q;
      if (i === null) return;
      const key = setup.degrees.newKey ? { ...q.key, pc: Math.floor(Math.random() * 12) } : q.key;
      const x = voiced(hidden(s.lead ? withLead(m, key, Math.random, c) : modelQuestion(m, key, [], c)));
      round.replace(i, x, empty(x));
    }
  }
  /** the bass as a line: steps or leaps */
  const SHAPES: Record<FamilyId, string> = { down: 'M2 3h7v4h7v4h7v4h7', up: 'M2 17h7v-4h7v-4h7v-4h7', falling: 'M2 3L8 12L13 7L20 16L26 11L30 17', rising: 'M2 17L8 8L13 13L20 4L26 9L30 3' };
  const secure = $derived(right >= round.list.length * 0.9);
  const more = $derived(secure && level === 'own' ? nextModel(s.models) : undefined);
  function add(m: ModelId) {
    settings.models.models = [...s.models, m];
    saveSettings();
    start();
  }
</script>

{#if q && a}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })}</span>
    {#if speed && !checked}
      <p class="muted">{t('speed.rule')}</p>
    {:else}
      <PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]}>
        {#if checked && q.lead}<button class="btn big" onclick={() => playItself(q)}>{t('mod.lead.only')}</button>{/if}
      </PlayBar>
    {/if}
    {#if (s.lead || s.hidden) && !checked}<p class="muted">{t(speed ? 'mod.lead.speed' : 'mod.lead.hint')}</p>{/if}

    {#if families.length > 1}
      <h2>{t('mod.ask.family')}</h2>
      <div class="choices" role="group" aria-label={t('mod.ask.family')}>
        {#each families as f (f)}
          <button class="choice" class:on={!checked && familyGiven(a) === f} class:good={checked && f === familyOf(q.model)} class:bad={checked && familyGiven(a) === f && f !== familyOf(q.model)}
            class:open={checked && open === f} aria-pressed={checked ? open === f : familyGiven(a) === f} onclick={() => chooseFamily(f)}>
            <svg viewBox="0 0 32 20" aria-hidden="true"><path d={SHAPES[f]} /></svg><strong>{t(`mod.${f}`)}</strong></button>
        {/each}
      </div>
    {/if}
    {#if open && !familyOnly}
      <h2>{t('mod.ask.variant')}</h2>
      {#if s.chromatic && variants(open).some(mayBeChromatic)}
        <label class="check"><input type="checkbox" checked={checked ? chromatic : !!a.chromatic} onchange={(e) => { if (checked) chromatic = e.currentTarget.checked; else a.chromatic = e.currentTarget.checked; }} />{t('mod.chromatic')}</label>
      {/if}
      <div class="choices" role="group" aria-label={t('mod.ask.variant')}>
        {#each variants(open) as m (m)}
          <button class="choice" class:on={!checked && a.model === m} class:good={checked && m === q.model} class:bad={checked && a.model === m && m !== q.model}
            aria-label={`${t(`mod.${m}`)}: ${t(`mod.${m}.does`)}`} aria-pressed={a.model === m} onclick={() => chooseModel(m)}><strong>{t(`mod.${m}.does`)}</strong><span>{t(`mod.${m}`)}</span></button>
        {/each}
      </div>
    {/if}

    {#if s.bass}
      <h2>{t('mod.ask.bass')}</h2>
      <div class="slots">
        {#each a.bass as d, i}
          <button class="slot" class:on={!checked && slot === i} class:good={checked && result?.bass[i]} class:bad={checked && !result?.bass[i]}
            aria-label={checked ? t('mod.slot.play', { i: i + 1 }) : d ? t('mod.slot.of', { i: i + 1, d: degreeName(d) }) : t('mod.slot', { i: i + 1 })}
            onclick={() => (checked ? play(overBass(q, i), q) : (slot = i))}>{d ? degreeName(d) : '·'}</button>
        {/each}
      </div>
      {#if !checked}<DegreeKeys degrees={ALL} {signs} small onchoose={chooseDegree} />{/if}
    {/if}

    {#if checked && result}
      <div class="feedback" role="status">
        <strong class:goodText={result.all} class:badText={!result.all}>{result.all ? t('deg.right') : t('deg.wrong.progression')}</strong>
        {#if !result.all && !a.early}
          {#if !result.family}<span>{t('mod.family.wrong', { family: t(`mod.${familyOf(q.model)}`) })}</span>
          {:else if !familyOnly && !result.model}<span>{t(a.model === q.model ? 'mod.chromatic.right' : 'mod.family.right')}</span>{/if}
        {/if}
        <span>{t('mod.solution', { model: familyOnly ? t('mod.family.of', { family: t(`mod.${familyOf(q.model)}`), model: modelName(q) }) : modelName(q), list: q.bass.map(degreeName).join(' – ') })}</span>
        {#if q.lead && !q.phrase}<span>{t('mod.lead.solution', { n: q.lead })}</span>{/if}
        {#if a.early}<span>{t('mod.lead.early')}</span>{/if}
        {#if a.seconds !== null}<span>{t('speed.taken', { s: timeText([{ id: '', n: 1, ok: 1, mixed: {}, time: a.seconds }]), i: Math.min(q.bass.length, Math.floor(a.seconds / (beatOf(q) * (q.phrase ? q.phrase.long : 1))) + 1), n: q.bass.length })}</span>{/if}
        <span>{t(`mod.${q.model}.hint`)}</span>
        <span class="muted small">{t(s.bass ? 'mod.compare.bass' : 'mod.compare')}</span>
      </div>
      {#if !result.all}
        <div class="row">
          {#if s.bass && !result.bass.every(Boolean)}<button class="btn" onclick={playOwn}>{t('own.hear')}</button>{/if}
          {#if !(familyOnly ? result.family : result.model) && round.mayFollow}<button class="btn" onclick={follow}>{t('more.like', { n: FOLLOWING })}</button>{/if}
        </div>
      {/if}
      {#if q.phrase && !compared}
        <PhraseScore p={q.phrase} decorated beat={beatOf(q)} name={{ id: sameAs(q), text: modelName(q) }} bind:plain bind:front />
      {:else if shown}
        <label class="check"><input type="checkbox" bind:checked={front} />{t('mix.front')}</label>
        <div>
          <strong>{modelName(shown)}</strong>
          <Score notes={shown.lines} {times} begins={shown.lead} key={spelled(shown.key)} now={now.time} onplay={(i) => play(slice(shown.lines, times[i], times[i + 1] ?? times[i] + 2), shown, times[i])} />
          <span class="muted small">{t('score.legend')}</span>
        </div>
      {/if}
      <button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button>
    {:else if !speed}
      <button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: right, n: round.list.length })} {kind} {level} {secure} {items} onstart={start} {onleave}
    more={more && { suggest: t('mod.suggest', { model: t(`mod.${more}`) }), add: t('mod.add', { model: t(`mod.${more}`) }), onadd: () => add(more) }}>
    {#if timeText(items)}<p>{t('speed.mean', { s: timeText(items) })}</p>{/if}
    {#if !familyOnly}<p>{t('mod.result.family', { ok: movements, n: round.list.length })}</p>{/if}
    {#if s.bass}<p>{t('phr.result.bass', { ok: basses, n: round.list.length })}</p>{/if}
  </RoundEnd>
{/if}

<style>
  .choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
  .choice { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; min-height: 60px; padding: 8px 12px; border: 2px solid transparent; border-radius: 12px;
    background: var(--surface-2); color: var(--text); font: inherit; text-align: left; cursor: pointer; touch-action: manipulation; }
  .choice strong { font-size: 15px; font-weight: 600; line-height: 1.25; }
  .choice span { font-size: 13px; color: var(--muted); }
  .choice svg { width: 40px; height: 25px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .open { background: var(--surface); border-color: var(--line); }
  .on { border-color: var(--accent); }
  .good { border-color: var(--good); }
  .bad { border-color: var(--bad); }
</style>
