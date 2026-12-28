<script lang="ts">
  import { onMount } from 'svelte'
  import type { Observation } from '../../core/observation/model.ts'
  import Drawing from './Drawing.svelte'
  import { type FromDrawing, type Ran, type ToDrawing, saidBy } from './messages.ts'
  import type { Drawn } from './readings.ts'

  /** The drawing in a frame of the page of a session, which sends what to draw. It asks for nothing and runs no timer. */
  let drawn = $state.raw<Drawn>(), readings = $state.raw<readonly Observation[]>([]), ran = $state.raw<Ran>({ now: 0, points: {} })
  const tell = (said: FromDrawing): void => window.parent.postMessage(said, location.origin)
  onMount(() => {
    const hear = (event: MessageEvent): void => {
      const said = saidBy<ToDrawing>(event, window.parent)
      if (said === undefined) return
      if (said.draw !== undefined) drawn = said.draw
      if (said.readings !== undefined) readings = said.readings
      if (said.ran !== undefined) ran = said.ran
    }
    window.addEventListener('message', hear)
    tell({ ready: true })
    return () => window.removeEventListener('message', hear)
  })
</script>

{#if drawn !== undefined}<Drawing {drawn} {readings} {ran} tall={height => tell({ height })} press={pressed => tell({ pressed })} />{/if}
