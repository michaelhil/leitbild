<script lang="ts">
  import type { PanelGiven } from '../../../views/panel.ts'
  import { calledIn, definitionOf, namesFrom } from '../../../views/scenario/shown.ts'

  /** What a guide says now: what to do, the components it means, the answers to choose from, and "Go on" where the step waits for nothing else. */
  const { held, follows, all, definitions, may, request, choose }: PanelGiven = $props()
  const choices = $derived((follows.choices ?? []) as readonly string[]), wrong = $derived((follows['not right'] ?? []) as readonly string[])
  const points = $derived([...new Set(namesFrom(held, follows.points))].filter(name => all.has(name)))
</script>

{#if follows.ended === true}<p class="quiet">The guide has come to its end.</p>
{:else if follows.label || follows.say}
  <h2>{follows.label}</h2>
  <p>{follows.say}</p>
  {#if points.length > 0}<p class="row"><span class="quiet">Look at</span> {#each points as name (name)}<button type="button" onclick={() => choose(name)}>{calledIn(all.get(name)!, definitionOf(all.get(name), definitions))}</button>{/each}</p>{/if}
  {#if follows.offers}<p class="quiet">To ask an AI: “{follows.offers}”</p>{/if}
  {#if choices.length > 0}
    <p class="row">{#each choices as choice, at (at)}<button type="button" disabled={wrong.includes(choice) || !may(held.name, 'answer')} onclick={() => request(held.name, 'answer', { choice })}>{choice}</button>{/each}</p>
    {#if wrong.length > 0}<p class="quiet">Not right: {wrong.join(', ')}.</p>{/if}
  {/if}
  {#if follows['go on'] === true && may(held.name, 'go on')}<div><button type="button" onclick={() => request(held.name, 'go on')}>Go on</button></div>{/if}
{/if}

<style>h2 { font-size: 16px; } p { overflow-wrap: anywhere; } .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }</style>
