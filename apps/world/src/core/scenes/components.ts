// The program's component library: the shared components (packages/components, common) and the folders of components its
// Packs bring (WorldPack.components), read with packages/components. A scene's parts are read with it (form.ts: a component's roles say which plugin plays it) and a
// Pack's configuration is published with it (WorldPack.publishScenarioConfig).
import { check, COMMON, read, type Library } from '@shared/components'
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

/** What a scene's form is read with (form.ts): the shared components and the folders these Packs bring, and the Packs as
 *  the plugins that play its roles and answer about its things. */
export const formGiven = (packs: ReadonlyArray<WorldPack>): FormGiven => ({
  library: componentLibrary([COMMON, ...packs.flatMap(pack => pack.components ?? [])]),
  plugins: packs.map(pack => ({ id: pack.descriptor.id, ...pack.answers, ...(pack.plays !== undefined && { plays: pack.plays }) })),
})
