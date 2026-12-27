// The displays of the old plant as they are composed today, each with its layout: the one of the whole unit, and one of each part and of
// each valve that a part has in it. It asks the composer of today, for a plant at full power and for one some minutes after a trip: what
// leads is not the same in both. It goes, with the composer, once the displays are kept as definitions.
import type { ObjectId, OperationalObject } from '../../../core/model/index.ts'
import type { WorldPlugin } from '../../../core/plugins/protocol.ts'
import { composeDefault } from '../../../features/displays/compose/compose.ts'
import type { VignetteSection, VignetteValue } from '../../../features/displays/compose/model.ts'
import type { ComposeScene } from '../../../features/displays/compose/resolve.ts'
import { compileVignette } from '../../../features/displays/compose/view.ts'
import { createObservationCache, createObservationPort } from '../../../features/displays/observation/port.ts'
import type { VariablePath } from '../../../plugins/process-plant/graph/index.ts'
import { plantDeclaration, type PlantRecording } from '../../../plugins/process-plant/observation/declarations.ts'
import { answerProcessPlantObservationQuery } from '../../../plugins/process-plant/observation/query.ts'
import type { CompiledProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { processPlantPlugin } from '../../../plugins/process-plant/plugin.ts'
import { recordedPlantVariables } from '../../../plugins/process-plant/recording.ts'
import { recordingSeriesIdFor } from '../../../core/model/index.ts'
import { createProcessPlantRuntimeInstances } from '../../../plugins/process-plant/sim/runtime-instance-factory.ts'

type Section<K extends VignetteSection['kind']> = Extract<VignetteSection, { kind: K }>
export type Today = {
  /** The part, by its name in the plant's own model; the whole unit has none. */
  readonly part?: string; readonly label: string
  /** Undefined: today it is not drawn, and `refused` says why. */
  readonly drawing?: Section<'topology'>; readonly values: readonly VignetteValue[]; readonly traced: readonly string[]; readonly refused?: string
}
const AFTER_TRIP = 300

const asked = (plant: CompiledProcessPlant, trips: boolean) => {
  const id = plant.id as ObjectId, system = createProcessPlantRuntimeInstances({ compiledPlants: [plant], runtimeState: null }).get(plant.id)!, { runtime, protection } = system
  if (trips) runtime.writeCommand({ type: 'setVariable', path: 'manualReactorTrip.pushbutton' as VariablePath, value: true })
  for (let i = 0; i < (trips ? AFTER_TRIP : 5); i++) { runtime.tick(1_000); protection!.evaluate({ runtime, elapsedMs: runtime.elapsedMs(), sceneId: id as never, sourceRuntimeId: plant.id }) }
  const at = new Date(Date.UTC(2026, 0, 1) + runtime.elapsedMs()).toISOString() as never
  const recording: PlantRecording = { seriesIds: new Set(recordedPlantVariables(plant, 'operations').map(({ path }) => recordingSeriesIdFor(id, path))), intervalMs: 1_000 }
  const said = createPwrReferencePlantDefinition({ id: plant.id })
  const unit = {
    id, label: 'Unit', pluginId: processPlantPlugin.descriptor.id, pluginData: { type: 'process-plant', schemaVersion: 1, model: said.model, operatingPoint: said.operatingPoint, automation: said.automation, electricalPorts: [] },
    spatial: {}, operational: { status: '' }, alerts: [], relationships: [], lifecycle: 'active', timestamps: { createdAt: at, updatedAt: at },
  } as unknown as OperationalObject
  const query = async (capabilityId: string, input: unknown): Promise<unknown> => answerProcessPlantObservationQuery({ request: { capabilityId, input } as never, plants: new Map([[plant.id, system]]), simulationTime: at, recording })
  const plugin = processPlantPlugin as WorldPlugin
  const port = createObservationPort({ object: name => (name === id ? unit : undefined), provider: () => plugin.observation, query, cache: createObservationCache() })
  const given: ComposeScene = { objects: [unit], plugins: [plugin], port, clock: undefined, connections: [] }
  return { given, elements: plantDeclaration(id, plant, recording).elements }
}

export const todaysDisplays = async (plant: CompiledProcessPlant): Promise<readonly Today[]> => {
  const [power, tripped] = [asked(plant, false), asked(plant, true)] as const, lines = new Set(plant.graph.links.map(link => String(link.id)))
  const one = async (part: string | undefined, label: string): Promise<Today> => {
    const both = []
    for (const { given } of [power, tripped]) {
      const composed = await composeDefault(given, part === undefined ? plant.id : `${plant.id}#${part}`)
      if (!composed.ok) return { ...(part === undefined ? {} : { part }), label, values: [], traced: [], refused: composed.issues.map(issue => issue.message).join('; ') }
      both.push(await compileVignette(given, composed.state))
    }
    const values = both.flatMap(({ chips = [], sections }) => [...chips, ...sections.flatMap(section => (section.kind === 'values' ? [...section.values, ...(section.table?.lines.flatMap(line => line.values.flatMap(value => value ?? [])) ?? [])] : []))])
    const traced = both.flatMap(({ sections }) => sections.flatMap(section => (section.kind === 'trend' ? section.strips.flat() : [])))
    return {
      ...(part === undefined ? {} : { part }), label, values: [...new Map([...values, ...traced].map(value => [value.ref, value])).values()], traced: [...new Set(traced.map(({ ref }) => ref))],
      ...(() => { const drawing = both[0]!.sections.find((section): section is Section<'topology'> => section.kind === 'topology'); return drawing === undefined ? {} : { drawing } })(),
    }
  }
  const all: Today[] = [await one(undefined, 'Overview')]
  for (const { id, label } of power.elements) if (!lines.has(id)) all.push(await one(id, label))
  return all
}
