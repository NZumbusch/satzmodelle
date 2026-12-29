<script lang="ts">
  // Listening: choose an exercise and a level. Degrees are asked here, models and passages in their own rounds.
  import { onDestroy } from 'svelte';
  import ModelRound from './ModelRound.svelte';
  import PhraseRound from './PhraseRound.svelte';
  import WhereRound from './WhereRound.svelte';
  import VoicePicker from './VoicePicker.svelte';
  import { cadenceSounds, playSounds, stopCadence, type Sound } from '../lib/cadence';
  import { MIN_MODULATING, ROUND, again, LOWERED, RAISED, bassDegrees, check, degreeName, degreePc, emptyAnswer, example, makeRound, nextDegree, paceOf, targetKey, targets, type Answer, type Question } from '../lib/degrees';
  import { keyName } from '../lib/keys';
  import { MODELS, TEMPI, type ModelId, type Tempo } from '../lib/models';
  import { DECORATIONS } from '../lib/diminution';
  import { BALANCES, CONTINUOS, arrange, bassInFront } from '../lib/mix';
  import { ROUND as PHRASES, excerpt, spelledKeyName } from '../lib/phrases';
  import PhraseScore from './PhraseScore.svelte';
  import type { I18nKey } from '../lib/i18n';
  import type { LineNote } from '../lib/models';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { KINDS, harder, levelsOf, isModel, isPassage, setupFor } from '../lib/levels';
  import { itemName, mixedText } from '../lib/labels';
  import { comeBack } from '../lib/need';
  import { needs } from '../lib/weak';
  import { tally, type HearingRound } from '../lib/rounds';
  import { saveRound } from '../lib/rounds.svelte';
  import { pauseActive } from '../lib/playback';
  import { lib, saveSettings, settings, t } from '../lib/state.svelte';

  const FORMS = ['tutti', 'solo', 'both'] as const;
  const MODES = ['major', 'minor', 'both'] as const;
  const ALL = [1, 2, 3, 4, 5, 6, 7];
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  const FIGURES = { root: '', sixth: '6', seventh: '7', sixfive: '6/5', second: '4/2' };

  const s = settings.degrees, m = settings.models, ph = settings.phrases, mix = settings.mix;
  // s, m, ph and mix are the own choice; a round runs on `setup`
  const level = $derived(settings.levels[s.kind]);
  const own = $derived(level === 'own');
  const setup = $derived(setupFor(s.kind, level, { degrees: s, models: m, phrases: ph, mix }));
  const u = $derived(setup.degrees);
  let models = $state(false), phrases = $state(false);
  let round = $state.raw<Question[]>([]);
  let answers = $state<Answer[]>([]);
  let at = $state(0);
  let checked = $state(false);
  let slot = $state(0);
  /** the degree whose accidentals are shown after a long press */
  let signsOf = $state(0);
  let timer: ReturnType<typeof setTimeout> | undefined, held = false;
  /** in the solution: the bass louder than the rest */
  let front = $state(false), plain = $state(false);
  /** questions that repeat a mistake */
  let back: number[] = [];
  let id = '', startedAt = '';

  const q = $derived<Question | undefined>(round[at]);
  const a = $derived(answers[at]);
  const modulation = $derived(u.kind === 'progression' && u.modulation);
  const result = $derived(q && a ? check(q, a, modulation) : null);
  const complete = $derived(!!a && a.degrees.every((d) => d !== null) && (!modulation || a.target !== null));
  // a modulation can bring in any degree
  const choices = $derived(u.kind === 'progression' ? bassDegrees(modulation ? { ...u, degrees: ALL } : u) : u.degrees);
  const length = $derived(modulation ? Math.max(MIN_MODULATING, s.length) : s.length);
  /** a bass note as a number, a chord as a Roman numeral */
  const name = (d: number) => (s.kind === 'bass' || s.kind === 'progression' ? degreeName(d) : ROMAN[d]);

  onDestroy(stopCadence);

  /* ---- sound */
  function play(sounds: Sound[], lines: LineNote[] = []) {
    pauseActive();
    playSounds(sounds, settings.synthVoice, 1, { lines: checked && front ? bassInFront(lines) : lines, beat: paceOf(u) });
  }
  const itself = (x: Question): Sound[] => x.phrase ? [] :
    x.chords.map((notes, i) => ({ notes, front: checked && front, seconds: i === x.chords.length - 1 ? 2.2 : 1.3 }));
  const hear = (withCadence = true) => q && play([...(withCadence ? [...cadenceSounds(q.key), { notes: [], seconds: 0.6 }] : []), ...itself(q)], q.phrase && (checked && plain ? q.phrase.plain : q.phrase.lines));
  const hearChord = (x: Question, i: number) => play([], x.phrase && excerpt(x.phrase, i, i + 1, false));
  const hearOne = (notes: number[]) => play([{ notes, front: checked && front, seconds: 1.8 }]);

  /* ---- round */
  function start() {
    if (isPassage(s.kind)) {
      phrases = true;
      return;
    }
    if (isModel(s.kind)) {
      models = true;
      return;
    }
    round = makeRound($state.snapshot(u), Math.random, ROUND, settings.focus ? needs(lib.rounds, s.kind) : undefined)
      .map((x) => (x.phrase ? { ...x, phrase: { ...x.phrase, lines: arrange(x.phrase, setup.mix, u.decoration ?? 'none', settings.synthVoice === 'ensemble') } } : x));
    back = [];
    answers = round.map(emptyAnswer);
    id = crypto.randomUUID();
    startedAt = new Date().toISOString();
    open(0);
  }
  function open(i: number) {
    at = i;
    slot = signsOf = 0;
    checked = front = plain = false;
    scrollTo(0, 0);
    if (round[i]) hear();
    else stopCadence();
  }
  function leave() {
    stopCadence();
    round = [];
  }

  function solve() {
    checked = true;
    const now = new Date().toISOString();
    const by = tally(round.slice(0, done).flatMap((x, i) => {
      const ok = check(x, answers[i], modulation).all, inverted = x.chords[0][0] % 12 !== degreePc(x.key, x.accepted[0][0]);
      return [{ id: x.key.minor ? 'minor' : 'major', ok }, ...(x.kind === 'chord' ? [{ id: inverted ? 'inverted' : 'root', ok }] : [])];
    }));
    saveRound({ id, kind: s.kind, level, startedAt, endedAt: now, updatedAt: now, of: round.length, n: done, ok: right, items: $state.snapshot(items) as HearingRound['items'], by });
    if (settings.focus && q && q.kind !== 'progression' && !result?.all) {
      const i = comeBack(round.map((x) => x.accepted[0][0]), at, back);
      if (i !== null) {
        back.push(i);
        round = round.with(i, again(q, $state.snapshot(u)));
      }
    }
  }

  /* a long press (or the right mouse button) offers the degree raised or lowered */
  const accidentals = $derived(u.kind === 'progression' && !!u.leaps);
  function press(d: number) {
    held = false;
    clearTimeout(timer);
    if (accidentals) timer = setTimeout(() => { held = true; signsOf = d; }, 400);
  }
  const release = () => clearTimeout(timer);
  function tap(d: number) {
    if (held) held = false;
    else choose(d);
  }

  function choose(d: number) {
    if (!q || !a) return;
    signsOf = 0;
    if (checked) {
      if (q.kind !== 'progression') hearOne(example(q, d));
      return;
    }
    a.degrees[slot] = d;
    if (q.kind !== 'progression') solve();
    else {
      const free = a.degrees.findIndex((x, i) => x === null && i > slot);
      slot = free >= 0 ? free : a.degrees.includes(null) ? a.degrees.indexOf(null) : Math.min(slot + 1, a.degrees.length - 1);
    }
  }

  /* ---- result: right answers and mix-ups per degree */
  const done = $derived(Math.min(round.length, at + (checked ? 1 : 0)));
  const right = $derived(round.slice(0, done).filter((x, i) => check(x, answers[i], modulation).all).length);
  const items = $derived(tally(round.slice(0, done).flatMap((x, i) => {
    const ok = check(x, answers[i], modulation).degrees;
    return x.accepted.map(([d], k) => ({ id: d, ok: ok[k], given: answers[i].degrees[k] }));
  })));
  function toggleSequence(x: SequenceId) {
    const have = ph.models.includes(x);
    if (have && ph.models.length <= 2) return;
    ph.models = have ? ph.models.filter((y) => y !== x) : [...ph.models, x];
  }
  function toggleModel(x: ModelId) {
    const have = m.models.includes(x);
    if (have && m.models.length <= 2) return;
    m.models = have ? m.models.filter((y) => y !== x) : [...m.models, x];
  }
  const secure = $derived(right >= round.length * 0.9);
  const more = $derived(secure && own ? nextDegree(s.degrees) : undefined);
  const next = $derived(secure ? harder(level, s.kind) : undefined);
  /** switch to the next level and go on */
  function raise() {
    if (next) settings.levels[s.kind] = next;
    saveSettings();
    start();
  }

  function toggle(d: number) {
    const have = s.degrees.includes(d);
    if (have && s.degrees.length <= 2) return;
    s.degrees = have ? s.degrees.filter((x) => x !== d) : [...s.degrees, d].sort((x, y) => x - y);
    saveSettings();
  }
</script>

{#snippet pick(label: string, options: { on: boolean; text: string; set: () => void; off?: boolean }[])}
  <div role="group" aria-label={label}>
    <span class="lbl">{label}</span>
    <div class="row">
      {#each options as o}
        <button class="chip" class:on={o.on} aria-pressed={o.on} disabled={o.off} onclick={() => { o.set(); saveSettings(); }}>{o.text}</button>
      {/each}
    </div>
  </div>
{/snippet}

{#if models}
  <ModelRound {setup} {level} speed={s.kind === 'speed'} onleave={() => (models = false)} />
{:else if phrases && s.kind === 'where'}
  <WhereRound {setup} {level} onleave={() => (phrases = false)} />
{:else if phrases}
  <PhraseRound {setup} {level} onleave={() => (phrases = false)} />
{:else if !round.length}
  <section class="card setup">
    <h2>{t('nav.hearing')}</h2>
    {@render pick(t('deg.kind'), KINDS.map((k) => ({ on: s.kind === k, text: t(`deg.kind.${k}`), set: () => (s.kind = k) })))}
    <p class="muted">{t(s.kind === 'phrase' ? 'phr.intro' : s.kind === 'where' ? 'where.intro' : s.kind === 'speed' ? 'speed.intro' : s.kind === 'model' ? 'mod.intro' : 'deg.intro')}</p>
    <div>
      {@render pick(t('lvl.title'), levelsOf(s.kind).map((x) => ({ on: level === x, text: t(`lvl.${x}`), set: () => (settings.levels[s.kind] = x) })))}
      {#if level !== 'own'}<p class="note">{t(`lvl.${s.kind}.${level}` as I18nKey)}</p>{/if}
    </div>
    <div>
      <label class="check"><input type="checkbox" bind:checked={settings.focus} onchange={saveSettings} />{t('focus')}</label>
      {#if settings.focus}<p class="note">{t(s.kind === 'progression' || isPassage(s.kind) ? 'focus.note' : 'focus.note.back')}</p>{/if}
    </div>
    {#if s.kind === 'progression' && level !== 'hard' && level !== 'expert'}
      <div>
        <label class="check"><input type="checkbox" bind:checked={s.leaps} onchange={saveSettings} />{t('deg.leaps')}</label>
        {#if s.leaps}<p class="note">{t('deg.leaps.note')}</p>{/if}
      </div>
    {/if}
    {#if own}
    {#if isModel(s.kind)}
      <div>
        {@render pick(t('mod.models'), MODELS.map((x) => ({ on: m.models.includes(x), text: t(`mod.${x}`), set: () => toggleModel(x) })))}
        <p class="note">{t(m.models.length === 2 ? 'mod.models.few' : 'mod.models.note')}</p>
      </div>
      <div>
        <label class="check"><input type="checkbox" bind:checked={m.hidden} onchange={saveSettings} />{t('mod.hidden')}</label>
        <p class="note">{t('mod.hidden.note')}</p>
      </div>
      {#if s.kind === 'model' && !m.hidden}<label class="check"><input type="checkbox" bind:checked={m.bass} onchange={saveSettings} />{t('mod.bass')}</label>{/if}
      {#if !m.hidden}<div>
        <label class="check"><input type="checkbox" bind:checked={m.lead} onchange={saveSettings} />{t('mod.lead')}</label>
        <p class="note">{t('mod.lead.note')}</p>
      </div>{/if}
      {@render pick(t('mod.tempo'), (Object.keys(TEMPI) as Tempo[]).map((x) => ({ on: m.tempo === x, text: t(`mod.tempo.${x}`), set: () => (m.tempo = x) })))}
    {:else if isPassage(s.kind)}
      {@render pick(t('phr.form'), FORMS.map((x) => ({ on: ph.form === x, text: t(`phr.form.${x}`), set: () => (ph.form = x) })))}
      <div>
        {@render pick(t('phr.decoration'), DECORATIONS.map((x) => ({ on: ph.decoration === x, text: t(`phr.decoration.${x}`), set: () => (ph.decoration = x) })))}
      </div>
      <div>
        {@render pick(t('phr.models'), SEQUENCES.map((x) => ({ on: ph.models.includes(x), text: t(`seq.${x}`), set: () => toggleSequence(x) })))}
        <p class="note">{t('phr.models.note')}</p>
      </div>
      <label class="check"><input type="checkbox" bind:checked={ph.four} onchange={saveSettings} />{t('phr.four')}</label>
      {#if ph.form !== 'solo'}
        <label class="check"><input type="checkbox" bind:checked={ph.ordinary} onchange={saveSettings} />{t('phr.ordinary')}</label>
        {#if s.kind === 'phrase'}<label class="check"><input type="checkbox" bind:checked={ph.whole} onchange={saveSettings} />{t('phr.whole')}</label>{/if}
      {/if}
      {@render pick(t('mod.tempo'), (Object.keys(TEMPI) as Tempo[]).map((x) => ({ on: ph.tempo === x, text: t(`mod.tempo.${x}`), set: () => (ph.tempo = x) })))}
    {:else}
    <div>
      {@render pick(t('deg.degrees'), ALL.map((d) => ({ on: s.degrees.includes(d), text: s.kind === 'bass' ? String(d) : ROMAN[d], set: () => toggle(d) })))}
      {#if s.degrees.length === 2}<p class="note">{t('deg.degrees.few')}</p>{/if}
    </div>
    {/if}
    <div>
      {@render pick(t('deg.mode'), MODES.map((m) => ({ on: s.mode === m, text: t(`deg.mode.${m}`), set: () => (s.mode = m) })))}
      {#if s.mode !== 'major' && !isPassage(s.kind)}<p class="note">{t(isModel(s.kind) ? 'mod.minor.note' : 'deg.minor.note')}</p>{/if}
    </div>
    {#if !isPassage(s.kind)}{@render pick(t('deg.key'), [false, true].map((n) => ({ on: s.newKey === n, text: t(n ? 'deg.key.new' : 'deg.key.same'), set: () => (s.newKey = n) })))}{/if}
    {#if s.kind === 'progression'}
      {@render pick(t('deg.length'), [3, 4, 5, 6].map((n) => ({ on: length === n, text: String(n), off: modulation && n < MIN_MODULATING, set: () => (s.length = n) })))}
      <div>
        <label class="check"><input type="checkbox" bind:checked={s.modulation} onchange={saveSettings} />{t('deg.modulation')}</label>
        {#if s.modulation}<p class="note">{t('deg.modulation.note')}</p>{/if}
      </div>
    {/if}
    {#if s.kind === 'chord' || s.kind === 'progression'}
      <label class="check"><input type="checkbox" bind:checked={s.inversions} onchange={saveSettings} />{t('deg.inversions')}</label>
      {#if s.kind === 'progression'}
        <label class="check"><input type="checkbox" bind:checked={s.sevenths} onchange={saveSettings} />{t('deg.sevenths')}</label>
        {@render pick(t('phr.decoration'), DECORATIONS.map((x) => ({ on: (s.decoration ?? 'none') === x, text: t(`phr.decoration.${x}`), set: () => (s.decoration = x) })))}
      {/if}
    {/if}
    {#if isModel(s.kind) || isPassage(s.kind)}
      <div>
        {#if settings.synthVoice === 'ensemble'}
          {@render pick(t('mix.continuo'), CONTINUOS.map((x) => ({ on: mix.continuo === x, text: t(`mix.continuo.${x}`), set: () => (mix.continuo = x) })))}
          {#if mix.continuo === 'viola' || mix.continuo === 'mixed'}<p class="note">{t(isPassage(s.kind) ? 'mix.continuo.note' : 'mix.continuo.note.model')}</p>{/if}
          <label class="check"><input type="checkbox" bind:checked={mix.bassoon} onchange={saveSettings} />{t(isPassage(s.kind) ? 'mix.bassoon' : 'mix.bassoon.model')}</label>
          {#if mix.bassoon && isPassage(s.kind)}<p class="note">{t('mix.bassoon.note')}</p>{/if}
        {/if}
      </div>
      <div>
        {@render pick(t('mix.bass'), BALANCES.map((x) => ({ on: mix.bass === x, text: t(`mix.bass.${x}`), set: () => (mix.bass = x) })))}
        {#if isPassage(s.kind) && mix.bass !== 'clear'}<p class="note">{t('mix.note')}</p>{/if}
        <label class="check"><input type="checkbox" bind:checked={mix.dynamics} onchange={saveSettings} />{t('mix.dynamics')}</label>
      </div>
    {/if}
    {/if}
    <div><span class="lbl">{t('deg.voice')}</span><VoicePicker label={t('deg.voice')} /></div>
    <button class="btn primary big" onclick={start}>{t('deg.start', { n: s.kind === 'phrase' ? PHRASES : ROUND })}</button>
  </section>
{:else if q && a}
  <section class="card task">
    <span class="muted">{t('deg.of', { i: at + 1, n: round.length })}</span>
    <div class="row">
      <button class="btn primary big" onclick={() => hear()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>{t('deg.play')}
      </button>
      <button class="btn big" onclick={() => hear(false)}>{t('deg.playOnly')}</button>
    </div>

    <h2>{t(`deg.ask.${q.kind}`)}</h2>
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
      <div class="keys" role="group" aria-label={t('deg.degrees')}>
        {#each choices as d}
          {@const given = checked && a.degrees[0] === d}
          <button class="key" class:good={checked && q.accepted[0].includes(d)} class:bad={given && !result?.all}
            aria-label={t('deg.degree', { d: name(d) })} onclick={() => tap(d)}
            onpointerdown={() => press(d)} onpointerup={release} onpointerleave={release} onpointercancel={release}
            oncontextmenu={(e) => { if (accidentals) { e.preventDefault(); release(); signsOf = d; } }}>{name(d)}</button>
        {/each}
      </div>
      {#if accidentals}
        {#if signsOf}
          <div class="keys signs" role="group" aria-label={t('deg.signs')}>
            {#each [LOWERED + signsOf, signsOf, RAISED + signsOf] as d (d)}
              <button class="key" aria-label={t('deg.degree', { d: name(d) })} onclick={() => choose(d)}>{name(d)}</button>
            {/each}
          </div>
        {:else}<p class="note">{t('deg.signs.note')}</p>{/if}
      {/if}
    {/if}
    {#if modulation && !checked}
      <div role="group" aria-label={t('deg.mod.ask')}>
        <span class="lbl">{t('deg.mod.ask')}</span>
        <div class="row">
          {#each [0, ...targets(q.key)] as d}
            <button class="chip" class:on={a.target === d} aria-pressed={a.target === d} onclick={() => (a.target = d)}>{d ? t('deg.mod.to', { d: ROMAN[d] }) : t('deg.mod.no')}</button>
          {/each}
        </div>
      </div>
    {/if}

    {#if checked && result}
      <div class="feedback" role="status">
        <strong class:goodText={result.all} class:badText={!result.all}>
          {result.all ? t('deg.right') : q.kind === 'progression' ? t('deg.wrong.progression') : t('deg.wrong', { d: name(q.accepted[0][0]) })}
        </strong>
        {#if q.kind === 'progression'}
          <span>{t('deg.solution', { list: q.accepted.map((x) => x.map(name).join('=')).join(' – ') })}</span>
          {#if q.chordDegrees}<span class="muted">{t('deg.sol.chords', { list: q.chordDegrees.map((x) => x.applied ? `(V${FIGURES[x.shape]})` : x.borrowed ? `iv${FIGURES[x.shape]}` : x.degrees.map((d) => ROMAN[d] + FIGURES[x.shape]).join('=')).join(' – ') })}</span>{/if}
          {#if modulation}
            <span>{q.target ? t('deg.sol.mod', { d: ROMAN[q.target], key: q.phrase ? spelledKeyName(q.phrase.end) : keyName(targetKey(q.key, q.target)) }) : t('deg.sol.stay')}</span>
          {/if}
        {/if}
        <span class="muted small">{t(q.kind === 'progression' ? 'deg.compare.progression' : 'deg.compare')}</span>
      </div>
      {#if q.phrase}<PhraseScore p={q.phrase} decorated={!!u.decoration && u.decoration !== 'none'} beat={paceOf(u)} onswitch={() => hear(false)} bind:plain bind:front />
      {:else if q.kind === 'chord'}<label class="check"><input type="checkbox" bind:checked={front} onchange={() => hear(false)} />{t('mix.front')}</label>{/if}
      <button class="btn primary big" onclick={() => open(at + 1)}>{t(at + 1 < round.length ? 'deg.next' : 'deg.finish')}</button>
    {:else if q.kind === 'progression'}
      <button class="btn primary big" disabled={!complete} onclick={solve}>{t('deg.check')}</button>
    {/if}
  </section>
  <button class="btn" onclick={leave}>{t('deg.change')}</button>
{:else}
  <section class="card task">
    <h2>{t('deg.result', { ok: right, n: round.length })}</h2>
    <div>
      <h3>{t('deg.per')}</h3>
      <ul>
        {#each items as row (row.id)}
          <li><strong>{itemName(s.kind, row.id)}</strong><span>{row.ok}/{row.n}</span>
            <span class="muted small">{mixedText(s.kind, row)}</span></li>
        {/each}
      </ul>
    </div>
    {#if next}<p>{t('lvl.suggest', { level: t(`lvl.${next}`) })}</p>{/if}
    {#if more}<p>{t('deg.suggest', { d: s.kind === 'bass' ? more : ROMAN[more] })}</p>{/if}
    <div class="row">
      {#if more}<button class="btn primary big" onclick={() => { toggle(more); start(); }}>{t('deg.add', { d: s.kind === 'bass' ? more : ROMAN[more] })}</button>{/if}
      {#if next}<button class="btn primary big" onclick={raise}>{t('lvl.next', { level: t(`lvl.${next}`) })}</button>{/if}
      <button class="btn big" class:primary={!more && !next} onclick={start}>{t('deg.again')}</button>
      <button class="btn big" onclick={leave}>{t('deg.change')}</button>
    </div>
  </section>
{/if}

<style>
  h2 { margin: 0; font-size: 20px; }
  h3 { margin: 0 0 6px; font-size: 16px; }
  p { margin: 0; }
  .setup, .task { max-width: 640px; margin: 0 auto 14px; display: flex; flex-direction: column; gap: 16px; }
  .task + .btn { display: flex; margin: 0 auto; }
  .lbl { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  .note { font-size: 13px; color: var(--muted); margin-top: 6px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
  .check input { width: 20px; height: 20px; accent-color: var(--accent); flex: none; }
  .btn svg { width: 24px; height: 24px; fill: currentColor; }
  .keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 8px; }
  .signs { grid-template-columns: repeat(3, 1fr); padding: 8px; border: 1px solid var(--line); border-radius: 14px; }
  .key { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: manipulation; }
  .key, .slot { font: inherit; font-size: 22px; font-weight: 600; color: var(--text); background: var(--surface-2); border: 2px solid transparent; border-radius: 12px; min-height: 64px; cursor: pointer; padding: 0; }
  .slots { display: flex; gap: 8px; }
  .slot { flex: 1; min-width: 0; background: none; border-color: var(--line); }
  .slot.on { border-color: var(--accent); }
  .good { border-color: var(--good); color: var(--good); }
  .bad { border-color: var(--bad); color: var(--bad); }
  .goodText { color: var(--good); }
  .badText { color: var(--bad); }
  .feedback { display: flex; flex-direction: column; gap: 4px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: 40px 48px 1fr; padding: 8px 0; align-items: baseline; }
  li + li { border-top: 1px solid var(--line); }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
</style>
