<script lang="ts">
  import { X } from 'lucide-svelte'
  import type { OperationalObject } from '../../../core/model/index.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { RideLayout } from './dispatch-layout.ts'
  import { dispatchWords } from './dispatch-words.ts'
  import { isRideReady, RIDE_ORIGIN, RIDE_PAGE, RIDE_PATIENCE_MS, rideMessage } from './ride-along.ts'

  /** The view from one unit's seat, beside the map: a page of Synergon's in a frame, told where the unit is. Mounted anew for another unit. */
  interface Props {
    readonly unit: OperationalObject
    readonly flies: boolean
    readonly model: string | undefined
    readonly layout: RideLayout
    readonly close: () => void
  }
  const props: Props = $props()

  let frame = $state<HTMLIFrameElement | null>(null)
  /** Counts the page's words that it listens: each is answered with the unit's place, so a page that loaded again goes on. */
  let ready = $state(0)
  let late = $state(false)

  runOnMount(() => {
    const hear = (event: MessageEvent): void => {
      if (isRideReady(event, frame?.contentWindow)) ready += 1
    }
    window.addEventListener('message', hear)
    const patience = window.setTimeout(() => { late = true }, RIDE_PATIENCE_MS)
    return () => {
      window.removeEventListener('message', hear)
      window.clearTimeout(patience)
    }
  })

  $effect(() => {
    if (ready === 0) return
    const message = rideMessage(props.unit, props.flies, props.model)
    if (message !== null) frame?.contentWindow?.postMessage(message, RIDE_ORIGIN)
  })
</script>

<section
  class="ride"
  aria-label={`${dispatchWords.rideAlong}: ${props.unit.label}`}
  style:left={`${props.layout.leftPx}px`}
  style:top={`${props.layout.topPx}px`}
  style:width={`${props.layout.widthPx}px`}
  style:height={`${props.layout.heightPx}px`}
>
  <header>
    <h2>{dispatchWords.rideAlong} · {props.unit.label}</h2>
    <button type="button" title={dispatchWords.rideClose} aria-label={dispatchWords.rideClose} onclick={props.close}><X size={17} aria-hidden="true" /></button>
  </header>
  <div class="view">
    <iframe bind:this={frame} src={RIDE_PAGE} title={`${dispatchWords.rideAlong}: ${props.unit.label}`} referrerpolicy="no-referrer"></iframe>
    {#if ready === 0}<p role="status">{late ? dispatchWords.rideUnavailable : dispatchWords.rideOpening}</p>{/if}
  </div>
</section>

<style>
  /* Its place and size come from dispatch-layout.ts. */
  .ride {
    position: absolute;
    z-index: 15;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--panel);
    color: var(--text);
    box-shadow: 0 10px 30px rgba(16, 24, 40, .22);
    pointer-events: auto;
  }
  header { flex: none; display: flex; align-items: center; gap: 8px; padding: 0 0 0 10px; }
  h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 650; }
  button { flex: none; display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: transparent; color: inherit; cursor: pointer; touch-action: manipulation; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
  .view { flex: 1 1 auto; min-height: 0; position: relative; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  p { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 16px; background: var(--panel); color: var(--muted); font-size: 13px; text-align: center; }
</style>
