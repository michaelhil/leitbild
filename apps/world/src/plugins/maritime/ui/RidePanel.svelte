<script lang="ts">
  import type { SurfacePanelProps } from '../../../ui/surface-panel-interaction.ts'
  import { vesselDataOf } from '../model.ts'
  import VesselView from './VesselView.svelte'

  const { objects, onClose }: SurfacePanelProps = $props()
  const vessels = $derived(objects.filter(object => vesselDataOf(object) !== undefined))
  let chosen = $state<string>()
  const vessel = $derived(vessels.find(object => object.id === chosen) ?? vessels[0])
</script>

<section class="panel" aria-label="Ride along">
  <header>
    <h2>Ride along{vessel === undefined ? '' : `: ${vessel.label}`}</h2>
    {#if vessels.length > 1}<label>Vessel <select value={vessel?.id} onchange={event => { chosen = event.currentTarget.value }}>{#each vessels as v (v.id)}<option value={v.id}>{v.label}</option>{/each}</select></label>{/if}
    <button type="button" onclick={onClose} aria-label="Close">×</button>
  </header>
  {#if vessel === undefined}<p>There is no vessel in this scene.</p>{:else}{#key vessel.id}<div class="body"><VesselView {vessel} /></div>{/key}{/if}
</section>

<style>
  .panel { position: absolute; z-index: 13; left: 16px; right: 16px; top: 16px; bottom: var(--launchers-clear, 88px); display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden; color: var(--text); background: var(--panel); border: 1px solid var(--border); border-radius: 8px; box-shadow: 0 18px 44px rgba(15, 23, 42, .18); font-size: 13px; }
  header { display: flex; align-items: center; gap: 12px; padding: 4px 4px 0 12px; } h2 { margin: 0; font-size: 16px; } p { margin: 0; padding: 12px; }
  .body { flex: 1 1 auto; min-height: 0; }
  select, button { min-height: 36px; padding: 4px 12px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; } button { margin-left: auto; min-width: 44px; min-height: 44px; border: 0; font-size: 18px; cursor: pointer; }
</style>
