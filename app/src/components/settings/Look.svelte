<script lang="ts">
  import Choice from '../Choice.svelte';
  import { saveSettings, settings, t } from '../../lib/state.svelte';
</script>

<Choice label={t('set.theme')} value={settings.theme} options={(['system', 'light', 'dark'] as const).map((x) => ({ id: x, text: t(`set.theme.${x}`) }))} onpick={(x) => { settings.theme = x; saveSettings(); }} />
<Choice label={t('set.language')} value={settings.lang} options={[{ id: 'de', text: 'Deutsch' }, { id: 'en', text: 'English' }] as const} onpick={(x) => { settings.lang = x; saveSettings(); }} />
