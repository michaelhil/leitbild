<script lang="ts">
  import type { PluginInsideViewProps } from '../../../core/plugins/protocol.ts'
  import VesselView from './VesselView.svelte'

  /** A page of its own for the vessel in the 3D country: `?surface=ride:<id>`. */
  const { sceneId, object }: PluginInsideViewProps = $props()
</script>

<VesselView {sceneId} vessel={object} />
