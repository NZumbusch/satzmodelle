<script lang="ts">
  import { runImport } from '../lib/importUi.svelte';
  import { STYLES, styleOf } from '../lib/style';
  import { go, lib, saveSettings, settings, t } from '../lib/state.svelte';

  const own = $derived(lib.concerts.filter((c) => styleOf(c) === settings.style));
  /** pieces of another style, so that nobody misses what was imported */
  const others = $derived(STYLES.filter((x) => x !== settings.style).map((x) => ({ x, n: lib.concerts.filter((c) => styleOf(c) === x).length })).filter((o) => o.n));
  const groups = $derived([
    { title: 'mv.list.dictation' as const, list: own.filter((c) => !c.analysis) }, { title: 'mv.list' as const, list: own.filter((c) => c.analysis) },
  ].filter((g) => g.list.length));
</script>

{#if lib.loaded && !own.length}
  <section class="card empty">
    <h2>{t('con.empty.title')}</h2>
    <p class="muted">{t(settings.style === 'classic' ? 'con.empty.classic' : 'con.empty.text')}</p>
    <button class="btn primary" onclick={() => runImport('add')}>{t('con.import')}</button>
  </section>
{:else if lib.loaded}
  {#each groups as g (g.title)}
    <section class="card">
      {#if groups.length > 1}<h2>{t(g.title)}</h2>{/if}
      <ul>
        {#each g.list as c (c.id)}
          {@const tries = lib.dictations.filter((d) => d.concertId === c.id)}
          {@const done = tries.filter((d) => d.endedAt && !d.aborted).length}
          <li>
            <button class="item" onclick={() => go({ name: 'concert', id: c.id })}>
              <span class="title">{c.composer ? `${c.composer}: ` : ''}{c.title}</span>
              <span class="badges">
                {#if !c.analysis}<span class="badge">{c.parts.length === 1 ? t('con.parts1') : t('con.parts', { n: c.parts.length })}</span>{/if}
                {#if tries.some((d) => !d.endedAt)}<span class="badge warn">{t('con.running')}</span>{/if}
                <span class="badge">{done ? t(c.analysis ? 'mv.done' : 'con.done', { n: done }) : t('con.new')}</span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
  <button class="btn" onclick={() => runImport('add')}>{t('con.import')}</button>
{/if}
{#if lib.loaded}{#each others as o (o.x)}<button class="link" onclick={() => { settings.style = o.x; saveSettings(); }}>{t(o.n === 1 ? 'style.more1' : 'style.more', { n: o.n, style: t(`style.${o.x}`) })}</button>{/each}{/if}

<style>
  .link { display: block; min-height: 44px; margin: 6px auto 0; padding: 0 8px; border: 0; background: none; color: var(--muted); font: inherit; font-size: 14px; text-decoration: underline; cursor: pointer; }
  .empty { max-width: 520px; margin: 40px auto; text-align: center; display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .empty h2, .empty p { margin: 0; }
  section { margin-bottom: 14px; }
  h2 { margin: 0 0 4px; font-size: 17px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li + li { border-top: 1px solid var(--line); }
  .item { width: 100%; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 12px; text-align: left;
    padding: 14px 8px; border: 0; background: none; color: inherit; font: inherit; border-radius: 8px; min-height: 52px; cursor: pointer; }
  @media (hover: hover) { .item:hover { background: var(--surface-2); } }
  .title { font-weight: 500; }
  .badges { display: flex; gap: 6px; flex-wrap: wrap; }
  .muted { color: var(--muted); }
</style>
