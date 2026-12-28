<script lang="ts">
  import AttemptRow from '../AttemptRow.svelte';
  import { attemptById } from '../../lib/attempts.svelte';
  import { buildSession } from '../../lib/library';
  import { startSession } from '../../lib/practice.svelte';
  import { srsPlan } from '../../lib/session';
  import { continueSession } from '../../lib/srs';
  import { home, lib, settings, t } from '../../lib/state.svelte';
  import type { PracticeSession } from '../../lib/types';

  let { session }: { session: PracticeSession } = $props();

  const attempts = $derived(session.done.map(attemptById).filter((a) => !!a));
  const counts = $derived.by(() => {
    const c = { yes: 0, partly: 0, no: 0 };
    for (const a of attempts) if (a.state === 'rated' && a.rating) c[a.rating]++;
    return c;
  });
  /** spaced repetition: what continuing would bring now (due, then new, then the oldest) */
  const more = $derived(session.kind === 'today' ? continueSession(srsPlan(lib.models, lib.catMap, lib.attempts, settings.filter)) : null);

  const again = () => startSession({
    kind: session.kind, conditions: $state.snapshot(session.conditions), tempo: session.tempo,
    ids: buildSession(session.ids.map((i) => lib.byId.get(i)).filter((m) => !!m), settings.filter.order),
  });
</script>

<section class="card done">
  <h2>{session.kind === 'today' ? t('srs.doneToday') : t('practice.done')}</h2>
  <p>{t('practice.summary', counts)}</p>
  <div class="row">
    {#if more?.ids.length}
      <button class="btn primary" onclick={() => startSession({ kind: 'today', ids: more.ids })}>{t(`srs.continue.${more.kind}`, { n: more.ids.length })}</button>
    {:else if session.kind !== 'today'}
      <button class="btn primary" onclick={again}>{t('practice.again')}</button>
    {/if}
    <button class="btn" onclick={() => home('replay')}>{t('practice.end')}</button>
  </div>
</section>
{#if attempts.length}
  <section class="card">
    <ul>{#each attempts as a (a.id)}<li><AttemptRow attempt={a} /></li>{/each}</ul>
  </section>
{/if}

<style>
  .done { text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  h2, p { margin: 0; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  li:last-child { border-bottom: 0; }
</style>
