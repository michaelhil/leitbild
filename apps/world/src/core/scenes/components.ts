// The program's component library: the shared components (packages/components, common) and the folders of components its
// Packs bring (WorldPack.components), read with packages/components. A scene is read with it: a component's roles say which
// plugin plays a thing of it, and its values are a thing's settings in force (compile.ts).
import { answers, check, COMMON, read, type Library } from '@shared/components'
import type { WorldPack } from '../packs/protocol.ts'
import type { FormGiven } from './form.ts'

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

const forms = new WeakMap<ReadonlyArray<WorldPack>, FormGiven>()

/** What a scene's form is read with (form.ts): the shared components and the folders these Packs bring, the Packs as the
 *  plugins that play its roles and answer about its things, and their answers, which a scene is checked with (faults). A
 *  word two plugins say, or a plugin named twice, is refused here. Read once for each list of Packs. */
export const formGiven = (packs: ReadonlyArray<WorldPack>): FormGiven => {
  const known = forms.get(packs)
  if (known !== undefined) return known
  const library = componentLibrary([COMMON, ...packs.flatMap(pack => pack.components ?? [])])
  const plugins = packs.map(pack => ({ id: pack.descriptor.id, ...pack.answers, ...(pack.plays !== undefined && { plays: pack.plays }) }))
  const { findings, ...answered } = answers(library, plugins)
  if (findings.length > 0) throw new Error(`The plugins' answers do not agree: ${findings.map(finding => finding.text).join('; ')}`)
  const form = { library, plugins, answers: answered, packs }
  forms.set(packs, form)
  return form
}
