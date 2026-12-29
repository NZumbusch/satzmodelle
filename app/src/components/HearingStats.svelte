<script lang="ts">
  import { RAISED } from '../lib/degrees';
  // Progress in listening: per exercise the last rounds, and which degrees or models get mixed up.
  import { itemName, mixedText, timeText } from '../lib/labels';
  import { KINDS, isModel } from '../lib/levels';
  import type { I18nKey } from '../lib/i18n';
  import { sum, type HearingRound } from '../lib/rounds';
  import { SITUATIONS, situations, weakSpots, type WeakSpot } from '../lib/weak';
  import { go, lib, saveSettings, settings, t } from '../lib/state.svelte';

  const LAST = 20, BARS = 12;
  const rows = $derived(KINDS.map((kind) => {
    const all = lib.rounds.filter((r) => r.kind === kind).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const rounds = all.slice(-LAST);
    const items = sum(rounds);
    // degrees in their order, models and sequences: the weakest first
    if (isModel(kind) || kind === 'phrase') items.sort((a, b) => a.ok / a.n - b.ok / b.n || b.n - a.n);
    return { kind, all, rounds, items, n: rounds.reduce((x, r) => x + r.n, 0), ok: rounds.reduce((x, r) => x + r.ok, 0) };
  }).filter((x) => x.all.length));
  const pct = (a: number, b: number) => Math.round((a / b) * 100);
  const spots = $derived(weakSpots(lib.rounds));
  const spotName = (x: WeakSpot) => (x.than ? t(`sit.${x.item.id}` as I18nKey) : itemName(x.kind, x.item.id));
  /** the situations of an exercise that can be compared */
  const compared = (rounds: HearingRound[]) => {
    const by = situations(rounds);
    return SITUATIONS.map((pair) => by.filter((x) => pair.includes(x.id))).filter((x) => x.length > 1)
      .map((pair) => pair.map((x) => t('weak.than', { name: t(`sit.${x.id}` as I18nKey), p: pct(x.ok, x.n) })).join(' · '));
  };
  function practise(x: WeakSpot) {
    settings.degrees.kind = x.kind;
    settings.levels[x.kind] = x.level;
    // the raised fourth degree only comes with the leaps
    if (x.kind === 'progression' && x.item.id === String(RAISED)) settings.degrees.leaps = true;
    settings.focus = true;
    saveSettings();
    go({ name: 'degrees' });
  }
  const day = (x: string) => new Date(x).toLocaleDateString(settings.lang, { day: 'numeric', month: 'numeric' });
</script>

{#if !rows.length}
  <section class="card empty">
    <p class="muted">{t('prog.hearing.empty')}</p>
    <button class="btn primary" onclick={() => go({ name: 'degrees' })}>{t('nav.hearing')}</button>
  </section>
{:else}
  <section class="card weak">
    <h2>{t('weak.title')}</h2>
    <p class="muted small">{t(spots.length ? 'weak.note' : 'weak.none')}</p>
    {#if spots.length}
      <ul>
        {#each spots as x (x.kind + x.item.id)}
          <li class="spot">
            <span><strong>{spotName(x)}</strong> <span class="muted">{t(`deg.kind.${x.kind}`)}</span>
              <span class="detail small">{t('weak.share', { p: pct(x.item.ok, x.item.n), ok: x.item.ok, n: x.item.n })}{#if x.than}{' · '}{t('weak.than', { name: t(`sit.${x.than.id}` as I18nKey), p: pct(x.than.ok, x.than.n) })}{:else if mixedText(x.kind, x.item, 2)}{' · '}{mixedText(x.kind, x.item, 2)}{/if}</span></span>
            <button class="btn" aria-label={t('weak.go.of', { name: spotName(x) })} onclick={() => practise(x)}>{t('weak.go')}</button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
  <div class="flow">
    {#each rows as x (x.kind)}
      <section class="card">
        <h2>{t(`deg.kind.${x.kind}`)} <span>{pct(x.ok, x.n)} %</span></h2>
        <p class="muted small">{t(x.all.length === 1 ? 'prog.rounds1' : 'prog.rounds', { n: x.rounds.length })}</p>
        {#if x.rounds.length > 1}
          {@const bars = x.rounds.slice(-BARS)}
          <div class="cols" role="img" aria-label={bars.map((r) => `${day(r.startedAt)}: ${pct(r.ok, r.n)} %`).join(', ')}>
            {#each bars as r (r.id)}<span title={`${day(r.startedAt)} · ${t(`lvl.${r.level}`)} · ${r.ok}/${r.n}`}><i style="height:{pct(r.ok, r.n)}%"></i></span>{/each}
          </div>
          <div class="axis"><span>{day(bars[0].startedAt)}</span><span>{day(bars[bars.length - 1].startedAt)}</span></div>
        {/if}
        {#if timeText(x.items)}<p class="small">{t('speed.trend', { list: x.rounds.slice(-6).map((r) => timeText(r.items) || '–').join(', ') })}</p>{/if}
        <ul>
          {#each x.items as i (i.id)}
            <li>
              <span class="line"><strong>{itemName(x.kind, i.id)}</strong><span class="n">{timeText([i]) ? `${timeText([i])} · ` : ''}{pct(i.ok, i.n)} % <span class="muted">({i.ok}/{i.n})</span></span></span>
              <span class="bar" aria-hidden="true"><i style="width:{pct(i.ok, i.n)}%"></i></span>
              {#if mixedText(x.kind, i)}<span class="muted small">{mixedText(x.kind, i)}</span>{/if}
            </li>
          {/each}
        </ul>
        {#each compared(x.rounds) as line}<p class="muted small sit">{line}</p>{/each}
      </section>
    {/each}
  </div>
{/if}

<style>
  .flow { columns: 2 440px; column-gap: 14px; }
  .flow > section { break-inside: avoid; display: inline-block; width: 100%; margin: 0 0 14px; }
  h2 { margin: 0; font-size: 17px; display: flex; justify-content: space-between; }
  .small { font-size: 13px; margin: 2px 0 0; }
  .muted { color: var(--muted); }
  .weak { margin-bottom: 14px; }
  .spot { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .detail { display: block; }
  .sit { margin-top: 10px; }
  .empty { max-width: 520px; margin: 40px auto; text-align: center; }
  ul { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
  .line { display: flex; justify-content: space-between; gap: 12px; }
  .n { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar { display: block; height: 6px; border-radius: 3px; background: var(--chart-new); overflow: hidden; margin: 5px 0 0; }
  .bar i { display: block; height: 100%; background: var(--accent); }
  .cols { display: flex; align-items: flex-end; gap: 4px; height: 72px; margin-top: 12px; border-bottom: 1px solid var(--line); }
  .cols span { flex: 1; height: 100%; display: flex; align-items: flex-end; }
  .cols i { display: block; width: 100%; min-height: 2px; background: var(--accent); border-radius: 4px 4px 0 0; }
  .axis { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); margin-top: 4px; }
</style>
