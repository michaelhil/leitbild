import { describe, expect, test } from 'bun:test'
import { COMMON, read, resolve } from '@shared/components'
import { z } from 'zod'
import { builtinScenarioDefinitions } from '../../scenarios/definitions.ts'
import { einsatzConfigSchema } from './config-validation.ts'
import { publishedDefinition } from './fixtures/published.ts'
import { einsatzPackId } from './ids.ts'
import { componentLibrary } from '../../core/scenes/components.ts'
import { dispatchLibraryRoot, publishEinsatzConfig as publishWith, tableWords, unitTypeWords } from './library.ts'

// World's dispatch library, as the Einsatz Pack brings it.
const dispatchLibrary = () => componentLibrary([dispatchLibraryRoot])
const publishEinsatzConfig = (config: unknown) => publishWith(config, dispatchLibrary())

const einsatzConfigOf = (definition: { readonly packs: ReadonlyArray<{ readonly id: string; readonly config: unknown }> }) =>
  definition.packs.find(selection => selection.id === einsatzPackId)?.config as { readonly unitTypes?: ReadonlyArray<Record<string, unknown>> } | undefined
const builtins = builtinScenarioDefinitions.filter(definition => einsatzConfigOf(definition)?.unitTypes?.length)
const refusalOf = (config: unknown): ReadonlyArray<{ readonly path: ReadonlyArray<PropertyKey>; readonly message: string }> => {
  try { publishEinsatzConfig(config) } catch (error) { if (error instanceof z.ZodError) return error.issues; throw error }
  throw new Error('published without refusal')
}

/** A library type that states how it moves, found by its values, never by name. */
const movingType = () => [...dispatchLibrary().comps.values()].find(type => type.is !== undefined && type.props['mobility-mode']?.stmts.length)!

describe('Einsatz library types', () => {
  test('the library checks clean, and the base declares exactly the words of a unit type', () => {
    expect(Object.keys(dispatchLibrary().comps.get('dispatch-unit')!.props).sort()).toEqual([...unitTypeWords].sort())
  })

  test('a library type that says what describes it names a component of the shared library', () => {
    const library = dispatchLibrary(), shared = read([COMMON])
    // A call is no vehicle type: "described-by" is not one of its words.
    const named = [...library.comps.keys()].map(id => resolve(library, id, 'described-by')).filter(answer => answer.status !== 'unset' && answer.status !== 'undeclared')
    expect(named.length).toBeGreaterThan(0)
    for (const answer of named) expect([...shared.comps.keys()]).toContain(String(answer.value))
  })

  test('every unit type in a bundled exercise names a library type (the freeze in apps/world/AGENTS.md)', () => {
    expect(builtins.length).toBeGreaterThan(0)
    for (const definition of builtins) for (const type of einsatzConfigOf(definition)!.unitTypes!) expect([definition.id, type.id, typeof type.is]).toEqual([definition.id, type.id, 'string'])
  })

  test('a published exercise is self-contained, states every value the schema would default and publishes again unchanged', () => {
    expect(builtins.length).toBeGreaterThan(0)
    for (const definition of builtins) {
      const config = einsatzConfigOf(publishedDefinition(definition))!
      expect(config.unitTypes!.map(type => type.is)).toEqual(config.unitTypes!.map(() => undefined))
      expect(publishEinsatzConfig(config)).toBe(config)
      // Parsing fills in no default: each unit type already states every value the schema has one for. A table
      // (no properties of its own, say) is the plugin's, and its schema's empty default means none.
      const parsed = einsatzConfigSchema.parse(config).unitTypes, tables = tableWords(dispatchLibrary(), 'dispatch-unit')
      config.unitTypes!.forEach((type, index) => {
        for (const word of unitTypeWords.filter(word => !tables.has(word))) expect([type.id, word, type[word]]).toEqual([type.id, word, (parsed[index] as Record<string, unknown>)[word]])
      })
    }
  })

  test('a use sets only what differs, in the library\'s words; the nearest statement wins and the library fills in the rest', () => {
    const libraryType = movingType()
    const stated = (property: string) => libraryType.props[property]!.stmts[0]!.value
    const { unitTypes: [type] } = publishEinsatzConfig({ unitTypes: [{ id: 'u', is: libraryType.id, set: { 'mobilize-time': 90, lexicon: { 'on-task': 'Busy' } } }] }) as { unitTypes: [Record<string, any>] }
    expect(type).toMatchObject({ id: 'u', label: libraryType.label, icon: stated('icon'), lexicon: { 'on-task': 'Busy' }, 'mobility-mode': stated('mobility-mode'), 'mobilize-time': 90 })
    expect(type.is).toBeUndefined()
  })

  test('a use is refused at its unit type, in a plain sentence, for a value it cannot have', () => {
    const libraryType = movingType(), mode = String(libraryType.props['mobility-mode']!.stmts[0]!.value)
    for (const [type, words] of [
      [{ is: 'no-such-type' }, 'there is no library type "no-such-type"'],
      [{ is: libraryType.id, set: { 'mobilize-time': '2 min' } }, 'set.mobilize-time is a plain number in s, not "2 min"'],
      [{ is: libraryType.id, set: { 'mobilize-time': '5 ?' } }, 'set.mobilize-time is a plain number in s, not "5 ?"'],
      [{ is: libraryType.id, set: { 'mobilize-time': { value: 2, unit: 'min' } } }, 'set.mobilize-time is a plain number in s, not {'],
      [{ is: libraryType.id, set: { 'speed-factor': '50 %' } }, 'set.speed-factor is a plain number, not "50 %"'],
      [{ is: libraryType.id, set: { icon: '5 s' } }, 'set.icon is a word, true or false, or a list of words, not "5 s"'],
      [{ is: libraryType.id, set: { 'mobility-mode': mode === 'road' ? 'direct' : 'road' } }, `it moves "${mode}"; a unit type that moves`],
      [{ is: 'dispatch-unit', set: { icon: 'circle', 'weapon-range': 100, 'fire-rate': 1, targets: ['x'] } }, 'neither it nor its library type states tags or public; set them'],
      // A use says the library's words in set, tables among them, and nothing beside id, is, label and set.
      [{ is: libraryType.id, 'mobilize-time': 90 }, 'mobilize-time: a unit type says id, is, label and set'],
      [{ is: libraryType.id, set: { turnout: 90 } }, 'set.turnout: the library has no such word'],
      [{ is: libraryType.id, set: 'none' }, 'set is a table'],
    ] as const) {
      const issues = refusalOf({ unitTypes: [{ id: 'kept', label: 'Kept', icon: 'circle' }, { id: 'a', ...type }] })
      expect(issues.length).toBeGreaterThan(0)
      for (const issue of issues) expect(issue.path).toEqual(['unitTypes', 1])
      expect(issues.map(issue => issue.message).join('\n')).toContain(`library_type_refused: Unit type "a" is "${type.is}": ${words}`)
    }
  })

  test('a use that states part of a capability, which neither it nor its library type completes, is refused at the word it leaves out', () => {
    const set = { icon: 'circle', tags: ['x'], public: false, 'mobility-mode': 'direct', speed: 10, 'mobilize-time': 0, 'weapon-range': 100, targets: ['x'] }
    const published = publishEinsatzConfig({ unitTypes: [{ id: 'a', is: 'dispatch-unit', set }] })
    expect(einsatzConfigSchema.safeParse(published).error?.issues.map(issue => [issue.path.join('.'), issue.message])).toEqual([
      ['unitTypes.0.fire-rate', 'incomplete_capability: "Dispatch unit" states weapon-range, targets of its effector but not fire-rate'],
    ])
  })
})
