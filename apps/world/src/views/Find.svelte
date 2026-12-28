<script lang="ts">
  import { type Found, findIn, kindsIn } from './finding.ts'
  import type { Reach } from './panel.ts'

  /** Finds a component among many: a field for words, what it is, and what was found. `picks`: what a press on one does. */
  const { reach, picks, label = 'Find', among, chosen }: {
    readonly reach: Pick<Reach, 'all' | 'definitions' | 'toMap'>; readonly picks: (name: string) => void; readonly label?: string
    /** Which may be found. Left out: everything that is seen. */
    readonly among?: (name: string) => boolean; readonly chosen?: string | undefined
  } = $props()
  let words = $state(''), kind = $state(''), troubled = $state(false)
  const kinds = $derived(kindsIn(reach.all, among)), { found, count } = $derived(findIn(reach.all, reach.definitions, { words, troubled, ...(kind === '' ? {} : { kind }), ...(among === undefined ? {} : { among }) }))
  const isSought = $derived(words.trim() !== '' || kind !== '' || troubled)
</script>

{#snippet toMap(one: Found)}{@const goes = reach.toMap?.(one.name)}{#if goes !== undefined}<button type="button" class="there" aria-label="Show {one.label} on the map" onclick={goes}>On the map</button>{/if}{/snippet}

<div class="find" role="search">
  <div class="fields">
    <label class="words">{label}<input type="search" bind:value={words} placeholder="A name, or a word like tripped" /></label>
    {#if kinds.length > 1}<label>Which<select bind:value={kind}><option value="">all</option>{#each kinds as [name, count] (name)}<option value={name}>{name} ({count})</option>{/each}</select></label>{/if}
  </div>
  <label class="only"><input type="checkbox" bind:checked={troubled} /> Only what is off or in alarm</label>
  {#if isSought}
    <p class="quiet" role="status">{count === 0 ? 'Nothing is called so.' : count > found.length ? `The first ${found.length} of ${count.toLocaleString('en-GB')}. Write more to find fewer.` : `${count} found.`}</p>
    {#if found.length > 0}<ul>{#each found as one (one.name)}<li><button type="button" aria-pressed={one.name === chosen} title={one.name} onclick={() => picks(one.name)}>{one.label} <span class="quiet">{one.kind}</span>{#if one.off !== undefined} <span class="off">{one.off}</span>{/if}</button>{@render toMap(one)}</li>{/each}</ul>{/if}
  {/if}
</div>

<style>
  .find { display: grid; gap: 6px; min-width: 0; } .fields { display: flex; flex-wrap: wrap; gap: 6px; } label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); } .words { flex: 1 1 160px; } .words input { width: 100%; }
  .only { display: flex; align-items: center; gap: 6px; } .only input { min-height: 0; } p { font-size: 12px; }
  ul { display: grid; gap: 2px; max-height: 300px; overflow: auto; list-style: none; } li { display: flex; gap: 4px; min-width: 0; } li button { min-height: 30px; padding: 3px 8px; text-align: left; } li button:first-child { flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere; }
  [aria-pressed='true'] { border-color: var(--accent); color: var(--accent); } .there { font-size: 12px; } .off { font-weight: 700; }
</style>
