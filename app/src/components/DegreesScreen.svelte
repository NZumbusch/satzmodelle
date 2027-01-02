<script lang="ts">
  // Listening: choose an exercise and a level, or go on with a round that was left. The rounds have their own files.
  import { setContext } from 'svelte';
  import Choice from './Choice.svelte';
  import DegreeRound from './DegreeRound.svelte';
  import Fold from './Fold.svelte';
  import GalantRound from './GalantRound.svelte';
  import GoalRound from './GoalRound.svelte';
  import Info from './Info.svelte';
  import ModelRound from './ModelRound.svelte';
  import PhraseRound from './PhraseRound.svelte';
  import type { DrillContext } from './RoundEnd.svelte';
  import Toggle from './Toggle.svelte';
  import PianoPicker from './PianoPicker.svelte';
  import VoicePicker from './VoicePicker.svelte';
  import WhereRound from './WhereRound.svelte';
  import { MIN_MODULATING, ROUND } from '../lib/degrees';
  import { DECORATIONS } from '../lib/diminution';
  import { drillSetup } from '../lib/drills';
  import type { I18nKey } from '../lib/i18n';
  import { isModel, isPassage, levelsOf, setupFor, type Drill, type HearingKind } from '../lib/levels';
  import { itemTitle } from '../lib/labels';
  import { BALANCES, CONTINUOS } from '../lib/mix';
  import { isCause } from '../lib/mistakes';
  import { FAMILIES, FAMILY_IDS, TEMPI, type ModelId, type Tempo } from '../lib/models';
  import { ROUND as PHRASES } from '../lib/phrases';
  import { dropRun, readRun, runAhead, type Run } from '../lib/running';
  import { MENU, STYLES, kindIn } from '../lib/style';
  import { SEQUENCES, type SequenceId } from '../lib/sequences';
  import { go, lib, nav, saveSettings, settings, t } from '../lib/state.svelte';

  let { aim, drill }: { /** a round at once */ aim?: SequenceId | 'modulation'; /** a round on one mistake at once */ drill?: Drill } = $props();
  const FORMS = ['tutti', 'solo', 'both'] as const;
  const MODES = ['major', 'minor', 'both'] as const;
  const ALL = [1, 2, 3, 4, 5, 6, 7];
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  const s = settings.degrees, m = settings.models, ph = settings.phrases, mix = settings.mix;
  const styled = (x: object) => ({ ...x, ...(settings.style === 'classic' ? { style: 'classic' } : {}) }) as Setup;
  // s, m, ph and mix are the own choice; a round runs on `setup`
  const level = $derived(settings.levels[s.kind]);
  const own = $derived(level === 'own');
  const length = $derived(s.modulation ? Math.max(MIN_MODULATING, s.length) : s.length);
  /** against the clock is a way to practise the Satzmodelle, with its own level and history */
  const shown = $derived<HearingKind>(s.kind === 'speed' ? 'model' : s.kind);

  // the own choice in groups; closed they say how they are set
  const folds = $state({ what: true, how: false, mix: false, sound: false });
  const tempo = $derived(isModel(s.kind) ? m : isPassage(s.kind) ? ph : null);
  const what = () => isModel(s.kind) ? t('own.fold.n', { n: m.models.length }) : isPassage(s.kind) ? `${t(`phr.form.${ph.form}`)} · ${t('own.fold.n', { n: ph.models.length })}`
    : `${t('deg.degrees')} ${s.degrees.map((d) => (s.kind === 'bass' ? d : ROMAN[d])).join(', ')}`;
  const how = () => [t(`deg.mode.${s.mode}`), ...(isPassage(s.kind) ? [] : [t(s.newKey ? 'deg.key.new' : 'deg.key.same')]), ...(tempo ? [t(`mod.tempo.${tempo.tempo}`)] : [])].join(' · ');

  type Setup = Parameters<typeof setupFor>[2];
  /** the round under way */
  let playing = $state.raw<{ kind: HearingKind; level: typeof level; setup: ReturnType<typeof setupFor>; run?: Run | null } | null>(null);
  /** a round of this style that was left; looked up again after each round */
  const left = $derived(playing ? null : runAhead(settings.style));
  // an exercise that the style does not have gives way to its neighbour
  $effect.pre(() => { const k = kindIn(settings.style, s.kind); if (k !== s.kind && !playing) { s.kind = k; saveSettings(); } });
  $effect(() => { nav.round = !!playing; return () => (nav.round = false); });
  // from the progress: a round that this style does not have brings its own style with it
  // svelte-ignore state_referenced_locally
  const wanted = drill?.kind ?? (aim && (aim === 'modulation' ? 'goal' : 'phrase'));
  if (wanted && kindIn(settings.style, wanted) !== wanted) { settings.style = STYLES.find((x) => kindIn(x, wanted) === wanted)!; saveSettings(); }
  // svelte-ignore state_referenced_locally
  if (aim) {
    const kind = aim === 'modulation' ? 'goal' as const : 'phrase' as const, base = setupFor(kind, 'medium', styled($state.snapshot({ degrees: s, models: m, phrases: ph, mix })));
    // the lament ends on the dominant of its own key, so no solo is made of it
    playing = { kind, level: 'medium', setup: aim === 'modulation' ? base : { ...base, phrases: { ...base.phrases, form: aim === 'lament' ? 'tutti' : 'both', models: [aim], ordinary: false } } };
  }
  // svelte-ignore state_referenced_locally
  if (drill) startDrill(drill);
  function startDrill(d: Drill) { playing = drillSetup($state.snapshot(d) as Drill, $state.snapshot(settings.levels), styled($state.snapshot({ degrees: s, models: m, phrases: ph, mix }))); }
  setContext<DrillContext>('drills', {
    now: () => playing?.setup.drill,
    start: startDrill,
    // back to where the mistake showed, in other surroundings
    normal: () => { const d = playing?.setup.drill; if (d) { s.kind = d.kind; saveSettings(); start(); } },
  });
  function start() { playing = { kind: s.kind, level, setup: setupFor(s.kind, level, styled($state.snapshot({ degrees: s, models: m, phrases: ph, mix }))) }; }
  function goOn() {
    const run = readRun(settings.style);
    // what cannot be read is not offered again
    if (!run) dropRun(settings.style);
    playing = run && { kind: run.kind, level: run.level, setup: run.setup, run };
  }
  function leave() { playing = null; }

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
  function toggleDegree(d: number) {
    const have = s.degrees.includes(d);
    if (have && s.degrees.length <= 2) return;
    s.degrees = have ? s.degrees.filter((x) => x !== d) : [...s.degrees, d].sort((x, y) => x - y);
  }
</script>

{#snippet pick(label: string, options: { on: boolean; text: string; set: () => void }[], hidden = false)}
  <div role="group" aria-label={label}>
    {#if !hidden}<span class="lbl">{label}</span>{/if}
    <div class="row">
      {#each options as o}
        <button class="chip" class:on={o.on} aria-pressed={o.on} onclick={() => { o.set(); saveSettings(); }}>{o.text}</button>
      {/each}
    </div>
  </div>
{/snippet}
{#snippet toggle(label: I18nKey, of: object, key: string, info?: I18nKey)}
  {@const on = of as Record<string, boolean>}
  <Toggle label={t(label)} info={info && t(info)} checked={!!on[key]} onchange={(e) => { on[key] = e.currentTarget.checked; saveSettings(); }} />
{/snippet}

{#if playing}
  {@const d = playing.setup.drill}
  {#if d}<p class="aim"><strong>{t('drill.now', { name: isCause(d.id) ? t(`why.${d.id}`) : itemTitle(d.kind, d.id) })}</strong> {t(isCause(d.id) ? (`why.${d.id}.how` as I18nKey) : 'next.item.how')}</p>{/if}
  {#key playing}
  {@const x = { setup: playing.setup, level: playing.level, run: playing.run, onleave: leave }}
  {#if isModel(playing.kind)}<ModelRound {...x} speed={playing.kind === 'speed'} />
  {:else if playing.kind === 'galant' || playing.kind === 'special'}<GalantRound {...x} kind={playing.kind} />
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
    {#each MENU[settings.style] as g (g.id)}
      <div role="group" aria-label={t(`deg.group.${g.id}`)}>
        {#if MENU[settings.style].length > 1}<span class="lbl">{t(`deg.group.${g.id}`)}</span>{/if}
        <div class="kinds" class:five={g.kinds.length === 5} style:--n={g.kinds.length} style:--few={g.kinds.length % 2 ? 3 : 2}>
          {#each g.kinds as k}<button class="kind" class:on={shown === k} aria-pressed={shown === k} onclick={() => { if (shown !== k) { s.kind = k; saveSettings(); } }}>{t(`deg.kind.${k}`)}</button>{/each}
        </div>
      </div>
    {/each}
    <Info about={t(`deg.kind.${s.kind}`)} text={t(s.kind === 'galant' ? 'gal.intro' : s.kind === 'special' ? 'spec.intro' : s.kind === 'goal' ? 'goal.intro' : s.kind === 'phrase' ? 'phr.intro' : s.kind === 'where' ? 'where.intro' : s.kind === 'speed' ? 'speed.intro' : s.kind === 'model' ? 'mod.intro' : 'deg.intro')}><p>{t(`deg.about.${s.kind}`)}</p></Info>
    <div>
      <Choice label={t('lvl.title')} value={level} options={levelsOf(s.kind).map((x) => ({ id: x, text: t(`lvl.${x}`) }))} onpick={(x) => { settings.levels[s.kind] = x; saveSettings(); }} />
      {#if level !== 'own'}<p class="note">{t(`lvl.${s.kind}.${level}` as I18nKey)}</p>{/if}
    </div>
    <div>
      {#if isModel(s.kind)}<Toggle label={t('speed.switch')} info={t('speed.intro')} checked={s.kind === 'speed'} onchange={(e) => { s.kind = e.currentTarget.checked ? 'speed' : 'model'; saveSettings(); }} />{/if}
      {#if s.kind === 'progression' && level !== 'hard' && level !== 'expert'}{@render toggle('deg.leaps', s, 'leaps', 'deg.leaps.note')}{/if}
      {@render toggle('focus', settings, 'focus', s.kind === 'progression' || isPassage(s.kind) ? 'focus.note' : 'focus.note.back')}
    </div>
    {#if own}
      <Fold title={t('own.fold.what')} value={what()} bind:open={folds.what}>
        {#if isModel(s.kind)}
          {#each FAMILY_IDS as f (f)}{@render pick(t(`mod.${f}`), FAMILIES[f].map((x) => ({ on: m.models.includes(x), text: t(`mod.${x}`), set: () => toggleModel(x) })))}{/each}
          {#if m.models.length === 2}<p class="note">{t('mod.models.few')}</p>{/if}
          <div>
            {@render toggle('mod.family.only', m, 'family', 'mod.family.only.note')}
            {@render toggle('mod.chromatic.also', m, 'chromatic', 'mod.chromatic.note')}
            {@render toggle('mod.hidden', m, 'hidden', 'mod.hidden.note')}
            {#if s.kind === 'model' && !m.hidden}{@render toggle('mod.bass', m, 'bass')}{/if}
            {#if !m.hidden}{@render toggle('mod.lead', m, 'lead', 'mod.lead.note')}{/if}
          </div>
        {:else if isPassage(s.kind)}
          <Choice label={t('phr.form')} value={ph.form} options={FORMS.map((x) => ({ id: x, text: t(`phr.form.${x}`) }))} onpick={(x) => { ph.form = x; saveSettings(); }} />
          <Choice label={t('phr.decoration')} value={ph.decoration} options={DECORATIONS.map((x) => ({ id: x, text: t(`phr.decoration.${x}`) }))} onpick={(x) => { ph.decoration = x; saveSettings(); }} />
          <Info about={t('phr.models')} text={t('phr.models.note')}><span class="lbl">{t('phr.models')}</span></Info>
          {@render pick(t('phr.models'), SEQUENCES.map((x) => ({ on: ph.models.includes(x), text: t(`seq.${x}`), set: () => toggleSequence(x) })), true)}
          <div>
            {@render toggle('phr.four', ph, 'four')}
            {#if s.kind === 'where'}{@render toggle('where.foreign', ph, 'foreign', 'where.foreign.note')}{/if}
            {#if ph.form !== 'solo'}
              {@render toggle('phr.ordinary', ph, 'ordinary')}
              {#if s.kind === 'phrase'}{@render toggle('phr.whole', ph, 'whole')}{/if}
            {/if}
          </div>
        {:else}
          {@render pick(t('deg.degrees'), ALL.map((d) => ({ on: s.degrees.includes(d), text: s.kind === 'bass' ? String(d) : ROMAN[d], set: () => toggleDegree(d) })))}
          {#if s.degrees.length === 2}<p class="note">{t('deg.degrees.few')}</p>{/if}
          {#if s.kind === 'progression'}
            <Choice label={t('deg.length')} value={length} options={[3, 4, 5, 6, 8].map((n) => ({ id: n, text: String(n), off: s.modulation && n < MIN_MODULATING }))} onpick={(n) => { s.length = n; saveSettings(); }} />
            <Choice label={t('phr.decoration')} value={s.decoration ?? 'none'} options={DECORATIONS.map((x) => ({ id: x, text: t(`phr.decoration.${x}`) }))} onpick={(x) => { s.decoration = x; saveSettings(); }} />
          {/if}
          {#if s.kind !== 'bass'}
            <div>
              {#if s.kind === 'progression'}{@render toggle('deg.modulation', s, 'modulation', 'deg.modulation.note')}{/if}
              {@render toggle('deg.inversions', s, 'inversions')}
              {#if s.kind === 'progression'}{@render toggle('deg.sevenths', s, 'sevenths')}{/if}
            </div>
          {/if}
        {/if}
      </Fold>
      <Fold title={t(isModel(s.kind) || isPassage(s.kind) ? 'own.fold.how' : 'own.fold.how.key')} value={how()} bind:open={folds.how}>
        <Choice label={t('deg.mode')} info={s.mode !== 'major' && !isPassage(s.kind) ? t(isModel(s.kind) ? 'mod.minor.note' : 'deg.minor.note') : undefined} value={s.mode} options={MODES.map((x) => ({ id: x, text: t(`deg.mode.${x}`) }))} onpick={(x) => { s.mode = x; saveSettings(); }} />
        {#if !isPassage(s.kind)}<Choice label={t('deg.key')} value={s.newKey ? 'new' : 'same'} options={(['same', 'new'] as const).map((x) => ({ id: x, text: t(`deg.key.${x}`) }))} onpick={(x) => { s.newKey = x === 'new'; saveSettings(); }} />{/if}
        {#if tempo}<Choice label={t('mod.tempo')} value={tempo.tempo} options={(Object.keys(TEMPI) as Tempo[]).map((x) => ({ id: x, text: t(`mod.tempo.${x}`) }))} onpick={(x) => { tempo.tempo = x; saveSettings(); }} />{/if}
      </Fold>
      {#if isModel(s.kind) || isPassage(s.kind)}
        <Fold title={t(settings.synthVoice === 'ensemble' ? 'own.fold.mix' : 'mix.bass')} value={t(`mix.bass.${mix.bass}`)} bind:open={folds.mix}>
          <Choice label={t('mix.bass')} info={isPassage(s.kind) ? t('mix.note') : undefined} value={mix.bass} options={BALANCES.map((x) => ({ id: x, text: t(`mix.bass.${x}`) }))} onpick={(x) => { mix.bass = x; saveSettings(); }} />
          {#if settings.synthVoice === 'ensemble'}
            <Choice label={t('mix.continuo')} info={t(isPassage(s.kind) ? 'mix.continuo.note' : 'mix.continuo.note.model')} value={mix.continuo} options={CONTINUOS.map((x) => ({ id: x, text: t(`mix.continuo.${x}`) }))} onpick={(x) => { mix.continuo = x; saveSettings(); }} />
          {/if}
          <div>
            {#if settings.synthVoice === 'ensemble'}{@render toggle(isPassage(s.kind) ? 'mix.bassoon' : 'mix.bassoon.model', mix, 'bassoon', isPassage(s.kind) ? 'mix.bassoon.note' : undefined)}{/if}
            {@render toggle('mix.dynamics', mix, 'dynamics', 'mix.dynamics.note')}
          </div>
        </Fold>
      {/if}
    {/if}
    <Fold title={t(s.kind === 'speed' ? 'set.fold.sound.once' : 'set.fold.sound')} value={[settings.style === 'classic' ? lib.sounds.find((x) => x.id === settings.piano)?.name ?? t('set.voice.piano') : t(`set.voice.${settings.synthVoice}`), ...(s.kind === 'speed' ? [] : [settings.plays ? t('play.max', { n: settings.plays }) : t('play.any')])].join(' · ')} bind:open={folds.sound}>
      {#if settings.style === 'baroque'}<div>
        <span class="lbl">{t('deg.voice')}</span><VoicePicker label={t('deg.voice')} />
        {#if isPassage(s.kind) && settings.synthVoice !== 'ensemble'}<p class="note">{t('voice.suggest')}</p>{/if}
      </div>{:else}<PianoPicker />{/if}
      {#if s.kind !== 'speed'}<Choice label={t('play.limit')} value={settings.plays} options={[0, 1, 2, 3, 4, 6].map((n) => ({ id: n, text: n ? `${n}×` : '∞', say: n ? undefined : t('con.any') }))} onpick={(n) => { settings.plays = n; saveSettings(); }} />{/if}
      <button class="btn" onclick={() => go({ name: 'settings', page: 'sound' })}>{t('set.more.sound')}</button>
    </Fold>
    <div class="foot"><button class="btn primary big" onclick={start}>{t('deg.start', { n: s.kind === 'phrase' ? PHRASES : ROUND })}</button></div>
  </section>
{/if}

<style>
  h2 { margin: 0; font-size: 20px; }
  p { margin: 0; }
  .aim { max-width: 640px; margin: 0 auto 12px; font-size: 14px; line-height: 1.4; }
  .lbl { display: block; font-size: 13px; color: var(--muted); margin-bottom: 6px; }
  .note { font-size: 13px; color: var(--muted); margin-top: 6px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .kinds { display: grid; grid-template-columns: repeat(var(--few), minmax(0, 1fr)); gap: 8px; }
  /* three, and two that share the second row */
  @media (max-width: 559px) { .five { grid-template-columns: repeat(6, minmax(0, 1fr)); } .five .kind { grid-column: span 2; } .five .kind:nth-child(n + 4) { grid-column: span 3; } }
  @media (min-width: 560px) { .kinds { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); } }
  .kind { min-height: 52px; padding: 6px 8px; border: 2px solid transparent; border-radius: 12px; background: var(--surface-2); color: var(--text); font: inherit; font-weight: 500; line-height: 1.2; cursor: pointer; }
  @media (max-width: 400px) { .kind { padding: 6px 2px; font-size: 15px; } }
  .kind.on { border-color: var(--accent); color: var(--accent); background: var(--surface); }
  .muted { color: var(--muted); }
  .setup, .left { max-width: 640px; margin: 0 auto 14px; }
  .setup { display: flex; flex-direction: column; gap: 16px; }
  .left { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .left div { display: flex; flex-direction: column; }
</style>
