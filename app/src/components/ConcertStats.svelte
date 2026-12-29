<script lang="ts">
  // Progress in dictation: concerts written, and with how many plays.
  import { concertProgress } from '../lib/activity';
  import { MISTAKES } from '../lib/concerts';
  import { go, lib, settings, t } from '../lib/state.svelte';

  const rows = $derived(concertProgress(lib.dictations, lib.concerts));
  const done = $derived(rows.reduce((n, x) => n + x.done.length, 0));
  const noted = $derived(rows.flatMap((x) => x.done).filter((d) => d.mistakes));
  const mistakes = $derived(MISTAKES.map((k) => ({ k, n: noted.reduce((n, d) => n + d.mistakes![k], 0) })).sort((a, b) => b.n - a.n));
  const most = $derived(Math.max(1, ...mistakes.map((x) => x.n)));
  const mean = (k: 'full' | 'parts') => {
    const x = rows.flatMap((r) => r.done).reduce((n, d) => n + d[k], 0) / done;
    return x.toFixed(1).replace('.', settings.lang === 'de' ? ',' : '.');
  };
  const day = (x: string) => new Date(x).toLocaleDateString(settings.lang, { day: 'numeric', month: 'short' });
</script>

{#if !rows.length}
  <section class="card empty">
    <p class="muted">{t('prog.concerts.empty')}</p>
    <button class="btn primary" onclick={() => go({ name: 'concerts' })}>{t('nav.concerts')}</button>
  </section>
{:else}
  <section class="tiles">
    <div class="tile"><span class="v">{rows.length}<small> / {Math.max(rows.length, lib.concerts.length)}</small></span><span class="k">{t('prog.concerts.written')}</span></div>
    <div class="tile"><span class="v">{done}</span><span class="k">{t('prog.concerts.done')}</span></div>
    <div class="tile"><span class="v">{mean('full')}</span><span class="k">{t('prog.concerts.full')}</span></div>
    <div class="tile"><span class="v">{mean('parts')}</span><span class="k">{t('prog.concerts.parts')}</span></div>
  </section>
  {#if noted.length}
    <section class="card">
      <h2>{t('err.title')}</h2>
      <p class="muted small">{t(noted.length === 1 ? 'err.of1' : 'err.of', { n: noted.length })}</p>
      <ul>
        {#each mistakes as x (x.k)}
          <li><span class="line"><span>{t(`err.${x.k}`)}</span><b>{x.n}</b></span><span class="bar" aria-hidden="true"><i style="width:{(x.n / most) * 100}%"></i></span></li>
        {/each}
      </ul>
    </section>
  {/if}
  {#each rows as x (x.id)}
    <section class="card">
      <h2>{x.title}</h2>
      <table>
        <thead><tr><th>{t('prog.col.date')}</th><th>{t('con.full')}</th><th>{t('con.sections')}</th>{#if noted.length}<th>{t('err.col')}</th>{/if}</tr></thead>
        <tbody>{#each x.done as d (d.at)}<tr><td>{day(d.at)}</td><td>{d.full}×</td><td>{d.parts}×</td>{#if noted.length}<td>{d.mistakes ? MISTAKES.reduce((n, k) => n + d.mistakes![k], 0) : '–'}</td>{/if}</tr>{/each}</tbody>
      </table>
    </section>
  {/each}
{/if}

<style>
  section { margin-bottom: 14px; }
  .empty { max-width: 520px; margin: 40px auto; text-align: center; }
  .muted { color: var(--muted); }
  h2 { margin: 0 0 6px; font-size: 17px; }
  .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  @media (max-width: 620px) { .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .tile { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; }
  .v { font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.15; }
  .v small { font-size: 15px; color: var(--muted); font-weight: 500; }
  .k { font-size: 13px; color: var(--muted); }
  .small { font-size: 13px; margin: 0 0 10px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .line { display: flex; justify-content: space-between; }
  .bar { display: block; height: 6px; border-radius: 3px; background: var(--chart-new); overflow: hidden; margin-top: 4px; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  table { width: 100%; max-width: 480px; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 500; font-size: 12px; color: var(--muted); padding: 4px 0; }
  td { padding: 6px 0; border-top: 1px solid var(--line); }
</style>
