import type { OperationalObject, SceneEvent } from '../model/index.ts'
import type { WorldPluginView } from './protocol.ts'

type PageObjectOf = (object: OperationalObject) => OperationalObject

const pageFormsOf = (plugins: ReadonlyArray<WorldPluginView>): ReadonlyMap<string, PageObjectOf> =>
  new Map(plugins.flatMap(plugin => plugin.physicalScenes === undefined ? [] : [[plugin.descriptor.id, plugin.physicalScenes.pageObject] as const]))

/**
 * The objects as a scene page's reads carry them: an object of a plugin with
 * physical scenes in that plugin's page form (its scene source stays with the
 * scene until the scene loads it), every other object as the scene holds it.
 * Plugin runtimes, Capabilities, AI agents and persistence read the scene itself.
 */
export const pageObjectsOf = (plugins: ReadonlyArray<WorldPluginView>, objects: ReadonlyArray<OperationalObject>): ReadonlyArray<OperationalObject> => {
  const forms = pageFormsOf(plugins)
  if (forms.size === 0) return objects
  return objects.map(object => {
    const form = forms.get(object.pluginId)
    return form === undefined ? object : form(object)
  })
}

/** A scene's events as its pages' live channel carries them: each upserted object in its page form. */
export const pageEventsOf = (plugins: ReadonlyArray<WorldPluginView>, events: ReadonlyArray<SceneEvent>): ReadonlyArray<SceneEvent> => {
  const forms = pageFormsOf(plugins)
  if (forms.size === 0 || !events.some(event => event.type === 'object.upserted' && forms.has(event.object.pluginId))) return events
  return events.map(event => {
    if (event.type !== 'object.upserted') return event
    const form = forms.get(event.object.pluginId)
    return form === undefined ? event : { ...event, object: form(event.object) }
  })
}
