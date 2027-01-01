import { z } from 'zod'
import type { GeoJsonPoint,IsoTimestamp,OperationalObject,PluginId } from '../../core/model/index.ts'
import { geoPointFromLonLat,meters,objectIdSchema } from '../../core/model/index.ts'
import type { PluginSceneThing, PluginSceneExpansionContext, PluginSceneItemContribution, PluginSceneItemSpec, WorldPlugin } from '../../core/plugins/protocol.ts'
import { processPlantActionInvokeCommandKind } from '../../engines/plant/laws/command-kinds.ts'
import { processPlantControlWriteCommandKind } from '../../engines/plant/laws/commands.ts'
import {
  processPlantAiOperationSchema,
  processPlantAutomationSelectionSchema,
  processPlantCoolingWaterSchema,
  processPlantModelSelectionSchema,
  processPlantOperatingPointSelectionSchema,
  processPlantPluginConfigSchema,
  processPlantStartOverridesSchema,
} from '../../engines/plant/laws/config.ts'
import { processPlantElectricalPortDefinitions } from '../../engines/plant/laws/electrical-ports.ts'
import { emptyProcessPlantProjection,processPlantPluginId,processPlantUnitPluginDataSchema,type ProcessPlantUnitPluginData } from '../../engines/plant/laws/model.ts'
import { compileProcessPlant } from '../../engines/plant/laws/plant-compiler.ts'
import { pwrReferenceProcedureIdentities } from './procedure-applicability.ts'
import { processPlantPwrReferenceModelRef } from '../../engines/plant/laws/plant-definitions.ts'
import { processPlantRecordingProfiles, recordedPlantVariables } from '../../engines/plant/laws/recording.ts'
import { processPlantObservationCapabilityIds } from '../../engines/plant/laws/observation/query.ts'
import { processPlantSimAdapterId } from './sim/constants.ts'
import { processPlantPluginView } from './ui-plugin.ts'
import { processPlantAnswers, processPlantPlays } from './form-answers.ts'
import { describeProcessPlantPhysicalTargets } from './physical-targets.ts'
import { processPlantWorkspaceCapabilities } from './workspace-capabilities.ts'

const processPlantSceneItemSchema = z.object({
  plugin: z.literal('process-plant'),
  type: z.literal('plant'),
  id: objectIdSchema,
  label: z.string().min(1),
  location: z.tuple([
    z.number().finite().min(-180).max(180),
    z.number().finite().min(-90).max(90),
  ]),
  model: processPlantModelSelectionSchema,
  operatingPoint: processPlantOperatingPointSelectionSchema,
  automation: processPlantAutomationSelectionSchema,
  coolingWater: processPlantCoolingWaterSchema.optional(),
  aiOperation: processPlantAiOperationSchema.optional(),
}).strict()

/** A plant made from its item, of any model the plugin's catalog has. */
export const expandPlantItem = (spec: Record<string, unknown>, context: Pick<PluginSceneExpansionContext, 'at'>): PluginSceneItemContribution =>
  ({ objects: [expandPlantObject(spec as PluginSceneItemSpec, context.at)] })

/** The automation a plant runs unless it says another. */
const STANDARD = 'pwr.standard'
const ref = (name: unknown) => ({ ref: `${processPlantPluginId}.${String(name)}` })

/** A plant of a scene as an item of the reference model: its settings in force, the loops among them, named as the
 *  plugin's catalog names them. Each of its variables it sets is a value it starts with, as its start-overrides'
 *  valueOverrides say one, so the plugin takes a variable where the checker offers it (form-answers.ts). */
const plantItem = (thing: PluginSceneThing): Record<string, unknown> => {
  const { loops, start, 'start-overrides': overrides = {}, automation = STANDARD, 'cooling-water': coolingWater, aiOperation, ...variables } = thing.inForce
  const { valueOverrides, ...point } = processPlantStartOverridesSchema.parse(overrides), values = { ...valueOverrides, ...variables }
  return {
    type: 'plant', location: thing.at, model: { ref: processPlantPwrReferenceModelRef, parameters: { loopCount: loops } },
    operatingPoint: { ...ref(start), ...point, ...(Object.keys(values).length > 0 && { valueOverrides: values }) }, automation: ref(automation),
    ...(coolingWater !== undefined && { coolingWater }), ...(aiOperation !== undefined && { aiOperation }),
    id: thing.id, label: thing.label,
  }
}

const pointFromSpec = (spec: PluginSceneItemSpec): GeoJsonPoint => {
  const location = spec.location
  if (!Array.isArray(location) || location.length !== 2 || typeof location[0] !== 'number' || typeof location[1] !== 'number') {
    throw new Error(`process-plant unit ${spec.id} requires location [lon, lat]`)
  }
  return geoPointFromLonLat(location[0], location[1])
}

const optionalString = (spec: PluginSceneItemSpec, key: string): string | undefined => {
  const value = spec[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.length === 0) throw new Error(`process-plant unit ${spec.id} has invalid ${key}`)
  return value
}

const optionalUnitData = (
  spec: PluginSceneItemSpec,
  key: string,
): Record<string, string> => {
  const value = optionalString(spec, key)
  return value === undefined ? {} : { [key]: value }
}

const expandPlantObject = (spec: PluginSceneItemSpec, at: IsoTimestamp): OperationalObject => {
  const model = processPlantModelSelectionSchema.parse(spec.model)
  const operatingPoint = processPlantOperatingPointSelectionSchema.parse(spec.operatingPoint)
  const automation = processPlantAutomationSelectionSchema.parse(spec.automation)
  const compiledPlant = compileProcessPlant({ id: spec.id, model, operatingPoint, automation })
  const pluginData: ProcessPlantUnitPluginData = {
    type: 'process-plant',
    schemaVersion: 1,
    model,
    operatingPoint,
    automation,
    electricalPorts: [...processPlantElectricalPortDefinitions(compiledPlant)],
    ...optionalUnitData(spec, 'coolingWater'),
    ...(spec.aiOperation === undefined ? {} : { aiOperation: z.enum(['direct', 'propose']).parse(spec.aiOperation) }),
    projection: emptyProcessPlantProjection(at),
  }
  return {
    id: objectIdSchema.parse(spec.id),
    kind: 'facility',
    pluginId: processPlantPluginId as PluginId,
    label: spec.label,
    lifecycle: 'active',
    revision: 0,
    spatial: {
      position: {
        point: pointFromSpec(spec),
        accuracyM: meters(10),
        observedAt: at,
        staleAfterMs: 60_000,
      },
      frame: { kind: 'wgs84' },
    },
    operational: {
      status: 'initializing',
      priority: 'normal',
      mode: 'simulated',
    },
    alerts: [],
    provenance: {
      source: 'simulator',
      adapterId: processPlantSimAdapterId,
      externalId: spec.id,
    },
    timestamps: {
      createdAt: at,
      updatedAt: at,
    },
    pluginData,
  }
}

export const processPlantPlugin: WorldPlugin = {
  inspectionReferences: () => [],
  ...processPlantPluginView,
  sceneConfigSchema: processPlantPluginConfigSchema,
  // A plant is a thing of a power plant's component (common/pwr).
  plays: processPlantPlays,
  answers: processPlantAnswers,
  workspaceCapabilities: processPlantWorkspaceCapabilities,
  physicalTargets: describeProcessPlantPhysicalTargets,
  guide: {
    beforeStart: "A plant is a part of pwr. Set loops (2 to 6) when it differs, start (the operating point it starts at), automation, and start-overrides only to set values of that operating point otherwise. Each variable a scene sets on a plant is one a plant of its loops has, and a value it starts with, as if set in start-overrides' valueOverrides; world.process-plant.models.describe gives what the model's parameters mean.",
    liveChanges: "While the scene plays, an event's alter sets a plant's variables, each a control written, and tell invokes one of its actions; its words give each variable's limits. aiOperation says whether an assistant operates the plant directly or proposes each change for review.",
    needsArranging: "Changing loops, start, start-overrides or automation changes the scene's arrangement and takes effect when it begins again; a restored scene keeps its plants' saved state.",
    judging: "Judge a play by world.process-plant.alarms.history, every alarm and trip at its scene time, and world.process-plant.response.evaluate, the least, greatest and change of a variable over a stretch, with world.process-plant.assessments.evaluate for the state of each safety function.",
  },
  recording: {
    profiles: processPlantRecordingProfiles,
    estimateSeries: (objects, profileId) => objects.reduce((sum, object) => {
      const data = processPlantUnitPluginDataSchema.parse(object.pluginData)
      const plant = compileProcessPlant({ id: object.id, model: data.model, operatingPoint: data.operatingPoint, automation: data.automation })
      return sum + recordedPlantVariables(plant, profileId).length
    }, 0),
  },
  knowledge: {
    wikiRefs: [{ name: 'Process plant knowledge', url: '/wiki?path=world%2Fplugins%2Fprocess-plant%2Findex.md' }],
    // The identities of the one Plant the reference procedures apply to (procedure-applicability.ts).
    pinnedIdentities: pwrReferenceProcedureIdentities,
  },
  observation: {
    categories: ['process-plants'],
    declarations: processPlantObservationCapabilityIds.declarations,
    read: processPlantObservationCapabilityIds.read,
    topology: { family: 'flow', capability: processPlantObservationCapabilityIds.topology },
  },
  scene: {
    make: (thing, context) => expandPlantItem(processPlantSceneItemSchema.parse({ ...plantItem(thing), plugin: processPlantPluginId }), context),
    // A plant's variable is written, and an action of its own invoked.
    act: (act, thing) => {
      if (thing === undefined) return undefined
      // Each setting an event changes is one control written.
      if ('alter' in act) return Object.entries(act.alter[thing.id]?.set ?? {}).map(([path, value]) => ({ capabilityId: processPlantControlWriteCommandKind, input: { plantId: thing.id, path, value } }))
      if ('tell' in act) return { capabilityId: processPlantActionInvokeCommandKind, input: { plantId: thing.id, actionId: act.tell, parameters: act.with ?? {} } }
      return undefined
    },
  },
}

export { processPlantControlWriteCommandKind }
