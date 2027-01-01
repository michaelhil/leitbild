import { untrack } from 'svelte'
import type { SceneId } from '../../../core/model/index.ts'
import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
import type { DriverView } from '../../../engines/rail/laws/run/views.ts'
import { markOf, oneAtATime } from '../../../ui/person-at-page.ts'
import { askRailway, orderRailway } from './client.ts'
import { braked, createDeskKeys, EMERGENCY, MOST, stepped, typesIn, type Does } from '../../../engines/rail/diagram/hand.ts'

/** What the page knows of a train at its desk, and when the run began. */
export type DeskView = DriverView & { readonly began: string; readonly stations: Readonly<Record<string, string>> }

/**
 * One train's desk, wherever it is shown: what the driver is told, where the handle stands, and the keys that work it while
 * the seat is this page's. Made while a component is made, and gone with it.
 */
export const createDesk = (sceneId: () => SceneId, train: () => string | undefined, dataRevision: () => number) => {
  let view = $state.raw<DeskView>(), fault = $state<string>(), said = $state<string>()
  /** The handle where the hand has put it, until the train has been asked again after it was told. */
  let hand = $state<number>()
  const refresh = oneAtATime(async () => {
    const asked = train()
    if (asked === undefined) return
    try { view = await askRailway(sceneId(), 'driver', { train: asked, holder: markOf(sceneId()) }); fault = undefined } catch (error) { fault = error instanceof Error ? error.message : String(error) }
  })
  $effect(() => { void dataRevision(); void train(); void untrack(refresh) })
  const mine = $derived(view?.seat?.mine === true), notch = $derived(hand ?? view?.notch ?? 0)
  const forced = $derived(view !== undefined && (view.stop.state === 'brakes' || view.awake === 'brakes'))
  const tell = async (order: Parameters<typeof orderRailway>[1], input: object = {}): Promise<void> => { said = await orderRailway(sceneId(), order, { train: train(), ...input }); void refresh() }
  let puts = 0
  const send = oneAtATime(async () => {
    const put = puts, why = await orderRailway(sceneId(), 'handle.set', { train: train(), notch: hand })
    said = why
    void refresh().then(() => { if (put === puts) hand = undefined })
  })
  const put = (to: number): void => { puts++; hand = Math.max(EMERGENCY, Math.min(MOST, to)); void send() }
  /** What a key or the picture asks for goes the way of the desk's own buttons. */
  const does = (what: Does): void => {
    if (!mine) return
    if (what === 'up' || what === 'down') { const to = stepped(notch, what); if (to !== notch) put(to) }
    else if (what === 'brake') { if (braked(notch) !== notch) put(braked(notch)) }
    else if (what === 'emergency') put(EMERGENCY)
    else if (what === 'awake') void tell('awake.press')
    else if (what === 'turn') void tell('train.turn')
    else if (forced) void tell('brake.release')
  }
  const read = createDeskKeys(() => notch)
  runOnMount(() => {
    const key = (event: KeyboardEvent): void => {
      if (!mine || event.defaultPrevented || event.isComposing || typesIn(event.target)) return
      const what = read(event)
      if (what === null) return
      // A button that has the focus is not pressed by the key as well.
      event.preventDefault(); event.stopPropagation()
      if (what !== undefined) does(what)
    }
    window.addEventListener('keydown', key, { capture: true })
    return () => { window.removeEventListener('keydown', key, { capture: true }) }
  })
  return {
    get view() { return view }, get fault() { return fault }, get said() { return said },
    get mine() { return mine }, get notch() { return notch }, get forced() { return forced },
    put, tell, does,
  }
}
