<script module lang="ts">
  /** The signs of the navigation, one path each. */
  export const ICONS = {
    hearing: 'M12 3a8 8 0 0 0-8 8v7a2 2 0 0 0 2 2h3v-8H6v-1a6 6 0 0 1 12 0v1h-3v8h3a2 2 0 0 0 2-2v-7a8 8 0 0 0-8-8z',
    concerts: 'M3 17.2V21h3.8L17.8 10 14 6.2zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0L15.2 5.1 19 8.9z',
    replay: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3a5.3 5.3 0 0 1-10.6 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z',
    history: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zm0 2a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM11 7.5v5.2l3.9 2.3.9-1.5-3.1-1.8V7.5z',
    stats: 'M5 13h3v7H5zM10.5 8.5h3V20h-3zM16 4h3v16h-3z',
    settings: 'M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
    menu: 'M4 6.5h16v1.8H4zM4 11.1h16v1.8H4zM4 15.7h16v1.8H4z',
    back: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z',
    more: 'M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z',
  };
</script>

<script lang="ts">
  let { name }: { name: keyof typeof ICONS } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
