<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import type { Row } from './seen.ts'

  /** Components in a list, each with one thing that is read of it: a press opens its card, and the map can go there. */
  const { rows, given, none }: { readonly rows: readonly Row[]; readonly given: PanelGiven; /** What is said where there is none. */ readonly none: string } = $props()
</script>

{#if rows.length === 0}<p class="quiet">{none}</p>
{:else}<ul>{#each rows as { name, label, says, wrong } (name)}{@const goes = given.toMap?.(name)}
  <li><button type="button" onclick={() => given.choose(name)}><span>{label}</span> <b class:wrong>{says}</b></button>{#if goes !== undefined}<button type="button" class="there" aria-label="Show {label} on the map" onclick={goes}>On the map</button>{/if}</li>
{/each}</ul>{/if}

<style>
  ul { display: grid; gap: 2px; list-style: none; } li { display: flex; gap: 4px; min-width: 0; } button { min-height: 30px; padding: 3px 8px; }
  li button:first-child { display: flex; flex: 1; flex-wrap: wrap; justify-content: space-between; gap: 2px 10px; min-width: 0; white-space: normal; text-align: left; overflow-wrap: anywhere; } li button > * { min-width: 0; } b { font-variant-numeric: tabular-nums; } .there { font-size: 12px; }
</style>
