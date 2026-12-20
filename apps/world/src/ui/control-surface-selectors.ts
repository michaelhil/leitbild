import type { ObjectId, OperationalObject } from '../core/model/index.ts'
import type { PluginCreateObjectType, PluginTargetContext } from '../core/plugins/protocol.ts'
import type { ActivePluginViews } from '../core/plugins/active-views.ts'
import type { IconName } from './icons.ts'
import { isIconName } from './icons.ts'
import type { CategoryRow } from './types.ts'

export interface PlacementCursor {
  readonly icon: IconName
  readonly color: string
}

export const selectedControllerObjectFor = (
  objects: ReadonlyArray<OperationalObject>,
  selectedControllerId: ObjectId | null,
  plugin: ActivePluginViews,
  context: PluginTargetContext,
): OperationalObject | null =>
  objects.find(object => object.id === selectedControllerId && plugin.targeting?.isController(object, context) === true) ?? null

const compareOperationalObjectsForRail = (left: OperationalObject, right: OperationalObject): number => {
  const labelComparison = left.label.localeCompare(right.label, undefined, { numeric: true, sensitivity: 'base' })
  if (labelComparison !== 0) return labelComparison
  return left.id.localeCompare(right.id, undefined, { numeric: true, sensitivity: 'base' })
}

export const categoryRowsFor = (
  objects: ReadonlyArray<OperationalObject>,
  plugin: ActivePluginViews,
): ReadonlyArray<CategoryRow> => {
  const objectsByPluginId = new Map<string, OperationalObject[]>()
  const objectsByCategoryId = new Map<string, OperationalObject[]>()
  for (const object of objects) {
    const pluginObjects = objectsByPluginId.get(object.pluginId) ?? []
    pluginObjects.push(object)
    objectsByPluginId.set(object.pluginId, pluginObjects)
  }
  const objectsForPlugin = (pluginId: string): ReadonlyArray<OperationalObject> => objectsByPluginId.get(pluginId) ?? []
  for (const object of objects) {
    const categoryId = plugin.pluginForObject(object).presentation.presentObject(object, {
      objects,
      objectsForPlugin,
      tier: 'summary',
    }).categoryId
    const categoryObjects = objectsByCategoryId.get(categoryId) ?? []
    categoryObjects.push(object)
    objectsByCategoryId.set(categoryId, categoryObjects)
  }
  return plugin.presentation.categories.map(category => {
    const createType = plugin.creation?.createObjectTypes.find(type => type.categoryId === category.id)
    return {
      category,
      objects: [...(objectsByCategoryId.get(category.id) ?? [])].sort(compareOperationalObjectsForRail),
      ...(createType === undefined ? {} : { createType }),
    }
  })
}

export const placementCursorFor = (
  placementMode: PluginCreateObjectType | null,
  plugin: ActivePluginViews,
): PlacementCursor | null => {
  if (!placementMode) return null
  if (!isIconName(placementMode.icon)) {
    throw new Error(`active plugins requested unknown create cursor icon: ${placementMode.icon}`)
  }
  return { icon: placementMode.icon, color: placementMode.color }
}
