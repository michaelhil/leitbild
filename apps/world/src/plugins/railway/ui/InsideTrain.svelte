<script lang="ts">
  import type { PluginInsideViewProps } from '../../../core/plugins/protocol.ts'
  import CabView from './CabView.svelte'
  import { createDesk } from './desk.svelte.ts'

  /** A page of its own for the view from a train's cab: whoever opens it is in the train at once, to ride along or to drive. */
  const { sceneId, object, as, dataRevision }: PluginInsideViewProps = $props()
  const desk = createDesk(() => sceneId, () => object.id, () => dataRevision)
</script>

{#if desk.view === undefined}
  <p class="cover" role="status">{desk.fault ?? 'Opening the train …'}</p>
{:else if !desk.view.here}
  <p class="cover" role="status">Train {desk.view.label} is not on the line yet. The view opens when it comes.</p>
{:else}
  <CabView {sceneId} train={object.id} {dataRevision} view={desk.view} notch={desk.notch} does={desk.does} said={desk.fault ?? desk.said} page={as} />
  {#if desk.view.stuck !== null}<p class="stuck" role="alert">The train cannot go on: it has run into {desk.view.stuck}. Open the scene again to start over.</p>{/if}
{/if}

<style>
  p { margin: 0; }
  .cover { display: grid; place-items: center; height: 100%; padding: 16px; box-sizing: border-box; }
  .stuck { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); padding: 8px 12px; border: 4px solid var(--critical); border-radius: 6px; background: var(--panel); font-weight: 600; }
</style>
