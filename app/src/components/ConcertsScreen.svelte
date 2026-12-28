<script lang="ts">
  import { runImport } from '../lib/importUi.svelte';
  import { go, lib, t } from '../lib/state.svelte';
</script>

{#if lib.loaded && !lib.concerts.length}
  <section class="card empty">
    <h2>{t('con.empty.title')}</h2>
    <p class="muted">{t('con.empty.text')}</p>
    <button class="btn primary" onclick={() => runImport('add')}>{t('con.import')}</button>
  </section>
{:else if lib.loaded}
  <section class="card">
    <ul>
      {#each lib.concerts as c (c.id)}
        {@const own = lib.dictations.filter((d) => d.concertId === c.id)}
        {@const done = own.filter((d) => d.endedAt && !d.aborted).length}
        <li>
          <button class="item" onclick={() => go({ name: 'concert', id: c.id })}>
            <span class="title">{c.composer ? `${c.composer}: ` : ''}{c.title}</span>
            <span class="badges">
              <span class="badge">{c.parts.length === 1 ? t('con.parts1') : t('con.parts', { n: c.parts.length })}</span>
              {#if own.some((d) => !d.endedAt)}<span class="badge warn">{t('con.running')}</span>{/if}
              <span class="badge">{done ? t('con.done', { n: done }) : t('con.new')}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
  <button class="btn" onclick={() => runImport('add')}>{t('con.import')}</button>
{/if}

<style>
  .empty { max-width: 520px; margin: 40px auto; text-align: center; display: flex; flex-direction: column; gap: 12px; align-items: center; }
  .empty h2, .empty p { margin: 0; }
  section { margin-bottom: 14px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li + li { border-top: 1px solid var(--line); }
  .item { width: 100%; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 12px; text-align: left;
    padding: 14px 8px; border: 0; background: none; color: inherit; font: inherit; border-radius: 8px; min-height: 52px; cursor: pointer; }
  @media (hover: hover) { .item:hover { background: var(--surface-2); } }
  .title { font-weight: 500; }
  .badges { display: flex; gap: 6px; flex-wrap: wrap; }
  .muted { color: var(--muted); }
</style>
