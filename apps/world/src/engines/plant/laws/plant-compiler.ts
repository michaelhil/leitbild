import { processPlantModelDigest, processPlantSourceDigest } from './model-identity.ts'
import { assertControllerProtectionIsolation } from './controller-protection.ts'
import {
  plantGraphSpecSchema,
  processVariableValueSchema,
  type CompiledPlantGraph,
  type ComponentDefinition,
  type ComponentId,
  type ComponentKind,
  type PlantGraphSpec,
  type ProcessVariableValue,
  type VariablePath,
} from './graph/index.ts'
import { compilePlantGraph } from './graph/compiler.ts'
import { processPlantComponentRegistry } from './graph/component-registry.ts'
import { nativeUnitComponentRegistry } from './graph/native-unit-component-definitions.ts'
import { assertProcessPlantVariableValueValid } from './runtime/variable-validation.ts'
import { processPlantIcConfigSchema, type ProcessPlantProtectionConfig } from './runtime/ic/control-protection-model.ts'
import { assertProcessPlantIcAnnunciatorEquipmentValid, assertProcessPlantIcOperatingModesValid, assertProcessPlantIcSafetyFunctionsValid } from './runtime/ic/control-protection-validation.ts'
import { assertThrottleFloorsValid } from './operations/demand-span.ts'
import { assertResetTimesValid } from './operations/actuation-reset.ts'
import type { ProcessPlantDefinition } from './config.ts'
import {
  processPlantPwrReferenceModelRef,
  resolveProcessPlantAutomation,
  resolveProcessPlantModel,
  resolveProcessPlantOperatingPoint,
} from './plant-definitions.ts'
import { assertPrimaryLoopTopologyValid } from './graph/index.ts'
import { processPlantEngineKindFor, runsOnNativeEngine } from './engine/port.ts'
import { assertDirectedFluidDeliveryValid } from './runtime/directed-fluid-delivery.ts'

export interface ProcessPlantInitialVariableValue {
  readonly path: VariablePath
  readonly value: ProcessVariableValue
}

export interface CompiledProcessPlant {
  readonly id: string
  readonly modelRef: string
  readonly operatingPointRef: string
  readonly automationRef: string
  readonly componentLibrary: 'process-plant'
  readonly modelDigest: string
  readonly sourceGraph: PlantGraphSpec
  readonly graph: CompiledPlantGraph
  readonly initialState: ReadonlyArray<ProcessPlantInitialVariableValue>
  readonly automation: ProcessPlantProtectionConfig
  /** Stated only by a Plant whose own plugin calculates it: neither this plugin's TS solver nor the native unit runs it. */
  readonly ownCalculation?: ProcessPlantOwnCalculation
}

/**
 * What a Plant calculated by its own plugin tells the shared readers, which otherwise ask this plugin's TS runtime:
 * what every variable of its graph reads at its operating point.
 */
export interface ProcessPlantOwnCalculation {
  readonly operatingPointValues: ReadonlyMap<VariablePath, ProcessVariableValue>
}

type ComponentRegistry = ReadonlyMap<ComponentKind, ComponentDefinition>

/** The compiled graphs of each registry: the same graph compiles to different parts with another plugin's kinds. */
const compiledModelCaches = new WeakMap<ComponentRegistry, Map<string, CompiledPlantGraph>>()
const maxCompiledModelCacheEntries = 32

const compiledGraphFor = (graph: PlantGraphSpec, digest: string, registry: ComponentRegistry): CompiledPlantGraph => {
  const compiledModelCache = compiledModelCaches.get(registry) ?? new Map<string, CompiledPlantGraph>()
  compiledModelCaches.set(registry, compiledModelCache)
  const cached = compiledModelCache.get(digest)
  if (cached !== undefined) return cached
  const compiled = compilePlantGraph(graph, registry)
  compiledModelCache.set(digest, compiled)
  if (compiledModelCache.size > maxCompiledModelCacheEntries) {
    const oldest = compiledModelCache.keys().next().value
    if (oldest !== undefined) compiledModelCache.delete(oldest)
  }
  return compiled
}

/**
 * Resolved model input used by plugin-owned model definitions and engineering tools.
 * Scene authors never supply this shape; authored Plants select catalogued refs.
 */
export interface ResolvedProcessPlantDefinition {
  readonly id: string
  readonly modelRef: string
  readonly operatingPointRef: string
  readonly automationRef: string
  readonly graph: PlantGraphSpec
  readonly parameterOverrides?: Readonly<Record<string, unknown>>
  readonly valueOverrides?: Readonly<Record<string, unknown>>
  readonly automationForGraph: (graph: CompiledPlantGraph) => ProcessPlantProtectionConfig
  readonly validateGraph?: (graph: CompiledPlantGraph) => void
  /** The component kinds the graph is made of. A graph with another kind is refused, never read with another plant's. */
  readonly componentRegistry: ComponentRegistry
  /** For a Plant its own plugin calculates: its values at the operating point, one for each variable of the graph. */
  readonly operatingPointValues?: (graph: CompiledPlantGraph) => ReadonlyMap<VariablePath, ProcessVariableValue>
}

const cloneGraphSpec = (input: unknown): PlantGraphSpec =>
  plantGraphSpecSchema.parse(input)

const assertObject = (value: unknown, context: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${context} must be an object`)
  return value as Record<string, unknown>
}

const applyComponentParameterOverlays = (
  graph: PlantGraphSpec,
  overlays: Record<string, unknown> | undefined,
): PlantGraphSpec => {
  if (overlays === undefined) return graph
  const overlayEntries = Object.entries(overlays)
  const componentIds = new Set(graph.components.map(component => component.id))
  for (const [componentId, overlay] of overlayEntries) {
    if (!componentIds.has(componentId as ComponentId)) throw new Error(`process plant parameter override references unknown component: ${componentId}`)
    assertObject(overlay, `process plant parameter override for component ${componentId}`)
  }
  return {
    ...graph,
    components: graph.components.map(component => {
      const overlay = overlays[component.id]
      if (overlay === undefined) return component
      return {
        ...component,
        parameters: {
          ...assertObject(component.parameters, `component ${component.id} parameters`),
          ...assertObject(overlay, `process plant parameter override for component ${component.id}`),
        },
      }
    }),
  }
}

const parseInitialState = (
  input: Record<string, unknown> | undefined,
): ReadonlyArray<ProcessPlantInitialVariableValue> => {
  if (input === undefined) return []
  return Object.entries(input).map(([path, value]) => ({
    path: path as VariablePath,
    value: processVariableValueSchema.parse(value),
  }))
}

const assertInitialStateTargetsDeclaredVariables = (
  graph: CompiledPlantGraph,
  initialState: ReadonlyArray<ProcessPlantInitialVariableValue>,
): void => {
  const variableByPath = new Map(graph.variables.map(variable => [variable.path, variable]))
  for (const initial of initialState) {
    const variable = variableByPath.get(initial.path)
    if (!variable) throw new Error(`process plant initialState references unknown variable: ${initial.path}`)
    try {
      assertProcessPlantVariableValueValid(variable, initial.value)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(message.replace(`process plant variable ${initial.path}`, `process plant initialState for ${initial.path}`))
    }
  }
}

const ownCalculationOf = (
  graph: CompiledPlantGraph,
  operatingPointValues: ReadonlyMap<VariablePath, ProcessVariableValue>,
): ProcessPlantOwnCalculation => {
  const declared = new Set(graph.variables.map(variable => variable.path))
  for (const path of operatingPointValues.keys()) if (!declared.has(path)) throw new Error(`operating point value for ${path}, which is not a variable of the graph`)
  for (const variable of graph.variables) {
    const value = operatingPointValues.get(variable.path)
    if (value === undefined) throw new Error(`process plant variable ${variable.path} has no operating point value`)
    assertProcessPlantVariableValueValid(variable, value)
  }
  return { operatingPointValues }
}

export const compileResolvedProcessPlant = (
  definition: ResolvedProcessPlantDefinition,
): CompiledProcessPlant => {
  const graph = applyComponentParameterOverlays(
    cloneGraphSpec(definition.graph),
    definition.parameterOverrides as Record<string, unknown> | undefined,
  )
  const sourceDigest = processPlantSourceDigest(graph)
  const compiledGraph = compiledGraphFor(graph, sourceDigest, definition.componentRegistry)
  // What calculates the Plant's model decides whether the TS library's defaults are part of it.
  const modelDigest = processPlantModelDigest(sourceDigest, compiledGraph, definition.operatingPointValues !== undefined ? 'own' : runsOnNativeEngine(definition.modelRef) ? 'native' : 'ts')
  const ownCalculation = definition.operatingPointValues === undefined ? undefined : ownCalculationOf(compiledGraph, definition.operatingPointValues(compiledGraph))
  definition.validateGraph?.(compiledGraph)
  assertDirectedFluidDeliveryValid(compiledGraph)
  const initialState = parseInitialState(definition.valueOverrides as Record<string, unknown> | undefined)
  assertInitialStateTargetsDeclaredVariables(compiledGraph, initialState)
  // Validated once here, so every reader sees declared operating modes, annunciator systems, safety functions and their references whole.
  const automation = processPlantIcConfigSchema.parse(definition.automationForGraph(compiledGraph))
  assertProcessPlantIcOperatingModesValid(compiledGraph, automation.operatingModes)
  assertProcessPlantIcAnnunciatorEquipmentValid(compiledGraph, automation.rules)
  assertProcessPlantIcSafetyFunctionsValid(compiledGraph, automation.safetyFunctions)
  assertThrottleFloorsValid(compiledGraph, automation.rules)
  assertResetTimesValid(automation.rules)
  assertControllerProtectionIsolation(compiledGraph, automation)
  return {
    id: definition.id,
    modelRef: definition.modelRef,
    operatingPointRef: definition.operatingPointRef,
    automationRef: definition.automationRef,
    componentLibrary: 'process-plant',
    modelDigest,
    sourceGraph: graph,
    graph: compiledGraph,
    initialState,
    automation,
    ...(ownCalculation === undefined ? {} : { ownCalculation }),
  }
}

/** The component kinds a Plant Model of this plugin is made of: the native unit's are its own. */
export const processPlantKindsOf = (modelRef: string): ComponentRegistry =>
  processPlantEngineKindFor(modelRef) === 'native' ? nativeUnitComponentRegistry : processPlantComponentRegistry

export const compileProcessPlant = (
  definition: ProcessPlantDefinition,
): CompiledProcessPlant => {
  const graph = resolveProcessPlantModel(definition.model)
  const operatingPoint = resolveProcessPlantOperatingPoint(
    definition.operatingPoint,
    definition.model.ref,
    graph,
  )
  const plant = compileResolvedProcessPlant({
    id: definition.id,
    modelRef: definition.model.ref,
    operatingPointRef: definition.operatingPoint.ref,
    automationRef: definition.automation.ref,
    componentRegistry: processPlantKindsOf(definition.model.ref),
    graph,
    parameterOverrides: operatingPoint.parameterOverrides,
    valueOverrides: operatingPoint.valueOverrides,
    automationForGraph: graph => resolveProcessPlantAutomation(
      definition.automation,
      definition.model.ref,
      graph,
    ),
    ...(definition.model.ref === processPlantPwrReferenceModelRef ? { validateGraph: assertPrimaryLoopTopologyValid } : {}),
  })
  return plant
}

export const compileProcessPlants = (
  definitions: ReadonlyArray<ProcessPlantDefinition>,
): ReadonlyArray<CompiledProcessPlant> => {
  const plants = definitions.map(compileProcessPlant)
  const ids = new Set<string>()
  for (const plant of plants) {
    if (ids.has(plant.id)) throw new Error(`duplicate process plant id: ${plant.id}`)
    ids.add(plant.id)
  }
  return plants
}
