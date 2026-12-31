<script lang="ts">
  // One mistake that is worth a round of its own: what it is, how often it happened, and how it is practised.
  import { kindOf } from '../lib/drills';
  import type { I18nKey } from '../lib/i18n';
  import { itemTitle, mixedText, pairNames } from '../lib/labels';
  import { isCause } from '../lib/mistakes';
  import type { Next } from '../lib/plan';
  import { t } from '../lib/state.svelte';

  let { x, first = false, onstart }: { x: Next; /** the one that matters most */ first?: boolean; onstart: () => void } = $props();
  const d = $derived(x.drill), kind = $derived(kindOf(d));
  const cause = $derived(isCause(d.id) ? d.id : null);
  const title = $derived(cause ? t(`why.${cause}`) : t('next.item', { name: itemTitle(x.kinds[0], d.id), kind: t(`deg.kind.${x.kinds[0]}`) }));
  const pair = $derived.by(() => {
    if (!cause) { const m = mixedText(x.kinds[0], x.item!, 2); return m && m[0].toUpperCase() + m.slice(1); }
    const [a, b] = d.pairs[0] ?? [];
    if (!a || a === 'home') return '';
    const [from, as] = pairNames(kind, a, b && b !== 'home' ? b : undefined);
    return as ? t('next.pair', { a: from, b: as }) : t('next.often', { a: from });
  });
</script>

<div class="next" class:first>
  <div>
    <h3>{title}</h3>
    <p class="muted">{t('next.count', { wrong: x.wrong, n: x.n, kind: x.kinds.slice(0, 2).map((k) => `«${t(`deg.kind.${k}`)}»`).join(', ') })}{#if pair}{' '}{pair}.{/if}</p>
    <p>{t(cause ? (`why.${cause}.how` as I18nKey) : 'next.item.how')}</p>
  </div>
  <button class="btn" class:primary={first} aria-label={t('next.go.of', { name: title })} onclick={onstart}>{t('next.go')}</button>
</div>

<style>
  .next { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  h3 { margin: 0; font-size: 16px; }
  p { margin: 4px 0 0; font-size: 14px; line-height: 1.4; }
  .muted { color: var(--muted); }
  .btn { flex: none; }
  @media (max-width: 520px) { .next { flex-direction: column; align-items: stretch; gap: 10px; } }
</style>
