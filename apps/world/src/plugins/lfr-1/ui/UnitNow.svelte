<script lang="ts">
  import type { LfrProjection } from '../../../engines/lead-plant/laws/model.ts'

  // How the unit stands now: after a trip its facts and the one procedure that says what to do, at power what each alarm
  // says and asks for. The panel shows it, and the display window over the picture (WindowTools.svelte).
  const { projection }: { readonly projection: LfrProjection } = $props()
  /** The alarm that leads the box, if one does (list.ts). */
  const before = $derived(projection.asks.filter(({ title }) => title === projection.first?.title))
</script>

{#if projection.reason !== undefined}<p>{projection.reason}</p>{/if}
{#if projection.firstCause !== undefined}<p>First cause: <strong class="bad">{projection.firstCause}</strong>.{#if projection.stoodAtTrip !== undefined}{' '}{projection.stoodAtTrip}{/if}</p>{/if}
{#if projection.reset?.refused !== undefined}<p>No reset: {projection.reset.refused}.</p>{:else if projection.reset !== undefined && projection.tripped}<p>After the reset the shutdown rods stay in until they are drawn out.</p>{/if}
{#if projection.lead !== undefined}<p>{projection.lead}</p>{/if}
<!-- The list says it too, where there is one. -->
{#if projection.facts === undefined && projection.steamGenerators !== undefined}<p>{projection.steamGenerators}</p>{/if}
<!-- Only an alarm that cannot wait stands before the facts: with all power lost five urgent ones would push them out of sight. -->
{#each before as { title, text } (title)}<p><strong class="bad">{title}.</strong> {text}</p>{/each}
{#if projection.procedure !== undefined}<p>What to do stands in the procedure <strong>{projection.procedure.title}</strong>{projection.procedure.title.endsWith('?') ? '' : '.'}</p>{/if}
<!-- What is not as it should be first, in its order: the box shows only a part of all. -->
{#if projection.facts !== undefined}
  <ol>
    {#each [...projection.facts].sort((one, other) => Number(one.good) - Number(other.good)) as fact (fact.text)}<li class:good={fact.good}><span class="mark">{fact.good ? 'OK' : 'Look'}</span>{fact.text}</li>{/each}
  </ol>
{/if}
{#each projection.asks.filter(ask => !before.includes(ask)) as { title, text, urgent } (title)}<p><strong class:bad={urgent}>{title}.</strong> {text}</p>{/each}
{#if projection.facts === undefined && projection.asks.length === 0}<p>No alarm asks for anything.</p>{/if}

<style>
  p { margin: 0 0 8px; overflow-wrap: anywhere; }
  .bad { color: var(--critical); }
  ol { margin: 0 0 8px; padding: 0; list-style: none; }
  li { display: flex; gap: 8px; padding: 4px 0; border-top: 1px solid var(--border); font-weight: 600; }
  .good { color: var(--muted); font-weight: 400; }
  .mark { flex: 0 0 48px; }
</style>
