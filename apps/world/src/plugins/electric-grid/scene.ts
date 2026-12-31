import type { GeoJsonPoint, IsoTimestamp, OperationalObject, PluginId } from '../../core/model/index.ts'
import { geoPointFromLonLat, meters, objectIdSchema } from '../../core/model/index.ts'
import type { PluginSceneThing, PluginSceneExpansionContext, PluginSceneItemContribution, PluginSceneItemSpec, PluginSceneSupport } from '../../core/plugins/protocol.ts'
import {
  gridAutomationSelectionSchema,
  gridModelSelectionSchema,
  gridOperatingPointSelectionSchema,
  gridStartOverridesSchema,
} from '../../engines/grid/laws/config.ts'
import { electricGridPluginId, emptyGridProjection, type ElectricGridPluginData } from '../../engines/grid/laws/model.ts'
import { electricGridAdapterId } from './sim/constants.ts'
import { gridDefinitionSchema } from '../../engines/grid/laws/config.ts'
import { gridElectricalPortDefinitions } from './electrical-ports.ts'
import { z } from 'zod'

const electricGridSceneItemSchema = z.object({
  plugin: z.literal('electric-grid'),
  type: z.literal('grid'),
  id: objectIdSchema,
  label: z.string().min(1),
  location: z.tuple([
    z.number().finite().min(-180).max(180),
    z.number().finite().min(-90).max(90),
  ]),
  model: gridModelSelectionSchema,
  operatingPoint: gridOperatingPointSelectionSchema,
  automation: gridAutomationSelectionSchema,
}).strict()

/** The grid model each grid component of the library is. */
const GRIDS: Readonly<Record<string, string>> = { 'norway-transmission-grid': 'electric-grid.norway.transmission', 'halden-four-unit-grid': 'electric-grid.halden.four-unit' }
const ref = (name: unknown) => ({ ref: `${electricGridPluginId}.${String(name)}` })

/** A grid of a scene as an item of its model: its settings in force, named as the plugin's catalog names them. */
const gridItem = (thing: PluginSceneThing): Record<string, unknown> => {
  const model = GRIDS[thing.is]
  if (model === undefined) throw new Error(`the electric-grid plugin has no model of ${thing.is}`)
  const { start, 'start-overrides': overrides = {}, automation, ...rest } = thing.inForce
  return {
    type: 'grid', location: thing.at, model: { ref: model }, operatingPoint: { ...ref(start), ...gridStartOverridesSchema.parse(overrides) }, automation: ref(automation), ...rest,
    id: thing.id, label: thing.label,
  }
}

const pointFromSpec = (spec: PluginSceneItemSpec): GeoJsonPoint => {
  const location = spec.location
  if (!Array.isArray(location) || location.length !== 2 || typeof location[0] !== 'number' || typeof location[1] !== 'number') {
    throw new Error(`Grid ${spec.id} requires location [lon, lat]`)
  }
  return geoPointFromLonLat(location[0], location[1])
}

const expandGridObject = async (spec: PluginSceneItemSpec, at: IsoTimestamp): Promise<OperationalObject> => {
  const model = gridModelSelectionSchema.parse(spec.model)
  const operatingPoint = gridOperatingPointSelectionSchema.parse(spec.operatingPoint)
  const automation = gridAutomationSelectionSchema.parse(spec.automation)
  // Loaded on first expansion so that importing the plugin never reads or compiles a model.
  const { compileGridDefinition } = await import('../../engines/grid/laws/definitions.ts')
  const compiledGrid = compileGridDefinition(gridDefinitionSchema.parse({ id: spec.id, model, operatingPoint, automation }))
  const pluginData: ElectricGridPluginData = {
    type: 'electric-grid',
    schemaVersion: 1,
    model,
    operatingPoint,
    automation,
    electricalPorts: [...gridElectricalPortDefinitions(compiledGrid)],
    projection: emptyGridProjection(at, compiledGrid.model.nominalFrequencyHz),
  }
  return {
    id: objectIdSchema.parse(spec.id),
    kind: 'facility',
    pluginId: electricGridPluginId as PluginId,
    label: spec.label,
    lifecycle: 'active',
    revision: 0,
    spatial: {
      position: {
        point: pointFromSpec(spec),
        accuracyM: meters(10_000),
        observedAt: at,
        staleAfterMs: 60_000,
      },
      frame: { kind: 'wgs84' },
    },
    operational: { status: 'initializing', priority: 'normal', mode: 'simulated' },
    alerts: [],
    provenance: { source: 'simulator', adapterId: electricGridAdapterId, externalId: spec.id },
    timestamps: { createdAt: at, updatedAt: at },
    pluginData,
  }
}

/** A grid made from its item. */
export const expandGridItem = async (spec: unknown, context: Pick<PluginSceneExpansionContext, 'at'>): Promise<PluginSceneItemContribution> =>
  ({ objects: [await expandGridObject(electricGridSceneItemSchema.parse(spec) as PluginSceneItemSpec, context.at)] })

export const electricGridSceneSupport: PluginSceneSupport = {
  make: (thing, context) => expandGridItem({ ...gridItem(thing), plugin: electricGridPluginId }, context),
  // A grid is told by its id.
  act: (act, thing) => 'tell' in act && thing !== undefined ? { capabilityId: `world.${electricGridPluginId}.${act.tell}`, input: { ...act.with, gridId: thing.id } } : undefined,
}
