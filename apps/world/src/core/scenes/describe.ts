// What World tells whoever writes a scene (world.scene-authoring.describe, details catalog and authoring): the form's
// own words (form.ts, sceneFormWords), and of each plugin what it plays and what it answers, all read from the form a scene
// is checked with (formGiven): for each role it plays, the components of that role in the library, the words each offers
// (the library's and the plugin's, each with its description and, where it holds a table, its shape, read from the schema
// the plugin checks a thing of the role with: WorldPlugin.plays), what each holds, which words a thing of it must set (the
// schema needs them and the component gives none), what the plugin would refuse in a thing that sets no more (its own rule,
// whole) and what it can be told; whether the role's things have a place; the
// conditions it owns; what the plugin itself can be told; its guide; and, at every detail, its wiki pages, its one line of
// guidance and how a scene of it is judged. It describes words, never a scene: no scene's things, events or texts are in it.
import type { Offered, Value } from '@shared/components'
import { z } from 'zod'
import { capabilityJsonSchema } from '../../simulation/capabilities.ts'
import type { WorldPlugin } from '../plugins/protocol.ts'
import type { ActiveSimulationCapability } from '../scenes/runtime.ts'
import { sceneFormWords, type FormGiven } from './form.ts'
import { fieldsOf, lacking, type Json } from './words.ts'

/** How much describe gives: catalog, what there is (each plugin's roles and their components, its conditions and what it
 *  can be told); authoring, also every word with what it takes, what each component holds, and each plugin's guide. */
export const sceneDescriptionDetailSchema = z.enum(['catalog', 'authoring'])
type SceneDescriptionDetail = z.infer<typeof sceneDescriptionDetailSchema>

export const sceneDescriptionSchema = z.object({
  detail: sceneDescriptionDetailSchema,
  form: z.string().describe("The form's own words: how a scene { arranged, told } is written"),
  plugins: z.array(z.record(z.string(), z.unknown())).describe('Each plugin: its wiki pages (wiki, each {title, href}), its guidance, how a scene of it is judged (judging: the reads that show how a play went), the roles it plays with their components and words, its conditions, what it can be told. Of a role, at says that each of its things must have a place; the things of a role without it have none. Of a component, needs are the words its schema requires and it does not give, and unfinished is what the plugin would refuse in a thing of it that sets nothing more, in the words of the refusal'),
  commands: z.array(z.record(z.string(), z.unknown())).describe('The commands the acts of events become, by plugin; what a tell may name is in tells'),
}).strict()
type SceneDescription = z.infer<typeof sceneDescriptionSchema>

/** Words as describe gives them, each its offer (packages/components, Offered) but the library's property behind it, which
 *  is no word of a scene; what its field in the plugin's schema says of it; and, where it holds a table, the field's shape,
 *  which a value it is set to is checked with. */
const described = (words: Readonly<Record<string, Offered>>, fields: Readonly<Record<string, Json>>): Readonly<Record<string, unknown>> =>
  Object.fromEntries(Object.entries(words).map(([word, { property: _, ...offered }]) => {
    const field = fields[word], { description, ...shape } = field ?? {}
    return [word, { ...offered, ...(description !== undefined && { description }), ...(field !== undefined && offered.holds === 'table' && { shape }) }]
  }))

/** What differs of a component's table from its base's: its words or values that its base does not have the same. */
const differs = <T>(own: Readonly<Record<string, T>>, base: Readonly<Record<string, T>> | undefined): Readonly<Record<string, T>> =>
  base === undefined ? own : Object.fromEntries(Object.entries(own).filter(([word, x]) => !Object.hasOwn(base, word) || !Bun.deepEquals(base[word], x)))
const some = <T extends object>(table: T | undefined): table is T => table !== undefined && Object.keys(table).length > 0

/** One plugin as describe gives it, at a detail. */
const pluginOf = (form: FormGiven, plugin: WorldPlugin, detail: SceneDescriptionDetail): Readonly<Record<string, unknown>> => {
  const { library, answers, players, formPlugins } = form, id = plugin.descriptor.id, authoring = detail === 'authoring'
  // The components of each of its roles: those it plays.
  const plays = Object.fromEntries(Object.entries(plugin.plays ?? {}).map(([role, { as, settings, at }]) => {
    const fields = authoring && settings !== undefined ? fieldsOf(settings) : {}
    const ours = (is: string | undefined): is is string => is !== undefined && players[is]?.plugin === id && players[is].role === role
    const components = [...library.comps.values()].filter(c => ours(c.id)).map(c => {
      // Its base, when this role plays it too: a component holds what its base holds, and its own.
      const base = ours(c.is) ? c.is : undefined
      const words = answers.settings?.(c.id) ?? {}, values: Readonly<Record<string, Value>> = answers.values?.(c.id).set ?? {}, tells = answers.tells?.(c.id) ?? []
      const settingsOwn = differs(words, base === undefined ? undefined : answers.settings?.(base)), valuesOwn = differs(values, base === undefined ? undefined : answers.values?.(base).set)
      const needs = authoring && settings !== undefined ? lacking(settings, values) : [], unfinished = authoring ? answers.whole?.(c.id, values) : undefined
      const tellsOwn = base === undefined || !Bun.deepEquals(answers.tells?.(base) ?? [], tells) ? tells : []
      return {
        name: c.id, ...(c.label !== undefined && { label: c.label }), ...(base !== undefined && { is: base }),
        ...(answers.role?.(c.id) && { person: true }),
        ...(authoring && some(settingsOwn) && { settings: described(settingsOwn, fields) }),
        ...(authoring && some(valuesOwn) && { values: valuesOwn }),
        ...(needs.length > 0 && { needs }),
        ...(unfinished !== undefined && { unfinished }),
        ...(authoring && tellsOwn.length > 0 && { tells: tellsOwn }),
      }
    }).sort((a, b) => a.name.localeCompare(b.name))
    return [role, { as, ...(authoring && at !== undefined && { at }), components }]
  }))
  const conditions = formPlugins.find(asked => asked.id === id)?.conditions
  const tells = answers.pluginTells?.(id) ?? []
  const { judging, ...guide } = plugin.guide ?? {}, records = plugin.recording?.profiles ?? [], wiki = plugin.knowledge?.wikiRefs ?? [], guidance = plugin.knowledge?.guidance
  return {
    id, title: plugin.descriptor.name, description: plugin.descriptor.description,
    ...(wiki.length > 0 && { wiki: wiki.map(({ name, url }) => ({ title: name, href: url })) }),
    ...(guidance !== undefined && { guidance }),
    ...(judging !== undefined && { judging }),
    ...(some(plays) && { plays }),
    ...(some(conditions) && { conditions: authoring && plugin.conditions !== undefined ? described(conditions, fieldsOf(plugin.conditions)) : Object.keys(conditions) }),
    ...(tells.length > 0 && { tells }),
    ...(authoring && some(guide) && { guide }),
    ...(authoring && records.length > 0 && { records: records.map(({ id: record, title, description }) => ({ id: record, title, description })) }),
  }
}

/** What describe gives of the plugins named (all when none is), and the commands an event can give their runtimes, from the
 *  installed Capabilities: those that are schedulable; the input schemas of the commands only with authoring. */
export const describeScenes = (form: FormGiven, detail: SceneDescriptionDetail, plugins: ReadonlySet<string> | undefined, installed: ReadonlyArray<ActiveSimulationCapability>): SceneDescription => ({
  detail,
  form: sceneFormWords,
  plugins: form.plugins.filter(plugin => plugins === undefined || plugins.has(plugin.descriptor.id))
    .sort((a, b) => a.descriptor.name.localeCompare(b.descriptor.name)).map(plugin => pluginOf(form, plugin, detail)),
  commands: installed.filter(({ pluginId, capability }) => capability.kind === 'command' && capability.schedulable === true && (plugins === undefined || plugins.has(pluginId)))
    .map(({ pluginId, runtimeId, capability: { id, title, description, input } }) =>
      ({ id, title, description, pluginId, runtimeId, ...(detail === 'authoring' && { inputSchema: capabilityJsonSchema(input) }) })),
})
