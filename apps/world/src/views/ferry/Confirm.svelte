<script lang="ts">
  /** A button for what cannot be taken back: it asks once more, and says what is lost. */
  const { label, loses, does }: { readonly label: string; readonly loses: string; readonly does: () => unknown } = $props()
  let asks = $state(false)
</script>

{#if asks}
  <span role="group" aria-label={label}>{loses} <button type="button" onclick={() => { asks = false; void does() }}>{label}</button> <button type="button" onclick={() => { asks = false }}>No</button></span>
{:else}<button type="button" onclick={() => { asks = true }}>{label}</button>{/if}
