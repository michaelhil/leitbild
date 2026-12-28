<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import Rows from './Rows.svelte'
  import { balanceOf, islandRows, largestUnits, loadedMost, notServed, reservesOf, trippedIn } from './seen.ts'

  /** How the whole grid is now: its balance and reserves, what tripped, what is loaded most, what is not served, and its islands. */
  const { given }: { readonly given: PanelGiven } = $props()
  const grid = $derived(given.held.name), missing = $derived(notServed(given.all, grid)), islands = $derived(islandRows(given.all, grid)), tripped = $derived(trippedIn(given.all, grid))
</script>

<div class="overview">
  <section aria-label="Balance"><h3>Balance</h3><dl class="rows">{#each balanceOf(given.all, grid) as [says, is, wrong] (says)}<div><dt>{says}</dt><dd class:wrong>{is}</dd></div>{/each}</dl></section>
  <section aria-label="Reserves"><h3>Reserves for the frequency</h3>
    <table><thead><tr><th scope="col"></th><th scope="col">Given now</th><th scope="col">Held to give more</th><th scope="col">From abroad now</th></tr></thead>
      <tbody>{#each reservesOf(given.all, grid) as { label, gives, holds, abroad } (label)}<tr><th scope="row">{label}</th><td>{gives}</td><td>{holds}</td><td>{abroad}</td></tr>{/each}</tbody></table>
  </section>
  <section aria-label="Tripped"><h3>Tripped <span class="quiet">{tripped.length}</span></h3><div class="long"><Rows rows={tripped} {given} none="Nothing has tripped." /></div></section>
  {#if missing.count > 0}<section aria-label="Not served"><h3>Not served <span class="quiet">{missing.count}</span></h3><Rows rows={missing.rows} {given} none="" />{#if missing.count > missing.rows.length}<p class="quiet">These miss most.</p>{/if}</section>{/if}
  <section aria-label="Loaded most"><h3>Loaded most</h3><Rows rows={loadedMost(given.all, grid)} {given} none="No line carries anything." /></section>
  <section aria-label="Largest units"><h3>Units that give most</h3><Rows rows={largestUnits(given.all, grid)} {given} none="No unit runs." /></section>
  <section aria-label="Islands"><h3>Islands <span class="quiet">{islands.count}</span></h3><p class="quiet">The parts of the grid that turn together, each by one of its buses.</p><Rows rows={islands.rows} {given} none="None." />{#if islands.count > islands.rows.length}<p class="quiet">{islands.count - islands.rows.length} smaller ones are not listed.</p>{/if}</section>
</div>

<style>
  .overview { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 16px 20px; align-items: start; } section { display: grid; gap: 6px; min-width: 0; } h3 { font-size: 14px; } .long { max-height: 300px; overflow: auto; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; } th { color: var(--quiet); font-weight: 400; text-align: left; } thead th { font-size: 12px; vertical-align: bottom; } td, thead th:not(:first-child) { padding-left: 8px; text-align: right; } td { font-weight: 600; }
</style>
