<script lang="ts">
  import { untrack } from 'svelte'
  import { type Answer, type Data, type Line, type Named, fullName, scenarioOf } from '@leitbild/scenario'
  import { placeOf } from '@leitbild/view'
  import { clockText, metresBetween, taskText, tonnesText } from '../../../plugins/shared-place/task.ts'
  import { linesAbove } from '../../../views/display/earlier.ts'
  import { type Worked, taskOf, workOf } from '../counting.ts'
  import { droveIn } from '../driven.ts'

  /** The task of a quarry: how it stands, how far its machine is from where the stone goes, and, once it has ended, the result, with who drove each
   *  machine as far as what was written down says it. */
  type Part = { readonly name: string; readonly where?: unknown; readonly parameters?: Named<Data>; readonly variables?: Named<Data>; readonly contains?: readonly string[]; readonly role?: unknown }
  const { held, all, lines, looksAt }: { readonly held: Part; readonly all: ReadonlyMap<string, Part>; readonly lines: readonly Line[]; readonly looksAt?: (component: string, since?: number) => Promise<Answer> } = $props()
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
  /** The role in a machine from which it is driven. */
  const driverOf = (name: string): string | undefined => all.get(name)?.contains?.find(one => all.get(one)?.role !== undefined)
  /** The page holds the last lines only, so all that was written of each driver's role is read once the task has ended. As text, so that it is read
   *  anew only when it is another. */
  const wanted = $derived(JSON.stringify(ended ? workOf(variables).flatMap(([name]) => driverOf(name) ?? []) : []))
  let written = $state.raw<ReadonlyMap<string, readonly Line[]>>(new Map())
  $effect(() => {
    const roles = JSON.parse(wanted) as readonly string[], looks = untrack(() => looksAt)
    let over = false
    written = new Map()
    if (looks !== undefined) for (const role of roles) void linesAbove(looks, role, 0).then(its => { if (!over && its?.isWhole === true) written = new Map([...written, [role, its.lines]]) }).catch(() => undefined)
    return () => { over = true }
  })
  const droveBy = (name: string, { moved, stood }: Worked): string => {
    const role = driverOf(name), at = variables['ended at']
    return role === undefined || result === undefined || typeof at !== 'number' ? '' : (droveIn(role, written.get(role) ?? lines, { ended: at, spent: result.spentS, driven: moved + stood }) ?? []).join(', ')
  }
  const rows = $derived(ended ? workOf(variables).map(([name, work]) => ({ name, work, by: droveBy(name, work) })) : []), isKnown = $derived(rows.some(({ by }) => by !== ''))
</script>

<strong>{labelOf(held.name)}: {tonnesText(task.tonnes)} of stone in {task.minutes} minutes</strong>
<p role="status">{taskText(task)}.</p>
{#if !ended && metres !== undefined}<p class="quiet">{labelOf(carrier)}: {metres <= task.withinM ? 'it is there, and may tip' : `${Math.round(metres)} m from it`}</p>{/if}
{#if result !== undefined && (ended || result.elsewhereT > 0)}<p class="quiet">{tonnesText(result.loadedT)} loaded, {tonnesText(result.elsewhereT)} tipped elsewhere</p>{/if}
{#if ended}
  <table>
    <thead><tr><th scope="col">Machine</th><th scope="col">Moved</th><th scope="col">Stood still</th><th scope="col">No driver</th>{#if isKnown}<th scope="col">Driven by</th>{/if}</tr></thead>
    <tbody>{#each rows as { name, work: { moved, stood, nobody }, by } (name)}<tr><th scope="row">{labelOf(name)}</th><td>{clockText(moved)}</td><td>{clockText(stood)}</td><td>{clockText(nobody)}</td>{#if isKnown}<td>{by}</td>{/if}</tr>{/each}</tbody>
  </table>
{/if}

<style>
  p { margin: 0; font-variant-numeric: tabular-nums; } table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: 3px 6px 3px 0; text-align: left; font-weight: 400; }
</style>
