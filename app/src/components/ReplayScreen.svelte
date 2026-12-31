<script lang="ts">
  // Playing back by ear: three ways to start (today, own selection, exam), the running session, the library.
  import { MediaQuery } from 'svelte/reactivity';
  import Choice from './Choice.svelte';
  import Fold from './Fold.svelte';
  import Info from './Info.svelte';
  import Toggle from './Toggle.svelte';
  import { effectiveDifficulty, isPracticable, matchesFilter } from '../lib/library';
  import { attemptList } from '../lib/attempts.svelte';
  import { runImport } from '../lib/importUi.svelte';
  import { canResume, practice, startSession } from '../lib/practice.svelte';
  import { pickSession, recentlyAbandoned, remaining, srsPlan } from '../lib/session';
  import { NEW_PER_SESSION, continueSession, todaysSession } from '../lib/srs';
  import { lib, settings, saveSettings as save, t, go } from '../lib/state.svelte';
  import type { SessionKind, Tempo } from '../lib/types';

  const f = settings.filter;
  const ex = settings.exam;
  const KINDS: SessionKind[] = ['today', 'free', 'exam'];
  const TEMPOS: (Tempo | 'any')[] = ['any', 'slow', 'normal', 'fast'];

  const today = $derived(settings.start === 'today');
  const wide = new MediaQuery('min-width: 901px');
  /** what the closed part is set to */
  const chosen = $derived([f.diffMin === 1 && f.diffMax === 5 ? t('filter.level.all') : t('filter.level', { a: f.diffMin, b: f.diffMax }), f.tempo === 'any' ? t('filter.tempo.all') : t(`tempo.${f.tempo}`),
    ...(today ? [] : [...(f.practice === 'all' ? [] : [t(`filter.practice.${f.practice}`)]), t(`filter.order.${f.order}`)])].join(' · '));

  const practicable = $derived(lib.models.filter(isPracticable));
  const perCategory = $derived.by(() => {
    const m = new Map<string, number>();
    for (const x of practicable) if (f.warmups || x.kind !== 'warmup') m.set(x.category, (m.get(x.category) ?? 0) + 1);
    return m;
  });
  const cats = $derived(lib.categories.filter((c) => perCategory.has(c.id)));

  const plan = $derived(srsPlan(lib.models, lib.catMap, lib.attempts, f));
  const fresh = $derived(Math.min(plan.fresh.length, NEW_PER_SESSION));
  const matching = $derived(lib.models.filter((m) => matchesFilter(m, f, lib.catMap, lib.attempts.get(m.id))));
  const count = $derived(today
    ? plan.due.length + plan.fresh.length + plan.practised.length
    : settings.sessionSize ? Math.min(settings.sessionSize, matching.length) : matching.length);

  const isOn = (id: string) => !f.categories.length || f.categories.includes(id);
  function toggleCat(id: string) {
    const all = cats.map((c) => c.id);
    const sel = new Set(all.filter(isOn));
    if (sel.has(id)) sel.delete(id);
    else sel.add(id);
    f.categories = sel.size === all.length ? [] : sel.size ? [...sel] : ['__none__'];
    save();
  }
  function setAll(on: boolean) {
    f.categories = on ? [] : ['__none__'];
    save();
  }

  async function start() {
    const kind = settings.start;
    let ids: string[];
    if (today) {
      // today's reviews with a few new pieces; if nothing is due: continue with new / oldest
      ids = todaysSession(plan);
      if (!ids.length) ids = continueSession(plan).ids;
    } else ids = pickSession(matching, f.order, settings.sessionSize, recentlyAbandoned(attemptList()));
    if (!ids.length) return;
    await startSession({ kind, ids, tempo: f.tempo, ...(kind === 'exam' ? { conditions: $state.snapshot(ex) } : {}) });
    go({ name: 'practice' });
  }

  function diffRange(catId: string) {
    const ds = practicable.filter((m) => m.category === catId).map((m) => effectiveDifficulty(m, lib.catMap));
    const lo = Math.min(...ds), hi = Math.max(...ds);
    return lo === hi ? `${lo}` : `${lo}–${hi}`;
  }
</script>

{#snippet categories()}
  <div class="row">
    <button class="chip" onclick={() => setAll(true)}>{t('filter.all')}</button>
    <button class="chip" onclick={() => setAll(false)}>{t('filter.none')}</button>
  </div>
  <ul>
    {#each cats as c (c.id)}
      <li>
        <label class="cat" class:on={isOn(c.id)}>
          <input type="checkbox" checked={isOn(c.id)} onchange={() => toggleCat(c.id)} />
          <span class="cid">{c.id}</span>
          <span class="ctitle">{c.title}</span>
          <span class="cmeta">{perCategory.get(c.id)} · ★{diffRange(c.id)}</span>
        </label>
      </li>
    {/each}
  </ul>
{/snippet}

{#if lib.loaded && !lib.models.length}
  <section class="card empty">
    <h2>{t('replay.empty.title')}</h2>
    <p class="muted">{t('replay.empty.text')}</p>
    <button class="btn primary" onclick={() => runImport(lib.concerts.length ? 'add' : 'replace')}>{t('empty.import')}</button>
  </section>
{:else if lib.loaded}
  <div class="title">
    <h2>{t('nav.replay')}</h2>
    <button class="btn" onclick={() => go({ name: 'library' })}>{t('nav.library')}</button>
  </div>
  {#if canResume()}
    {@const s = practice.session!}
    {@const n = remaining(s)}
    <section class="card resume">
      <div>
        <h2>{t('start.resume.title')}</h2>
        <p class="muted">{t(`kind.${s.kind}`)} · {n === 1 ? t('start.resume.n1') : t('start.resume.n', { n })}</p>
      </div>
      <button class="btn primary" onclick={() => go({ name: 'practice' })}>{t('start.resume')}</button>
    </section>
  {/if}

  <div class="kinds" role="radiogroup" aria-label={t('filter.title')}>
    {#each KINDS as k}
      <button class="card kind" role="radio" aria-checked={settings.start === k} class:on={settings.start === k} onclick={() => { settings.start = k; save(); }}>
        <span class="kt">{t(`kind.${k}`)}</span>
      </button>
    {/each}
  </div>

  <div class="grid">
    {#if wide.current}
      <section class="card cats">
        <h2>{t('filter.categories')}</h2>
        {@render categories()}
      </section>
    {/if}

    <section class="card opts">
      <Info about={t(`kind.${settings.start}`)} text={t(`start.${settings.start}.desc`)} first={`start.${settings.start}`}><h2>{t(`kind.${settings.start}`)}</h2></Info>

      {#if !today}
        <Choice label={t('start.size')} value={settings.sessionSize} options={[5, 10, 20, 0].map((n) => ({ id: n, text: n ? String(n) : t('start.size.all') }))} onpick={(n) => { settings.sessionSize = n; save(); }} />
      {/if}
      {#if settings.start === 'exam'}
        <Choice label={t('exam.plays')} info={t('exam.plays.desc')} value={ex.plays} options={[1, 2, 3, 4, 5, 6, 0].map((n) => ({ id: n, text: n ? `${n}×` : '∞', say: n ? undefined : t('exam.plays.any') }))} onpick={(n) => { ex.plays = n; save(); }} />
        <Choice label={t('exam.timer')} info={t('exam.timer.desc')} value={ex.timerMin} options={[0, 2, 5, 10, 15, 20].map((n) => ({ id: n, text: n ? String(n) : t('exam.timer.none') }))} onpick={(n) => { ex.timerMin = n; save(); }} />
        {#if ex.timerMin}<Choice label={t('exam.timerAllow')} hidden value={ex.timerAllow} options={(['none', 'skeleton'] as const).map((x) => ({ id: x, text: t(`exam.timerAllow.${x}`) }))} onpick={(x) => { ex.timerAllow = x; save(); }} />{/if}
      {/if}

      {#if !wide.current}
        <Fold title={t('filter.categories')} value={f.categories.length ? t('filter.some', { n: cats.filter((c) => isOn(c.id)).length, all: cats.length }) : t('filter.all')}>{@render categories()}</Fold>
      {/if}
      <Fold title={t('filter.fold')} value={chosen}>
        <div>
          <span class="lbl">{t('filter.difficulty')}</span>
          <div class="row">
            <span class="muted">{t('filter.from')}</span>
            <select bind:value={f.diffMin} aria-label={t('filter.from')} onchange={() => { if (f.diffMax < f.diffMin) f.diffMax = f.diffMin; save(); }}>
              {#each [1, 2, 3, 4, 5] as d}<option value={d}>{d}</option>{/each}
            </select>
            <span class="muted">{t('filter.to')}</span>
            <select bind:value={f.diffMax} aria-label={t('filter.to')} onchange={() => { if (f.diffMin > f.diffMax) f.diffMin = f.diffMax; save(); }}>
              {#each [1, 2, 3, 4, 5] as d}<option value={d}>{d}</option>{/each}
            </select>
          </div>
        </div>
        <Choice label={t('filter.tempo')} value={f.tempo} options={TEMPOS.map((x) => ({ id: x, text: x === 'any' ? t('filter.tempo.any') : t(`tempo.${x}`) }))} onpick={(x) => { f.tempo = x; save(); }} />
        {#if !today}
          <Choice label={t('filter.practice')} value={f.practice} options={(['all', 'new', 'weak'] as const).map((x) => ({ id: x, text: t(`filter.practice.${x}`) }))} onpick={(x) => { f.practice = x; save(); }} />
          <Choice label={t('filter.order')} value={f.order} options={(['random', 'library'] as const).map((x) => ({ id: x, text: t(`filter.order.${x}`) }))} onpick={(x) => { f.order = x; save(); }} />
        {/if}
        <Toggle label={t('filter.warmups')} bind:checked={f.warmups} onchange={save} />
      </Fold>

      <div class="foot go">
        <span class="muted">
          {#if today}{plan.due.length || fresh ? t('filter.srsCount', { due: plan.due.length, fresh }) : t('filter.srsNothing')}
          {:else}{matching.length === 1 ? t('filter.count1') : t('filter.count', { n: matching.length })}{/if}
        </span>
        <button class="btn primary big" disabled={!count} onclick={start}>{settings.start === 'exam' ? t('start.go.exam') : t('filter.start')}</button>
      </div>
    </section>
  </div>
{/if}

<style>
  .title { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
  .resume { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; border-color: var(--accent); }
  .resume p { margin: 2px 0 0; }
  .kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
  .kind { text-align: center; font: inherit; color: inherit; cursor: pointer; }
  .kind.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
  .kind.on .kt { color: var(--accent); }
  .kt { font-weight: 600; font-size: 17px; }
  @media (max-width: 520px) { .kinds { gap: 6px; } .kind { padding: 12px 6px; } .kt { font-size: 15px; } }
  .grid { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 16px; align-items: start; }
  @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
  h2 { margin: 0; font-size: 18px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .cat { display: grid; grid-template-columns: auto auto 1fr auto; gap: 10px; align-items: center; padding: 10px; border-radius: 10px; cursor: pointer; min-height: 44px; }
  @media (hover: hover) { .cat:hover { background: var(--surface-2); } }
  .cat:not(.on) { opacity: 0.55; }
  .cat input { width: 20px; height: 20px; accent-color: var(--accent); }
  .cid { font-variant-numeric: tabular-nums; color: var(--muted); font-size: 14px; }
  .ctitle { font-weight: 500; }
  .cmeta { color: var(--muted); font-size: 13px; white-space: nowrap; }
  .opts { display: flex; flex-direction: column; gap: 16px; }
  .lbl { font-size: 13px; color: var(--muted); }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .go { flex-direction: column; }
  .go .btn { flex: none; }
  .cats { display: flex; flex-direction: column; gap: 10px; }
  .empty { max-width: 560px; margin: 40px auto; text-align: center; display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .muted { color: var(--muted); }
</style>
