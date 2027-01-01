<script lang="ts">
  // A round of Satzmodelle by ear: say what the bass does, the name of the model, its variant and its degrees, then see what was mixed up.
  import { onDestroy, onMount } from 'svelte';
  import DegreeKeys from './DegreeKeys.svelte';
  import Fold from './Fold.svelte';
  import Info from './Info.svelte';
  import PhraseScore from './PhraseScore.svelte';
  import PlayBar from './PlayBar.svelte';
  import RoundEnd from './RoundEnd.svelte';
  import Score from './Score.svelte';
  import Steps from './Steps.svelte';
  import Verdict, { type AnswerRow } from './Verdict.svelte';
  import { heardSeconds } from '../lib/cadence';
  import { PLAIN, drillModels } from '../lib/drills';
  import { slim } from '../lib/examples';
  import { hiddenModel, partOf, sameAs } from '../lib/hidden';
  import { degreeName } from '../lib/degrees';
  import { modelName, timeText } from '../lib/labels';
  import type { I18nKey } from '../lib/i18n';
  import type { Difficulty, HearingSetup } from '../lib/levels';
  import { Round, now, silence, sound, type Playable } from '../lib/listening.svelte';
  import { beatIn } from '../lib/metre';
  import { arrange, bassInFront, continuo, joined, mix } from '../lib/mix';
  import { FAMILIES, FAMILY_IDS, TEMPI, checkModel, familyGiven, familyOf, groupOf, groupsOf, keyFor, mayBeChromatic, modelQuestion, modelRound, nextModel, withLead, overBass, slice, spelled, type FamilyId, type GroupId, type LineNote, type ModelAnswer, type ModelId, type ModelQuestion } from '../lib/models';
  import { comeBack } from '../lib/need';
  import { noteOf, withBass } from '../lib/ownbass';
  import { PACE, excerpt } from '../lib/phrases';
  import { tally, type HearingRound } from '../lib/rounds';
  import type { Run } from '../lib/running';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';
  import { tunedNeed } from '../lib/tune';

  let { setup, level, speed = false, run, onleave }: { setup: HearingSetup; level: Difficulty; /** one play, answered as soon as possible */ speed?: boolean; /** goes on with this round */ run?: Run | null; onleave: () => void } = $props();
  /** `early`: against the clock, tapped while the chords before the model still sounded */
  type Answer = ModelAnswer & { seconds: number | null; early: boolean };
  const s = $derived(setup.models);
  const kind = $derived(speed ? 'speed' as const : 'model' as const);
  const FOLLOWING = 5;

  const families = $derived(FAMILY_IDS.filter((f) => FAMILIES[f].some((m) => s.models.includes(m))));
  /** one variant of a name, also with applied dominants */
  interface Option { model: ModelId; chromatic: boolean }
  const options = (models: readonly ModelId[]): Option[] => models.filter((m) => s.models.includes(m)).flatMap((model) => [{ model, chromatic: false }, ...(s.chromatic && mayBeChromatic(model) ? [{ model, chromatic: true }] : [])]);
  const names = (f: FamilyId) => groupsOf(f).map(([id, models]) => ({ id, options: options(models) })).filter((g) => g.options.length);
  /** only what the bass does is asked */
  const familyOnly = $derived(!!s.family && families.length > 1);

  let slot = $state(0);
  let front = $state(false), plain = $state(false);
  /** the model in the score: the right one, or one tapped to compare */
  let compared = $state.raw<ModelQuestion | null>(null);
  /** once the solution is open: the family and the name that are looked at */
  let browsed = $state<{ family: FamilyId; group: GroupId | null } | null>(null);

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
  const judge = (i: number) => { const x = round.answers[i], r = checkModel(round.list[i], x, { bass: s.bass, family: familyOnly }); return x.early ? { ...r, family: false, group: false, model: false, all: false } : r; };
  const result = $derived(q && a ? judge(round.at) : null);
  /** the family whose names are shown, and the name whose variants are shown */
  const open = $derived(!a || !q ? null : checked ? browsed?.family ?? familyOf(q.model) : families.length === 1 ? families[0] : familyGiven(a));
  const groupGiven = $derived(a?.model ? groupOf(a.model) : a?.group ?? null);
  const openGroup = $derived(!q || !open ? undefined : names(open).find((g) => g.id === (checked ? (browsed ? browsed.group : groupOf(q.model)) : groupGiven)));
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
    const list = setup.drill ? drillModels($state.snapshot(setup) as HearingSetup).map((x, i) => voiced(i < PLAIN ? x : hidden(x)))
      : modelRound($state.snapshot(s), setup.degrees.mode, setup.degrees.newKey, Math.random, 10, settings.focus ? tunedNeed(lib.rounds, kind, familyOnly) : undefined).map((x) => voiced(hidden(x)));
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

  const same = (x: Option, y: Pick<ModelQuestion, 'model' | 'chromatic'>) => x.model === y.model && x.chromatic === (mayBeChromatic(y.model) && !!y.chromatic);
  /** plays another model in the key of the question, and shows its score */
  function compare(x: Option) {
    if (!q) return;
    compared = same(x, q) ? null : modelQuestion(x.model, keyFor(x.model, q.key, x.chromatic), [], x.chromatic);
    if (compared) play(compared.lines, compared);
    else if (q.phrase) playItself(q);
    else play(q.lines, q);
  }
  /** Against the clock the first tap stops the music and the time, which runs from the first chord of the model. False: the cadence is still sounding, nothing counts. */
  function begin(): boolean {
    if (!q || !a) return false;
    if (!speed || a.family || a.group || a.model) return true;
    const heard = heardSeconds();
    if (heard !== null && heard < 0) return false;
    const own = heard === null ? null : heard - (q.lead ?? 0) * beatOf(q);
    a.early = own !== null && own < 0;
    a.seconds = a.early ? null : own;
    silence();
    return true;
  }
  function chooseFamily(f: FamilyId) {
    if (!q || !a) return;
    if (checked) {
      browsed = { family: f, group: f === familyOf(q.model) ? groupOf(q.model) : null };
      if (familyOnly) compare(f === familyOf(q.model) ? { model: q.model, chromatic: !!q.chromatic } : names(f)[0].options[0]);
      return;
    }
    if (!begin()) return;
    if (familyGiven(a) !== f) Object.assign(a, { family: f, group: null, model: null, chromatic: false });
    if (familyOnly) { if (speed) solve(); }
    // nothing left to ask
    else if (names(f).length === 1) chooseGroup(names(f)[0].id);
  }
  function chooseGroup(id: GroupId) {
    if (!q || !a || !open) return;
    const own = names(open).find((g) => g.id === id)!.options;
    if (checked) {
      browsed = { family: open, group: id };
      if (own.length === 1) compare(own[0]);
      return;
    }
    if (!begin()) return;
    if (groupGiven !== id) Object.assign(a, { family: open, group: id, model: null, chromatic: false });
    if (own.length === 1) choose(own[0]);
  }
  function choose(x: Option) {
    if (!q || !a) return;
    if (checked) return compare(x);
    Object.assign(a, { ...x, family: familyOf(x.model), group: groupOf(x.model) });
    if (speed) solve();
  }
  /** the answer beside the solution: what the bass does, the name, the variant */
  const rows = $derived.by((): AnswerRow[] => {
    if (!q || !a || !checked) return [];
    const x = q, own: Option = { model: q.model, chromatic: !!q.chromatic }, family = familyGiven(a), group = groupGiven;
    const taken = a.model ? { model: a.model, chromatic: !!a.chromatic } : group && family ? names(family).find((g) => g.id === group)?.options[0] : undefined;
    const hearGiven = taken && (() => compare(taken)), hearGood = () => compare(own);
    const first = familyOnly && family && family !== familyOf(x.model) ? names(family)[0].options[0] : undefined;
    const out: AnswerRow[] = families.length > 1 ? [{ label: t('mod.ask.family'), given: family ? t(`mod.${family}`) : '–', good: t(`mod.${familyOf(x.model)}`), ok: family === familyOf(x.model), hearGiven: first && (() => compare(first)), hearGood: first && hearGood }] : [];
    if (familyOnly) return out;
    out.push({ label: t('mod.ask.name'), given: group ? t(`mod.g.${group}`) : '–', good: t(`mod.g.${groupOf(x.model)}`), ok: group === groupOf(x.model), hearGiven, hearGood });
    const variant = (o: Option) => (o.chromatic && mayBeChromatic(o.model) ? t('mod.short.chromatic') : t(`mod.${o.model}.short` as I18nKey));
    if (group === groupOf(x.model) && (openGroup?.options.length ?? 0) > 1) out.push({ label: t('mod.ask.variant'), given: a.model ? variant({ model: a.model, chromatic: !!a.chromatic }) : '–', good: variant(own), ok: !!a.model && same({ model: a.model, chromatic: !!a.chromatic }, x), hearGiven, hearGood });
    return out;
  });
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
  const named = $derived(results.filter((r) => r.group).length);
  const items = $derived(tally(results.map((r, i) => ({ id: idOf(round.list[i].model), ok: familyOnly ? r.family : r.model, given: given(round.answers[i]), time: round.answers[i].seconds }))));
  function solve() {
    if (!q || !a) return;
    round.checked = true;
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

{#snippet questions()}
  {#if q && a}
  {#if families.length > 1}
    <Info about={t('mod.ask.family')} text={(s.lead || s.hidden) && !checked && !speed ? t('mod.lead.hint') : undefined} first="lead"><h2>{t('mod.ask.family')}</h2></Info>
    <div class="choices" role="group" aria-label={t('mod.ask.family')}>
      {#each families as f (f)}
        <button class="choice" class:on={!checked && familyGiven(a) === f} class:good={checked && f === familyOf(q.model)} class:bad={checked && familyGiven(a) === f && f !== familyOf(q.model)}
          class:open={checked && open === f} aria-pressed={checked ? open === f : familyGiven(a) === f} onclick={() => chooseFamily(f)}>
          <svg viewBox="0 0 32 20" aria-hidden="true"><path d={SHAPES[f]} /></svg><strong>{t(`mod.${f}`)}</strong></button>
      {/each}
    </div>
  {/if}
  {#if open && !familyOnly}
    <h2>{t('mod.ask.name')}</h2>
    <div class="choices" role="group" aria-label={t('mod.ask.name')}>
      {#each names(open) as g (g.id)}
        <button class="choice" class:on={!checked && groupGiven === g.id} class:good={checked && open === familyOf(q.model) && g.id === groupOf(q.model)} class:bad={checked && open === familyGiven(a) && groupGiven === g.id && !result?.group}
          class:open={checked && openGroup?.id === g.id} aria-label={t(`mod.g.${g.id}`)} aria-pressed={checked ? openGroup?.id === g.id : groupGiven === g.id} onclick={() => chooseGroup(g.id)}><strong class="name">{t(`mod.g.${g.id}`)}</strong><span>{t(`mod.g.${g.id}.does`)}</span></button>
      {/each}
    </div>
  {/if}
  {#if openGroup && openGroup.options.length > 1 && !familyOnly}
    <h2>{t('mod.ask.variant')}</h2>
    <div class="choices" role="group" aria-label={t('mod.ask.variant')}>
      {#each openGroup.options as x (`${x.model} ${x.chromatic}`)}
        {@const mine = !!a.model && same(x, { model: a.model, chromatic: a.chromatic })}
        <button class="choice" class:on={!checked && mine} class:good={checked && same(x, q)} class:bad={checked && mine && !same(x, q)}
          aria-label={modelName(x)} aria-pressed={mine} onclick={() => choose(x)}><strong>{x.chromatic ? t('mod.short.chromatic') : t(`mod.${x.model}.short` as I18nKey)}</strong><span>{modelName(x)}</span></button>
      {/each}
    </div>
  {/if}
  {/if}
{/snippet}

{#if q && a}
  <section class="card round">
    <span class="muted">{t('deg.of', { i: round.at + 1, n: round.list.length })}</span>
    {#if speed && !checked}
      <Info about={t('deg.kind.speed')} text={`${t('speed.rule')}${s.lead || s.hidden ? ` ${t('mod.lead.speed')}` : ''}`} first={s.lead || s.hidden ? 'speed.lead' : 'speed'}><span class="muted">{t('speed.once')}</span></Info>
    {:else}
      {#key round.at}<PlayBar onplay={(c) => round.hear(c)} left={round.left} plays={checked ? undefined : round.plays[round.at]}>
        {#if checked && q.lead}<button class="btn big" onclick={() => playItself(q)}>{t('mod.lead.only')}</button>{/if}
      </PlayBar>{/key}
    {/if}

    {#if !checked}
      {@render questions()}
    {/if}

    {#if s.bass && !checked}
      <h2>{t('mod.ask.bass')}</h2>
      <div class="slots" style:--n={a.bass.length > 9 ? Math.ceil(a.bass.length / 2) : a.bass.length}>
        {#each a.bass as d, i}
          <button class="slot" class:on={slot === i} aria-label={d ? t('mod.slot.of', { i: i + 1, d: degreeName(d) }) : t('mod.slot', { i: i + 1 })} onclick={() => (slot = i)}>{d ? degreeName(d) : '·'}</button>
        {/each}
      </div>
      <DegreeKeys degrees={ALL} {signs} small onchoose={chooseDegree} />
    {/if}

    {#if checked && result}
      <Verdict right={result.all} partly={result.family || (!!s.bass && result.bass.filter(Boolean).length * 2 >= result.bass.length)} title={familyOnly ? t(`mod.${familyOf(q.model)}`) : modelName(q)} text={familyOnly ? modelName(q) : t(`mod.${q.model}.hint`)} {rows}>
        {#if s.bass}<Steps good={q.bass.map(degreeName)} given={a.bass.map((d) => (d ? degreeName(d) : '–'))} ok={result.bass} say={(i) => t('mod.slot.play', { i: i + 1 })} onplay={(i) => play(overBass(q, i), q)} />{/if}
        {#if q.lead && !q.phrase}<p class="muted">{t('mod.lead.solution', { n: q.lead })}</p>{/if}
        {#if a.early}<p>{t('mod.lead.early')}</p>{/if}
        {#if a.seconds !== null}<p class="muted">{t('speed.taken', { s: timeText([{ id: '', n: 1, ok: 1, mixed: {}, time: a.seconds }]), i: Math.min(q.bass.length, Math.floor(a.seconds / (beatOf(q) * (q.phrase ? q.phrase.long : 1))) + 1), n: q.bass.length })}</p>{/if}
      </Verdict>
      {#if s.bass && !result.bass.every(Boolean)}<div class="row"><button class="btn" onclick={playOwn}>{t('own.hear')}</button></div>{/if}
      {#if q.phrase && !compared}
        <PhraseScore p={q.phrase} decorated beat={beatOf(q)} name={{ id: sameAs(q), text: modelName(q) }} bind:plain bind:front />
      {:else if shown}
        <Info about={t('phr.score')} text={t('score.legend')} first="score"><label class="chip pick"><input type="checkbox" bind:checked={front} />{t('mix.front')}</label></Info>
        <div>
          <strong>{modelName(shown)}</strong>
          <Score notes={shown.lines} {times} begins={shown.lead} key={spelled(shown.key)} now={now.time} onplay={(i) => play(slice(shown.lines, times[i], times[i + 1] ?? times[i] + 2), shown, times[i])} />
        </div>
      {/if}
      <Fold title={t('sol.other.models')}>{@render questions()}</Fold>
      <div class="foot">{#if !(familyOnly ? result.family : result.model) && round.mayFollow}<button class="btn big more" aria-label={t('more.like', { n: FOLLOWING })} onclick={follow}>{t('more.like.short', { n: FOLLOWING })}</button>{/if}<button class="btn primary big" onclick={() => round.next()}>{t(round.at + 1 < round.list.length ? 'deg.next' : 'deg.finish')}</button></div>
    {:else if !speed}
      <div class="foot"><button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button></div>
    {/if}
  </section>
  <button class="btn change" onclick={onleave}>{t('deg.change')}</button>
{:else if round.list.length}
  <RoundEnd title={t('deg.result', { ok: right, n: round.list.length })} {kind} {level} {secure} {items} onstart={start} {onleave}
    more={more && { suggest: t('mod.suggest', { model: t(`mod.${more}`) }), add: t('mod.add', { model: t(`mod.${more}`) }), onadd: () => add(more) }}>
    {#if timeText(items)}<p>{t('speed.mean', { s: timeText(items) })}</p>{/if}
    {#if !familyOnly}<p>{t('mod.result.family', { ok: movements, name: named, n: round.list.length })}</p>{/if}
    {#if s.bass}<p>{t('phr.result.bass', { ok: basses, n: round.list.length })}</p>{/if}
  </RoundEnd>
{/if}

<style>
  /* in twos; a last one alone takes the whole row */
  .choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .choice:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .choice { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; min-height: 60px; padding: 8px 12px; border: 2px solid transparent; border-radius: 12px;
    background: var(--surface-2); color: var(--text); font: inherit; text-align: left; cursor: pointer; touch-action: manipulation; }
  .choice strong { font-size: 15px; font-weight: 600; line-height: 1.25; }
  .choice .name { font-size: 17px; }
  .choice span { font-size: 13px; color: var(--muted); }
  .choice svg { width: 40px; height: 25px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .open { background: var(--surface); border-color: var(--line); }
  .on { border-color: var(--accent); }
  .good { border-color: var(--good); }
  .bad { border-color: var(--bad); }
</style>
