<script lang="ts">
  import { inHandOf, listsOf, standsIn } from '../../../views/in-hand.ts'
  import Levers from '../../../views/Levers.svelte'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { inWords } from '../../../views/visuals.ts'

  /**
   * The driver of a machine: what the machine does and carries, where it points, its levers and what can be done with stone, and what the last digging or
   * emptying came to. `held` is the role, and the machine is what contains it. A page may have two machines: the keys work the one that was used last.
   */
  const { held, all, definitions, may, request, hold }: PanelGiven = $props()
  const machine = $derived(held.name.slice(0, held.name.lastIndexOf('/'))), work = $derived(`${machine}/stone-work`), now = $derived(all.get(machine)?.variables ?? {}), does = $derived(all.get(work)?.variables?.does), came = $derived(all.get(work)?.variables?.['came to'])
  const hand = $derived(inHandOf(machine, all, definitions, may))
  const lists = $derived(listsOf(machine, all, definitions)), reads = $derived(standsIn(machine, all, definitions))
  /** Where it points, from north and clockwise, as a compass has it; `turn` goes the other way round. */
  const heading = $derived.by(() => { const turn = (now.at as { readonly turn?: number } | null | undefined)?.turn; return turn === undefined ? undefined : Math.round(360 - turn) % 360 })
</script>

<strong>{inWords(all.get(machine)?.parameters?.label)}</strong>
<dl>
  <div><dt>Does</dt><dd>{inWords(does)}</dd></div>
  <div><dt>Speed</dt><dd>{inWords(typeof now.speed === 'number' ? Math.round(now.speed) : undefined, 'km/h')}</dd></div>
  <div><dt>Load</dt><dd>{inWords(typeof now.load === 'number' ? Math.round(now.load * 10) / 10 : undefined, 't')}</dd></div>
  <div><dt>Points</dt><dd>{inWords(heading, 'deg')}{#if heading !== undefined}{' '}<span class="way" aria-hidden="true" style:transform={`rotate(${heading}deg)`}>↑</span>{/if}</dd></div>
</dl>
<div><Levers {hand} {lists} {reads} {hold} {request} called={inWords(all.get(machine)?.parameters?.label)} about="Hold a button, or the key on it. Let go, and it stays as high as it is." /></div>
{#if typeof came === 'string'}<p aria-live="polite">{came}</p>{/if}

<style>
  dl { display: flex; gap: 16px; margin: 0; } dt { font-size: 12px; } dd { margin: 0; font-variant-numeric: tabular-nums; }
  .way { display: inline-block; } p { margin: 0; }
</style>
