import { join } from 'node:path'
import { check, component, declOf, find, num, offers, quantity, resolve, type Finding, type Library } from '@shared/components'
import { z } from 'zod'
import { unitTypeSchema } from './config-schema.ts'
import { refusal } from './refusal.ts'

/**
 * Library types for dispatch units. A unit type of a scene is made from a
 * library type: `{ id, is, label, set }`, `set` holding only what differs,
 * in the library's words (the base's [offers]), each number in the unit the
 * base declares. A type of the scene's own is made from the base itself,
 * `is: "dispatch-unit"`, and sets every value it needs. Each time the scene
 * begins, `publishEinsatzConfig` expands it with today's library through
 * `@shared/components` into a unit type in this Pack's own keys that states
 * every value and keeps the note `expanded-from`, so what its now began from
 * is self-contained and compiles without the library. The library types live
 * in `library/`: the base `dispatch-unit` declares each library property's
 * name and unit once, and each library type states its values. A use keeps
 * its library type's mobility mode. A word the base offers as a table
 * (lexicon, properties, onStepLost) is written in the dispatch
 * configuration's own form, and the dispatch schema reads and checks it.
 */

/**
 * The Pack's map from each library property to the unit-type key that holds
 * it, the one translation between the two; the base declares each property in
 * its key's unit. Every key a unit type sets is here: one value (a word, a
 * number, true or false, or a list of words), or a table the base offers as one.
 */
export const libraryMap: ReadonlyArray<{ readonly name: string; readonly path: ReadonlyArray<string> }> = [
  { name: 'icon', path: ['icon'] },
  { name: 'tags', path: ['tags'] },
  { name: 'public', path: ['public'] },
  { name: 'mobility-mode', path: ['components', 'mobility', 'mode'] },
  { name: 'speed-factor', path: ['components', 'mobility', 'speedFactor'] },
  { name: 'speed', path: ['components', 'mobility', 'speedMps'] },
  { name: 'mobilize-time', path: ['components', 'mobility', 'mobilizeS'] },
  { name: 'provides', path: ['components', 'service', 'provides'] },
  { name: 'on-scene-time', path: ['components', 'service', 'onSceneS'] },
  { name: 'carry-capacity', path: ['components', 'carry', 'capacity'] },
  { name: 'carry-classes', path: ['components', 'carry', 'classes'] },
  { name: 'accepts', path: ['components', 'receiving', 'accepts'] },
  { name: 'slots', path: ['components', 'receiving', 'slots'] },
  { name: 'handover-time', path: ['components', 'receiving', 'handoverS'] },
  { name: 'accepting', path: ['components', 'receiving', 'accepting'] },
  { name: 'detect-range', path: ['components', 'sensor', 'detectM'] },
  { name: 'identify-range', path: ['components', 'sensor', 'identifyM'] },
  { name: 'signature-factor', path: ['components', 'signature', 'factor'] },
  { name: 'halted-factor', path: ['components', 'signature', 'haltedFactor'] },
  { name: 'conceal-after', path: ['components', 'signature', 'concealAfterS'] },
  { name: 'fired-factor', path: ['components', 'signature', 'firedFactor'] },
  { name: 'weapon-range', path: ['components', 'effector', 'rangeM'] },
  { name: 'fire-rate', path: ['components', 'effector', 'fireRate'] },
  { name: 'targets', path: ['components', 'effector', 'targets'] },
  { name: 'step-fire-time', path: ['components', 'durability', 'stepFireS'] },
  { name: 'deliver-rule', path: ['standingOrders', 'deliver'] },
  { name: 'return-after-idle', path: ['standingOrders', 'return', 'afterIdleS'] },
  { name: 'rules-of-engagement', path: ['standingOrders', 'roe'] },
  { name: 'withdraw-when-damaged', path: ['standingOrders', 'withdraw', 'whenDamaged'] },
  { name: 'described-by', path: ['describedBy'] },
  { name: 'lexicon', path: ['lexicon'] },
  { name: 'properties', path: ['properties'] },
  { name: 'onStepLost', path: ['standingOrders', 'onStepLost'] },
]

type Table = Record<string, unknown>
const isRecord = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)
const at = (value: unknown, path: ReadonlyArray<string>): unknown => path.reduce<unknown>((node, key) => isRecord(node) ? node[key] : undefined, value)
/** Sets the value at `path`, making the tables around it; false where something else than a table is in the way. */
const put = (value: Table, path: ReadonlyArray<string>, leaf: unknown): boolean => {
  let node = value
  for (const key of path.slice(0, -1)) {
    node[key] ??= {}
    if (!isRecord(node[key])) return false
    node = node[key]
  }
  node[path.at(-1)!] = leaf
  return true
}

/** The folder of the dispatch library types this Pack brings: the base `dispatch-unit` and each library type. */
export const dispatchLibraryRoot = join(import.meta.dir, 'library')

/**
 * The document a Definition's unit type is read into. A program types its
 * values in, from a Definition whose author is not recorded; the values are
 * that author's choice.
 */
const definition = 'definition'
const definitionOrigin = { made: 'generated', class: 'decided', evidence: 'Carried over from the Scenario Definition when it was published; who wrote the Definition is not recorded.' }

/** A word, true or false, or a list of those: never a number, nor a text that reads as a number with a unit. */
const wordsOnly = (value: unknown): boolean =>
  (typeof value === 'string' && quantity(value).unit === undefined) || typeof value === 'boolean' || (Array.isArray(value) && value.every(wordsOnly))

/** The words the base offers as a table: each the plugin's to read and check, never a value of the library's. */
export const tableWords = (library: Library, type: string): ReadonlySet<string> => {
  const comp = library.comps.get(type)
  return new Set(comp === undefined ? [] : Object.entries(offers(library, comp).settings).filter(([, offered]) => offered.holds === 'table').map(([word]) => word))
}

/** The library values a unit type leaves for the unit-type schema to fill in with its own default (`config-schema.ts`). */
const leftToDefaults = (type: Table, tables: ReadonlySet<string>): ReadonlyArray<string> => {
  const parsed = unitTypeSchema.safeParse(type)
  // A unit type the schema refuses is refused when the Definition compiles, in the schema's own words.
  return parsed.success ? libraryMap.filter(row => !tables.has(row.name) && at(type, row.path) === undefined && at(parsed.data, row.path) !== undefined).map(row => row.name) : []
}

const expandUnitType = (raw: Table, library: Library): { readonly type: Table } | { readonly problems: ReadonlyArray<string> } => {
  const { id, is, label, set = {}, ...rest } = structuredClone(raw)
  if (typeof is !== 'string' || typeof id !== 'string') return { problems: ['"is" and "id" are each a name'] }
  if (Object.keys(rest).length > 0) return { problems: [`${Object.keys(rest).join(', ')}: a unit type says id, is, label and set, and what it sets is in set, in the library's words`] }
  if (label !== undefined && typeof label !== 'string') return { problems: ['label is a text'] }
  if (!isRecord(set)) return { problems: ['set is a table of the library\'s words'] }
  const libraryType = library.comps.get(is)
  if (libraryType === undefined) return { problems: [`there is no library type "${is}"`] }
  const type: Table = { id }, properties: Table = {}, problems: string[] = [], tables = tableWords(library, is)
  for (const [word, value] of Object.entries(set)) {
    const row = libraryMap.find(entry => entry.name === word)
    if (row === undefined) {
      problems.push(`set.${word}: the library has no such word; its words are ${libraryMap.map(entry => entry.name).join(', ')}`)
      continue
    }
    // A table goes to its key as it is written: the dispatch schema reads and checks it when the scene compiles.
    if (tables.has(word)) { put(type, row.path, value); continue }
    const unit = declOf(library, libraryType, row.name)?.unit
    if (unit === undefined ? !wordsOnly(value) : !num(value)) {
      problems.push(`set.${word} is ${unit === undefined ? 'a word, true or false, or a list of words' : `a plain number${unit === '1' ? '' : ` in ${unit}`}`}, not ${JSON.stringify(value)}`)
    } else properties[row.name] = unit === undefined || unit === '1' ? value : `${value} ${unit}`
  }
  const mode = resolve(library, libraryType, 'mobility-mode'), ownMode = properties['mobility-mode']
  if (ownMode !== undefined && mode.status === 'value' && mode.value !== ownMode) problems.push(`it moves "${String(mode.value)}"; a unit type that moves "${String(ownMode)}" is a different library type`)
  if (problems.length > 0) return { problems }
  const findings: Finding[] = []
  const document = component(definition, { origin: definitionOrigin, types: { [id]: { is, properties } } }, `scenario/${definition}/config`, findings)
  const scope: Library = { comps: new Map([...library.comps, [definition, document]]), words: library.words, findings }
  const ref = `${definition}/${id}`
  const errors = check(scope, ref).filter(finding => finding.level === 'error').map(finding => finding.text)
  if (errors.length > 0) return { problems: errors }
  const local = find(scope, ref)!
  type.components ??= {} // every unit type has its components table, even an empty one
  for (const row of libraryMap) {
    // The base declares each property in its key's unit, so a value in force is already in that unit.
    const answer = resolve(scope, local, row.name)
    if (answer.status === 'value' ? !put(type, row.path, answer.value) : answer.status !== 'unset') problems.push(`${row.name}: ${answer.status === 'value' ? `${row.path.slice(0, -1).join('.')} is not a table` : answer.trail.join('; ')}`)
  }
  if (problems.length > 0) return { problems }
  const expanded = { ...type, label: label ?? libraryType.label, 'expanded-from': is }, unset = leftToDefaults(expanded, tables)
  if (unset.length > 0) return { problems: [`neither it nor its library type states ${unset.join(' or ')}; set ${unset.length === 1 ? 'it' : 'them'}, so that no default of the dispatch schema decides ${unset.length === 1 ? 'it' : 'them'}`] }
  return { type: expanded }
}

/**
 * The publish hook (`WorldPack.publishScenarioConfig`): each unit type that
 * names a library type with `is` becomes a self-contained unit type. A
 * configuration without one is returned as it is, so publishing it again
 * changes nothing. Refusals are thrown at the unit type's path. `library` is
 * the program's component library, the dispatch library types among it.
 */
export const publishEinsatzConfig = (config: unknown, library: Library): unknown => {
  const unitTypes = isRecord(config) && Array.isArray(config.unitTypes) ? config.unitTypes : []
  if (!unitTypes.some(type => isRecord(type) && type.is !== undefined)) return config
  const issues: z.core.$ZodIssue[] = []
  const expanded = unitTypes.map((raw, index) => {
    if (!isRecord(raw) || raw.is === undefined) return raw
    const outcome = expandUnitType(raw, library)
    if ('type' in outcome) return outcome.type
    issues.push(...outcome.problems.map(problem => ({ code: 'custom' as const, path: ['unitTypes', index], message: refusal('library_type_refused', `Unit type "${String(raw.id)}" is "${String(raw.is)}": ${problem}`) })))
    return raw
  })
  if (issues.length > 0) throw new z.ZodError(issues)
  return { ...config as Table, unitTypes: expanded }
}
