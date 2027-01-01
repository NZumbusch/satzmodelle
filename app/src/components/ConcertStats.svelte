<script lang="ts">
  // Progress in dictation: what goes wrong most and how to practise it, then every concerto with its dictations.
  import { concertProgress } from '../lib/activity';
  import { MISTAKES, type Mistakes } from '../lib/concerts';
  import type { Drill } from '../lib/levels';
  import { plan } from '../lib/plan';
  import { go, lib, settings, t } from '../lib/state.svelte';

  const RECENT = 3;
  /** each mistake with the listening exercise that is about the same */
  const PRACTISE: Record<keyof Mistakes, string> = { model: 'passmodels', key: 'missed', bass: 'passbass' };
  const rows = $derived(concertProgress(lib.dictations, lib.concerts));
  const all = $derived(rows.flatMap((x) => x.done).sort((a, b) => b.at.localeCompare(a.at)));
  const noted = $derived(all.filter((d) => d.mistakes).slice(0, RECENT));
  const mistakes = $derived(MISTAKES.map((k) => ({ k, n: noted.reduce((n, d) => n + d.mistakes![k], 0) })).sort((a, b) => b.n - a.n));
  const mean = $derived((all.reduce((n, d) => n + d.full, 0) / Math.max(1, all.length)).toFixed(1).replace('.', settings.lang === 'de' ? ',' : '.'));
  const day = (x: string) => new Date(x).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' });
  const count = (m: Mistakes | undefined) => (m ? MISTAKES.reduce((n, k) => n + m[k], 0) : null);

  /** what is known from listening makes the round fit better */
  function practise(k: keyof Mistakes) {
    const id = PRACTISE[k], known = plan(lib.rounds, 20).find((x) => x.drill.id === id)?.drill;
    const drill: Drill = known ?? { id, kind: k === 'model' ? 'phrase' : k === 'key' ? 'goal' : 'progression', level: settings.levels[k === 'model' ? 'phrase' : k === 'key' ? 'goal' : 'progression'], pairs: [] };
    go({ name: 'degrees', drill });
  }
</script>

{#if !rows.length}
  <section class="card empty">
    <p class="muted">{t('prog.concerts.empty')}</p>
    <button class="btn primary" onclick={() => go({ name: 'concerts' })}>{t('nav.concerts')}</button>
  </section>
{:else}
  <section class="card">
    <h2>{t('next.title')}</h2>
    {#if noted.length && mistakes[0].n}
      <p class="muted small">{t(noted.length === 1 ? 'err.of1' : 'err.of', { n: noted.length })}</p>
      <ul>
        {#each mistakes.filter((x) => x.n) as x, i (x.k)}
          <li><span><strong>{t(`err.${x.k}`)}</strong> <span class="muted">{x.n}×</span></span>
            <button class="btn" class:primary={!i} aria-label={t('next.go.of', { name: t(`err.${x.k}`) })} onclick={() => practise(x.k)}>{t('next.go')}</button></li>
        {/each}
      </ul>
    {:else}<p class="muted">{t(noted.length ? 'prog.concerts.clean' : 'prog.concerts.note')}</p>{/if}
  </section>
  <section class="card">
    <h2>{t('prog.concerts.title', { n: rows.length, all: Math.max(rows.length, lib.concerts.length) })}</h2>
    <p class="muted small">{t('prog.concerts.sum', { n: all.length, full: mean })}</p>
    <div class="scroll"><table>
      <thead><tr><th>{t('prog.col.concert')}</th><th>{t('prog.col.date')}</th><th class="n">{t('prog.col.plays')}</th><th class="n">{t('err.col')}</th></tr></thead>
      <tbody>
        {#each rows as x (x.id)}{#each x.done as d, i (d.at)}
          <tr class:same={i > 0}><td>{i ? '' : x.title}</td><td>{day(d.at)}</td><td class="n">{d.full} + {d.parts}</td><td class="n">{d.missed ?? count(d.mistakes) ?? '–'}</td></tr>
        {/each}{/each}
      </tbody>
    </table></div>
    <p class="muted small">{t('prog.plays.note')}</p>
  </section>
{/if}

<style>
  section { margin-bottom: 14px; max-width: 860px; }
  .empty { max-width: 520px; margin: 40px auto; text-align: center; }
  .muted { color: var(--muted); }
  h2 { margin: 0; font-size: 18px; }
  p { margin: 6px 0 0; }
  .small { font-size: 13px; }
  ul { list-style: none; margin: 8px 0 0; padding: 0; }
  li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; }
  li + li { border-top: 1px solid var(--line); }
  .scroll { overflow-x: auto; margin-top: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 500; font-size: 12px; color: var(--muted); padding: 4px 8px 4px 0; }
  td { padding: 9px 8px 9px 0; border-top: 1px solid var(--line); white-space: nowrap; }
  td:first-child { white-space: normal; }
  .same td:first-child { border-top: 0; }
  .n { text-align: right; padding-right: 0; }
</style>
