<script lang="ts">
  import { lfrResetAt } from '../laws/model.ts'
  import type { PanelGiven } from '../../../views/panel.ts'
  import Control from '../Control.svelte'
  import { offeredAt, orderedIn, protectionIn, sendsInOrder, type Offered } from './lead-controls.ts'
  import { around, partsIn, standsWords, unitOf, type Became, type Parts } from './lead-read.ts'

  /**
   * The controls of one part of a lead-cooled unit, on the card that opens where it is pressed in a drawing: its own, and those of others
   * that the plant's list puts there. `held` is the part. Each is the control of the unit's own panel, in the same words. While the
   * unit's engine stands the page says so, and nothing is offered.
   */
  const { held, all, date, time, broken, may, request }: PanelGiven = $props()
  const id = $derived(String(held.parameters?.part)), unit = $derived(unitOf(held, all)), stands = $derived(standsWords(unit, date, time))
  /** The parts as far as they are seen from here: the one that is shown at least. */
  const parts = $derived<Parts>(new Map([[id, held], ...partsIn(unit ?? around(held, all), all)])), orders = $derived(orderedIn(parts))
  const offers = $derived(offeredAt(id).filter(({ part }) => parts.has(part)))
  const protection = $derived(unit === undefined || !lfrResetAt.includes(id) ? undefined : protectionIn(unit, all)), refused = $derived(protection?.variables?.['not reset because'])
  const able = ({ part, action }: Offered): boolean => { const name = parts.get(part)?.name; return name !== undefined && broken === undefined && may(name, action) }

  let answers = $state.raw<readonly Became[]>([])
  const { press, says } = sendsInOrder((...sent) => request(...sent), now => { answers = now })
</script>

{#if stands === undefined && (offers.length > 0 || protection !== undefined)}
  <div class="controls">
    <h3>Controls</h3>
    {#each offers as one (one.control.path)}<Control {one} {parts} {orders} id={`lead-part ${held.name} ${one.control.path}`} able={able(one)} {press} {says} />{/each}
    {#if protection !== undefined}
      <button type="button" disabled={broken !== undefined || protection.variables?.['can be reset'] !== true || !may(protection.name, 'reset')} onclick={() => { void press(protection.name, 'reset', 'Trip reset') }}>Reset the trip</button>
    {/if}
    <!-- Under every control: what comes and goes here moves none of them. -->
    <div class="answers" role="status">
      {#each answers as answer, index (index)}<p class:wrong={answer.refused}>{answer.text}</p>{/each}
      {#if typeof refused === 'string' && unit?.variables?.tripped === true}<p>No reset: {refused}</p>{/if}
    </div>
    {#if broken !== undefined}<p class="wrong">Nothing is told now, and what stands here is old: controls disabled.</p>{/if}
  </div>
{/if}

<style>
  .controls { display: grid; gap: 6px; min-width: 0; font-size: 13px; }
  h3 { margin: 4px 0 0; font-size: 12px; font-weight: 600; color: var(--quiet); }
  button { min-height: 44px; white-space: normal; }
  .answers { box-sizing: border-box; min-height: 36px; color: var(--quiet); }
  p { margin: 0; overflow-wrap: anywhere; }
</style>
