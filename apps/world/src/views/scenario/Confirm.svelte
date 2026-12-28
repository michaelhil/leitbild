<script lang="ts">
  /** A button for what is not lightly taken back: it asks once, and says what is lost. The dots say beforehand that it asks. */
  const { label, loses, does }: { readonly label: string; readonly loses: string; readonly does: () => unknown } = $props()
  let asks = $state(false)
</script>

{#if asks}
  <span role="group" aria-label={label}>{loses} <button type="button" onclick={() => { asks = false; void does() }}>{label}</button> <button type="button" onclick={() => { asks = false }}>No</button></span>
{:else}<button type="button" onclick={() => { asks = true }}>{label} …</button>{/if}
