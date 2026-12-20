import type { OperationalObject, SceneEvent } from '../model/index.ts'
import type { WorldPackView } from './protocol.ts'

type PageObjectOf = (object: OperationalObject) => OperationalObject

const pageFormsOf = (packs: ReadonlyArray<WorldPackView>): ReadonlyMap<string, PageObjectOf> =>
  new Map(packs.flatMap(pack => pack.physicalScenes === undefined ? [] : [[pack.descriptor.id, pack.physicalScenes.pageObject] as const]))

/**
 * The objects as a scene page's reads carry them: an object of a Pack with
 * physical scenes in that Pack's page form (its scene source stays with the
 * scene until the scene loads it), every other object as the scene holds it.
 * Pack runtimes, Capabilities, AI agents and persistence read the scene itself.
 */
export const pageObjectsOf = (packs: ReadonlyArray<WorldPackView>, objects: ReadonlyArray<OperationalObject>): ReadonlyArray<OperationalObject> => {
  const forms = pageFormsOf(packs)
  if (forms.size === 0) return objects
  return objects.map(object => {
    const form = forms.get(object.packId)
    return form === undefined ? object : form(object)
  })
}

/** A scene's events as its pages' live channel carries them: each upserted object in its page form. */
export const pageEventsOf = (packs: ReadonlyArray<WorldPackView>, events: ReadonlyArray<SceneEvent>): ReadonlyArray<SceneEvent> => {
  const forms = pageFormsOf(packs)
  if (forms.size === 0 || !events.some(event => event.type === 'object.upserted' && forms.has(event.object.packId))) return events
  return events.map(event => {
    if (event.type !== 'object.upserted') return event
    const form = forms.get(event.object.packId)
    return form === undefined ? event : { ...event, object: form(event.object) }
  })
}
