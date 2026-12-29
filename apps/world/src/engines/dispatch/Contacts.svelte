<script lang="ts">
  import { type Contact, contactInWords, type Said } from './seen.ts'
  import SideOf from './SideOf.svelte'

  /** What was found of others: each contact with its side, where that is known, what it is, and when it was last seen.
   *  Whoever sees two sides has two with one number, so the list goes by its order. */
  const { contacts, said, time }: { contacts: readonly Contact[]; said: Said; time: number } = $props()
</script>

<ul>
  {#each contacts as one}<li><b>Contact {one.number}</b> {#if one.side}<SideOf side={one.side} colour={one['side colour']} />{:else}<span>side not known</span>{/if} <span class="quiet">{contactInWords(one, said, time)}</span></li>
  {:else}<li class="quiet">Nothing found yet</li>{/each}
</ul>

<style>ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; max-height: 320px; margin: 0; padding: 0; overflow: auto; list-style: none; } li { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; overflow-wrap: anywhere; } span { font-variant-numeric: tabular-nums; }</style>
