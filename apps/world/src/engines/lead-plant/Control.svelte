<script lang="ts">
  import type { Data, Named } from '@leitbild/scenario'
  import type { NumberControl, SwitchControl } from './laws/model.ts'
  import { askedOf, limitsWords, numbered, ORDERED, setByController, setWords, standsIn, SURE, switched, wordOf, workWords, type Offered, type Orders, type Press } from './panels/lead-controls.ts'
  import { NO_READING, type Parts } from './panels/lead-read.ts'

  /**
   * One control of a lead-cooled unit, for every panel that offers it: the unit's own and that of a part. A switch is sent in one of
   * its two words, a number as a number. What loses something that is not simply taken back takes a second press, and the first says
   * what is lost. `short`: a switch as one button of eight alike, with its number, and a press puts it the other way.
   */
  const { one, parts, orders, id, able, press, says, short }: {
    readonly one: Offered; readonly parts: Parts; readonly orders: Orders
    /** What its field is called on the page, one of its own for each panel. */
    readonly id: string
    /** Whether it may be requested now. */
    readonly able: boolean
    readonly press: Press
    /** Says a sentence where the panel says what became of a press. */
    readonly says: (sentence: string) => void
    readonly short?: number
  } = $props()
  const control = $derived(one.control), at = $derived(parts.get(one.part)?.name)
  /** Pressed once, and it takes a second press, so that a slip does not do it. */
  let sure = $state(false)
  /** The steam generator whose isolation the unit asked for twice, being the last in service: the next press on it says that it is meant.
   *  Its button asks in one short word, so that it stays as high as the others and none moves. */
  let meant = $state(false)
  /** The number typed and not yet sent. */
  let typed = $state<number>()

  const push = (): void => { void press(at, one.action, control.label, undefined, ORDERED) }
  const put = async (its: SwitchControl, to: boolean): Promise<void> => {
    const { sent, words } = switched(its, to), data: Named<Data> = meant && to ? { ...sent, [SURE]: true } : sent
    meant = false
    const answer = await press(at, one.action, words, data, ORDERED)
    if (answer !== undefined && !answer.done && answer.instead?.includes(`"${SURE}"`) === true) meant = true
  }
  const set = async (its: NumberControl, value: number): Promise<void> => {
    const { sent, words } = numbered(its, value)
    if ((await press(at, one.action, words, sent, ORDERED))?.done === true) typed = undefined
  }
</script>

{#if control.form === 'switch' && short !== undefined}
  <!-- One that says nothing is not put anywhere. -->
  {@const word = wordOf(control, orders)}{@const on = word === control.on}
  <button type="button" aria-pressed={on} aria-label={`${control.label}: ${word}${word === NO_READING ? '' : `. Change to ${on ? control.off : control.on}`}`} disabled={word === NO_READING || !able} onclick={() => void put(control, !on)} onblur={() => { meant = false }}>{short} <small>{meant ? 'Sure?' : word}</small></button>
{:else if control.form === 'switch'}
  {@const word = standsIn(control, orders)}
  <div class="row" role="group" aria-label={control.label}>
    <span>{control.label}{#if word === undefined} <span class="quiet">{NO_READING}</span>{/if}</span>
    <!-- Both its words, the one it stands in pressed: a press on the other puts it there. -->
    {#each control.offFirst ? [false, true] : [true, false] as to (to)}
      {@const here = word === (to ? control.on : control.off)}
      <button type="button" aria-pressed={here} disabled={!able} onclick={() => { if (!here) void put(control, to) }} onblur={() => { meant = false }}>{to ? (meant ? 'Sure?' : control.on) : control.off}</button>
    {/each}
  </div>
{:else if control.form === 'number'}
  {@const asked = askedOf(control, orders)}{@const value = typed ?? asked}
  {#if setByController(control, orders)}
    <div class="row"><span>{control.label}</span><span class="quiet">set by its controller</span></div>
  {:else}
    <!-- The unit says why it refuses a number; the browser would stop it first, without a reason. A number that is not set leaves the field empty. -->
    <form class="row" novalidate onsubmit={event => { event.preventDefault(); if (value !== undefined) void set(control, value) }}>
      <label for={id}>{control.label}</label>
      <input {id} type="number" min={control.min} max={control.max} step="0.1" required {value} placeholder="–" disabled={!able}
        oninput={event => { const now = event.currentTarget.valueAsNumber; typed = Number.isNaN(now) ? undefined : now }} />
      <span class="unit">{control.unit}</span>
      <button type="submit" disabled={!able || typed === undefined}>Set</button>
    </form>
    <p class="reason">{asked === undefined ? `Now: ${NO_READING}. ` : ''}{limitsWords(control)}.{control.note === undefined ? '' : ` ${control.note}`}</p>
    {#if setWords(control, orders) !== undefined}<p class="reason">{setWords(control, orders)}</p>{/if}
  {/if}
{:else if control.loses !== undefined}
  {@const loses = control.loses}
  <button type="button" class="whole trip" disabled={!able} onclick={() => { if (sure) { sure = false; push() } else { sure = true; says(loses) } }} onblur={() => { sure = false }}>{sure ? `Press again: ${control.label.toLowerCase()}` : control.label}</button>
{:else}
  <!-- Work out in the plant takes its time. Its button always says how the work stands, so it does not grow or move. -->
  <button type="button" class="whole" disabled={!able} onclick={push}>{control.label}{#if control.left !== undefined} <small>{workWords({ left: control.left }, parts)}</small>{/if}</button>
{/if}

<style>
  button { min-height: 44px; white-space: normal; }
  small { display: block; font-size: 11px; color: var(--quiet); }
  button[aria-pressed='true'] { border-color: var(--accent); }
  .whole { width: 100%; }
  .trip { height: 48px; border-color: var(--wrong); color: var(--wrong); font-weight: 700; }
  .row { display: flex; align-items: center; gap: 6px; margin: 4px 0; }
  .row > :first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .row button { min-width: 48px; min-height: 36px; }
  input { width: 72px; text-align: right; font-variant-numeric: tabular-nums; }
  .unit { width: 28px; color: var(--quiet); }
  .reason { margin: 0 0 8px; color: var(--quiet); overflow-wrap: anywhere; }
</style>
