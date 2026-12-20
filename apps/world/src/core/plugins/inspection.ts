import type { OperationalObject } from '../model/index.ts'
import type { WorldPlugin } from './protocol.ts'
import { createQueryReadPolicy, type QueryReadPolicy } from '../../simulation/query-read-policy.ts'
import { refObjectId } from '../model/alerts.ts'

/** Typed references owned by World itself, plus those in the plugin's data. */
const objectInspectionReferences = (object: OperationalObject, owner: WorldPlugin): ReadonlyArray<string> => [
  ...owner.inspectionReferences(object),
  ...(object.tasking?.currentTaskId === undefined ? [] : [object.tasking.currentTaskId]),
  ...(object.spatial.route?.impacts ?? []).flatMap(impact => impact.source.kind === 'object' ? [impact.source.id] : []),
  ...object.alerts.flatMap(alert => alert.observable === undefined ? [] : [refObjectId(alert.observable)]),
  ...(object.context?.references ?? []).flatMap(reference => reference.kind === 'object' || reference.kind === 'task' ? [reference.id] : []),
  ...(object.context?.facts ?? []).flatMap(fact => [...fact.relatedObjectIds, ...fact.relatedTaskIds]),
  ...(object.context?.activity ?? []).flatMap(activity => [...activity.relatedObjectIds, ...activity.relatedTaskIds]),
]

/** Raw canonical objects cannot omit fields without changing their meaning.
 * Close owner-declared references before exposing such an object. Separate
 * Plugin query projections may retain safe fields and omit denied relations. */
export const rawObjectReadPolicy = (policy: QueryReadPolicy, objects: ReadonlyArray<OperationalObject>, plugins: ReadonlyArray<WorldPlugin>): QueryReadPolicy => {
  if (!policy.restricted) return policy
  const owners = new Map(plugins.map(plugin => [plugin.descriptor.id, plugin]))
  const denied = new Set(objects.filter(object => !policy.canInspect(object.id)).map(object => String(object.id)))
  const dependents = new Map<string, string[]>()
  const pending = [...denied]
  for (const object of objects) {
    const owner = owners.get(object.pluginId)
    if (!owner) throw new Error(`No inspection owner for plugin ${object.pluginId}`)
    for (const reference of objectInspectionReferences(object, owner)) {
      const list = dependents.get(reference) ?? []
      list.push(object.id)
      dependents.set(reference, list)
    }
  }
  for (let at = 0; at < pending.length; at++) {
    for (const id of dependents.get(pending[at]!) ?? []) {
      if (denied.has(id)) continue
      denied.add(id)
      pending.push(id)
    }
  }
  return createQueryReadPolicy(policy.key, [...denied])
}
