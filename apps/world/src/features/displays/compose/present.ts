/** An object's presentation, read server-side for its words only (category, status, urgency, relations), never its summary or fields. */
import type { OperationalObject } from '../../../core/model/index.ts'
import type { PluginObjectPresentation } from '../../../core/plugins/protocol.ts'
import type { SearchScene } from '../observation/search.ts'

const presented = new WeakMap<OperationalObject, PluginObjectPresentation | null>()

/** Null for a plugin without categories, which keeps records rather than operational objects. */
export const presentedOf = (scene: SearchScene, object: OperationalObject): PluginObjectPresentation | null => {
  const known = presented.get(object)
  if (known !== undefined) return known
  const plugin = scene.plugins.find(candidate => candidate.descriptor.id === object.pluginId)
  const made = plugin === undefined || plugin.presentation.categories.length === 0 ? null
    : plugin.presentation.presentObject(object, { objects: scene.objects, objectsForPlugin: id => scene.objects.filter(candidate => candidate.pluginId === id), tier: 'summary' })
  presented.set(object, made)
  return made
}
