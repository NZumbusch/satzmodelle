<script lang="ts">
  // The one dialog of the app (see lib/dialog.svelte.ts).
  import { answer, dialog } from '../lib/dialog.svelte';
  import { t } from '../lib/state.svelte';

  let el: HTMLDialogElement | undefined = $state();
  $effect(() => { if (dialog.question) el?.showModal(); });
</script>

{#if dialog.question}
  {@const q = dialog.question}
  <dialog bind:this={el} class="card" oncancel={(e) => { e.preventDefault(); answer(false); }}>
    <form onsubmit={(e) => { e.preventDefault(); answer(true); }}>
      {#if q.input !== undefined}
        <!-- svelte-ignore a11y_autofocus -->
        <label>{q.text}<input type="text" bind:value={dialog.value} autofocus /></label>
      {:else}
        <p>{q.text}</p>
      {/if}
      <div class="row">
        <button type="button" class="btn" onclick={() => answer(false)}>{t(q.cancel ?? 'common.cancel')}</button>
        <button type="submit" class="btn" class:primary={!q.danger} class:bad={q.danger}>{t(q.ok)}</button>
      </div>
    </form>
  </dialog>
{/if}

<style>
  dialog { max-width: min(440px, calc(100vw - 32px)); width: 100%; color: var(--text); box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3); }
  dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
  form { display: flex; flex-direction: column; gap: 18px; }
  p { margin: 0; }
  label { display: flex; flex-direction: column; gap: 6px; outline: none; }
  .row { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
</style>
