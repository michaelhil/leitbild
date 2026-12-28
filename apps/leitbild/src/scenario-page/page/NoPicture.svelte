<script lang="ts">
  /** The address says a picture from inside a vehicle, and the page that draws it is not let in here. */
  const { closes }: { readonly closes: () => void } = $props()
</script>

<p role="status">The picture from inside a vehicle is not let in on this server. <button type="button" onclick={closes}>Close</button></p>

<style>p { flex: 1 1 320px; } button { min-height: 28px; padding: 2px 10px; }</style>
