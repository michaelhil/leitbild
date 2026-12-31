import type { OperationalObject } from '../../core/model/index.ts'
import type { PluginPhysicalTargetDescription } from '../../core/plugins/protocol.ts'
import { electricGridPluginDataSchema, electricGridPluginId } from '../../engines/grid/laws/model.ts'

const descriptions = new Map<string, Omit<PluginPhysicalTargetDescription, 'objectId'>>()

/** Exact structural graph only; no operating point, runtime, observation or state advancement. */
export const describeElectricGridPhysicalTargets = async (object: OperationalObject): Promise<PluginPhysicalTargetDescription> => {
  if (object.pluginId !== electricGridPluginId) throw new Error(`Not an Electric Grid owner: ${object.id}`)
  const { model: selection } = electricGridPluginDataSchema.parse(object.pluginData)
  let description = descriptions.get(selection.ref)
  if (description === undefined) {
    // Keep model files/compiler out of World startup. Description is an explicit,
    // read-only catalog use and is also available while the simulator is closed.
    const { gridModelV2 } = await import('../../engines/grid/laws/definitions.ts')
    const model = gridModelV2(selection.ref)
    // A subject's kind is the part of the model it is in: a bus, a branch, a generator, ...
    const parts = { bus: model.buses, branch: model.branches, hvdcLink: model.hvdcLinks, externalSystem: model.externalSystems,
      generator: model.generators, load: model.loads, shunt: model.shunts, storage: model.storage, connectionPoint: model.connectionPoints }
    const subjects = Object.entries(parts).flatMap(([kind, members]) => (members as ReadonlyArray<{ readonly id: string; readonly label?: string; readonly location?: readonly [number, number] }>).map(subject => Object.freeze({
      id: subject.id, label: subject.label ?? subject.id, kind,
      ...(subject.location === undefined ? {} : { location: Object.freeze([...subject.location]) as readonly [number, number] }) })))
    if (new Set(subjects.map(subject => subject.id)).size !== subjects.length) throw new Error(`Grid physical targets have duplicate identities: ${selection.ref}`)
    description = Object.freeze({ modelRef: model.id, subjects: Object.freeze(subjects) })
    descriptions.set(selection.ref, description)
  }
  return { objectId: object.id, ...description }
}
