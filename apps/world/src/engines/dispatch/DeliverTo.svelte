<script lang="ts">
  import type { PanelGiven, Reach } from '../../views/panel.ts'
  import { deliveryOf, inDistance, sitesIn } from './deliver.ts'
  import type { Unit } from './seen.ts'

  /** Where one unit brings its load, and the sites it can be told to bring it to instead. */
  const { unit, units, given, request }: { unit: Unit; units: readonly Unit[]; given: PanelGiven; request: Reach['request'] } = $props()
  const delivery = $derived(deliveryOf(given, unit, sitesIn(units))), sites = $derived(given.may(unit.name, 'order') ? (delivery?.sites ?? []) : [])
  let asked = $state(false)
  const bring = async (requests: (typeof sites)[number]['requests']): Promise<void> => {
    asked = true
    try { for (const { action, sent } of requests) if (!(await request(unit.name, action, sent)).done) return } finally { asked = false }
  }
</script>

{#if delivery !== undefined && (delivery.to !== undefined || sites.length > 0)}
  <div role="group" aria-label="Where {unit.label} brings its load">
    <span>{unit.label} brings its load to {delivery.to ?? (unit.is['deliver-rule'] === 'nearest-accepting' ? 'the nearest site that takes it, unless one is named:' : 'no site yet:')}</span>
    {#each sites as { name, label, metres, requests } (name)}{#if label !== delivery.to}<button type="button" disabled={asked} onclick={() => { void bring(requests) }}>Deliver to {label}{#if metres !== undefined}, {inDistance(metres)} away{/if}</button>{/if}{/each}
  </div>
{/if}

<style>div { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; } span { flex-basis: 100%; overflow-wrap: anywhere; } button { min-height: 32px; white-space: normal; text-align: left; }</style>
