<script lang="ts">
  import { X } from 'lucide-svelte'
  import type { MarksMoved } from '../../../core/plugins/moving-marks.ts'
  import type { OperationalObject } from '../../../core/model/index.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { RideLayout } from './dispatch-layout.ts'
  import { dispatchWords } from './dispatch-words.ts'
  import { createLargePicture } from './large-picture.svelte.ts'
  import { carRideMessage, isPerson, markOf, RIDE_ORIGIN, RIDE_PAGE, RIDE_PATIENCE_MS, rideWordOf, typesIn } from './ride-along.ts'

  /** The view behind one car of the background traffic, or behind somebody on foot, beside the map. Nobody commands them. Mounted anew for another. */
  interface Props {
    readonly markId: string
    readonly marks: MarksMoved
    /** The units that drive about it, which the page shows as well. */
    readonly units: ReadonlyArray<OperationalObject>
    readonly modelOf: (unitId: string) => string | undefined
    readonly layout: RideLayout
    readonly close: () => void
  }
  const props: Props = $props()

  let frame = $state<HTMLIFrameElement | null>(null)
  let section = $state<HTMLElement | null>(null)
  const picture = createLargePicture(() => section, () => frame?.focus())
  let ready = $state(0)
  let late = $state(false)
  const words = $derived(isPerson(props.markId)
    ? { name: dispatchWords.passerBy, along: dispatchWords.walkAlong, says: dispatchWords.personTakesNoOrders, gone: dispatchWords.personGone }
    : { name: dispatchWords.backgroundCar, along: dispatchWords.rideAlong, says: dispatchWords.carTakesNoOrders, gone: dispatchWords.carGone })
  const label = $derived(props.marks.labels[props.markId] ?? words.name)
  const gone = $derived(markOf(props.marks, props.markId) === undefined)

  runOnMount(() => {
    const hear = (event: MessageEvent): void => {
      if (rideWordOf(event, frame?.contentWindow)?.type !== 'ready') return
      ready += 1
      // Its keys work at once, unless somebody is writing.
      if (!typesIn(document.activeElement)) frame?.focus()
    }
    window.addEventListener('message', hear)
    const patience = window.setTimeout(() => { late = true }, RIDE_PATIENCE_MS)
    return () => {
      window.removeEventListener('message', hear)
      window.clearTimeout(patience)
    }
  })

  // Once it is gone nothing more is told: the page keeps the picture where the car was last.
  $effect(() => {
    if (ready === 0) return
    const message = carRideMessage(props.markId, props.marks, props.units, props.modelOf)
    if (message !== null) frame?.contentWindow?.postMessage(message, RIDE_ORIGIN)
  })
</script>

<section
  bind:this={section}
  class="ride"
  aria-label={`${words.along}: ${label}`}
  style:left={`${props.layout.leftPx}px`}
  style:top={`${props.layout.topPx}px`}
  style:width={`${props.layout.widthPx}px`}
  style:height={`${props.layout.heightPx}px`}
>
  <header>
    <h2>{label} · {words.along}</h2>
    <button type="button" class="command" onclick={picture.toggle}>{picture.large ? dispatchWords.smallPicture : dispatchWords.largePicture}</button>
    <button type="button" class="close" title={dispatchWords.rideClose} aria-label={dispatchWords.rideClose} onclick={props.close}><X size={17} aria-hidden="true" /></button>
  </header>
  <p class="says" role="status">{picture.refused ?? (gone ? words.gone : words.says)}</p>
  <div class="view">
    <iframe bind:this={frame} src={RIDE_PAGE} title={`${words.along}: ${label}`} referrerpolicy="no-referrer"></iframe>
    {#if ready === 0}<p class="opening" role="status">{late ? dispatchWords.rideUnavailable : dispatchWords.rideOpening}</p>{/if}
  </div>
</section>

<style>
  /* Its place and size come from dispatch-layout.ts, as those of a unit's ride (RideAlong.svelte). */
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
  .ride:fullscreen { border: 0; border-radius: 0; }
  header { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 0 0 10px; }
  h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 650; }
  button { flex: none; display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: inherit; cursor: pointer; touch-action: manipulation; }
  .close { padding: 0; }
  .command { padding: 0 8px; color: var(--accent); font: inherit; font-size: 13px; font-weight: 650; white-space: nowrap; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
  .view { flex: 1 1 auto; min-height: 0; position: relative; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  .says { flex: none; margin: 0; padding: 0 10px 6px; color: var(--muted); font-size: 12px; }
  .opening { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 16px; background: var(--panel); color: var(--muted); font-size: 13px; text-align: center; }
</style>
