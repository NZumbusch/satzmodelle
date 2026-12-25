<script lang="ts">
  // One attempt: how it went, its recording next to task and original, and a rating if it has none yet.
  import { onMount } from 'svelte';
  import Compare from './practice/Compare.svelte';
  import Rating from './practice/Rating.svelte';
  import { durationMin, isHidden, lockedUntil, outcome, rate } from '../lib/attempt';
  import { attemptById, removeRecording, saveAttempt } from '../lib/attempts.svelte';
  import { ask } from '../lib/dialog.svelte';
  import { categoryName, pieceName } from '../lib/labels';
  import { isPracticable } from '../lib/library';
  import { startSession } from '../lib/practice.svelte';
  import { go, lib, settings, t } from '../lib/state.svelte';

  let { id }: { id: string } = $props();

  const a = $derived(attemptById(id));
  const m = $derived(a ? lib.byId.get(a.modelId) : undefined);
  const out = $derived(a ? outcome(a) : 'abandoned');
  const dur = $derived(a ? durationMin(a) : null);
  /** the piece was not solved: opening the page must not give it away */
  const solved = $derived(!!a && (a.state === 'submitted' || a.state === 'rated'));

  let now = $state(new Date());
  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 30000);
    return () => clearInterval(timer);
  });

  const hints = $derived(!a || !a.hintCount ? t('att.none') : a.hints ? a.hints.map((h) => t(`hint.${h}`)).join(', ') : String(a.hintCount));
  const conditions = $derived(a ? [
    a.conditions.plays ? t('att.cond.plays', { n: a.conditions.plays }) : '',
    a.conditions.timerMin ? t('att.cond.timer', { n: a.conditions.timerMin }) : '',
  ].filter(Boolean).join(', ') : '');

  async function again() {
    await startSession({ kind: 'free', ids: [m!.id] });
    go({ name: 'practice' });
  }
  async function remove(rid: string) {
    if (await ask({ text: t('rec.delete.confirm'), ok: 'common.delete', danger: true })) await removeRecording(rid);
  }
</script>

{#if a && isHidden(a, now)}
  <section class="card"><p class="muted">🔒 {t('hist.hidden', { t: lockedUntil(a)!.toLocaleTimeString(settings.lang, { hour: '2-digit', minute: '2-digit' }) })}</p></section>
{:else if a}
  <div class="detail">
    <section class="card">
      <div class="head">
        <div>
          <p class="muted small">{categoryName(a)}</p>
          <h2>{pieceName(a)}</h2>
        </div>
        <div class="row">
          {#if m && isPracticable(m)}<button class="btn" onclick={again}>{t('att.again')}</button>{/if}
          {#if m}<button class="btn" onclick={() => go({ name: 'model', id: m.id })}>{t('att.openPiece')}</button>{/if}
        </div>
      </div>
      <dl>
        <div><dt>{t('att.result')}</dt><dd class={out}>{a.gaveUp ? t('hist.out.gaveUp') : t(`hist.out.${out}`)}</dd></div>
        <div><dt>{t('att.when')}</dt><dd>{new Date(a.startedAt).toLocaleString(settings.lang, { dateStyle: 'medium', timeStyle: 'short' })}{dur === null ? '' : ` · ${dur ? t('hist.minutes', { n: dur }) : t('hist.minutes0')}`}</dd></div>
        <div><dt>{t('hint.title')}</dt><dd>{hints}</dd></div>
        <div><dt>{t('att.takes')}</dt><dd>{a.takeCount || t('att.none')}</dd></div>
        {#if a.playCount}<div><dt>{t('att.plays')}</dt><dd>{a.playCount}</dd></div>{/if}
        <div><dt>{t('att.kind')}</dt><dd>{t(`kind.${a.kind}`)}{#if conditions}: {conditions}{/if}</dd></div>
      </dl>
      {#if a.state === 'submitted'}
        <p class="ask">{t('att.rateNow')}</p>
        <Rating attempt={a} onrate={(r) => saveAttempt(rate($state.snapshot(a), r))} />
      {/if}
    </section>
    {#if m && solved}
      {#key a.recordingIds.join()}<Compare {m} attempt={a} />{/key}
      {#if a.recordingIds.length}
        <div class="row">{#each a.recordingIds as rid (rid)}<button class="btn bad" onclick={() => remove(rid)}>{t('rec.delete')}</button>{/each}</div>
      {/if}
    {:else if !m}
      <section class="card"><p class="muted">{t('lib.missing.badge')}</p></section>
    {/if}
  </div>
{/if}

<style>
  .detail { display: flex; flex-direction: column; gap: 14px; }
  .head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
  h2 { margin: 2px 0; font-size: 20px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px 20px; margin: 14px 0 0; }
  dt { color: var(--muted); font-size: 13px; }
  dd { margin: 0; font-weight: 500; }
  dd.yes { color: var(--good); } dd.partly { color: var(--mid); } dd.no { color: var(--bad); } dd.submitted { color: var(--accent); }
  .ask { margin: 18px 0 8px; font-weight: 500; }
  .small { font-size: 13px; margin: 0; }
  .muted { color: var(--muted); }
</style>
