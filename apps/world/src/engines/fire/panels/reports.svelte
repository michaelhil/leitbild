<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { stateOf } from '../../../views/scenario/states.ts'
  import { visualOf } from '../../../views/visuals.ts'

  /** What the units at the fires said, the last of each fire. How far a fire has come is said in the words of its sign on the map. */
  const { definition, follows, time, date }: PanelGiven = $props()
  type Report = { readonly label: string; readonly smoke: string; readonly flames: string; readonly stage: string; readonly by: string; readonly time: number; readonly 'smoke goes to'?: number }
  const reports = $derived((follows.reports as { readonly list?: readonly Report[] } | undefined)?.list ?? [])
  const saysOf = (stage: string): string => stateOf({ visual: visualOf(definition, 'map') ?? {}, follows: { state: stage } })?.says ?? stage
</script>

<div class="reports">
  <h2>Reports from the fires</h2>
  <ul>
    {#each reports as one, at (at)}<li><b>{one.label}</b><p>Smoke: {one.smoke}{#if one['smoke goes to'] !== undefined}, towards {Math.round(one['smoke goes to'])}°{/if}. Flames: {one.flames}. {saysOf(one.stage)}.</p><p class="quiet">{one.by}, {timeInWords(one.time, date, time)}</p></li>
    {:else}<li class="quiet">No unit has reported yet.</li>{/each}
  </ul>
</div>

<style>
  .reports { display: grid; gap: 8px; } h2 { font-size: 16px; } h2, p, ul { margin: 0; padding: 0; } ul { display: grid; gap: 8px; list-style: none; }
</style>
