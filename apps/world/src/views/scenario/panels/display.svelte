<script lang="ts">
  import type { PanelGiven } from '../../panel.ts'
  import { type FromDrawing, type ToDrawing, saidBy } from '../../display/messages.ts'
  import { type Drawn, readingsOf, shownBy } from '../../display/readings.ts'

  /** A display: a page of its own in a frame, that draws what the definition says. It is sent what the look of this page tells, each time it tells. */
  const { held, follows, definition, all, time, choose }: PanelGiven = $props()
  const drawn = $derived(definition.properties?.drawing?.is as unknown as Drawn | undefined), shown = $derived(shownBy(held))
  let frame = $state<HTMLIFrameElement>(), ready = $state(false), height = $state(320)
  const send = (said: ToDrawing): void => frame?.contentWindow?.postMessage(said, location.origin)

  const hear = (event: MessageEvent): void => {
    const said = saidBy<FromDrawing>(event, frame?.contentWindow)
    if (said === undefined) return
    if ('ready' in said) ready = true
    else if ('height' in said) height = said.height
    else if (all.has(`${shown}/${said.pressed}`)) choose(`${shown}/${said.pressed}`)
  }
  $effect(() => { if (ready && drawn !== undefined) send({ draw: $state.snapshot(drawn) as Drawn }) })
  $effect(() => { if (ready && drawn !== undefined) send({ readings: readingsOf(drawn, shown, all, time) }) })
</script>

<svelte:window onmessage={hear} />
<h2>{follows.label}</h2>
{#if drawn === undefined}<p>This display has no drawing.</p>
{:else}<iframe bind:this={frame} title={String(follows.label)} src="../display/" style:height={`${height}px`}></iframe>{/if}

<style>h2 { font-size: 16px; } iframe { width: 100%; border: 0; display: block; }</style>
