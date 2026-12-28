// The law of the grid, as it is called here: started, stepped, copied, and put into what is kept and taken out again. The law itself
// is imported as it is; this file adds nothing to what it computes.
import type { Data, Named } from '@leitbild/scenario'
import type { ElectricalConnectionDefinition, IsoTimestamp } from '../../core/model/index.ts'
import { compileGridDefinition } from '../../plugins/electric-grid/definitions.ts'
import type { CompiledGridDefinition, GridModelDefinition } from '../../plugins/electric-grid/grid-model.ts'
import { gridAcState } from '../../plugins/electric-grid/runtime/ac-load-flow.ts'
import { createGridAlarmState } from '../../plugins/electric-grid/runtime/alarms.ts'
import { createGridRuntimeInstance, type GridExternalConnectionState, type GridRuntimeInstance } from '../../plugins/electric-grid/runtime/instance.ts'
import { advanceGrid } from '../../plugins/electric-grid/runtime/solver.ts'
import { type ElectricGridRuntimeState, parseElectricGridRuntimeState, restoredGridRuntimeStateFor, runtimeStateForElectricGrids } from '../../plugins/electric-grid/sim/runtime-state.ts'

export type Grid = GridRuntimeInstance
/** The law goes in steps of two seconds, counted from 0, so that nothing is left over between two computings. */
export const STEP = 2
export const stepsAt = (time: number): number => Math.floor(time / STEP + 1e-6)

const ID = 'grid', ref = (name: string): { ref: string } => ({ ref: `electric-grid.${name}` })
/** A grid by the names its files have: "norway.transmission", "norway.winter-weekday-peak", "frequency.nordic-2025". */
export const definitionOf = (model: string, start: string, automation: string): CompiledGridDefinition =>
  compileGridDefinition({ id: ID, model: ref(model), operatingPoint: ref(start), automation: ref(automation) } as Parameters<typeof compileGridDefinition>[0])
export const modelOf = (model: string): GridModelDefinition => definitionOf(model, 'norway.winter-weekday-peak', 'frequency.nordic-2025').model

/** What the law is started on. `from`: the date and hour of the time 0. `bays`: its bays, by the law's names; a station may be connected with each. */
export type Started = { readonly definition: CompiledGridDefinition; readonly from: number; readonly bays: readonly string[] }
export const hourAt = ({ from }: Started, time: number): IsoTimestamp => new Date(from + stepsAt(time) * STEP * 1000).toISOString() as IsoTimestamp

const connections = ({ definition, bays }: Started): ElectricalConnectionDefinition[] => definition.model.connectionPoints.filter(({ id }) => bays.includes(id)).map(point => ({
  id: point.id, type: 'electrical', system: { objectId: point.id, portId: point.id }, network: { objectId: ID, portId: point.id }, nominalKv: point.nominalKv,
  // Seen from the station: what it gives the grid takes in.
  maximumSystemExportMw: point.maximumImportMw, maximumSystemImportMw: point.maximumExportMw,
}) as ElectricalConnectionDefinition)

export const step = (grid: Grid, seconds: number, at: IsoTimestamp): void => {
  advanceGrid(grid, seconds, at)
  // The law waits for somebody to take its signals. Here nobody does: its alarms say the same, and the news is told from them (alarms.ts).
  grid.signalQueue.length = 0
}
export const begin = (started: Started, time: number): Grid => {
  const at = hourAt(started, time), grid = createGridRuntimeInstance({ definition: started.definition, at, connections: connections(started) })
  for (const bay of grid.externalConnections.values()) bay.systemPresent = false
  // Its relays wait for the first step: by then the stations have said what they give.
  grid.protection.startingDispatchPending = grid.externalConnections.size > 0
  step(grid, 0, at)
  return grid
}

/** What the law's own form leaves out, and the next step begins from. Without `bays` the grid would be worked out as if no station were there.
 *  Without `from`, the last solution, some buses would end at another limit of their voltage control, and stay there. */
type Said = Pick<GridExternalConnectionState, 'systemPresent' | 'connected' | 'systemActivePowerMw'>
type Held = {
  readonly law: ElectricGridRuntimeState; readonly bays: Named<Said>; readonly waits: boolean
  readonly from: { readonly voltage: readonly (number | null)[]; readonly angle: readonly (number | null)[]; readonly control: readonly number[] }
}
const heldBy = (grid: Grid): Held => {
  const { voltagePu, angleRad, busControl } = gridAcState(grid)!, numbers = (all: Float64Array) => Array.from(all, x => (Number.isNaN(x) ? null : x))
  return {
    law: runtimeStateForElectricGrids(new Map([[ID, grid]])), waits: grid.protection.startingDispatchPending,
    bays: Object.fromEntries([...grid.externalConnections].map(([name, { systemPresent, connected, systemActivePowerMw }]) => [name, { systemPresent, connected, systemActivePowerMw }])),
    from: { voltage: numbers(voltagePu), angle: numbers(angleRad), control: [...busControl] },
  }
}
/** The grid as it was held. The law has its networks only once it has worked them out: it does so once, and then what was held is put
 *  back in place of what came out, so that the next step gives to the last figure what it would have given. */
const restored = (started: Started, { law, bays, waits, from }: Held, time: number): Grid => {
  const { definition } = started, state = restoredGridRuntimeStateFor(law, ID, definition.definitionDigest)
  if (state === undefined) throw new Error('what was kept holds no grid')
  const at = hourAt(started, time), grid = createGridRuntimeInstance({ definition, at, connections: connections(started), restored: state })
  for (const [name, bay] of grid.externalConnections) Object.assign(bay, bays[name])
  grid.protection.startingDispatchPending = waits
  step(grid, 0, at)
  const solution = gridAcState(grid)!, { records, pendingSinceElapsedMs, baseIslandIds, clock } = createGridAlarmState(state.alarms)
  solution.voltagePu.set(from.voltage.map(x => x ?? NaN)); solution.angleRad.set(from.angle.map(x => x ?? NaN)); solution.busControl.set(from.control)
  grid.lossLoadByBusMw.set(state.lossLoadByBusMw)
  grid.tick = state.tick
  Object.assign(grid.alarms, { records, pendingSinceElapsedMs, baseIslandIds, clock })
  return grid
}

/** All the law needs to go on, as one text: 280 kB for a grid of 6,000 components, where the same data written out are 1.3 MB. */
export const packed = (grid: Grid, time: number): Data => ({
  of: grid.definition.definitionDigest, time,
  form: Buffer.from(Bun.gzipSync(new Uint8Array(Buffer.from(JSON.stringify(heldBy(grid)))))).toString('base64'),
})
export const unpacked = (started: Started, kept: Data): Grid => {
  const { of, time, form } = kept as { readonly of?: string; readonly time?: number; readonly form?: string }
  if (of !== started.definition.definitionDigest || time === undefined || form === undefined)
    throw new Error('what was kept is of another grid, another start or other automatic controls than it has now')
  const held = JSON.parse(Buffer.from(Bun.gunzipSync(new Uint8Array(Buffer.from(form, 'base64')))).toString()) as Held
  return restored(started, { ...held, law: parseElectricGridRuntimeState(held.law) }, time)
}
/** A copy to try something on: what is done to it leaves the grid as it is. */
export const copied = (started: Started, grid: Grid, time: number): Grid => restored(started, structuredClone(heldBy(grid)), time)
