<script lang="ts">
  import { X } from 'lucide-svelte'
  import type { OperationalObject } from '../../../core/model/index.ts'
  import type { MarksMoved } from '../../../core/plugins/moving-marks.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { dispatchWords } from './dispatch-words.ts'
  import type { CommandOutcome } from './fieldwork-client.ts'
  import { fieldworkRecordOf } from './presenters.ts'
  import { createPlaceTeller, REST_PATIENCE_MS, rideMessage, STANDS_AGAIN_MS, type HandPlace, type RideLink } from './ride-along.ts'

  /**
   * The head of the ride with one unit, over the panel's frame of Synergon's
   * page (RideFrame.svelte), which it tells where the unit is. Whoever commands the unit can stop it, let
   * it go on, and drive it by hand on the page, which then says where it is.
   * Once the hand is off, however that comes, the unit brakes and goes on by
   * itself, unless it was stopped before it was driven.
   * Mounted anew for another unit.
   */
  interface Props {
    readonly unit: OperationalObject
    readonly flies: boolean
    /** The shared component its type names, whose shape the page shows; without one the page shows another vehicle, which is said. */
    readonly model: string | undefined
    readonly link: RideLink
    /** The background traffic, of which the page shows what is near; null in a scene that has none. */
    readonly marks: MarksMoved | null
    /** Whether this screen commands the unit. */
    readonly commands: boolean
    /** Whether the scene is paused. */
    readonly waits: boolean
    /** Both name the unit, since the last place is told as the ride goes away. */
    readonly halt: (unitId: string, halted: boolean, byHand?: true) => Promise<CommandOutcome>
    readonly place: (unitId: string, place: HandPlace) => Promise<CommandOutcome>
    readonly close: () => void
  }
  const props: Props = $props()

  const picture = $derived(props.link.picture)
  /** Driven by hand from here. */
  let driving = $state(false)
  /** The hand is off, and the unit comes to a stand before it goes on. */
  let leaving = $state(false)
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
  let halt: Props['halt']
  /** Somebody had stopped it before it was driven: then it stays stopped after. */
  let stoppedBefore = false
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
      void goesOn()
    }
    trouble = outcome.text
  })
  /** Nobody drives it any more: it goes on by itself, unless it was stopped before. What refuses it is said. */
  const goesOn = async (): Promise<void> => {
    await places.settled()
    if (stoppedBefore) return
    const outcome = await halt(unitId, false)
    if (!outcome.ok) trouble = outcome.text
  }

  /** One command of the header at a time; what refuses it is said under the header. */
  const run = async (command: () => Promise<void>): Promise<void> => {
    if (busy) return
    busy = true
    trouble = null
    try { await command() } finally { busy = false }
  }
  const halted = async (stops: boolean, byHand?: true): Promise<boolean> => {
    const outcome = await halt(unitId, stops, byHand)
    if (!outcome.ok) trouble = outcome.text
    return outcome.ok
  }
  const stop = (): Promise<void> => run(async () => { await halted(true) })
  const take = (): Promise<void> => run(async () => {
    const record = fieldworkRecordOf(props.unit)
    const before = stopped && !(record.type === 'unit' && record.byHand === true)
    if (!stopped && !await halted(true, true)) return
    stoppedBefore = before
    if (gone) return await goesOn()
    lastPlace = null
    driving = true
    // The keyboard drives at once.
    props.link.focus()
  })
  /** The hand is off: the page brakes it and says where it stands, and from there it goes on. */
  const letGo = (): Promise<void> => run(async () => {
    const rest = new Promise<void>(resolve => {
      atRest = resolve
      window.setTimeout(resolve, REST_PATIENCE_MS)
    })
    leaving = true
    driving = false
    await rest
    atRest = null
    await goesOn()
    leaving = false
  })
  const goOn = (): Promise<void> => run(async () => { await halted(false) })

  runOnMount(() => {
    unitId = props.unit.id
    place = props.place
    halt = props.halt
    const deaf = props.link.heard(word => {
      if (word.type === 'ready') return
      if (word.vehicle !== unitId || !props.commands || !(driving || stopped)) return
      if (word.type === 'refused') {
        if (!driving) return
        driving = false
        trouble = word.why
        void goesOn()
        return
      }
      lastPlace = word.place
      places.push(word.place)
      if (word.place.speedMps === 0) atRest?.()
    })
    // The page that is there already takes the keys at once; one that still loads does when it listens.
    props.link.focus()
    const again = window.setInterval(() => {
      if (!driving || props.waits || (lastPlace !== null && lastPlace.speedMps > 0)) return
      const [lon, lat] = props.unit.spatial.position?.point.coordinates ?? []
      if (lastPlace !== null) places.push(lastPlace)
      else if (lon !== undefined && lat !== undefined) places.push({ at: [lon, lat], speedMps: 0 })
    }, STANDS_AGAIN_MS)
    return () => {
      gone = true
      window.clearInterval(again)
      // The page is told no more of it: the unit goes on from where it was last heard of.
      if (driving) {
        if (lastPlace !== null && lastPlace.speedMps > 0) places.push({ ...lastPlace, speedMps: 0 })
        void goesOn()
      } else atRest?.()
      deaf()
    }
  })

  $effect(() => {
    if (props.link.ready === 0) return
    const message = rideMessage(props.unit, props.flies, props.model, driving ? props.waits ? 'waits' : 'drives' : undefined, props.marks)
    if (message !== null) props.link.tell(message)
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

<header>
  <h2>{props.unit.label} · {dispatchWords.rideAlong}</h2>
  {#if props.commands}
    {#if driving || leaving}<button type="button" class="command pressed" disabled={busy} onclick={letGo}>{dispatchWords.letGo}</button>
    {:else}
      {#if stopped}<button type="button" class="command" disabled={busy} onclick={goOn}>{dispatchWords.goOn}</button>
      {:else}<button type="button" class="command" disabled={busy} onclick={stop}>{dispatchWords.rideStop}</button>{/if}
      <button type="button" class="command" disabled={busy || props.link.ready === 0} onclick={take}>{dispatchWords.takeControl}</button>
    {/if}
  {/if}
  <button type="button" class="command" onclick={picture.toggle}>{picture.large ? dispatchWords.smallPicture : dispatchWords.largePicture}</button>
  <button type="button" class="close" title={dispatchWords.rideClose} aria-label={dispatchWords.rideClose} onclick={props.close}><X size={17} aria-hidden="true" /></button>
</header>
{#if trouble !== null || picture.refused !== null}<p class="trouble" role="alert">{trouble ?? picture.refused}</p>{/if}
{#if props.model === undefined}<p class="stand-in">{dispatchWords.rideStandIn}</p>{/if}

<style>
  header { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 0 0 10px; }
  h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 650; }
  button { flex: none; display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: inherit; cursor: pointer; touch-action: manipulation; }
  .close { padding: 0; }
  .command { padding: 0 8px; color: var(--accent); font: inherit; font-size: 13px; font-weight: 650; white-space: nowrap; }
  .command:disabled { cursor: not-allowed; opacity: .55; }
  .pressed { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
  .trouble { flex: none; margin: 0; padding: 0 10px 6px; color: var(--critical); font-size: 12px; }
  .stand-in { flex: none; margin: 0; padding: 0 10px 6px; color: var(--muted); font-size: 12px; }
</style>
