<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import Overview from '../Overview.svelte'
  import { frequencyOf, happenedIn } from '../seen.ts'

  /** The desk of a grid: its frequency, always in sight, and below it how the grid is. */
  const given: PanelGiven = $props()
  const frequency = $derived(frequencyOf(given)), happened = $derived(happenedIn(given))
</script>

<div class="grid">
  <div class="frequency" data-band={frequency.band} title="The frequency of the largest island by its demand">
    <strong>{frequency.says}</strong>{#if frequency.band !== 'none'} <span>Hz</span>{/if}
    <p>{frequency.means}{#if frequency.change !== ''}, {frequency.change}{/if}</p>
    {#if happened.lowest !== undefined}<p><b>{happened.lowest}</b></p>{/if}
  </div>
  {#if happened.news !== undefined}<p role="status">Last: {happened.news}</p>{/if}
  <Overview {given} />
</div>

<style>
  .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; font-size: 13px; }
  .frequency { justify-self: start; padding: 4px 14px 6px; border: 2px solid var(--edge); border-left-width: 8px; border-radius: 6px; } strong { font-size: 34px; line-height: 1.15; font-variant-numeric: tabular-nums; } .frequency span { font-size: 16px; } p { font-variant-numeric: tabular-nums; }
  [data-band='in'] { border-color: #12805c; } [data-band='near'] { border-color: #e0a100; } [data-band='far'], [data-band='none'] { border-color: #d92d20; }
</style>
