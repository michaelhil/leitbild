// What the engine of a grid tells on request and changes nothing by: which outage would overload what, what a remedy would do to that,
// and what the law leaves out. It works out both on the grid as it is solved now, with the law's own screening.
import type { Data, Named } from '@leitbild/scenario'
import { liveContingencyCase, type ContingencyCase, switchedContingencyCase } from '../../plugins/electric-grid/runtime/contingency-case.ts'
import { sizedContingencyScreen } from '../../plugins/electric-grid/runtime/contingency-execution.ts'
import { processContingencyPool } from '../../plugins/electric-grid/runtime/contingency-pool.ts'
import { type ContingencySelection, type ScreenedBranch, type ScreeningSummary, screenContingencies, selectContingencies } from '../../plugins/electric-grid/runtime/contingency-screen.ts'
import { type GridRemedialAction, remedialCaseChanges } from '../../plugins/electric-grid/runtime/remedial-actions.ts'
import type { Grid } from './law.ts'
import type { Asset } from './names.ts'

/** The components of the grid by their names in it, and the other way round. */
export type Known = { readonly byName: ReadonlyMap<string, Asset>; readonly nameById: ReadonlyMap<string, string> }
const screenRecords = sizedContingencyScreen(processContingencyPool)

const assetAt = ({ byName }: Known, name: unknown): Asset => {
  const found = byName.get(String(name))
  if (found === undefined) throw new Error(`the grid has no component "${name}"; name one as "lines/..." or "generators/..."`)
  return found
}
/** `outages`: names of lines and units. Left out: every line; or the largest units, where it is said how many. */
const selectionOf = (known: Known, { outages, 'largest units': units }: Named<Data>): ContingencySelection => {
  if (outages !== undefined && units !== undefined) throw new Error('"outages" and "largest units" were both sent: send one')
  if (outages !== undefined) return { kind: 'assets', assetIds: (outages as string[]).map(name => assetAt(known, name).id) }
  return units === undefined ? { kind: 'all-branches' } : { kind: 'largest-generators', count: units as number }
}
const screenOf = (known: Known, of: ContingencyCase, sent: Named<Data>): Promise<ScreeningSummary> => screenContingencies({
  screeningCase: of, contingencies: selectContingencies(of, selectionOf(known, sent), sent['all circuits'] === true ? 'branch' : 'circuit'), ratingBasis: sent['emergency ratings'] === true ? 'emergency' : 'normal', screen: screenRecords,
})
const told = ({ nameById }: Known, { baseCase, results, ...sums }: ScreeningSummary, most: number): Named<Data> => {
  const line = (one: ScreenedBranch | null): Data => one && { line: nameById.get(one.assetId)!, called: one.label, flow: one.flowMw, loading: one.loadingPercent, 'loading before': one.preContingencyLoadingPercent }
  return {
    screened: sums.screenedCount, 'with overloads': sums.violatingCount, 'that split the grid': sums.islandingCount, overloads: sums.totalViolations, 'overloaded now': baseCase.overloadedCount, 'loaded most now': line(baseCase.worstBranch),
    outages: results.slice(0, most).map(({ contingency: out, ...one }) => ({
      of: nameById.get(out.assetId)!, called: out.label, 'power lost': out.lostMw, ...(out.kind === 'branch' ? { circuits: out.circuits, 'circuits lost': out.circuitsLost } : {}),
      overloads: one.violationCount, overloaded: one.overloadedBranches.map(line), 'splits the grid': one.islanding, 'not served': one.unservedLoadMw,
    })),
  }
}
const MOST = 20
export const screened = async (grid: Grid, known: Known, sent: Named<Data>): Promise<Data> =>
  told(known, await screenOf(known, liveContingencyCase(grid), sent), (sent.most as number | undefined) ?? MOST)

/** One remedy as it was sent: `{ component, action, to?, emergency? }`, with the names and the actions the components have. */
const remedyOf = (known: Known, sent: Data): GridRemedialAction => {
  const { component, action, to, emergency } = (sent ?? {}) as Named<Data>, { group, id: assetId } = assetAt(known, component), said = `${group} ${action}`
  if (said === 'lines open' || said === 'lines close') return { kind: action === 'open' ? 'open-branch' : 'close-branch', assetId }
  if (typeof to !== 'number') throw new Error(`"${action}" of ${component} needs "to", in MW`)
  if (said === 'generators dispatch') return { kind: 'redispatch', assetId, targetMw: to }
  if (said === 'loads shed') return { kind: 'shed-load', assetId, targetDemandMw: to, emergency: emergency === true }
  throw new Error(`"${action}" of ${component} is no remedy that can be tried: a line opens or closes, a unit is dispatched, a load is shed`)
}
export const remedied = async (grid: Grid, known: Known, sent: Named<Data>): Promise<Data> => {
  const remedies = Object.values((sent.remedies ?? {}) as Named<Data>)
  if (remedies.length === 0) throw new Error('"remedies" names at least one, as { "first": { "component": "lines/...", "action": "open" } }')
  const live = liveContingencyCase(grid), after = switchedContingencyCase(live, remedialCaseChanges(live, remedies.map(one => remedyOf(known, one)))).case
  const [before, then] = await Promise.all([screenOf(known, live, sent), screenOf(known, after, sent)]), { outages: _outages, ...now } = told(known, before, 0)
  return { before: now, after: told(known, then, (sent.most as number | undefined) ?? MOST) }
}

export const LEAVES_OUT: Data = {
  flows: ['The flows are the steady ones of each moment, from an alternating current load flow of each island. Where that finds no answer they come from a direct current one, which knows no voltage and no reactive power.', 'Nothing faster than a second is shown: no switching surges, no swings of one unit against another, no collapse of the voltage.'],
  frequency: ['Every island has one frequency, from one equation of its rotating masses.', 'The other countries of the Nordic area are one equivalent, with its own rotating masses and reserves behind the ties.'],
  screening: ['An outage is worked out from the flows as they are now, by what it adds in a direct current solution. It is no forecast of what the protection, the reserves and the operators would do after it.'],
  assumed: ['The network is made from open data. Its electrical values are inferred by rules from the voltage, the length and the sort of each line.', 'Where lines and stations could not be known they are assumed, and what a line may carry is a rule of its voltage.', 'The weather has no part in it.'],
}
