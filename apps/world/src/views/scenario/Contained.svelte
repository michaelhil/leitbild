<script lang="ts">
  import type { Reach } from '../panel.ts'
  import Contained from './Contained.svelte'
  import { calledIn, definitionOf } from './shown.ts'

  /** Components by name, each with what it contains, which is drawn when it is opened: a scenario may hold thousands. */
  const { names, reach, chosen, outer = false }: { readonly names: readonly string[]; readonly reach: Reach; readonly chosen: string | undefined; /** Where the list begins: what lies far in is called by its whole name. */ readonly outer?: boolean } = $props()
  let turned = $state<Record<string, boolean>>({})
  const isOpen = (name: string): boolean => turned[name] ?? (outer && names.length === 1)
</script>

<ul>
  {#each names as name (name)}
    {@const held = reach.all.get(name)}
    {#if held !== undefined}
      <li>
        {#if held.contains.length > 0}<button type="button" class="opens" aria-expanded={isOpen(name)} aria-label="What {name} contains" onclick={() => { turned[name] = !isOpen(name) }}>{isOpen(name) ? '−' : '+'}</button>{:else}<span></span>{/if}
        <button type="button" class="name" aria-pressed={chosen === name} title={name} onclick={() => reach.choose(name)}>{outer && name.lastIndexOf('/') > 0 ? name : calledIn(held, definitionOf(held, reach.definitions))}</button>
        {#if isOpen(name)}<div><Contained names={held.contains} {reach} {chosen} /></div>{/if}
      </li>
    {/if}
  {/each}
</ul>

<style>
  ul { display: grid; gap: 2px; list-style: none; } li { display: grid; grid-template-columns: 26px minmax(0, 1fr); align-items: center; gap: 2px 4px; } div { grid-column: 2; }
  button { min-height: 26px; padding: 0 6px; } .name { justify-self: start; max-width: 100%; border-color: transparent; text-align: left; overflow-wrap: anywhere; }
  .name[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
</style>
