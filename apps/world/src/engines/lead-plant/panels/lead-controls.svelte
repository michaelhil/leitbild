<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { calledIn } from '../../../views/scenario/shown.ts'
  import { visualOf } from '../../../views/visuals.ts'
  import { openOn } from '../../procedure/open.ts'
  import Control from '../Control.svelte'
  import { fittingIn, GROUPS, hoursKept, leadingIn, orderedIn, protectionIn, sendsInOrder, unitNow, type Offered, type Said } from './lead-controls.ts'
  import { around, NO_READING, partsIn, standsWords, type Became } from './lead-read.ts'

  /**
   * What a person does on a lead-cooled unit, beside how the unit stands now: what trips it and the reset, the procedure that fits, the
   * eight lead pumps, and under "All controls" every other switch and number of the plant, the people who can be sent out, and the eight
   * steam generators. `held` is the unit. Each control is an action of its part (Control.svelte). Why something was refused the page says
   * under the panel. All that comes and goes stands in boxes of a fixed height, so that no button moves under a finger.
   * While the unit's engine stands the panel says so and shows nothing else: what it held would be read as if it lived.
   */
  const { held, definition, visual, all, definitions, time, date, broken, may, request, choose }: PanelGiven = $props()
  const stands = $derived(standsWords(held, date, time))
  const parts = $derived(partsIn(held, all)), orders = $derived(orderedIn(parts)), unit = $derived(held.variables ?? {})
  const protection = $derived(protectionIn(held, all)), now = $derived(unitNow(unit, protection?.variables, leadingIn(held, all))), fitting = $derived(fittingIn(held, all, definitions))
  /** The plant that holds the parts: where its definition says so, its panel shows the hours to a limit. */
  const plant = $derived.by(() => { const [first] = parts.values(); return first === undefined ? undefined : around(first, all) })
  const between = $derived(plant !== undefined && visualOf(definitions.get(plant.of ?? ''), 'panel')?.code === 'lead-between' && hoursKept(unit) ? plant : undefined)

  let answers = $state.raw<readonly Became[]>([])
  const { press, says } = sendsInOrder((...sent) => request(...sent), now => { answers = now })
  /** Whether it may be requested now. What the page holds is old while nothing is told: then nothing is ordered by it. */
  const able = ({ part, action }: Offered): boolean => { const name = parts.get(part)?.name; return name !== undefined && broken === undefined && may(name, action) }
  const resets = $derived(protection !== undefined && broken === undefined && protection.variables?.['can be reset'] === true && may(protection.name, 'reset'))
  const open = (): void => { if ('of' in fitting) void openOn(fitting.shelf, fitting.of, all, request) }
</script>

{#snippet rows(controls: readonly Offered[], numbered = false)}
  {#each controls as one, index (one.control.path)}<Control {one} {parts} {orders} id={`lead-controls ${held.name} ${one.control.path}`} able={able(one)} {press} {says} {...(numbered ? { short: index + 1 } : {})} />{/each}
{/snippet}
{#snippet said(lines: readonly Said[])}
  {#each lines as line (`${line.before ?? ''}${line.strong ?? ''}${line.text}`)}<p>{line.before ?? ''}{#if line.strong !== undefined}<strong class:wrong={line.bad === true}>{line.strong}</strong>{/if}{line.text}</p>{/each}
{/snippet}

<div class="controls">
  {#if stands !== undefined}
    <p class="wrong" role="alert">{stands}</p>
    <p class="quiet">Its readings and its controls are not shown while it stands: they would be old.</p>
  {:else}
    <!-- In the unit's card its name and its state stand above already. -->
    {#if visual.opens === 'by itself'}<p class="unit-now"><strong>{calledIn(held, definition)}</strong> <span class:wrong={unit.tripped === true}>{typeof unit.state === 'string' ? unit.state : NO_READING}</span></p>{/if}
    <div class="buttons two">
      {@render rows(GROUPS.trips)}
    </div>
    <div class="buttons reset"><button type="button" disabled={!resets} onclick={() => { void press(protection?.name, 'reset', 'Trip reset') }}>Reset the trip</button></div>
    <div class="answers" role="status">{#each answers as answer, index (index)}<p class:wrong={answer.refused}>{answer.text}</p>{/each}</div>
    {#if broken !== undefined}<p class="wrong">Nothing is told now, and what stands here is old: controls disabled.</p>{/if}

    <h3>{now.heading}</h3>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="now" role="region" aria-label="The unit now" tabindex="0">
      {@render said(now.before)}
      <!-- What is not as it should be first, in its order: the box shows only a part of all. -->
      {#if now.facts.length > 0}<ol>{#each now.facts as fact (fact.text)}<li class:good={fact.good}><span class="verdict">{fact.good ? 'OK' : 'Look'}</span>{fact.text}</li>{/each}</ol>{/if}
      {@render said(now.after)}
    </div>

    <!-- Opened, it stands at the top beside the map for everybody who sees the unit, not begun yet. Its line is always there, so that nothing moves. -->
    <div class="buttons procedure">
      <button type="button" disabled={!('of' in fitting) || broken !== undefined || !may(fitting.shelf, 'take in')} onclick={open}>{fitting.label === undefined ? 'Open the procedure that fits' : `Open ${fitting.label}`}</button>
      <p class="reason">{'why' in fitting ? fitting.why : 'It fits how the unit stands now.'}</p>
    </div>

    <h3>Lead pumps</h3>
    <div class="buttons four">{@render rows(GROUPS.pumps, true)}</div>
    <details>
      <summary>All controls</summary>
      {@render rows(GROUPS.others)}
      <h3>Send people</h3>
      <div class="buttons">{@render rows(GROUPS.people)}</div>
      <h3>Steam generators</h3>
      <div class="buttons four">{@render rows(GROUPS.generators, true)}</div>
    </details>
    {#if between !== undefined}{@const there = between.name}<div class="buttons"><button type="button" onclick={() => choose(there)}>Hot or frozen</button></div>{/if}
  {/if}
</div>

<style>
  .controls { display: grid; gap: 6px; min-width: 0; font-size: 13px; }
  h3 { margin: 4px 0 0; font-size: 12px; font-weight: 600; color: var(--quiet); }
  .buttons { display: grid; gap: 6px; }
  .two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  button { min-height: 44px; white-space: normal; }
  .reset button { height: 48px; }
  .procedure button { height: 56px; }
  /* Four lines: what became of each press. */
  .answers { box-sizing: border-box; height: 72px; overflow: auto; color: var(--quiet); }
  p { margin: 0; overflow-wrap: anywhere; }
  .unit-now { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; }
  .now { box-sizing: border-box; display: grid; align-content: start; gap: 8px; height: 232px; overflow: auto; padding: 8px; border: 1px solid var(--edge); border-radius: 5px; }
  ol { margin: 0; padding: 0; list-style: none; }
  li { display: flex; gap: 8px; padding: 4px 0; border-top: 1px solid var(--edge); font-weight: 600; }
  .good { color: var(--quiet); font-weight: 400; }
  /* Not "mark": that is the page's word for what lies on the map, and its style would lift these out of the box. */
  .verdict { flex: 0 0 48px; }
  details { border-top: 1px solid var(--edge); }
  summary { min-height: 32px; line-height: 32px; font-weight: 600; }
  .reason { min-height: 36px; color: var(--quiet); }
</style>
