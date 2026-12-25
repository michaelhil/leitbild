<script lang="ts">
  import type { SurfacePanelProps } from '../../../ui/surface-panel-interaction.ts'
  import { maritimePluginView } from '../ui-plugin.ts'
  import Orders from './Orders.svelte'
  import VesselPanel from './VesselPanel.svelte'

  /** The orders beside the map, on which one sees where the vessel goes. */
  const { sceneId, objects, onClose }: SurfacePanelProps = $props()
</script>

<VesselPanel title="Give orders" {objects} {onClose}>
  {#snippet body(vessel)}
    <div class="orders">
      <p>{maritimePluginView.presentation.presentObject(vessel).glance?.join(', ')}</p>
      <Orders {sceneId} {vessel} />
    </div>
  {/snippet}
</VesselPanel>

<style>
  .orders { display: grid; gap: 8px; padding: 0 12px 12px; } p { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
