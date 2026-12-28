<script lang="ts">
  import type { Data, Named } from '@leitbild/scenario'
  import type { NumberControl, SwitchControl } from '../laws/model.ts'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { calledIn } from '../../../views/scenario/shown.ts'
  import { visualOf } from '../../../views/visuals.ts'
  import { askedOf, GROUPS, hoursKept, limitsWords, numbered, orderedIn, protectionIn, setByController, setWords, standsIn, switched, unitNow, wordOf, workWords, type Offered, type Said } from './lead-controls.ts'
  import { around, becameOf, NO_READING, partsIn, standsWords, type Became } from './lead-read.ts'
  import { SURE } from './lead-controls.ts'

  /**
   * What a person does on a lead-cooled unit, beside how the unit stands now: what trips it and the reset, the eight lead pumps, and
   * under "All controls" every other switch and number of the plant, the people who can be sent out, and the eight steam generators. `held` is the unit. Each control
   * is an action of its part; a switch is sent in one of its two words, a number as a number. Why something was refused the page says
   * under the panel. All that comes and goes stands in boxes of a fixed height, so that no button moves under a finger.
   * While the unit's engine stands the panel says so and shows nothing else: what it held would be read as if it lived.
   */
  const { held, definition, visual, all, definitions, time, date, broken, may, request, choose }: PanelGiven = $props()
  const stands = $derived(standsWords(held, date, time))
  const parts = $derived(partsIn(held, all)), orders = $derived(orderedIn(parts)), unit = $derived(held.variables ?? {})
  const protection = $derived(protectionIn(held, all)), now = $derived(unitNow(unit, protection?.variables))
  /** The plant that holds the parts: where its definition says so, its panel shows the hours to a limit. */
  const plant = $derived.by(() => { const [first] = parts.values(); return first === undefined ? undefined : around(first, all) })
  const between = $derived(plant !== undefined && visualOf(definitions.get(plant.of ?? ''), 'panel')?.code === 'lead-between' && hoursKept(unit) ? plant : undefined)

  let answers = $state.raw<readonly Became[]>([])
  /** Presses not yet answered. They go out one after the other, so that none is lost and their order holds. */
  let waiting = 0, sent: Promise<unknown> = Promise.resolve()
  /** The trip pressed once: it takes a second press, so that a slip does not do it. */
  let sure = $state<string>()
  /** The steam generator whose isolation the unit asked for twice, being the last in service: the next press on it says that it is meant.
   *  Its button asks in one short word, so that it stays as high as the others and none moves. */
  let meant = $state<string>()
  /** Numbers typed and not yet sent, by the path of their control. */
  let typed = $state<Record<string, number | undefined>>({})

  const at = ({ part }: Offered): string | undefined => parts.get(part)?.name
  /** Whether it may be requested now. What the page holds is old while nothing is told: then nothing is ordered by it. */
  const able = (one: Offered): boolean => { const name = at(one); return name !== undefined && broken === undefined && may(name, one.action) }
  const press = async (component: string | undefined, action: string, words: string, data?: Named<Data>, done?: string): Promise<{ readonly done: boolean; readonly instead?: string } | undefined> => {
    if (component === undefined) return undefined
    if (waiting === 0) answers = []
    waiting += 1
    const mine = sent.then(() => request(component, action, data))
    sent = mine.catch(() => undefined)
    try {
      const answer = await mine
      // What was not done is read first.
      answers = [...answers, becameOf(words, answer, done)].sort((one, other) => Number(other.refused) - Number(one.refused))
      return answer
    } finally { waiting -= 1 }
  }
  /** An order waits until time next passes: the unit tells nothing of its own to it. */
  const ORDERED = 'ordered.'
  const push = (one: Offered): void => { void press(at(one), one.action, one.control.label, undefined, ORDERED) }
  const put = async (one: Offered<SwitchControl>, to: boolean): Promise<void> => {
    const { sent: data, words } = switched(one.control, to), key = one.control.path, again = meant === key
    meant = undefined
    const answer = await press(at(one), one.action, words, again ? { ...data, [SURE]: true } : data, ORDERED)
    if (answer !== undefined && !answer.done && answer.instead?.includes(`"${SURE}"`) === true) meant = key
  }
  const set = async (one: Offered<NumberControl>, value: number): Promise<void> => {
    const { sent: data, words } = numbered(one.control, value)
    if ((await press(at(one), one.action, words, data, ORDERED))?.done === true) typed[one.control.path] = undefined
  }
  const resets = $derived(protection !== undefined && broken === undefined && protection.variables?.['can be reset'] === true && may(protection.name, 'reset'))
</script>

<!-- One button for each of eight alike parts: its number, how it stands, and a press changes that. One that says nothing is not put anywhere. -->
{#snippet eight(switches: readonly Offered<SwitchControl>[])}
  <div class="buttons four">
    {#each switches as one, index (one.control.path)}
      {@const control = one.control}{@const word = wordOf(control, orders)}{@const on = word === control.on}
      <button type="button" aria-pressed={on} aria-label={`${control.label}: ${word}${word === NO_READING ? '' : `. Change to ${on ? control.off : control.on}`}`} disabled={word === NO_READING || !able(one)} onclick={() => void put(one, !on)} onblur={() => { if (meant === control.path) meant = undefined }}>{index + 1} <small>{meant === control.path ? 'Sure?' : word}</small></button>
    {/each}
  </div>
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
      {#each GROUPS.trips as one (one.control.path)}
        {@const key = one.control.path}
        <button type="button" class="trip" disabled={!able(one)} onclick={() => { if (sure === key) { sure = undefined; push(one) } else sure = key }} onblur={() => { if (sure === key) sure = undefined }}>{sure === key ? `Press again: ${one.control.label.toLowerCase()}` : one.control.label}</button>
      {/each}
    </div>
    <div class="buttons reset"><button type="button" disabled={!resets} onclick={() => { void press(protection?.name, 'reset', 'Trip reset') }}>Reset the trip</button></div>
    <div class="answers" role="status">{#each answers as answer, index (index)}<p class:wrong={answer.refused}>{answer.text}</p>{/each}</div>
    {#if broken !== undefined}<p class="wrong">Nothing is told now, and what stands here is old: controls disabled.</p>{/if}

    <h3>{now.heading}</h3>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="now" role="region" aria-label="The unit now" tabindex="0">
      {@render said(now.before)}
      <!-- What is not as it should be first, in its order: the box shows only a part of all. -->
      {#if now.facts.length > 0}<ol>{#each now.facts as fact (fact.text)}<li class:good={fact.good}><span class="mark">{fact.good ? 'OK' : 'Look'}</span>{fact.text}</li>{/each}</ol>{/if}
      {@render said(now.after)}
    </div>

    <h3>Lead pumps</h3>
    {@render eight(GROUPS.pumps)}
    <details>
      <summary>All controls</summary>
      {#each GROUPS.others as one (one.control.path)}
        {@const control = one.control}
        {#if control.form === 'switch'}
          {@const word = standsIn(control, orders)}
          <div class="row" role="group" aria-label={control.label}>
            <span>{control.label}{#if word === undefined} <span class="quiet">{NO_READING}</span>{/if}</span>
            <!-- Both its words, the one it stands in pressed: a press on the other puts it there. -->
            {#each control.offFirst ? [false, true] : [true, false] as to (to)}
              {@const here = word === (to ? control.on : control.off)}
              <button type="button" aria-pressed={here} disabled={!able(one)} onclick={() => { if (!here) void put(one as Offered<SwitchControl>, to) }}>{to ? control.on : control.off}</button>
            {/each}
          </div>
        {:else if control.form === 'number'}
          {@const key = control.path}{@const asked = askedOf(control, orders)}{@const value = typed[key] ?? asked}
          {#if setByController(control, orders)}
            <div class="row"><span>{control.label}</span><span class="quiet">set by its controller</span></div>
          {:else}
            <!-- The unit says why it refuses a number; the browser would stop it first, without a reason. A number that is not set leaves the field empty. -->
            <form class="row" novalidate onsubmit={event => { event.preventDefault(); if (value !== undefined) void set(one as Offered<NumberControl>, value) }}>
              <label for={`lead-controls ${held.name} ${key}`}>{control.label}</label>
              <input id={`lead-controls ${held.name} ${key}`} type="number" min={control.min} max={control.max} step="0.1" required {value} placeholder="–" disabled={!able(one)}
                oninput={event => { const typedNow = event.currentTarget.valueAsNumber; typed[key] = Number.isNaN(typedNow) ? undefined : typedNow }} />
              <span class="unit">{control.unit}</span>
              <button type="submit" disabled={!able(one) || typed[key] === undefined}>Set</button>
            </form>
            <p class="reason">{asked === undefined ? `Now: ${NO_READING}. ` : ''}{limitsWords(control)}.{control.note === undefined ? '' : ` ${control.note}`}</p>
            {#if setWords(control, orders) !== undefined}<p class="reason">{setWords(control, orders)}</p>{/if}
          {/if}
        {:else}
          <div class="buttons"><button type="button" disabled={!able(one)} onclick={() => push(one)}>{control.label}</button></div>
        {/if}
      {/each}
      <h3>Send people</h3>
      <!-- Work out in the plant takes its time. Each button always says how its work stands, so none grows or moves. -->
      <div class="buttons">
        {#each GROUPS.people as one (one.control.path)}
          <button type="button" disabled={!able(one)} onclick={() => push(one)}>{one.control.label} <small>{workWords(one.control, parts)}</small></button>
        {/each}
      </div>
      <h3>Steam generators</h3>
      {@render eight(GROUPS.generators)}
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
  small { display: block; font-size: 11px; color: var(--quiet); }
  button[aria-pressed='true'] { border-color: var(--accent); }
  .trip { border-color: var(--wrong); color: var(--wrong); font-weight: 700; }
  .trip, .reset button { height: 48px; }
  /* Four lines: what became of each press. */
  .answers { box-sizing: border-box; height: 72px; overflow: auto; color: var(--quiet); }
  p { margin: 0; overflow-wrap: anywhere; }
  .unit-now { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; }
  .now { box-sizing: border-box; display: grid; align-content: start; gap: 8px; height: 232px; overflow: auto; padding: 8px; border: 1px solid var(--edge); border-radius: 5px; }
  ol { margin: 0; padding: 0; list-style: none; }
  li { display: flex; gap: 8px; padding: 4px 0; border-top: 1px solid var(--edge); font-weight: 600; }
  .good { color: var(--quiet); font-weight: 400; }
  .mark { flex: 0 0 48px; }
  details { border-top: 1px solid var(--edge); }
  summary { min-height: 32px; line-height: 32px; font-weight: 600; }
  .row { display: flex; align-items: center; gap: 6px; margin: 4px 0; }
  .row > :first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .row button { min-width: 48px; min-height: 36px; }
  input { width: 72px; text-align: right; font-variant-numeric: tabular-nums; }
  .unit { width: 28px; color: var(--quiet); }
  .reason { margin: 0 0 8px; color: var(--quiet); }
</style>
