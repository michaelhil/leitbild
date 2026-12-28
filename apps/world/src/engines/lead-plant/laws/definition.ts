import { compilePlant, rulesSchema, type CompiledPlant, type ProcessVariableValue, type VariablePath } from './plant-kit.ts'
import { lfrAutomation } from './plant/automation.ts'
import { lfrGraph } from './plant/graph.ts'
import { lfrKinds } from './plant/kinds.ts'
import { readPlant, startingOrders } from './sim/physics/plant.ts'
import { startState } from './sim/physics/state.ts'

/** What every variable of the graph reads as the unit starts, at full power. */
const operatingPoint = (): ReadonlyMap<VariablePath, ProcessVariableValue> => new Map(
  Object.entries({ ...readPlant(startState(), path => startingOrders[path]!), ...startingOrders }).map(([path, value]) => [path as VariablePath, value]))

/** An LFR-01 unit, compiled: its graph, its rules and its values at full power. */
export const compileLfr = (id: string): CompiledPlant => compilePlant({
  id,
  modelRef: 'lfr-1.plant',
  operatingPointRef: 'lfr-1.full-power',
  automationRef: 'lfr-1.rules',
  graph: lfrGraph(),
  automationForGraph: () => rulesSchema.parse(lfrAutomation),
  componentRegistry: lfrKinds,
  operatingPointValues: operatingPoint,
})
