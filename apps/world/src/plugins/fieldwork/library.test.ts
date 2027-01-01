import { describe, expect, test } from 'bun:test'
import { COMMON, offers, read, resolve, written, type Library, type Scene } from '@shared/components'
import { sceneCast, sceneConfigs } from '../../core/scenes/compile.ts'
import { componentLibrary } from '../../core/scenes/components.ts'
import { builtinScenes, worldForm } from '../../scenes/definitions.ts'
import { unitTypeSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { fieldworkConfigSchema } from '../../engines/dispatch/laws/config-validation.ts'
import { fieldworkPluginId } from '../../engines/dispatch/laws/ids.ts'
import { dispatchLibraryRoot } from './library.ts'

// World's dispatch library, as the Fieldwork plugin brings it.
const dispatchLibrary = () => componentLibrary([dispatchLibraryRoot])
/** The library's words a unit type states: each key of a unit type but its id and label, under the same name. */
const unitTypeWords: ReadonlyArray<string> = Object.keys(unitTypeSchema.shape).filter(key => key !== 'id' && key !== 'label')
/** The words a component offers as a table: each the plugin's to read and check, never a value of the library's. */
const tableWords = (library: Library, type: string): ReadonlySet<string> => {
  const comp = library.comps.get(type)
  return new Set(comp === undefined ? [] : Object.entries(offers(library, comp).settings).filter(([, offered]) => offered.holds === 'table').map(([word]) => word))
}

/** A library type that states how it moves and carries nothing (what a carrier carries are the scene's own load
 *  classes), found by its values, never by name. */
const movingType = () => [...dispatchLibrary().comps.values()]
  .find(type => type.is !== undefined && type.props['mobility-mode']?.stmts.length && !type.props['carry-capacity']?.stmts.length)!

describe('Fieldwork library types', () => {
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

  test('each kind of unit in a prepared scene states every number its unit type has: no default of the dispatch schema decides one', () => {
    const tables = tableWords(dispatchLibrary(), 'dispatch-unit')
    const kinds = builtinScenes.flatMap(scene => { const cast = sceneCast(scene.arranged, worldForm); return [...cast.kept, ...cast.named] })
      .filter(({ plugin, kind }) => plugin.descriptor.id === fieldworkPluginId && kind.as === 'unit').map(({ kind }) => kind)
    expect(kinds.length).toBeGreaterThan(0)
    for (const kind of kinds) {
      const stated: Record<string, unknown> = { id: kind.id, label: kind.label, ...kind.inForce }, parsed = unitTypeSchema.parse(stated) as Record<string, unknown>
      for (const word of unitTypeWords.filter(word => !tables.has(word) && typeof parsed[word] === 'number')) expect([kind.id, word, stated[word]]).toEqual([kind.id, word, parsed[word]])
    }
  })

  test('a kept setting sets only what differs, in the library\'s words; the nearest statement wins and the library gives the rest', () => {
    const libraryType = movingType(), stated = (property: string) => libraryType.props[property]!.stmts[0]!.value
    const arranged = {
      format: 'scene/1', id: 'kept-unit', label: 'A kept unit type', conditions: { date: '2026-12-17T08:00:00.000Z' },
      parts: { 'unit-a': { is: 'u', label: 'A', at: { lon: 11.4, lat: 59.1 } } },
      types: { u: { is: libraryType.id, set: { 'mobilize-time': 90, lexicon: { 'on-task': 'Busy' } } } },
      opens: { lon: 11.4, lat: 59.1, zoom: 12 },
    } as unknown as Scene
    const stored = written(arranged, {}), { pluginConfigs } = sceneConfigs(stored.arranged, {}, worldForm)
    const { unitTypes: [type] } = pluginConfigs[fieldworkPluginId] as { unitTypes: [Record<string, unknown>] }
    expect(type).toMatchObject({ id: 'u', label: libraryType.label, icon: stated('icon'), lexicon: { 'on-task': 'Busy' }, 'mobility-mode': stated('mobility-mode'), 'mobilize-time': 90 })
  })

  test('a unit type that states part of a capability is refused by the dispatch schema at the word it leaves out', () => {
    const set = { icon: 'circle', tags: ['x'], public: false, 'mobility-mode': 'direct', speed: 10, 'mobilize-time': 0, 'weapon-range': 100, targets: ['x'] }
    expect(fieldworkConfigSchema.safeParse({ unitTypes: [{ id: 'a', label: 'Dispatch unit', ...set }] }).error?.issues.map(issue => [issue.path.join('.'), issue.message])).toEqual([
      ['unitTypes.0.fire-rate', 'incomplete_capability: "Dispatch unit" states weapon-range, targets of its effector but not fire-rate'],
    ])
  })
})
