<script lang="ts">
  import { X } from 'lucide-svelte'
  import type { OperationalObject } from '../../../core/model/index.ts'
  import type { MarksMoved } from '../../../core/plugins/moving-marks.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { RideLayout } from './dispatch-layout.ts'
  import { dispatchWords } from './dispatch-words.ts'
  import type { CommandOutcome } from './fieldwork-client.ts'
  import { fieldworkRecordOf } from './presenters.ts'
  import { createPlaceTeller, REST_PATIENCE_MS, RIDE_ORIGIN, RIDE_PAGE, RIDE_PATIENCE_MS, rideMessage, rideWordOf, type HandPlace } from './ride-along.ts'

  /**
   * The view from one unit's seat, beside the map: a page of Synergon's in a
   * frame, told where the unit is. Whoever commands the unit can stop it, let
   * it go on, and drive it by hand on the page, which then says where it is.
   * Mounted anew for another unit.
   */
  interface Props {
    readonly unit: OperationalObject
    readonly flies: boolean
    /** The shared component its type names, whose shape the page shows; without one the page shows another vehicle, which is said. */
    readonly model: string | undefined
    readonly layout: RideLayout
    /** The background traffic, of which the page shows what is near; null in a scene that has none. */
    readonly marks: MarksMoved | null
    /** Whether this screen commands the unit. */
    readonly commands: boolean
    /** Whether the scene is paused. */
    readonly waits: boolean
    /** Both name the unit, since the last place is told as the ride goes away. */
    readonly halt: (unitId: string, halted: boolean) => Promise<CommandOutcome>
    readonly place: (unitId: string, place: HandPlace) => Promise<CommandOutcome>
    readonly close: () => void
  }
  const props: Props = $props()

  let frame = $state<HTMLIFrameElement | null>(null)
  /** Counts the page's words that it listens: each is answered with the unit's place, so a page that loaded again goes on. */
  let ready = $state(0)
  let late = $state(false)
  /** Driven by hand from here. */
  let driving = $state(false)
  /** A command of the header is on its way. */
  let busy = $state(false)
  /** The last refusal or failure of a command or of the page. */
  let trouble = $state<string | null>(null)
  /** Whether the scene stops the unit where it is: driven by hand, it is stopped too. */
  const stopped = $derived.by(() => {
    const record = fieldworkRecordOf(props.unit)
    return record.type === 'unit' && record.held === true
  })
  let unitId = ''
  let place: Props['place']
  let gone = false
  let lastPlace: HandPlace | null = null
  /** Waits for the page to say that the unit stands. */
  let atRest: (() => void) | null = null

  const places = createPlaceTeller(async at => {
    const outcome = await place(unitId, at)
    if (gone) return
    if (outcome.ok) {
      if (driving) trouble = null
      return
    }
    // One that never arrived is made good by the next; one the scene refuses ends the driving.
    if (outcome.code !== null) {
      if (!driving) return
      driving = false
    }
    trouble = outcome.text
  })

  /** One command of the header at a time; what refuses it is said under the header. */
  const run = async (command: () => Promise<void>): Promise<void> => {
    if (busy) return
    busy = true
    trouble = null
    try { await command() } finally { busy = false }
  }
  const halted = async (halt: boolean): Promise<boolean> => {
    const outcome = await props.halt(unitId, halt)
    if (!outcome.ok) trouble = outcome.text
    return outcome.ok
  }
  const stop = (): Promise<void> => run(async () => { await halted(true) })
  const take = (): Promise<void> => run(async () => {
    if ((!stopped && !await halted(true)) || gone) return
    lastPlace = null
    driving = true
    // The keyboard drives at once.
    frame?.focus()
  })
  const letGo = (): void => {
    trouble = null
    driving = false
  }
  /** Lets it go on; driven by hand, only from where the page says it came to stand. */
  const goOn = (): Promise<void> => run(async () => {
    if (driving) {
      const rest = new Promise<void>(resolve => {
        atRest = resolve
        window.setTimeout(resolve, REST_PATIENCE_MS)
      })
      driving = false
      await rest
      atRest = null
    }
    await places.settled()
    if (await halted(false)) lastPlace = null
  })

  runOnMount(() => {
    unitId = props.unit.id
    place = props.place
    const hear = (event: MessageEvent): void => {
      const word = rideWordOf(event, frame?.contentWindow)
      if (word === null) return
      if (word.type === 'ready') {
        ready += 1
        return
      }
      if (word.vehicle !== unitId || !props.commands || !(driving || stopped)) return
      if (word.type === 'refused') {
        if (!driving) return
        driving = false
        trouble = word.why
        return
      }
      lastPlace = word.place
      places.push(word.place)
      if (word.place.speedMps === 0) atRest?.()
    }
    window.addEventListener('message', hear)
    const patience = window.setTimeout(() => { late = true }, RIDE_PATIENCE_MS)
    return () => {
      gone = true
      // The page goes with the panel: the unit stands where it was last heard of.
      if (lastPlace !== null && lastPlace.speedMps > 0) places.push({ ...lastPlace, speedMps: 0 })
      window.removeEventListener('message', hear)
      window.clearTimeout(patience)
    }
  })

  $effect(() => {
    if (ready === 0) return
    const message = rideMessage(props.unit, props.flies, props.model, driving ? props.waits ? 'waits' : 'drives' : undefined, props.marks)
    if (message !== null) frame?.contentWindow?.postMessage(message, RIDE_ORIGIN)
  })

  // Somebody else ordered it or let it go on: it goes its own way, and the hand is off.
  let seenStopped = false
  $effect(() => {
    if (!driving) seenStopped = false
    else if (stopped) seenStopped = true
    else if (seenStopped) {
      driving = false
      lastPlace = null
      trouble = dispatchWords.controlTaken
    }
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
    <h2>{props.unit.label} · {dispatchWords.rideAlong}</h2>
    {#if props.commands}
      {#if stopped}<button type="button" class="command" disabled={busy} onclick={goOn}>{dispatchWords.goOn}</button>
      {:else}<button type="button" class="command" disabled={busy} onclick={stop}>{dispatchWords.rideStop}</button>{/if}
      {#if driving}<button type="button" class="command pressed" disabled={busy} onclick={letGo}>{dispatchWords.letGo}</button>
      {:else}<button type="button" class="command" disabled={busy || ready === 0} onclick={take}>{dispatchWords.takeControl}</button>{/if}
    {/if}
    <button type="button" class="close" title={dispatchWords.rideClose} aria-label={dispatchWords.rideClose} onclick={props.close}><X size={17} aria-hidden="true" /></button>
  </header>
  {#if trouble !== null}<p class="trouble" role="alert">{trouble}</p>{/if}
  {#if props.model === undefined}<p class="stand-in">{dispatchWords.rideStandIn}</p>{/if}
  <div class="view">
    <iframe bind:this={frame} src={RIDE_PAGE} title={`${dispatchWords.rideAlong}: ${props.unit.label}`} referrerpolicy="no-referrer"></iframe>
    {#if ready === 0}<p class="opening" role="status">{late ? dispatchWords.rideUnavailable : dispatchWords.rideOpening}</p>{/if}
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
  header { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 0 0 10px; }
  h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 650; }
  button { flex: none; display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: inherit; cursor: pointer; touch-action: manipulation; }
  .close { padding: 0; }
  .command { padding: 0 8px; color: var(--accent); font: inherit; font-size: 13px; font-weight: 650; white-space: nowrap; }
  .command:disabled { cursor: not-allowed; opacity: .55; }
  .pressed { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
  .view { flex: 1 1 auto; min-height: 0; position: relative; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  .trouble { flex: none; margin: 0; padding: 0 10px 6px; color: var(--critical); font-size: 12px; }
  .stand-in { flex: none; margin: 0; padding: 0 10px 6px; color: var(--muted); font-size: 12px; }
  .opening { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 16px; background: var(--panel); color: var(--muted); font-size: 13px; text-align: center; }
</style>
