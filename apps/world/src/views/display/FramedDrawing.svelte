<script lang="ts">
  import { onMount } from 'svelte'
  import type { Observation } from '../../core/observation/model.ts'
  import Drawing from './Drawing.svelte'
  import { type FromDrawing, type Ran, type ToDrawing, saidBy } from './messages.ts'
  import type { Drawn } from './readings.ts'

  /** The drawing in a frame of the page of a session, which sends what to draw. It asks for nothing and runs no timer. */
  let drawn = $state.raw<Drawn>(), display = $state<string>(), whole = $state(false), about = $state(''), readings = $state.raw<readonly Observation[]>([]), ran = $state.raw<Ran>({ now: 0, points: {} })
  const tell = (said: FromDrawing): void => window.parent.postMessage(said, location.origin)
  onMount(() => {
    const hear = (event: MessageEvent): void => {
      const said = saidBy<ToDrawing>(event, window.parent)
      if (said === undefined) return
      if (said.display !== undefined) display = said.display
      if (said.whole !== undefined) whole = said.whole
      if (said.about !== undefined) about = said.about
      if (said.draw !== undefined) drawn = said.draw
      if (said.readings !== undefined) readings = said.readings
      if (said.ran !== undefined) ran = said.ran
    }
    window.addEventListener('message', hear)
    tell({ ready: true })
    return () => window.removeEventListener('message', hear)
  })
</script>

{#if drawn !== undefined}<div class="frame"><Drawing {drawn} {readings} {ran} {display} opensWhole={whole} {about} tall={(height, scrolls) => tell({ height, scrolls })} press={pressed => tell({ pressed })} /></div>{/if}

<style>.frame { position: fixed; inset: 0; }</style>
