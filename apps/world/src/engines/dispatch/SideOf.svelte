<script lang="ts">
  /** The side something is of: its name, and before it the colour the scenario gives it. The colour never stands alone. */
  const { side, colour }: { side: string; colour?: string | undefined } = $props()
</script>

<span class="side">{#if colour !== undefined}<i style:background={colour} aria-hidden="true"></i>{/if}{side}</span>

<style>.side { display: inline-flex; align-items: center; gap: 4px; } i { flex: none; width: 10px; height: 10px; border-radius: 50%; }</style>
