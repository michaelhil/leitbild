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
 * `@shared/components` into a unit type that states every value in the
 * library's words, so what its now began from is self-contained and compiles
 * without the library. The library types live
 * in `library/`: the base `dispatch-unit` declares each library property's
 * name and unit once, and each library type states its values. A use keeps
 * its library type's mobility mode. A word the base offers as a table
 * (lexicon, properties, on-step-lost) is written in the dispatch
 * configuration's own form, and the dispatch schema reads and checks it.
 */

/** The library's words a unit type states: each key of a unit type but its id and label, under the same name. */
export const unitTypeWords: ReadonlyArray<string> = Object.keys(unitTypeSchema.shape).filter(key => key !== 'id' && key !== 'label')

type Table = Record<string, unknown>
const isRecord = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)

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
  return parsed.success ? unitTypeWords.filter(word => !tables.has(word) && type[word] === undefined && (parsed.data as Table)[word] !== undefined) : []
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
    if (!unitTypeWords.includes(word)) {
      problems.push(`set.${word}: the library has no such word; its words are ${unitTypeWords.join(', ')}`)
      continue
    }
    // A table goes to its key as it is written: the dispatch schema reads and checks it when the scene compiles.
    if (tables.has(word)) { type[word] = value; continue }
    const unit = declOf(library, libraryType, word)?.unit
    if (unit === undefined ? !wordsOnly(value) : !num(value)) {
      problems.push(`set.${word} is ${unit === undefined ? 'a word, true or false, or a list of words' : `a plain number${unit === '1' ? '' : ` in ${unit}`}`}, not ${JSON.stringify(value)}`)
    } else properties[word] = unit === undefined || unit === '1' ? value : `${value} ${unit}`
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
  for (const word of unitTypeWords) {
    // The base declares each property in the unit a unit type states it in, so a value in force is already in that unit.
    const answer = resolve(scope, local, word)
    if (answer.status === 'value') type[word] = answer.value
    else if (answer.status !== 'unset') problems.push(`${word}: ${answer.trail.join('; ')}`)
  }
  if (problems.length > 0) return { problems }
  const expanded = { ...type, label: label ?? libraryType.label }, unset = leftToDefaults(expanded, tables)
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
