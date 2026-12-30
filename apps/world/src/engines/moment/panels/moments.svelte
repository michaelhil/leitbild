<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { calledIn, definitionOf, namesFrom } from '../../../views/scenario/shown.ts'

  /** What the moments tell now: what happened, since when, and the components it is about. Before the first there is nothing to show. */
  const { held, follows, all, definitions, time, date, choose }: PanelGiven = $props()
  const points = $derived([...new Set(namesFrom(held, follows.points))].filter(name => all.has(name)))
</script>

{#if typeof follows['told at'] === 'number'}
  <h2>{follows.label || 'Now'} <span class="quiet">{timeInWords(follows['told at'], date, time)}</span></h2>
  <p class="say">{follows.say}</p>
  {#if points.length > 0}<p class="row"><span class="quiet">Look at</span> {#each points as name (name)}<button type="button" onclick={() => choose(name)}>{calledIn(all.get(name)!, definitionOf(all.get(name), definitions))}</button>{/each}</p>{/if}
{/if}

<style>h2 { font-size: 16px; } h2 span { font-size: 12px; font-weight: 400; } p { overflow-wrap: anywhere; } .say { white-space: pre-line; } .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }</style>
