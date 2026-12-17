import { join } from 'node:path'
import { offers, type Library } from '@shared/components'
import { unitTypeSchema } from './config-schema.ts'

/**
 * Library types for dispatch units. The base `dispatch-unit` (library/) declares each word of a unit type once, with the
 * unit its number is in, and each library type states its values. A scene keeps a unit type of its own as a kept setting
 * of a library type, setting only what differs, in the library's words; it is made from the base itself for a type of
 * the scene's own. When the scene begins, the type's settings in force (packages/components, inForce) are its unit type
 * (scenario.ts, config), each number in the unit the base declares, so what its now began from compiles without the
 * library. A word the base offers as a table (lexicon, properties, on-step-lost) is written in the dispatch
 * configuration's own form, and the dispatch schema reads and checks it.
 */

/** The library's words a unit type states: each key of a unit type but its id and label, under the same name. */
export const unitTypeWords: ReadonlyArray<string> = Object.keys(unitTypeSchema.shape).filter(key => key !== 'id' && key !== 'label')

/** The folder of the dispatch library types this Pack brings: the base `dispatch-unit` and each library type. */
export const dispatchLibraryRoot = join(import.meta.dir, 'library')

/** The words the base offers as a table: each the plugin's to read and check, never a value of the library's. */
export const tableWords = (library: Library, type: string): ReadonlySet<string> => {
  const comp = library.comps.get(type)
  return new Set(comp === undefined ? [] : Object.entries(offers(library, comp).settings).filter(([, offered]) => offered.holds === 'table').map(([word]) => word))
}
