<script lang="ts">
  // Listening: choose an exercise and a level, or go on with a round that was left. The rounds have their own files.
  import { setContext } from 'svelte';
  import DegreeRound from './DegreeRound.svelte';
  import GoalRound from './GoalRound.svelte';
  import ModelRound from './ModelRound.svelte';
  import PhraseRound from './PhraseRound.svelte';
  import type { DrillContext } from './RoundEnd.svelte';
  import VoicePicker from './VoicePicker.svelte';
  import WhereRound from './WhereRound.svelte';
  import { MIN_MODULATING, ROUND } from '../lib/degrees';
  import { DECORATIONS } from '../lib/diminution';
  import { drillSetup } from '../lib/drills';
  import type { I18nKey } from '../lib/i18n';
  import { GROUPS, isModel, isPassage, levelsOf, setupFor, type Drill, type HearingKind } from '../lib/levels';
  import { itemTitle } from '../lib/labels';
  import { BALANCES, CONTINUOS } from '../lib/mix';
  import { isCause } from '../lib/mistakes';
  import { FAMILIES, FAMILY_IDS, TEMPI, type ModelId, type Tempo } from '../lib/models';
  import { ROUND as PHRASES } from '../lib/phrases';
  import { readRun, runAhead, type Run } from '../lib/running';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { saveSettings, settings, t } from '../lib/state.svelte';

  let { aim, drill }: { /** a round at once */ aim?: SequenceId | 'modulation'; /** a round on one mistake at once */ drill?: Drill } = $props();
  const FORMS = ['tutti', 'solo', 'both'] as const;
  const MODES = ['major', 'minor', 'both'] as const;
  const ALL = [1, 2, 3, 4, 5, 6, 7];
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  const s = settings.degrees, m = settings.models, ph = settings.phrases, mix = settings.mix;
  // s, m, ph and mix are the own choice; a round runs on `setup`
  const level = $derived(settings.levels[s.kind]);
  const own = $derived(level === 'own');
  const length = $derived(s.modulation ? Math.max(MIN_MODULATING, s.length) : s.length);
  /** against the clock is a way to practise the Satzmodelle, with its own level and history */
  const shown = $derived<HearingKind>(s.kind === 'speed' ? 'model' : s.kind);

  type Setup = Parameters<typeof setupFor>[2];
  /** the round under way */
  let playing = $state.raw<{ kind: HearingKind; level: typeof level; setup: ReturnType<typeof setupFor>; run?: Run | null } | null>(null);
  let left = $state.raw(runAhead());
  // svelte-ignore state_referenced_locally
  if (aim) {
    const kind = aim === 'modulation' ? 'goal' as const : 'phrase' as const, base = setupFor(kind, 'medium', $state.snapshot({ degrees: s, models: m, phrases: ph, mix }) as Setup);
    // the lament ends on the dominant of its own key, so no solo is made of it
    playing = { kind, level: 'medium', setup: aim === 'modulation' ? base : { ...base, phrases: { ...base.phrases, form: aim === 'lament' ? 'tutti' : 'both', models: [aim], ordinary: false } } };
  }
  // svelte-ignore state_referenced_locally
  if (drill) startDrill(drill);
  function startDrill(d: Drill) { playing = drillSetup($state.snapshot(d) as Drill, $state.snapshot(settings.levels), $state.snapshot({ degrees: s, models: m, phrases: ph, mix }) as Setup); }
  setContext<DrillContext>('drills', {
    now: () => playing?.setup.drill,
    start: startDrill,
    // back to where the mistake showed, in other surroundings
    normal: () => { const d = playing?.setup.drill; if (d) { s.kind = d.kind; saveSettings(); start(); } },
  });
  function start() { playing = { kind: s.kind, level, setup: setupFor(s.kind, level, $state.snapshot({ degrees: s, models: m, phrases: ph, mix }) as Setup) }; }
  function goOn() {
    const run = readRun();
    if (run) playing = { kind: run.kind, level: run.level, setup: run.setup, run };
    else left = null;
  }
  function leave() {
    playing = null;
    left = runAhead();
  }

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
  function toggle(d: number) {
    const have = s.degrees.includes(d);
    if (have && s.degrees.length <= 2) return;
    s.degrees = have ? s.degrees.filter((x) => x !== d) : [...s.degrees, d].sort((x, y) => x - y);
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

{#if playing}
  {@const d = playing.setup.drill}
  {#if d}<p class="aim"><strong>{t('drill.now', { name: isCause(d.id) ? t(`why.${d.id}`) : itemTitle(d.kind, d.id) })}</strong> {t(isCause(d.id) ? (`why.${d.id}.how` as I18nKey) : 'next.item.how')}</p>{/if}
  {#key playing}
  {@const x = { setup: playing.setup, level: playing.level, run: playing.run, onleave: leave }}
  {#if isModel(playing.kind)}<ModelRound {...x} speed={playing.kind === 'speed'} />
  {:else if playing.kind === 'goal'}<GoalRound {...x} />
  {:else if playing.kind === 'where'}<WhereRound {...x} />
  {:else if playing.kind === 'phrase'}<PhraseRound {...x} />
  {:else}<DegreeRound {...x} />{/if}
  {/key}
{:else}
  {#if left}
    <section class="card left">
      <div><strong>{t('round.left')}</strong><span class="muted">{t(`deg.kind.${left.kind}`)}, {t(`lvl.${left.level}`)} · {t('deg.of', { i: Math.min(left.of, left.at + 1), n: left.of })}</span></div>
      <button class="btn primary" onclick={goOn}>{t('start.resume')}</button>
    </section>
  {/if}
  <section class="card setup">
    <h2>{t('nav.hearing')}</h2>
    {#each GROUPS as g (g.id)}
      {@render pick(t(`deg.group.${g.id}`), g.kinds.map((k) => ({ on: shown === k, text: t(`deg.kind.${k}`), set: () => { if (shown !== k) s.kind = k; } })))}
    {/each}
    <p class="muted">{t(s.kind === 'goal' ? 'goal.intro' : s.kind === 'phrase' ? 'phr.intro' : s.kind === 'where' ? 'where.intro' : s.kind === 'speed' ? 'speed.intro' : s.kind === 'model' ? 'mod.intro' : 'deg.intro')}</p>
    {#if isModel(s.kind)}<label class="check"><input type="checkbox" checked={s.kind === 'speed'} onchange={(e) => { s.kind = e.currentTarget.checked ? 'speed' : 'model'; saveSettings(); }} />{t('speed.switch')}</label>{/if}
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
        <span class="lbl">{t('mod.models')}</span>
        <div class="families">
          {#each FAMILY_IDS as f (f)}{@render pick(t(`mod.${f}`), FAMILIES[f].map((x) => ({ on: m.models.includes(x), text: t(`mod.${x}`), set: () => toggleModel(x) })))}{/each}
        </div>
        <p class="note">{t(m.models.length === 2 ? 'mod.models.few' : 'mod.models.note')}</p>
      </div>
      <div>
        <label class="check"><input type="checkbox" bind:checked={m.family} onchange={saveSettings} />{t('mod.family.only')}</label>
        <p class="note">{t('mod.family.only.note')}</p>
      </div>
      <div>
        <label class="check"><input type="checkbox" bind:checked={m.chromatic} onchange={saveSettings} />{t('mod.chromatic.also')}</label>
        <p class="note">{t('mod.chromatic.note')}</p>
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
      {#if s.kind === 'where'}
        <div>
          <label class="check"><input type="checkbox" bind:checked={ph.foreign} onchange={saveSettings} />{t('where.foreign')}</label>
          {#if ph.foreign}<p class="note">{t('where.foreign.note')}</p>{/if}
        </div>
      {/if}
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
      {@render pick(t('deg.length'), [3, 4, 5, 6].map((n) => ({ on: length === n, text: String(n), off: s.modulation && n < MIN_MODULATING, set: () => (s.length = n) })))}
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
    {#if s.kind !== 'speed'}{@render pick(t('play.limit'), [0, 1, 2, 3, 4, 6].map((n) => ({ on: settings.plays === n, text: n ? `${n}×` : t('con.any'), set: () => (settings.plays = n) })))}{/if}
    <div><span class="lbl">{t('deg.voice')}</span><VoicePicker label={t('deg.voice')} />
      {#if isPassage(s.kind) && settings.synthVoice !== 'ensemble'}<p class="note">{t('voice.suggest')}</p>{/if}</div>
    <button class="btn primary big" onclick={start}>{t('deg.start', { n: s.kind === 'phrase' ? PHRASES : ROUND })}</button>
  </section>
{/if}

<style>
  h2 { margin: 0; font-size: 20px; }
  p { margin: 0; }
  .aim { max-width: 640px; margin: 0 auto 12px; font-size: 14px; line-height: 1.4; }
  .lbl { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  .note { font-size: 13px; color: var(--muted); margin-top: 6px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .families { display: flex; flex-direction: column; gap: 10px; }
  .check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
  .check input { width: 20px; height: 20px; accent-color: var(--accent); flex: none; }
  .muted { color: var(--muted); }
  .setup, .left { max-width: 640px; margin: 0 auto 14px; }
  .setup { display: flex; flex-direction: column; gap: 16px; }
  .left { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .left div { display: flex; flex-direction: column; }
</style>
