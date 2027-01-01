<script lang="ts">
  // One wrong answer in a sentence: what went wrong, and which note would have told it.
  import { degreeName } from '../lib/degrees';
  import type { Said } from '../lib/mistakes';
  import { relatedKey, spelledKeyName } from '../lib/phrases';
  import type { SpelledKey } from '../lib/sequences';
  import { t } from '../lib/state.svelte';

  let { said, home, to }: { said: Said; home: SpelledKey; /** the key reached, as a step of the home key */ to: number } = $props();
  const old = $derived(said.keys?.[0] ?? home);
  const numbers = (x: number[]) => x.map(degreeName).join(' – ');
  const text = $derived.by(() => {
    const from = spelledKeyName(old), key = spelledKeyName(said.keys?.[1] ?? (to ? relatedKey(home, to) : home)), i = said.at + 1;
    switch (said.id) {
      case 'oldkey': return t('say.oldkey', { from, key, old: numbers(said.from!), new: numbers(said.to!) });
      case 'missed': return t('say.missed', { key });
      case 'wronggoal': case 'quality': return t(`say.${said.id}`, { key });
      case 'early': case 'late': case 'one': return t(`say.${said.id}`, { i, from, key });
      case 'staying': return t('say.staying', { from });
      case 'shifted': return t(said.by! > 0 ? 'say.shifted.up' : 'say.shifted.down', { i, n: Math.abs(said.by!) });
      case 'chordtone': return t('say.chordtone');
      case 'sign': return t('say.sign');
      default: return '';
    }
  });
</script>

{#if text}<span class="said">{text}{#if said.sign}{' '}{t('say.sign.note', { note: said.sign.note, i: said.sign.at + 1, from: spelledKeyName(old) })}{/if}</span>{/if}

<style>
  .said { border-left: 3px solid var(--accent); padding-left: 10px; }
</style>
