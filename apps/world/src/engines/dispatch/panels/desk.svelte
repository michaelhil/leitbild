<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import Call from '../Call.svelte'
  import Contacts from '../Contacts.svelte'
  import { sitesIn } from '../deliver.ts'
  import { outcomeInWords, outcomesOf } from '../outcomes.ts'
  import SiteState from '../SiteState.svelte'
  import { besideTheClock, callsIn, carriesOf, contactsIn, countsOf, doesOf, groupsIn, inMinutes, isFree, isNew, labelOf, saidByDispatch, unitsIn, waitOf } from '../seen.ts'

  /** A desk from which units are sent: the calls its role sees, the most urgent first, one of them open, the units with what each does, and
   *  what they found of others. */
  const given: PanelGiven = $props()
  const said = $derived(saidByDispatch(given)), units = $derived(unitsIn(given)), all = $derived(callsIn(given, said)), waiting = $derived(all.filter(({ is }) => is.does !== 'closed')), closed = $derived(all.filter(({ is }) => is.does === 'closed'))
  let chosen = $state<string>()
  const sites = $derived(sitesIn(units)), contacts = $derived(contactsIn(given))
  const groups = $derived(groupsIn(given, units.filter(unit => unit.moves)))
  const open = (name: string): void => { chosen = name; given.opens(name) }
  const outcomes = $derived(outcomesOf(all, given.time))
  const call = $derived(all.find(({ name }) => name === chosen))
</script>

<div class="desk">
  <p class="counts">{countsOf(all, units, said, given.time)}</p>
  <section aria-label={said.word('calls', 'Calls')}>
    <h2>{said.word('calls', 'Calls')} <span class="quiet">{waiting.length}</span></h2>
    <ol>
      {#each waiting as one (one.name)}{@const wait = waitOf(one, given.time)}<li><button type="button" class:chosen={one.name === chosen} aria-pressed={one.name === chosen} onclick={() => open(one.name)}><b>{one.priority}</b> <span>{one.label}</span>{#if isNew(one, given.isOpened)} <span class="new">New</span>{/if} {#if besideTheClock(one, wait.says)}<span class="quiet">{besideTheClock(one, wait.says)}</span> {/if}<span class={wait.late ? 'late' : 'quiet'}>{wait.says}</span></button></li>
      {:else}<li class="quiet">{said.word('noCalls', 'No calls waiting')}</li>{/each}
    </ol>
    {#if closed.length > 0}<details><summary>Closed: {closed.length}</summary><ol>{#each closed as one (one.name)}<li><button type="button" onclick={() => open(one.name)}>{one.label}</button></li>{/each}</ol></details>{/if}
    {#if all.length > 0}<details><summary>How it went so far</summary>
      {#if outcomes.each.length > 1}<p><b>All</b> {outcomeInWords(outcomes.all)}</p>{/if}
      <ul>{#each outcomes.each as one (one.priority)}<li><b>{one.priority}</b> {outcomeInWords(one)}</li>{/each}</ul></details>{/if}
  </section>
  {#if call !== undefined}{#key call.name}<Call {call} {units} {said} {given} />{/key}{:else}<p class="quiet">Choose a call to see it and to send units.</p>{/if}
  <section aria-label={said.word('units', 'Units')}>
    <h2>{said.word('units', 'Units')}</h2>
    <div class="units">{#each groups as group (group.label)}
      {#if groups.length > 1}<h3>{group.label} <span class="quiet">{group.units.filter(isFree).length} of {group.units.length} free</span></h3>{/if}
      <ul>{#each group.units as unit (unit.name)}<li><button type="button" onclick={() => given.choose(unit.name)}><span>{unit.label}</span> <span class="quiet">{doesOf(unit, said)}{#if typeof unit.is.call === 'string'}: {labelOf(given, unit.is.call)}{/if}{#if typeof unit.is['arrives at'] === 'number'}, there in {inMinutes(Number(unit.is['arrives at']) - given.time)}{/if}</span>{#if carriesOf(unit, said)} <span>{carriesOf(unit, said)}</span>{/if}</button></li>{/each}</ul>
    {:else}<p class="quiet">This role sees no unit.</p>{/each}</div>
  </section>
  {#if contacts !== undefined}<section aria-label={said.word('tracks', 'Contacts')}>
    <h2>{said.word('tracks', 'Contacts')} <span class="quiet">{contacts.length}</span></h2>
    <Contacts {contacts} {said} time={given.time} />
  </section>{/if}
  {#if sites.length > 0}<section aria-label="Sites">
    <h2>Sites <span class="quiet">{sites.length}</span></h2>
    <ul>{#each sites as site (site.name)}<li class="site"><button type="button" onclick={() => given.choose(site.name)}>{site.label}</button><SiteState {site} {said} {given} /></li>{/each}</ul>
  </section>{/if}
</div>

<style>
  .desk { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 18px; align-items: start; min-width: 0; font-size: 13px; }
  .counts { grid-column: 1 / -1; margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  section { min-width: 0; } details { margin-top: 6px; } p { margin: 0 0 4px; } h2 { margin: 0 0 6px; font-size: 14px; } h3 { margin: 8px 0 4px; font-size: 13px; } h3:first-child { margin-top: 0; } ol { max-height: 320px; overflow: auto; } ol, ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; margin: 0; padding: 0; list-style: none; }
  .site { display: grid; gap: 4px; margin-bottom: 8px; } li button { display: flex; flex-wrap: wrap; gap: 6px; width: 100%; min-height: 32px; text-align: left; white-space: normal; overflow-wrap: anywhere; } li button > * { min-width: 0; } .late { color: var(--wrong); font-weight: 600; } .new { padding: 0 6px; border-radius: 8px; background: var(--text); color: var(--panel); font-weight: 600; } span { font-variant-numeric: tabular-nums; } .chosen { outline: 2px solid var(--text); outline-offset: -2px; }
</style>
