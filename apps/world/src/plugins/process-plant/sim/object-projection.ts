import type { IsoTimestamp, ObjectId, OperationalObject, Provenance } from '../../../core/model/index.ts'
import type { PluginRuntimeEvent } from '../../../simulation/protocol.ts'
import type { ProcessPlantRuntimeInstance } from '../../../engines/plant/laws/runtime-instance.ts'
import { processPlantIdForObject } from '../../../engines/plant/laws/model.ts'
import { processPlantProjectionKey, projectedProcessPlantUnit } from '../../../engines/plant/laws/projection.ts'

const unavailableFor = (unavailable: ReadonlyMap<string, { readonly reason: string }> | undefined, plantId: string): { readonly unavailable?: string } => {
  const entry = unavailable?.get(plantId)
  return entry === undefined ? {} : { unavailable: entry.reason }
}

export const initialProcessPlantObjects = (config: {
  readonly initialObjects?: ReadonlyArray<OperationalObject>
  readonly scene: { readonly initialObjects: ReadonlyArray<OperationalObject> }
}): ReadonlyArray<OperationalObject> =>
  config.initialObjects ?? config.scene.initialObjects

export const projectedInitialProcessPlantObjects = (config: {
  readonly objects: ReadonlyArray<OperationalObject>
  readonly plants: ReadonlyMap<string, ProcessPlantRuntimeInstance>
  readonly at: IsoTimestamp
  readonly simulationTime: IsoTimestamp
  readonly connectedPlantIds?: ReadonlySet<string>
  readonly unavailable?: ReadonlyMap<string, { readonly reason: string }>
}): ReadonlyArray<OperationalObject> =>
  config.objects.map(object => {
    const plantId = processPlantIdForObject(object)
    return plantId === null
      ? object
      : projectedProcessPlantUnit({
          object,
          plant: config.plants.get(plantId),
          at: config.at,
          simulationTime: config.simulationTime,
          connected: config.connectedPlantIds?.has(plantId) ?? false,
          ...unavailableFor(config.unavailable, plantId),
        })
  })

export const processPlantProjectionEvents = (config: {
  readonly objectsById: Map<ObjectId, OperationalObject>
  readonly plants: ReadonlyMap<string, ProcessPlantRuntimeInstance>
  readonly at: IsoTimestamp
  readonly simulationTime: IsoTimestamp
  readonly provenance: Provenance
  readonly connectedPlantIds?: ReadonlySet<string>
  readonly unavailable?: ReadonlyMap<string, { readonly reason: string }>
}): ReadonlyArray<PluginRuntimeEvent> => {
  const events: PluginRuntimeEvent[] = []
  for (const object of config.objectsById.values()) {
    const plantId = processPlantIdForObject(object)
    if (plantId === null) continue
    const next = projectedProcessPlantUnit({
      object,
      plant: config.plants.get(plantId),
      at: config.at,
      simulationTime: config.simulationTime,
      connected: config.connectedPlantIds?.has(plantId) ?? false,
      ...unavailableFor(config.unavailable, plantId),
    })
    if (processPlantProjectionKey(object) === processPlantProjectionKey(next)) continue
    config.objectsById.set(next.id, next)
    events.push({
      type: 'object.upserted',
      object: next,
      at: config.at,
      provenance: config.provenance,
      history: 'snapshot-only',
    })
  }
  return events
}
