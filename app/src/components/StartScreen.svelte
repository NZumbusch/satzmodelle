<script lang="ts">
  // The three exercises, and what can be continued.
  import InstallHint from './InstallHint.svelte';
  import UpdateCard from './UpdateCard.svelte';
  import { activity } from '../lib/activity';
  import { DEFAULT_FILTER } from '../lib/library';
  import { canResume, practice } from '../lib/practice.svelte';
  import { remaining, srsPlan } from '../lib/session';
  import { styleOf } from '../lib/style';
  import { go, lib, settings, t, type Route } from '../lib/state.svelte';
  import { showBanner } from '../lib/updates.svelte';

  const running = $derived(activity([], [], lib.dictations.filter((d) => !d.endedAt && lib.concerts.some((c) => c.id === d.concertId))));
  const due = $derived(srsPlan(lib.models, lib.catMap, lib.attempts, DEFAULT_FILTER).due.length);
  const last = $derived([...lib.rounds].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1));
  const written = $derived(new Set(lib.dictations.filter((d) => d.endedAt && !d.aborted).map((d) => d.concertId)));
  const pieces = $derived(lib.concerts.filter((c) => styleOf(c) === settings.style)), done = $derived(pieces.filter((c) => written.has(c.id)).length);

  const cards = $derived<{ id: 'hearing' | 'replay' | 'concerts'; route: Route; status: string }[]>([
    { id: 'hearing', route: { name: 'degrees' },
      status: last ? t('home.hearing.last', { kind: t(`deg.kind.${last.kind}`), level: t(`lvl.${last.level}`), ok: last.ok, n: last.n }) : t('home.hearing.new') },
    { id: 'concerts', route: { name: 'concerts' },
      status: pieces.length ? t('home.concerts.status', { done, n: pieces.length }) : t('home.import') },
    ...(settings.style === 'classic' ? [] : [{ id: 'replay' as const, route: { name: 'replay' as const }, status: !lib.models.length ? t('home.import') : due ? t('home.replay.due', { n: due }) : t('home.replay.none') }]),
  ]);
</script>

{#if showBanner()}<UpdateCard banner />{/if}

{#if lib.loaded}
  <InstallHint />
  {#if !lib.models.length && !lib.concerts.length && !lib.rounds.length}
    <section class="welcome">
      <h2>{t('empty.title')}</h2>
      <p class="muted">{t('empty.text')}</p>
    </section>
  {/if}
  {#if canResume()}
    {@const s = practice.session!}
    {@const n = remaining(s)}
    <section class="card resume">
      <div>
        <h2>{t('start.resume.title')}</h2>
        <p class="muted">{t('nav.replay')} · {t(`kind.${s.kind}`)} · {n === 1 ? t('start.resume.n1') : t('start.resume.n', { n })}</p>
      </div>
      <button class="btn primary" onclick={() => go({ name: 'practice' })}>{t('start.resume')}</button>
    </section>
  {/if}
  {#each running as r (r.id)}
    {#if r.area === 'concerts'}
      <section class="card resume">
        <div>
          <h2>{t('home.dictation')}</h2>
          <p class="muted">{r.item.title}</p>
        </div>
        <button class="btn primary" aria-label={`${t('start.resume')}: ${r.item.title}`} onclick={() => go({ name: 'concert', id: r.item.concertId })}>{t('start.resume')}</button>
      </section>
    {/if}
  {/each}

  <div class="areas" style:--n={cards.length}>
    {#each cards as c (c.id)}
      <button class="card area" data-area={c.id} onclick={() => go(c.route)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {#if c.id === 'hearing'}<path d="M12 3a8 8 0 0 0-8 8v7a2 2 0 0 0 2 2h3v-8H6v-1a6 6 0 0 1 12 0v1h-3v8h3a2 2 0 0 0 2-2v-7a8 8 0 0 0-8-8z" />
          {:else if c.id === 'concerts'}<path d="M3 17.2V21h3.8L17.8 10 14 6.2zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0L15.2 5.1 19 8.9z" />
          {:else}<path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3a5.3 5.3 0 0 1-10.6 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z" />{/if}
        </svg>
        <span class="text">
          <span class="name">{t(`nav.${c.id}`)}</span>
          <span class="muted">{t(settings.style === 'classic' && c.id !== 'replay' ? `home.${c.id}.classic` : `home.${c.id}.desc`)}</span>
          <span class="status">{c.status}</span>
        </span>
      </button>
    {/each}
  </div>
{/if}

<style>
  h2 { margin: 0; font-size: 18px; }
  .welcome { max-width: 640px; margin: 8px 0 18px; }
  .welcome h2 { font-size: 22px; margin-bottom: 6px; }
  .welcome p { margin: 0; }
  .resume { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; border-color: var(--accent); }
  .resume p { margin: 2px 0 0; }
  .areas { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 14px; }
  .area { display: flex; flex-direction: column; gap: 14px; padding: 20px; text-align: left; font: inherit; color: inherit; cursor: pointer; }
  @media (hover: hover) { .area:hover { border-color: var(--accent); } }
  .area svg { width: 36px; height: 36px; fill: var(--accent); flex: none; }
  .text { display: flex; flex-direction: column; gap: 6px; flex: 1; }
  .name { font-size: 20px; font-weight: 600; }
  .status { font-size: 14px; color: var(--accent); margin-top: auto; padding-top: 6px; }
  .muted { color: var(--muted); line-height: 1.4; }
  @media (max-width: 760px) {
    .areas { grid-template-columns: 1fr; }
    .area { flex-direction: row; padding: 18px 16px; }
  }
</style>
