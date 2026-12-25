<script lang="ts">
  import { untrack } from 'svelte'
  import type { OperationalObject, SceneId } from '../../../core/model/index.ts'
  import { oneAtATime } from '../../../ui/person-at-page.ts'
  import Seat from '../../../ui/Seat.svelte'
  import { vesselDataOf } from '../model.ts'
  import { askVessel, buttonsFor, canBeTaken, mostKnots, orderly, orderVessel, stepped, tellVessel, type Aim, type Told } from './orders.ts'

  /** The orders to one vessel: to leave and to hold while it sails by itself; and once this page's person has taken it over, its course and its speed. */
  const { sceneId, vessel }: { readonly sceneId: SceneId; readonly vessel: OperationalObject } = $props()
  const data = $derived(vesselDataOf(vessel)!), now = $derived(data.now), most = $derived(mostKnots(data.settings)), hand = $derived(now.hand), by = $derived(hand?.by), course = $derived(hand?.course), knots = $derived(hand?.knots)
  let told = $state.raw<Told>(), said = $state<string>()
  /** What this page has ordered, until the server has taken it and the vessel is told of with it; and the last that it has taken. */
  let aim = $state.raw<Aim>(), taken = $state.raw<Aim>()
  const mine = $derived(hand !== undefined && told?.mine === true && told.by === hand.by), shown = $derived(aim ?? hand)
  const refresh = oneAtATime(async () => { try { told = await askVessel(sceneId, vessel.id) } catch (error) { said = error instanceof Error ? error.message : String(error) } })
  $effect(() => { void by; void untrack(refresh) })
  $effect(() => { if (course === undefined || aim === taken && course === aim?.course && knots === aim?.knots) aim = undefined })
  const send = oneAtATime(async () => {
    const sent = aim
    if (sent === undefined) return
    said = await orderVessel(sceneId, 'course.set', { vessel: vessel.id, ...sent })
    if (said === undefined) taken = sent
    else { if (aim === sent) aim = undefined; void refresh() }
  })
  const put = (to: Partial<Aim>): void => { if (shown === undefined) return; aim = orderly({ course: shown.course, knots: shown.knots, ...to }, most); void send() }
  /** A field that was left empty or is no number shows again what is ordered. */
  const typed = (what: keyof Aim) => (event: Event & { readonly currentTarget: HTMLInputElement }): void => {
    const field = event.currentTarget, to = field.valueAsNumber
    if (Number.isFinite(to)) put({ [what]: to })
    if (shown !== undefined) field.value = String(shown[what])
  }
  const tell = async (order: 'leave' | 'hold'): Promise<void> => { said = await tellVessel(sceneId, vessel.id, order) }
  // why not stands with the other orders' answers, so that the next order takes it away
  const take = async (name: string, over: boolean): Promise<undefined> => { said = await orderVessel(sceneId, 'control.take', { vessel: vessel.id, name, over }); void refresh() }
  const leave = async (): Promise<undefined> => { said = await orderVessel(sceneId, 'control.give', { vessel: vessel.id }); void refresh() }
</script>

<div class="orders" role="group" aria-label="Orders to {vessel.label}">
  {#each buttonsFor(now) as { order, label } (order)}<button type="button" onclick={() => tell(order)}>{label}</button>{/each}
  {#if hand !== undefined || canBeTaken(now)}
    {#if hand === undefined || told !== undefined}<Seat sits={hand === undefined ? null : { name: hand.by, mine }} {take} {leave} work="Take over" ends="Give back" has="has it" />{/if}
  {:else}<span class="quiet">It can be taken over on open water.</span>{/if}
  {#if mine && shown !== undefined}
    <div class="set">
      <span>Course</span><button type="button" aria-label="5 degrees to port" onclick={() => put({ course: stepped(shown.course, 5, -1) })}>−5°</button>
      <input type="number" aria-label="Course, degrees" step="any" value={shown.course} onchange={typed('course')} />
      <button type="button" aria-label="5 degrees to starboard" onclick={() => put({ course: stepped(shown.course, 5, 1) })}>+5°</button>
    </div>
    <div class="set">
      <span>Speed</span><button type="button" aria-label="One knot slower" onclick={() => put({ knots: stepped(shown.knots, 1, -1) })}>−1</button>
      <input type="number" aria-label="Speed, knots" step="any" min="0" value={shown.knots} onchange={typed('knots')} />
      <button type="button" aria-label="One knot faster" onclick={() => put({ knots: stepped(shown.knots, 1, 1) })}>+1</button><span>kn</span>
      <button type="button" onclick={() => put({ knots: 0 })}>Stop</button>
    </div>
    <p class="quiet">Nothing keeps it off the shore, shallow water or other vessels but you.</p>
  {/if}
  {#if said !== undefined}<p role="alert">{said}</p>{/if}
</div>

<style>
  .orders, .set { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; } .set { flex-wrap: nowrap; gap: 6px; }
  p { margin: 0; flex-basis: 100%; } .quiet { color: var(--muted); }
  button, input { min-height: 36px; padding: 4px 12px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; } button { cursor: pointer; }
  input { width: 5.5em; box-sizing: border-box; text-align: right; font-variant-numeric: tabular-nums; }
</style>
