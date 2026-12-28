<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import AlarmList from '../AlarmList.svelte'
  import Outages from '../Outages.svelte'
  import Overview from '../Overview.svelte'
  import Stages from '../Stages.svelte'
  import { frequencyOf, happenedIn } from '../seen.ts'

  /** The desk of a grid: its frequency, always in sight, and below it one of its parts: how the grid is, its alarms, what it would not stand, or its load shedding. */
  const given: PanelGiven = $props()
  const frequency = $derived(frequencyOf(given)), happened = $derived(happenedIn(given))
  const alarms = $derived(given.all.get(`${given.held.name}/alarms`)?.variables), unseen = $derived(Number(alarms?.['not acknowledged'] ?? 0))
  type Part = 'overview' | 'alarms' | 'outages' | 'stages'
  const parts = $derived<readonly (readonly [part: Part, says: string])[]>([
    ['overview', 'Overview'], ['alarms', `Alarms: ${Number(alarms?.standing ?? 0)}${unseen > 0 ? `, ${unseen} not acknowledged` : ''}`], ['outages', 'If a line is lost (N-1)'], ['stages', 'Load shedding'],
  ])
  let part = $state<Part>('overview')
</script>

<div class="grid">
  <div class="frequency" data-band={frequency.band} title="The frequency of the largest island by its demand">
    <strong>{frequency.says}</strong>{#if frequency.band !== 'none'} <span>Hz</span>{/if}
    <p>{frequency.means}{#if frequency.change !== ''}, {frequency.change}{/if}</p>
    {#if happened.lowest !== undefined}<p><b>{happened.lowest}</b></p>{/if}
  </div>
  {#if happened.news !== undefined}<p role="status">Last: {happened.news}</p>{/if}
  <div class="parts" role="group" aria-label="Parts of the panel">{#each parts as [name, says] (name)}<button type="button" aria-pressed={part === name} onclick={() => { part = name }}>{says}</button>{/each}</div>
  {#if part === 'overview'}<Overview {given} />{:else if part === 'alarms'}<AlarmList {given} />{:else if part === 'stages'}<Stages {given} />{/if}
  <!-- What was worked out there stays while another part is open. -->
  <div hidden={part !== 'outages'}><Outages {given} /></div>
</div>

<style>
  .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; font-size: 13px; }
  .frequency { justify-self: start; padding: 4px 14px 6px; border: 2px solid var(--edge); border-left-width: 8px; border-radius: 6px; } strong { font-size: 34px; line-height: 1.15; font-variant-numeric: tabular-nums; } .frequency span { font-size: 16px; } p { font-variant-numeric: tabular-nums; }
  .parts { display: flex; flex-wrap: wrap; gap: 6px; } [aria-pressed='true'] { border-color: var(--accent); background: var(--accent); color: var(--panel); }
  [data-band='in'] { border-color: #12805c; } [data-band='near'] { border-color: #e0a100; } [data-band='far'], [data-band='none'] { border-color: #d92d20; }
</style>
