// The words World declares about its scenes, as the scene's text reads them (packages/components, sceneText): what the
// library and the plugins answer (libraryWords), with what each setting and condition says of itself in the schema its plugin
// checks it with (WorldPlugin.plays, WorldPlugin.conditions; words.ts, fieldsOf), and what a tell does, in the description of
// the Capability it invokes. Nothing is written down twice: describe reads the same declarations.
import { libraryWords, type Said, type SceneWords } from '@shared/components'
import type { ActiveSimulationCapability } from './runtime.ts'
import type { FormGiven } from './form.ts'
import { fieldsOf, type Json } from './words.ts'

const withDescriptions = (said: Readonly<Record<string, Said>>, fields: Readonly<Record<string, Json>>): Readonly<Record<string, Said>> =>
  Object.fromEntries(Object.entries(said).map(([word, offered]) => {
    const description = fields[word]?.description
    return [word, description === undefined ? offered : { ...offered, description }]
  }))

/** World's words for the text of a scene, from the form a scene is read with and the installed Capabilities. */
export const sceneWords = (form: FormGiven, installed: ReadonlyArray<ActiveSimulationCapability>): SceneWords => {
  const base = libraryWords(form.library, form.answers, form.formPlugins)
  const plugin = (id: string) => form.plugins.find(p => p.descriptor.id === id)
  const fields = new Map<string, Readonly<Record<string, Json>>>()
  const fieldsFor = (is: string): Readonly<Record<string, Json>> => {
    const who = form.players[is], schema = who === undefined ? undefined : plugin(who.plugin)?.plays?.[who.role]?.settings
    if (schema === undefined) return {}
    const key = `${who!.plugin}/${who!.role}`
    return fields.get(key) ?? fields.set(key, fieldsOf(schema)).get(key)!
  }
  const conditionFields = Object.assign({}, ...form.plugins.map(p => p.conditions === undefined ? {} : fieldsOf(p.conditions))) as Record<string, Json>
  const capabilities = new Map(installed.map(({ capability }) => [capability.id, capability]))
  return {
    ...base,
    settings: is => { const said = form.answers.settings?.(is); return said === undefined ? undefined : withDescriptions(said, fieldsFor(is)) },
    conditions: withDescriptions(base.conditions ?? {}, conditionFields),
    // "by" names a plugin; "to" a thing, whose component's plugin is told.
    tells: (who, tell) => {
      const id = form.plugins.some(p => p.descriptor.id === who) ? who : form.players[who]?.plugin
      const capability = id === undefined ? undefined : capabilities.get(`world.${id}.${tell}`)
      return capability?.description ?? capability?.title
    },
  }
}
