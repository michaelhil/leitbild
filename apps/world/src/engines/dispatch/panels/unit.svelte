<script lang="ts">
  import type { Answer, Data, Named } from '@leitbild/scenario'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { ARRIVES_WITHIN } from '../arrives-within.ts'
  import { sitesIn } from '../deliver.ts'
  import DeliverTo from '../DeliverTo.svelte'
  import { checkedOf, noting } from '../notes.ts'
  import SideOf from '../SideOf.svelte'
  import SiteState from '../SiteState.svelte'
  import { callsIn, carriesOf, contactsIn, doesOf, inMinutes, isBusy, labelOf, listIn, saidByDispatch, unitsIn } from '../seen.ts'

  /** One unit or one site: what it does, where it goes, and the orders the role may give it. */
  const given: PanelGiven = $props()
  type Stop = { readonly id: string; readonly to: string; readonly 'under way': boolean; readonly 'arrives at'?: number }
  // The panel of a crew shows the unit it is in.
  const own = $derived(given.held.name), name = $derived(given.held.role === undefined ? own : own.slice(0, own.lastIndexOf('/'))), said = $derived(saidByDispatch(given)), units = $derived(unitsIn(given)), unit = $derived(units.find(one => one.name === name))
  const places = $derived([...callsIn(given, said).filter(({ is }) => is.does !== 'closed'), ...units.filter(one => !one.moves)]), stops = $derived(listIn<Stop>(unit?.is.plan))
  const contacts = $derived((contactsIn(given, name) ?? []).filter(({ is }) => is === 'identified'))
  const ordered = $derived(unit?.is['last order'] as { readonly by: string; readonly what: string } | null | undefined ?? undefined)
  const site = $derived(sitesIn(units).find(one => one.name === name))
  /** The stops of an order that is not given yet, in their order; and what the engine said it comes to, as long as it is the same order. */
  let to = $state.raw<readonly string[]>([]), checked = $state.raw<{ readonly of: string; readonly says: readonly string[] }>(), isChecking = $state(false)
  let contact = $state(''), note = $state('')
  const may = (action: string): boolean => given.may(name, action)
  const request = noting((...asked) => given.request(...asked), says => { note = says })
  const tell = (action: string, sent?: Named<Data>): Promise<Answer> => request(name, action, sent)
  const goesTo = (stop: number, place: string): void => { to = [...to.slice(0, stop), ...(place === '' ? [] : [place]), ...to.slice(stop + 1)] }
  const orderOf = (when?: 'now' | 'after'): Named<Data> => ({ to: [...to], ...(when === undefined ? {} : { when }), ...(when === 'now' && typeof unit?.is.call === 'string' ? { drops: unit.is.call } : {}) })
  const order = async (when?: 'now' | 'after'): Promise<void> => { if ((await tell('order', orderOf(when))).done) to = [] }
  /** The order is tried as it would be given; for a unit that is busy both ways it could be. */
  const check = async (): Promise<void> => {
    const { tries } = given, of = to.join(' ')
    if (tries === undefined || unit === undefined) return
    isChecking = true
    try {
      if (!isBusy(unit)) checked = { of, says: [checkedOf(await tries(name, 'order', orderOf()))] }
      else checked = { of, says: [`After what it does now: ${checkedOf(await tries(name, 'order', orderOf('after')))}`, `Now: ${checkedOf(await tries(name, 'order', orderOf('now')))}`] }
    } finally { isChecking = false }
  }
</script>

{#if unit !== undefined}
  <div class="unit">
    <h2>{unit.label}</h2>
    {#if typeof unit.is.side === 'string'}<p><SideOf side={unit.is.side} colour={typeof unit.is['side colour'] === 'string' ? unit.is['side colour'] : undefined} /></p>{/if}
    {#if unit.moves}
      <p>{doesOf(unit, said)}{#if typeof unit.is.call === 'string'}: {labelOf(given, unit.is.call)}{/if}{#if typeof unit.is['arrives at'] === 'number'}, there in {inMinutes(Number(unit.is['arrives at']) - given.time)}{/if}</p>
      {#if typeof unit.is['goes at'] === 'number' && unit.is['goes at'] !== 0}<p>{Math.round(Math.abs(unit.is['goes at']) * 3.6)} km/h{#if unit.is['goes at'] < 0}, backwards{/if}{#if unit.is['slowed by']}, slowed: {unit.is['slowed by']}{/if}</p>{/if}
      {#if carriesOf(unit, said)}<p>{carriesOf(unit, said)}</p>{/if}
      {#if unit.is.condition !== undefined && unit.is.condition !== 'healthy'}<p class="alert">{unit.is.condition}</p>{/if}
    {:else if site !== undefined}<SiteState {site} {said} {given} />{:else}<p>A place units can be sent to.</p>{/if}
    {#if ordered !== undefined}<p class="quiet" aria-live="polite">Last order: {ordered.what}, {typeof unit.is['ordered from'] === 'string' ? labelOf(given, unit.is['ordered from']) : ordered.by.replace(/^by itself: .*/, 'by itself')}</p>{/if}
    {#each Array.isArray(unit.is.alerts) ? unit.is.alerts : [] as alert, at (at)}<p class="alert" role="alert">{alert}</p>{/each}
    {#if stops.length > 0}<ol>{#each stops as stop (stop.id)}<li>{stop.to}{#if stop['under way']}{' '}<span class="quiet">now</span>{/if}{#if typeof stop['arrives at'] === 'number'}<span class="quiet">, there in {inMinutes(stop['arrives at'] - given.time)}</span>{/if}{#if may('remove stop')} <button type="button" aria-label="Take this stop out: {stop.to}" onclick={() => tell('remove stop', { stop: stop.id })}>Take this stop out</button>{/if}</li>{/each}</ol>{/if}
    {#if unit.moves && unit.is.does !== 'destroyed'}
      {#if may('order')}
        {#each [...to, ''] as stop, at (at)}<label>{at === 0 ? 'Send it to' : 'Then to'} <select value={stop} onchange={event => goesTo(at, event.currentTarget.value)}><option value="">{stop === '' ? 'Choose' : 'Not there'}</option>{#each places.filter(place => place.name === stop || !to.includes(place.name)) as place (place.name)}<option value={place.name}>{place.label}</option>{/each}</select></label>{/each}
        <div class="row">{#if isBusy(unit)}<button type="button" disabled={to.length === 0} onclick={() => order('after')}>After what it does now</button><button type="button" disabled={to.length === 0} onclick={() => order('now')}>Now, and drop that</button>{:else}<button type="button" disabled={to.length === 0} onclick={() => order()}>Send</button>{/if}{#if given.tries !== undefined}<button type="button" disabled={to.length === 0 || isChecking} onclick={check}>Check it first</button>{/if}</div>
        <div aria-live="polite">{#if checked !== undefined && checked.of === to.join(' ')}{#each checked.says as one, at (at)}<p>{one}</p>{/each}{/if}</div>
      {/if}
      <DeliverTo {unit} {units} {given} {request} />
      <div class="row">
        {#if may('recall')}<button type="button" onclick={() => tell('recall')}>Send it back</button>{/if}
        {#if may('undo') && unit.is['can be taken back'] === true}<button type="button" onclick={() => tell('undo')}>Take the last order back</button>{/if}
        {#if unit.is.stopped === true && may('go on')}<button type="button" onclick={() => tell('go on')}>Let it go on</button>{/if}
        {#if (unit.is.stopped !== true || unit.is['by hand'] === true) && may('halt')}<button type="button" onclick={() => tell('halt')}>Tell it to stand</button>{/if}
      </div>
      {#if given.held.role !== undefined && may('steer')}<p class="quiet">You can steer it yourself in the 3D view. You see the cars near it there, but they do not see you, and it drives through what is in its way. Stop it within {ARRIVES_WITHIN} metres of its call, and it has arrived. When nobody steers it any more, it soon goes on by itself.</p>{/if}
      {#if typeof unit.is.fires === 'string'}
        {#if may('may fire')}<label>It fires <select value={unit.is.fires} onchange={event => tell('may fire', { when: event.currentTarget.value })}><option value="hold">never</option><option value="return-fire">only in answer</option><option value="free">at what it may</option></select></label>{/if}
        {#if may('engage') && contacts.length > 0}<label>First at <select bind:value={contact} onchange={() => tell('engage', { contact: Number(contact) })}><option value="" disabled>Choose</option>{#each contacts as one, at (at)}<option value={String(one.number)}>{one.label}</option>{/each}</select></label>{/if}
      {/if}
    {/if}
    <p class="quiet" aria-live="polite">{note}</p>
  </div>
{/if}

<style>
  .unit { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; } h2 { font-size: 16px; } h2, p, ol { margin: 0; } ol { padding-left: 18px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; } button, select { min-height: 32px; } select { max-width: 100%; } .alert { color: var(--wrong); font-weight: 600; }
</style>
