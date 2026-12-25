<script lang="ts">
  import type { SurfacePanelProps } from '../../../ui/surface-panel-interaction.ts'
  import VesselPanel from './VesselPanel.svelte'
  import VesselView from './VesselView.svelte'

  const { sceneId, objects, onClose }: SurfacePanelProps = $props()
</script>

<VesselPanel title="Ride along" over {objects} {onClose}>{#snippet body(vessel)}<VesselView {sceneId} {vessel} />{/snippet}</VesselPanel>
