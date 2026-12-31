<script lang="ts">
  // One thing that is on or off: name at the left, switch at the right, explanation behind the question mark.
  import Info from './Info.svelte';

  let { label, info, checked = $bindable(false), onchange }: { label: string; info?: string; checked?: boolean; onchange?: (e: Event & { currentTarget: HTMLInputElement }) => void } = $props();
  const id = $props.id();
</script>

<div class="toggle">
  <Info about={label} text={info}><label for={id}>{label}</label><span></span><input {id} class="switch" type="checkbox" bind:checked {onchange} /></Info>
</div>

<style>
  .toggle :global(.why) { order: 1; }
  .toggle span { order: 2; flex: 1; }
  input { order: 3; }
  label { min-height: 44px; padding: 5px 0; display: flex; align-items: center; line-height: 1.3; cursor: pointer; }
</style>
