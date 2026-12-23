<script lang="ts">
  import type { SceneId } from '../../../core/model/index.ts'
  import { runOnMount } from '../../svelte-lifecycle.svelte.ts'
  import { FACEPLATE_READINGS, faceplateRows, faceplateStates, readingsOf } from './faceplate.ts'
  import ValueRows from './ValueRows.svelte'
  import { createVignetteSession, sampleStale, vignetteRoutes, type VignetteSnapshot } from './vignette-client.ts'

  /** An element's readings as its faceplate shows them, live, wherever they stand: beside its 3D model. */
  let { sceneId, objectId, elementId, title }: { sceneId: SceneId; objectId: string; elementId: string; title: string } = $props()
  let snapshot = $state.raw<VignetteSnapshot>({ phase: 'connecting', series: new Map(), sampleError: null })
  let wallNow = $state(Date.now())
  const readings = $derived(readingsOf([elementId], snapshot.view, snapshot.latest, snapshot.series).get(elementId) ?? null)
  const frozen = $derived(snapshot.phase !== 'live' || sampleStale(snapshot, wallNow))
  const failure = $derived(snapshot.failure ?? snapshot.sampleError)
  runOnMount(() => {
    const session = createVignetteSession({ sceneId, state: faceplateStates(objectId, [elementId], new Date().toISOString())[0]!.state, routes: vignetteRoutes, onChange: next => { snapshot = next; wallNow = Date.now() } })
    session.setVisible(true)
    const clock = setInterval(() => { wallNow = Date.now() }, 1000)
    session.start()
    return () => { session.close(); clearInterval(clock) }
  })
</script>

{#if readings !== null}<ValueRows rows={faceplateRows(readings, FACEPLATE_READINGS, { title, elementId, frozen })} now={readings.now} />
{:else}<p role="status">{failure ?? 'Reading…'}</p>{/if}

<style>
  p { margin: 0; }
</style>
