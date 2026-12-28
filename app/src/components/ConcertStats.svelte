<script lang="ts">
  // Progress in dictation: concerts written, and with how many plays.
  import { concertProgress } from '../lib/activity';
  import { go, lib, settings, t } from '../lib/state.svelte';

  const rows = $derived(concertProgress(lib.dictations, lib.concerts));
  const done = $derived(rows.reduce((n, x) => n + x.done.length, 0));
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
  {#each rows as x (x.id)}
    <section class="card">
      <h2>{x.title}</h2>
      <table>
        <thead><tr><th>{t('prog.col.date')}</th><th>{t('con.full')}</th><th>{t('con.sections')}</th></tr></thead>
        <tbody>{#each x.done as d (d.at)}<tr><td>{day(d.at)}</td><td>{d.full}×</td><td>{d.parts}×</td></tr>{/each}</tbody>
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
  table { width: 100%; max-width: 480px; border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 500; font-size: 12px; color: var(--muted); padding: 4px 0; }
  td { padding: 6px 0; border-top: 1px solid var(--line); }
</style>
