<script lang="ts">
  import type { Snippet } from 'svelte'
  import { LINES, isLong } from './long.ts'

  /** What may be long: by how high it stands in this column it is shown to a set height, with "Show all", and back. */
  const { children }: { readonly children: Snippet } = $props()
  let height = $state(0), all = $state(false), inner = $state<HTMLElement>(), outer = $state<HTMLElement>()
  // Read anew when the height is told: the size of the letters is the reader's.
  const line = $derived((void height, inner === undefined ? 0 : parseFloat(getComputedStyle(inner).lineHeight) || 0)), cuts = $derived(isLong(height, line))
  const turn = (): void => { all = !all; if (!all) outer?.scrollIntoView({ block: 'nearest' }) }
</script>

<div bind:this={outer} class:cut={cuts && !all} style:max-height={cuts && !all ? `${LINES * line}px` : undefined}><div class="inner" bind:this={inner} bind:offsetHeight={height}>{@render children()}</div></div>
{#if cuts}<button type="button" aria-expanded={all} onclick={turn}>{all ? 'Show less' : 'Show all'}</button>{/if}

<style>
  .inner { line-height: 1.45; display: grid; gap: 6px; } button { justify-self: start; margin-top: 4px; }
  .cut { overflow: hidden; mask-image: linear-gradient(#000 calc(100% - 3em), transparent); }
</style>
