<script lang="ts">
  // Progress in listening. First the one question that matters, what to practise next; then each exercise in a line, its numbers on demand.
  import NextUp from './NextUp.svelte';
  import { itemName, mixedText, timeText } from '../lib/labels';
  import { isModel, type HearingKind } from '../lib/levels';
  import type { I18nKey } from '../lib/i18n';
  import { better, plan, standings } from '../lib/plan';
  import { sum, type HearingRound } from '../lib/rounds';
  import { SITUATIONS, situations } from '../lib/weak';
  import { go, lib, t, settings } from '../lib/state.svelte';

  const LAST = 20, BARS = 12;
  const next = $derived(plan(lib.rounds)), gained = $derived(better(lib.rounds).slice(0, 2)), rows = $derived(standings(lib.rounds));
  const pct = (a: number, b = 1) => Math.round((a / b) * 100);
  /** degrees in their order, models and sequences: the weakest first */
  const itemsOf = (kind: HearingKind, rounds: HearingRound[]) => {
    const items = sum(rounds.slice(0, LAST));
    return isModel(kind) || kind === 'galant' || kind === 'special' || kind === 'phrase' ? items.sort((a, b) => a.ok / a.n - b.ok / b.n || b.n - a.n) : items;
  };
  /** the situations of an exercise that can be compared */
  const compared = (rounds: HearingRound[]) => {
    const by = situations(rounds.slice(0, LAST));
    return SITUATIONS.map((pair) => by.filter((x) => pair.includes(x.id))).filter((x) => x.length > 1)
      .map((pair) => pair.map((x) => t('weak.than', { name: t(`sit.${x.id}` as I18nKey), p: pct(x.ok, x.n) })).join(' · '));
  };
  const day = (x: string) => new Date(x).toLocaleDateString(settings.lang, { day: 'numeric', month: 'numeric' });
</script>

{#if !lib.rounds.length}
  <section class="card empty">
    <p class="muted">{t('prog.hearing.empty')}</p>
    <button class="btn primary" onclick={() => go({ name: 'degrees' })}>{t('nav.hearing')}</button>
  </section>
{:else}
  <section class="card">
    <h2>{t('next.title')}</h2>
    {#if next.length}
      <ul class="plan">{#each next as x, i (x.drill.id + x.drill.kind)}<li><NextUp {x} first={!i} onstart={() => go({ name: 'degrees', drill: x.drill })} /></li>{/each}</ul>
    {:else}<p class="muted">{t('next.none')}</p>{/if}
    {#if gained.length}<p class="gained"><strong>{t('next.better')}</strong> {gained.map((x) => t('next.better.of', { name: t(`why.${x.id}`), before: pct(x.before), now: pct(x.now) })).join(', ')}</p>{/if}
  </section>

  <section class="card">
    <h2>{t('stand.title')}</h2>
    <p class="muted small">{t('stand.note')}</p>
    {#each rows as x (x.kind)}
      {@const bars = x.rounds.slice(0, BARS).reverse()}
      {@const items = itemsOf(x.kind, x.rounds)}
      <details class="stand" data-kind={x.kind}>
        <summary>
          <span class="name"><strong>{t(`deg.kind.${x.kind}`)}</strong> <span class="muted">{t(`lvl.${x.level}`)}</span></span>
          <span class="state"><i class={x.state} aria-hidden="true"></i>{t(`stats.level.${x.state}`)}</span>
          <span class="n">{pct(x.share)} %{#if x.trend}<span class="muted trend">{t(`stand.${x.trend}`)}</span>{/if}</span>
        </summary>
        <div class="more">
          {#if bars.length > 1}
            <div class="cols" role="img" aria-label={bars.map((r) => `${day(r.startedAt)}: ${pct(r.ok, r.n)} %`).join(', ')}>
              {#each bars as r (r.id)}<span title={`${day(r.startedAt)} · ${t(`lvl.${r.level}`)} · ${r.ok}/${r.n}`}><i style="height:{pct(r.ok, r.n)}%"></i></span>{/each}
            </div>
            <div class="axis"><span>{day(bars[0].startedAt)}</span><span>{t('stand.bars')}</span><span>{day(bars[bars.length - 1].startedAt)}</span></div>
          {/if}
          {#if timeText(items)}<p class="small">{t('speed.trend', { list: x.rounds.slice(0, 6).reverse().map((r) => timeText(r.items) || '–').join(', ') })}</p>{/if}
          <ul>
            {#each items as i (i.id)}
              <li>
                <span class="line"><strong>{itemName(x.kind, i.id)}</strong><span class="n">{timeText([i]) ? `${timeText([i])} · ` : ''}{t('stand.of', { ok: i.ok, n: i.n })}</span></span>
                {#if mixedText(x.kind, i)}<span class="muted small">{mixedText(x.kind, i)}</span>{/if}
              </li>
            {/each}
          </ul>
          {#each compared(x.rounds) as line}<p class="muted small">{line}</p>{/each}
        </div>
      </details>
    {/each}
  </section>
{/if}

<style>
  section { margin: 0 0 14px; max-width: 860px; }
  h2 { margin: 0; font-size: 18px; }
  p { margin: 6px 0 0; }
  .small { font-size: 13px; }
  .muted { color: var(--muted); }
  .empty { max-width: 520px; margin: 40px auto; text-align: center; }
  ul { list-style: none; margin: 0; padding: 0; }
  .plan li { padding: 14px 0; }
  .plan li + li { border-top: 1px solid var(--line); }
  .plan li:last-child { padding-bottom: 0; }
  .gained { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 14px; }
  .stand { border-top: 1px solid var(--line); }
  .stand:first-of-type { border-top: 0; margin-top: 6px; }
  summary { display: grid; grid-template-columns: 16px minmax(0, 1fr) 110px 130px; align-items: center; gap: 10px; min-height: 52px; cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::before { content: '›'; color: var(--muted); font-size: 20px; transition: transform .15s; }
  details[open] summary::before { transform: rotate(90deg); }
  .state { display: flex; align-items: center; gap: 7px; font-size: 14px; }
  .state i { width: 10px; height: 10px; border-radius: 5px; flex: none; }
  .secure { background: var(--chart-good); }
  .shaky { background: var(--chart-mid); }
  .insecure { background: var(--chart-bad); }
  .new { background: var(--chart-new); }
  .n { font-variant-numeric: tabular-nums; white-space: nowrap; }
  summary .n { text-align: right; }
  .trend { display: block; font-size: 12px; }
  @media (max-width: 520px) { summary { grid-template-columns: 12px minmax(0, 1fr) auto 74px; } .name .muted { display: block; font-size: 13px; } }
  .more { padding: 4px 0 18px 26px; }
  @media (max-width: 520px) { .more { padding-left: 0; } }
  .more ul { margin-top: 10px; }
  .more li { padding: 8px 0; }
  .more li + li { border-top: 1px solid var(--line); }
  .more li .small { display: block; }
  .line { display: flex; justify-content: space-between; gap: 12px; }
  .cols { display: flex; align-items: flex-end; gap: 4px; height: 64px; border-bottom: 1px solid var(--line); }
  .cols span { flex: 1; height: 100%; display: flex; align-items: flex-end; }
  .cols i { display: block; width: 100%; min-height: 2px; background: var(--accent); border-radius: 4px 4px 0 0; }
  .axis { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-top: 4px; }
</style>
