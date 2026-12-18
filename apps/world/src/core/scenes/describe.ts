// What World tells whoever writes a scene (world.scenario-authoring.describe, details catalog and authoring): the form's
// own words (form.ts, sceneFormWords), and of each plugin what it plays and what it answers, all read from the form a scene
// is checked with (formGiven): for each role it plays, the components of that role in the library, the words each offers
// (the library's and the plugin's, each with its description and, where it holds a table, its shape, read from the schema
// the plugin checks a thing of the role with: WorldPack.plays), what each holds and what a thing of it can be told; the
// conditions it owns; what the plugin itself can be told; and its guide. It describes words, never a scene: no scene's
// things, events or texts are in it.
import { player, type Offered, type Value } from '@shared/components'
import { z } from 'zod'
import type { WorldPack } from '../packs/protocol.ts'
import { sceneFormWords, type FormGiven } from './form.ts'
import { describedWord, fieldsOf, type Json } from './words.ts'

/** How much describe gives: catalog, what there is (each plugin's roles and their components, its conditions and what it
 *  can be told); authoring, also every word with what it takes, what each component holds, and each plugin's guide. */
export const sceneDescriptionDetailSchema = z.enum(['catalog', 'authoring'])
export type SceneDescriptionDetail = z.infer<typeof sceneDescriptionDetailSchema>

/** A command the installed Packs' runtimes take, as the registry lists them (ScenarioAuthoringCatalog.commands). */
export interface DescribedCommand {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly packId: string
  readonly runtimeId: string
  readonly inputSchema: Readonly<Record<string, unknown>>
}

export const sceneDescriptionSchema = z.object({
  detail: sceneDescriptionDetailSchema,
  form: z.string().describe("The form's own words: how a scene { arranged, told } is written"),
  plugins: z.array(z.record(z.string(), z.unknown())).describe('Each plugin: the roles it plays with their components and words, its conditions, what it can be told'),
  commands: z.array(z.record(z.string(), z.unknown())).describe('The commands a tell names, by plugin'),
}).strict()
export type SceneDescription = z.infer<typeof sceneDescriptionSchema>

type Words = Readonly<Record<string, Offered>>
const fields = new WeakMap<z.ZodType, Readonly<Record<string, Json>>>()
/** The fields of a schema, read once. */
const fieldsOfOnce = (schema: z.ZodType): Readonly<Record<string, Json>> => fields.get(schema) ?? fields.set(schema, fieldsOf(schema)).get(schema)!
/** Words as describe gives them, each with what its field says of it. */
const described = (words: Words, of: Readonly<Record<string, Json>>): Readonly<Record<string, unknown>> =>
  Object.fromEntries(Object.entries(words).map(([word, offered]) => [word, describedWord(offered, of[word])]))

/** What differs of a component's table from its base's: its words or values that its base does not have the same. */
const differs = <T>(own: Readonly<Record<string, T>>, base: Readonly<Record<string, T>> | undefined): Readonly<Record<string, T>> =>
  base === undefined ? own : Object.fromEntries(Object.entries(own).filter(([word, x]) => !Object.hasOwn(base, word) || !Bun.deepEquals(base[word], x)))
const some = <T extends object>(table: T | undefined): table is T => table !== undefined && Object.keys(table).length > 0

/** One plugin as describe gives it, at a detail. */
const pluginOf = (form: FormGiven, pack: WorldPack, detail: SceneDescriptionDetail): Readonly<Record<string, unknown>> => {
  const { library, answers, plugins } = form, id = pack.descriptor.id, authoring = detail === 'authoring'
  // The components of each of its roles: those it plays.
  const plays = Object.fromEntries(Object.entries(pack.plays ?? {}).map(([role, { as, settings }]) => {
    const of = settings === undefined ? {} : fieldsOfOnce(settings)
    // Whether this role of this plugin plays a component, as a scene's part is played.
    const ours = (is: string | undefined): is is string => {
      const claim = is === undefined ? undefined : player(library, is, plugins)
      return claim !== undefined && !('finding' in claim) && claim.player.id === id && claim.role === role
    }
    const components = [...library.comps.values()].flatMap(c => {
      if (!ours(c.id)) return []
      // Its base, when this role plays it too: a component holds what its base holds, and its own.
      const base = ours(c.is) ? c.is : undefined
      const words = answers.settings?.(c.id) ?? {}, values: Readonly<Record<string, Value>> = answers.values?.(c.id).set ?? {}, tells = answers.tells?.(c.id) ?? []
      const settingsOwn = differs(words, base === undefined ? undefined : answers.settings?.(base)), valuesOwn = differs(values, base === undefined ? undefined : answers.values?.(base).set)
      const tellsOwn = base === undefined || !Bun.deepEquals(answers.tells?.(base) ?? [], tells) ? tells : []
      return [{
        name: c.id, ...(c.label !== undefined && { label: c.label }), ...(base !== undefined && { is: base }),
        ...(answers.role?.(c.id) && { person: true }),
        ...(authoring && some(settingsOwn) && { settings: described(settingsOwn, of) }),
        ...(authoring && some(valuesOwn) && { values: valuesOwn }),
        ...(authoring && tellsOwn.length > 0 && { tells: tellsOwn }),
      }]
    }).sort((a, b) => a.name.localeCompare(b.name))
    return [role, { as, components }]
  }))
  const conditions = plugins.find(plugin => plugin.id === id)?.conditions
  const tells = answers.pluginTells?.(id) ?? []
  const guide = pack.authoring?.configuration, records = pack.recording?.profiles ?? []
  return {
    id, title: pack.descriptor.name, description: pack.descriptor.description,
    ...(some(plays) && { plays }),
    ...(some(conditions) && { conditions: authoring && pack.conditions !== undefined ? described(conditions, fieldsOfOnce(pack.conditions)) : Object.keys(conditions) }),
    ...(tells.length > 0 && { tells }),
    ...(authoring && guide !== undefined && { guide }),
    ...(authoring && records.length > 0 && { records: records.map(({ id: record, title, description }) => ({ id: record, title, description })) }),
  }
}

const made = new WeakMap<FormGiven, Map<SceneDescriptionDetail, ReadonlyArray<Readonly<Record<string, unknown>>>>>()
/** Every plugin of a form as describe gives it, made once for each detail: the form is fixed for a process. */
const pluginsOf = (form: FormGiven, detail: SceneDescriptionDetail): ReadonlyArray<Readonly<Record<string, unknown>>> => {
  const known = made.get(form) ?? made.set(form, new Map()).get(form)!
  const found = known.get(detail)
  if (found !== undefined) return found
  const plugins = [...form.packs].sort((a, b) => a.descriptor.name.localeCompare(b.descriptor.name)).map(pack => pluginOf(form, pack, detail))
  known.set(detail, plugins)
  return plugins
}

/** What describe gives of the plugins named (all when none is), and the commands of their runtimes; the input schemas of
 *  the commands only with authoring. */
export const describeScenes = (form: FormGiven, detail: SceneDescriptionDetail, plugins: ReadonlySet<string> | undefined, commands: ReadonlyArray<DescribedCommand>): SceneDescription => ({
  detail,
  form: sceneFormWords,
  plugins: pluginsOf(form, detail).filter(plugin => plugins === undefined || plugins.has(plugin.id as string)),
  commands: commands.filter(command => plugins === undefined || plugins.has(command.packId))
    .map(({ inputSchema, ...command }) => detail === 'authoring' ? { ...command, inputSchema } : command),
})
