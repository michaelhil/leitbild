<script lang="ts">
  import { type Data, type Named, fullName, scenarioOf } from '@leitbild/scenario'
  import { placeOf } from '@leitbild/view'
  import { clockText, metresBetween, taskText, tonnesText } from '../../../plugins/shared-place/task.ts'
  import { taskOf, workOf } from '../counting.ts'

  /** The task of a quarry: how it stands, how far its machine is from where the stone goes, and, once it has ended, the result. */
  type Part = { readonly name: string; readonly where?: unknown; readonly parameters?: Named<Data>; readonly variables?: Named<Data> }
  const { held, all }: { readonly held: Part; readonly all: ReadonlyMap<string, Part> } = $props()
  const parameters = $derived(held.parameters ?? {}), variables = $derived(held.variables ?? {})
  /** A look tells a name as the scenario writes it: read from the scenario the task is in. */
  const carrier = $derived(fullName(scenarioOf(held.name) ?? '/', String(parameters.carrier)) ?? '')
  const task = $derived(taskOf(parameters, variables)), result = $derived(task.state), ended = $derived(result?.ended !== undefined)
  const labelOf = (name: string): string => String(all.get(name)?.parameters?.label ?? name)
  const pointOf = (one: Part | undefined): readonly [number, number] | undefined => {
    const at = (one && placeOf(one as Parameters<typeof placeOf>[0])) as { readonly lon?: number; readonly lat?: number } | undefined
    return at?.lon === undefined || at.lat === undefined ? undefined : [at.lon, at.lat]
  }
  const metres = $derived.by(() => { const [from, to] = [pointOf(all.get(carrier)), pointOf(held)]; return from && to ? metresBetween(from, to) : undefined })
</script>

<strong>{labelOf(held.name)}: {tonnesText(task.tonnes)} of stone in {task.minutes} minutes</strong>
<p role="status">{taskText(task)}.</p>
{#if !ended && metres !== undefined}<p class="quiet">{labelOf(carrier)}: {metres <= task.withinM ? 'it is there, and may tip' : `${Math.round(metres)} m from it`}</p>{/if}
{#if result !== undefined && (ended || result.elsewhereT > 0)}<p class="quiet">{tonnesText(result.loadedT)} loaded, {tonnesText(result.elsewhereT)} tipped elsewhere</p>{/if}
{#if ended}
  <table>
    <thead><tr><th scope="col">Machine</th><th scope="col">Moved</th><th scope="col">Stood still</th><th scope="col">No driver</th></tr></thead>
    <tbody>{#each workOf(variables) as [name, { moved, stood, nobody }] (name)}<tr><th scope="row">{labelOf(name)}</th><td>{clockText(moved)}</td><td>{clockText(stood)}</td><td>{clockText(nobody)}</td></tr>{/each}</tbody>
  </table>
{/if}

<style>
  p { margin: 0; font-variant-numeric: tabular-nums; } table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 6px 3px 0; text-align: left; font-weight: 400; }
</style>
