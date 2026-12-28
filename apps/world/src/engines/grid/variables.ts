// What a look tells of each component of a grid: the law's own data in the names and the units of the definitions. Rounded to what a
// control room reads, so that a component whose numbers stand still is not written again.
import type { Data, Named } from '@leitbild/scenario'
import type { Grid } from './law.ts'
import { type Asset, nameOf } from './names.ts'

const tenth = (x: number): number => Math.round(x * 10) / 10 || 0
const fine = (x: number): number => Math.round(x * 1e4) / 1e4
/** An island by the name of the bus it is known by. */
export const islandName = (id: string): string => nameOf(id.replace(/^island:/, ''))

type Of = { readonly [group in Asset['group']]: (grid: Grid, asset: Asset) => Named<Data> }
/** What the law's model says of a line, a unit or a load. */
type Said = { readonly label: string; readonly kind: string; readonly capacityMw?: number; readonly ratingMw?: number }
const saidOf = (grid: Grid, { id }: Asset): Said => grid.definition.index.assetById.get(id)!.definition as Said

const WHY: Named<string> = { thermal: 'its conductor grew too hot', 'emergency-duration': 'it carried more than its emergency rating for too long', instantaneous: 'it carried far more than it can at once',
  command: 'it was requested', 'ac-voltage-loss': 'the grid at one of its ends lost its voltage', 'under-frequency': 'the frequency was too low', 'over-frequency': 'the frequency was too high', rocof: 'the frequency changed too fast' }
const SHED: Named<string> = { manual: 'on request', emergency: 'on request, in an emergency', lfdd: 'by itself, at low frequency' }

const OF: Of = {
  buses: (grid, asset) => {
    const { label, nominalKv } = grid.definition.index.busById.get(asset.id)!, now = grid.busStates.get(asset.id)
    return { called: label, nominal: nominalKv, powered: now?.energized ?? null, voltage: now?.voltagePu == null ? null : tenth(now.voltagePu * nominalKv), island: now?.islandId == null ? null : islandName(now.islandId) }
  },
  lines: (grid, asset) => {
    const { label, kind, ratingMw } = saidOf(grid, asset), now = grid.branches.get(asset.id)!
    return { called: label, sort: kind === 'ac_line' ? 'line' : kind, rating: tenth(ratingMw!), is: now.state, usable: fine(now.availability), flow: tenth(now.flowMw), loading: tenth(now.loadingPercent), why: now.protection.trip ? WHY[now.protection.trip.element]! : null }
  },
  generators: (grid, asset) => {
    const { label, kind, capacityMw } = saidOf(grid, asset), now = grid.generators.get(asset.id)!, held = now.reserves, trip = grid.protection.recordedGeneratorTrips.get(asset.id)
    return {
      called: label, sort: kind, capacity: tenth(capacityMw!), is: now.state, output: tenth(now.dispatchMw), ordered: tenth(now.targetMw), available: tenth(now.availableMw), reserve: tenth(now.reserveMw),
      helps: { fcr: tenth(now.fcrMw), afrr: tenth(now.afrrMw), mfrr: tenth(now.mfrrMw) },
      holds: { 'fcr-n': tenth(held.fcrNMw), 'fcr-d up': tenth(held.fcrDUpMw), 'fcr-d down': tenth(held.fcrDDownMw), 'afrr up': tenth(held.afrrUpMw), 'afrr down': tenth(held.afrrDownMw), 'mfrr up': tenth(held.mfrrUpMw), 'mfrr down': tenth(held.mfrrDownMw) },
      why: now.state === 'tripped' && trip ? WHY[trip.element]! : null,
    }
  },
  loads: (grid, asset) => {
    const { label, kind } = saidOf(grid, asset), now = grid.loads.get(asset.id)!
    return { called: label, sort: kind, demand: tenth(now.demandMw), served: tenth(now.servedMw), limit: now.manualDemandLimitMw === null ? null : tenth(now.manualDemandLimitMw), why: now.shedCauses.map(cause => SHED[cause]!).join('; ') || null }
  },
  links: (grid, asset) => {
    const { label, ratingMw } = grid.definition.index.hvdcLinks.find(({ id }) => id === asset.id)!, now = grid.hvdcLinks.get(asset.id)!
    return { called: label, rating: tenth(ratingMw), is: now.state === 'deblocked' ? 'runs' : now.state, ordered: tenth(now.setpointMw), flow: tenth(now.transferMw), losses: tenth(now.lossesMw), why: now.trip ? WHY[now.trip.cause]! : null }
  },
  neighbours: (grid, asset) => {
    const { label, synchronous } = grid.definition.model.externalSystems.find(({ id }) => id === asset.id)!
    // One that is reached by links alone exchanges nothing over lines: what goes there its links tell.
    const now = synchronous ? grid.externalSystems.get(asset.id) : undefined
    return { called: label, powered: now?.energized ?? null, 'ordered export': now ? tenth(-now.targetImportMw) : null, export: now ? tenth(-now.importMw) : null, helps: now ? { fcr: tenth(now.fcrMw), afrr: tenth(now.afrrMw) } : null }
  },
}
const seconds = (ms: number | null): number | null => (ms === null ? null : tenth(ms / 1000))
const islandsOf = (grid: Grid): Data => {
  const { islands } = grid.projection
  return Object.fromEntries([...islands].sort((a, b) => b.loadMw - a.loadMw).map(island => [islandName(island.id), {
    powered: island.energized, buses: island.busCount, frequency: island.frequencyHz === null ? null : fine(island.frequencyHz), change: island.rocofHzPerSecond === null ? null : fine(island.rocofHzPerSecond),
    generation: tenth(island.generationMw), demand: tenth(island.loadMw), served: tenth(island.servedLoadMw), import: tenth(island.importMw), losses: tenth(island.lossesMw), flow: island.flowModel, reserves: { ...island.reserves } as unknown as Data,
  }]))
}
/** One row for each stage of each island that has power: a panel draws it as a table. "off" is what an operated stage holds off now. */
const stagesOf = (grid: Grid): Data => ({ list: [...grid.projection.islands].sort((a, b) => b.loadMw - a.loadMw).flatMap(({ id }) => {
  const live = grid.islandPlan?.islands.find(island => island.id === id)
  if (live?.energized !== true || !live.frequency) return []
  const { stages } = live.frequency.lfdd
  return grid.definition.automation.lfdd.stages.map(stage => {
    const { status, shedFractionByLoad } = stages[stage.id]!, off = status === 'operated' ? Object.entries(shedFractionByLoad).reduce((sum, [load, share]) => sum + share * grid.loads.get(load)!.demandMw, 0) : 0
    return { island: islandName(id), stage: stage.id, below: stage.thresholdHz, sheds: stage.shareOfLoad, is: status, off: tenth(off) }
  })
}) })
const alarmsOf = (grid: Grid, nameById: ReadonlyMap<string, string>, said: (text: string) => string): Data => Object.fromEntries([...grid.alarms.records.values()]
  .sort((a, b) => a.priority - b.priority || b.raisedAtElapsedMs - a.raisedAtElapsedMs || (a.id < b.id ? -1 : 1))
  .map(alarm => [alarmName(alarm.id, nameById), {
    of: nameById.get(alarm.assetId) ?? `islands: ${islandName(alarm.assetId)}`, says: `${alarm.title}: ${said(alarm.message)}`, priority: alarm.priority, holds: alarm.active, acknowledged: alarm.acknowledged,
    value: alarm.value === null ? null : fine(alarm.value), limit: alarm.limit, unit: alarm.unit, 'raised at': seconds(alarm.raisedAtElapsedMs), 'ended at': seconds(alarm.clearedAtElapsedMs), 'shelved until': seconds(alarm.shelvedUntilElapsedMs), times: alarm.occurrences,
  }]))
/** An alarm's name: the component it is of and what it says, as "lines/osm-1 loading-overload". */
export const alarmName = (id: string, nameById: ReadonlyMap<string, string>): string => {
  const cut = id.lastIndexOf(':'), of = id.slice(0, cut)
  return `${nameById.get(of) ?? islandName(of)} ${id.slice(cut + 1)}`
}
const balanceOf = ({ projection: now }: Grid): Named<Data> => ({
  frequency: now.frequencyHz === null ? null : fine(now.frequencyHz), 'lowest-frequency': now.frequencyMinHz === null ? null : fine(now.frequencyMinHz), generation: tenth(now.totalGenerationMw), demand: tenth(now.totalLoadMw),
  'not-served': tenth(now.unservedLoadMw), reserve: tenth(now.reserveMarginMw), 'highest-loading': tenth(now.highestBranchLoadingPercent), islands: now.activeIslandCount, alarms: now.activeAlarmCount,
})
/** A bay as the station connected there reads it: voltage and frequency of the bus, and what flows. */
const bayOf = (grid: Grid, id: string): Named<Data> => {
  const point = grid.definition.model.connectionPoints.find(one => one.id === id)!, bus = grid.busStates.get(point.busId), bay = grid.externalConnections.get(id)
  const powered = bus?.energized === true
  return { called: point.label, powered, voltage: !powered || bus.voltagePu === null ? null : tenth(bus.voltagePu * point.nominalKv), frequency: powered && bus.frequencyHz !== null ? fine(bus.frequencyHz) : null, joined: bay?.connected === true, power: bay?.connected && powered ? tenth(bay.systemActivePowerMw) : 0 }
}

/** The components of one grid in a session, by their names in it. */
export type Parts = { readonly assets: readonly Asset[]; readonly bays: Named<string>; readonly nameById: ReadonlyMap<string, string>; readonly said: (text: string) => string }
export const variablesOf = (grid: Grid, { assets, bays, nameById, said }: Parts): ReadonlyMap<string, Named<Data>> => new Map([
  ...assets.map((asset): [string, Named<Data>] => [asset.name, OF[asset.group](grid, asset)]),
  ['balance', balanceOf(grid)], ['islands', { each: islandsOf(grid), stages: stagesOf(grid) }], ['alarms', { each: alarmsOf(grid, nameById, said) }],
  ...Object.entries(bays).map(([name, id]): [string, Named<Data>] => [name, bayOf(grid, id)]),
])
