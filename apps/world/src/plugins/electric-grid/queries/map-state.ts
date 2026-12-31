import type { GridModelDefinition } from '../../../engines/grid/laws/grid-model.ts'
import { gridIslandFlowModel } from '../../../engines/grid/laws/runtime/ac-load-flow.ts'
import type { GridRuntimeInstance } from '../../../engines/grid/laws/runtime/instance.ts'
import { gridIslandFrequencyHz, solvedGridIslands } from '../../../engines/grid/laws/runtime/island-lifecycle.ts'
import { branchStatusCodes, flowModelCodes, generatorLifecycleCodes } from '../../../engines/grid/laws/runtime/state/arrays.ts'
import { gridLoadingBands } from '../loading-bands.ts'
import { defineGridQuery, gridFor, gridPayloadSchema, type ElectricGridQuery } from './common.ts'
import { gridMapGeometryFor, type GridMapGeometry } from './map-geometry.ts'
import { gridMapStateResultSchema, type GridMapStateResult } from './map-schemas.ts'

// Compact live map state of a Grid: one array per quantity, aligned with the asset order of
// world.electric-grid.map.geometry. Values are rounded to what a map can show.

export interface GridMapIslandState {
  /** Stable islands in plan order. */
  readonly islands: ReadonlyArray<{ readonly id: string; readonly energized: boolean; readonly frequencyHz: number | null; readonly flowModel: 'ac' | 'dc' | null }>
  /** Index into islands per bus, in model order; null at an HVDC terminal and a separated boundary bus, which lie in no island. */
  readonly busIsland: ReadonlyArray<number | null>
  /** Grid solve counter; it increases with every solve. */
  readonly tick: number
}

/** The map's only read of island membership, energisation and frequency: the runtime's stable island state. */
export const gridMapIslandState = (grid: GridRuntimeInstance): GridMapIslandState => {
  const plan = solvedGridIslands(grid)
  const islands = plan.islands.map(island => ({ id: island.id, energized: island.energized, frequencyHz: gridIslandFrequencyHz(island), flowModel: gridIslandFlowModel(grid, island) }))
  // The compiled network numbers buses in model order, and stable islands align with plan islands.
  const busIsland = Array.from(plan.plan.islandIndexOfBus, island => island < 0 ? null : island)
  return { islands, busIsland, tick: grid.tick }
}

const tenths = (value: number): number => Math.round(value * 10) / 10
const hundredths = (value: number): number => Math.round(value * 100) / 100

// Read from the state arrays, not asset by asset through the views: this answers every page several
// thousand values at every solve, and one object per load, fetched from cold memory, took most of its time.
const stateFor = (grid: GridRuntimeInstance, geometry: GridMapGeometry): Omit<GridMapStateResult, 'gridId'> => {
  const model: GridModelDefinition = grid.definition.model
  const { islands, busIsland, tick } = gridMapIslandState(grid)
  const branchCount = model.branches.length
  const loadingPercent = new Array<number>(branchCount)
  const flowMw = new Array<number>(branchCount)
  const closed = new Array<0 | 1>(branchCount)
  const tripped = new Array<0 | 1>(branchCount)
  const availability = new Array<number>(branchCount)
  const flowModel = new Array<'ac' | 'dc' | null>(branchCount)
  const branches = grid.arrays.branches
  for (let position = 0; position < branchCount; position += 1) {
    const status = branchStatusCodes[branches.status[position]!]
    loadingPercent[position] = tenths(branches.loadingPercent[position]!)
    flowMw[position] = Math.round(branches.flowMw[position]!)
    flowModel[position] = flowModelCodes[branches.flowModel[position]!]!
    closed[position] = status === 'closed' ? 1 : 0
    tripped[position] = status === 'tripped' ? 1 : 0
    availability[position] = hundredths(branches.availability[position]!)
  }
  const generators = grid.arrays.generators
  const linkStates = model.hvdcLinks.map(link => grid.hvdcLinks.get(link.id)!)
  const { loadGroups } = geometry, loads = grid.arrays.loads
  const summed = (values: Float64Array): number[] => {
    const sums = new Array<number>(geometry.payload.loads.length).fill(0)
    for (let load = 0; load < loadGroups.length; load += 1) sums[loadGroups[load]!]! += values[load]!
    return sums.map(tenths)
  }
  return {
    geometryDigest: geometry.geometryDigest,
    revision: tick,
    elapsedMs: grid.elapsedMs,
    islands: [...islands],
    buses: {
      island: [...busIsland],
      // A separated boundary bus lies in no island but its external system holds it energised.
      energized: busIsland.map((position, bus) => position === null ? grid.arrays.buses.energized[bus] === 1 ? 1 : 0 : islands[position]!.energized ? 1 : 0),
    },
    branches: { loadingPercent, flowMw, flowModel, closed, tripped, availability },
    loadingBands: gridLoadingBands(grid.definition.automation.alarms),
    generators: {
      dispatchMw: Array.from(generators.dispatchMw, Math.round),
      state: Array.from(generators.lifecycle, code => generatorLifecycleCodes[code]!),
    },
    loads: {
      demandMw: summed(loads.demandMw),
      servedMw: summed(loads.servedMw),
      shedMw: summed(loads.shedMw),
    },
    hvdcLinks: {
      state: linkStates.map(state => state.state),
      transferMw: linkStates.map(state => Math.round(state.transferMw)),
      setpointMw: linkStates.map(state => Math.round(state.setpointMw)),
    },
  }
}

export const createGridMapStateQuery = (geometryFor: (model: GridModelDefinition) => GridMapGeometry): ElectricGridQuery => defineGridQuery({
  id: 'world.electric-grid.map.state',
  title: 'Get Grid map state',
  description: 'Returns compact live state of one Grid as arrays in world.electric-grid.map.geometry order: branch loading, flow, switching state (closed, or tripped by protection) and availability; bus island and energisation; generator dispatch and state; load demand, served and shed summed per bus; HVDC link state, transfer and set-point. Fetch it when the Grid object revision changes.',
  searchTerms: ['map state', 'live map', 'loading', 'flow', 'energised', 'islands', 'kartstatus', 'belastning', 'flyt', 'spenningssatt', 'øydrift'],
  input: gridPayloadSchema,
  output: gridMapStateResultSchema,
  answer: (payload, grids) => {
    const grid = gridFor(grids, payload.gridId)
    return { gridId: payload.gridId, ...stateFor(grid, geometryFor(grid.definition.model)) }
  },
})

export const gridMapStateQuery = createGridMapStateQuery(gridMapGeometryFor)
