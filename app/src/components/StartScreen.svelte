<script lang="ts">
  // Three ways to start (today, own selection, exam) and the session that can be continued.
  import UpdateCard from './UpdateCard.svelte';
  import { effectiveDifficulty, isPracticable, matchesFilter } from '../lib/library';
  import { attemptList } from '../lib/attempts.svelte';
  import { runImport } from '../lib/importUi.svelte';
  import { canResume, practice, startSession } from '../lib/practice.svelte';
  import { pickSession, recentlyAbandoned, remaining, srsPlan } from '../lib/session';
  import { NEW_PER_SESSION, continueSession, todaysSession } from '../lib/srs';
  import { lib, settings, saveSettings as save, t, go } from '../lib/state.svelte';
  import { showBanner } from '../lib/updates.svelte';
  import type { SessionKind, Tempo } from '../lib/types';

  const f = settings.filter;
  const ex = settings.exam;
  const KINDS: SessionKind[] = ['today', 'free', 'exam'];
  const TEMPOS: (Tempo | 'any')[] = ['any', 'slow', 'normal', 'fast'];

  const practicable = $derived(lib.models.filter(isPracticable));
  const perCategory = $derived.by(() => {
    const m = new Map<string, number>();
    for (const x of practicable) if (f.warmups || x.kind !== 'warmup') m.set(x.category, (m.get(x.category) ?? 0) + 1);
    return m;
  });
  const cats = $derived(lib.categories.filter((c) => perCategory.has(c.id)));
  const today = $derived(settings.start === 'today');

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

{#if showBanner()}<UpdateCard banner />{/if}

{#if lib.loaded && !lib.models.length}
  <section class="card empty">
    <h2>{t('empty.title')}</h2>
    <p class="muted">{t('empty.text')}</p>
    <button class="btn primary" onclick={() => go({ name: 'degrees' })}>{t('empty.degrees')}</button>
    <button class="btn" onclick={() => go({ name: 'concerts' })}>{t('empty.concerts')}</button>
    <button class="btn" onclick={() => runImport(lib.concerts.length ? 'add' : 'replace')}>{t('empty.import')}</button>
  </section>
{:else if lib.loaded}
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
        <span class="muted small">{t(`start.${k}.desc`)}</span>
      </button>
    {/each}
  </div>

  <div class="grid">
    <section class="card cats">
      <div class="head">
        <h2>{t('filter.categories')}</h2>
        <div class="row">
          <button class="chip" onclick={() => setAll(true)}>{t('filter.all')}</button>
          <button class="chip" onclick={() => setAll(false)}>{t('filter.none')}</button>
        </div>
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
    </section>

    <section class="card opts">
      <h2>{t(`kind.${settings.start}`)}</h2>

      <div class="field">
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

      <div class="field">
        <span class="lbl">{t('filter.tempo')}</span>
        <div class="row">
          {#each TEMPOS as tp}
            <button class="chip" class:on={f.tempo === tp} onclick={() => { f.tempo = tp; save(); }}>
              {tp === 'any' ? t('filter.tempo.any') : t(`tempo.${tp}`)}
            </button>
          {/each}
        </div>
      </div>

      {#if !today}
        <div class="field">
          <span class="lbl">{t('filter.practice')}</span>
          <div class="row">
            {#each ['all', 'new', 'weak'] as const as p}
              <button class="chip" class:on={f.practice === p} onclick={() => { f.practice = p; save(); }}>{t(`filter.practice.${p}`)}</button>
            {/each}
          </div>
        </div>

        <div class="field">
          <span class="lbl">{t('filter.order')}</span>
          <div class="row">
            {#each ['random', 'library'] as const as o}
              <button class="chip" class:on={f.order === o} onclick={() => { f.order = o; save(); }}>{t(`filter.order.${o}`)}</button>
            {/each}
          </div>
        </div>

        <div class="field">
          <span class="lbl">{t('start.size')}</span>
          <div class="row">
            {#each [5, 10, 20, 0] as n}
              <button class="chip" class:on={settings.sessionSize === n} onclick={() => { settings.sessionSize = n; save(); }}>{n || t('start.size.all')}</button>
            {/each}
          </div>
        </div>
      {/if}

      <label class="check">
        <input type="checkbox" bind:checked={f.warmups} onchange={save} />
        {t('filter.warmups')}
      </label>

      {#if settings.start === 'exam'}
        <div class="cond">
          <div class="field">
            <span class="lbl">{t('exam.plays')}</span>
            <div class="row">
              {#each [1, 2, 3, 4, 5, 6] as n}
                <button class="chip" class:on={ex.plays === n} onclick={() => { ex.plays = n; save(); }}>{n}×</button>
              {/each}
              <button class="chip" class:on={!ex.plays} onclick={() => { ex.plays = 0; save(); }}>{t('exam.plays.any')}</button>
            </div>
            {#if ex.plays}<span class="note">{t('exam.plays.desc')}</span>{/if}
          </div>
          <div class="field">
            <span class="lbl">{t('exam.timer')}</span>
            <div class="row">
              {#each [0, 2, 5, 10, 15, 20] as n}
                <button class="chip" class:on={ex.timerMin === n} onclick={() => { ex.timerMin = n; save(); }}>{n || t('exam.timer.none')}</button>
              {/each}
            </div>
            {#if ex.timerMin}
              <div class="row">
                {#each ['none', 'skeleton'] as const as a}
                  <button class="chip" class:on={ex.timerAllow === a} onclick={() => { ex.timerAllow = a; save(); }}>{t(`exam.timerAllow.${a}`)}</button>
                {/each}
              </div>
              <span class="note">{t('exam.timer.desc')}</span>
            {/if}
          </div>
        </div>
      {/if}

      <div class="go">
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
  .resume { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; border-color: var(--accent); }
  .resume p { margin: 2px 0 0; }
  .kinds { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
  .kind { display: flex; flex-direction: column; gap: 4px; text-align: left; font: inherit; color: inherit; cursor: pointer; }
  .kind.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
  .kind.on .kt { color: var(--accent); }
  .kt { font-weight: 600; font-size: 17px; }
  .small { font-size: 13px; line-height: 1.35; }
  @media (max-width: 520px) { .kinds { grid-template-columns: 1fr; gap: 6px; } .kind { padding: 10px 14px; } }
  .grid { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 16px; align-items: start; }
  @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } .opts { order: -1; } }
  h2 { margin: 0; font-size: 18px; }
  .head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .cat { display: grid; grid-template-columns: auto auto 1fr auto; gap: 10px; align-items: center; padding: 10px; border-radius: 10px; cursor: pointer; min-height: 44px; }
  @media (hover: hover) { .cat:hover { background: var(--surface-2); } }
  .cat:not(.on) { opacity: 0.55; }
  .cat input { width: 20px; height: 20px; accent-color: var(--accent); }
  .cid { font-variant-numeric: tabular-nums; color: var(--muted); font-size: 14px; }
  .ctitle { font-weight: 500; }
  .cmeta { color: var(--muted); font-size: 13px; white-space: nowrap; }
  .opts { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 72px; }
  @media (max-width: 900px) { .opts { position: static; } }
  .field { display: flex; flex-direction: column; gap: 6px; }
  .lbl { font-size: 13px; color: var(--muted); }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .check { display: flex; gap: 10px; align-items: center; min-height: 44px; }
  .check input { width: 20px; height: 20px; accent-color: var(--accent); }
  .cond { border-top: 1px solid var(--line); padding-top: 12px; display: flex; flex-direction: column; gap: 14px; }
  .note { font-size: 13px; color: var(--muted); line-height: 1.35; }
  .go { display: flex; flex-direction: column; gap: 8px; }
  .empty { max-width: 560px; margin: 40px auto; text-align: center; display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .muted { color: var(--muted); }
</style>
