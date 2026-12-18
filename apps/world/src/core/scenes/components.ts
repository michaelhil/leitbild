// The program's component library: the shared components (packages/components, common) and the folders of components its
// Packs bring (WorldPack.components), read with packages/components. A scene is read with it: a component's roles say which
// plugin plays a thing of it, and its values are a thing's settings in force (compile.ts).
import { answers, behind, check, COMMON, lineage, player, read, type Answers, type Library, type Plugin, type Scene } from '@shared/components'
import type { WorldPack } from '../packs/protocol.ts'
import type { FormGiven } from './form.ts'
import { wordsOf } from './words.ts'

const libraries = new Map<string, Library>()

/** The library of these folders, read once for each set of them; one that does not check clean is never used. */
export const componentLibrary = (roots: ReadonlyArray<string>): Library => {
  const folders = [...new Set(roots)].sort(), key = folders.join('\n')
  const known = libraries.get(key)
  if (known !== undefined) return known
  const library = read(folders)
  const errors = [...library.findings, ...[...library.comps.keys()].flatMap(id => check(library, id))].filter(finding => finding.level === 'error')
  if (errors.length > 0) throw new Error(`The component library does not check clean: ${errors.map(finding => `${finding.where}: ${finding.text}`).join('; ')}`)
  libraries.set(key, library)
  return library
}

/** The words the library offers for any component of a role, its bases' among them: the library's, which a plugin that
 *  plays the role reads and does not say. */
const libraryWords = (library: Library, own: Answers, role: string): readonly string[] =>
  [...new Set([...library.comps.values()].filter(c => lineage(library, c).some(x => x.roles.includes(role))).flatMap(c => Object.keys(own.settings?.(c.id) ?? {})))]

/** A Pack as the plugin the form reads a scene with (packages/components, Plugin): what it calls a thing of each role it
 *  plays; the words it adds to a component of a role, the fields of the schema it checks a thing of that role with but the
 *  library's (WorldPack.plays); the conditions it owns, the fields of their schema (WorldPack.conditions); and the rest it
 *  answers. A component of two of its roles has the words of the first it states. */
const pluginOf = (pack: WorldPack, library: Library, own: Answers): Plugin => {
  const roles = Object.entries(pack.plays ?? {})
  const words = new Map(roles.flatMap(([role, { settings }]) => settings === undefined ? [] : [[role, wordsOf(settings, libraryWords(library, own, role))] as const]))
  return {
    id: pack.descriptor.id, ...pack.answers,
    ...(roles.length > 0 && { plays: Object.fromEntries(roles.map(([role, { as }]) => [role, { as }])) }),
    ...(words.size > 0 && { words: (_: string, of: readonly string[]) => { const role = [...words.keys()].find(r => of.includes(r)); return role === undefined ? undefined : words.get(role) } }),
    ...(pack.conditions !== undefined && { conditions: wordsOf(pack.conditions) }),
  }
}

const forms = new WeakMap<ReadonlyArray<WorldPack>, FormGiven>()

/** What a scene's form is read with (form.ts): the shared components and the folders these Packs bring, the Packs as the
 *  plugins that play its roles and answer about its things, and their answers, which a scene is checked with (faults). A
 *  word two plugins say, or a plugin named twice, is refused here. Read once for each list of Packs. */
export const formGiven = (packs: ReadonlyArray<WorldPack>): FormGiven => {
  const known = forms.get(packs)
  if (known !== undefined) return known
  const library = componentLibrary([COMMON, ...packs.flatMap(pack => pack.components ?? [])]), own = answers(library)
  const plugins = packs.map(pack => pluginOf(pack, library, own))
  const { findings, ...answered } = answers(library, plugins)
  if (findings.length > 0) throw new Error(`The plugins' answers do not agree: ${findings.map(finding => finding.text).join('; ')}`)
  const form = { library, plugins, answers: answered, packs }
  forms.set(packs, form)
  return form
}

/** Who plays a thing of a component or kept setting: the plugin, and its word for the thing (Plugin.plays). */
export type Players = Readonly<Record<string, { readonly plugin: string; readonly as: string }>>

/** Who plays a thing of each component a plugin plays and of each kept setting of this scene, the kept setting through
 *  what it is made from (behind). A page has no library: it reads which plugin plays each thing of a scene with this. */
export const playersOf = (scene: Scene, form: FormGiven): Players => {
  const of = (is: string, component: string) => {
    const found = player(form.library, component, form.plugins)
    return found === undefined || 'finding' in found ? [] : [[is, { plugin: found.player.id, as: found.as }] as const]
  }
  return Object.fromEntries([
    ...[...form.library.comps.keys()].flatMap(id => of(id, id)),
    ...Object.keys(scene.types ?? {}).flatMap(id => of(id, behind(scene, { is: id }).is)),
  ])
}
