import { describe, expect, test } from 'bun:test'
import { validateWorldAssembly } from '../../core/plugins/assembly.ts'
import type { Thing } from '@shared/components'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { low, templates, types } from './fixtures/engine-harness.ts'
import { groupScene } from './fixtures/groups-scene.ts'
import { compiledScene, lonLat, taskItem, unitItem } from './fixtures/scene-harness.ts'
import { fieldworkPlugin } from './plugin.ts'
import { createFieldworkPluginRuntimeAdapter } from './runtime/adapter.ts'

/** The Fieldwork plugin as the World application assembly takes it, and a unit or a call placed in a scene with sides and groups. */

describe('Fieldwork plugin', () => {
  test('the World assembly accepts it with its runtime adapter', () => {
    const assembly = validateWorldAssembly({ plugins: [fieldworkPlugin], runtimeAdapters: [createFieldworkPluginRuntimeAdapter({ routing: createDirectRoutingAdapter() })] })
    expect(assembly.plugins.map(plugin => plugin.descriptor.id)).toEqual([fieldworkPlugin.descriptor.id])
  })

  /** A thing's side and the group it answers to, in the scene's words. */
  const placed = (fields: { readonly side?: string; readonly group?: string }) =>
    ({ ...(fields.side === undefined ? {} : { side: fields.side }), ...(fields.group === undefined ? {} : { group: { to: fields.group } }) })
  /** Compiles the sided group scene with one more thing placed in it, saying whether it compiled or how it was refused. */
  const placedOutcome = async (thing: Readonly<Record<string, Thing>>): Promise<string> =>
    await compiledScene({ ...groupScene, arranged: { ...groupScene.arranged, parts: { ...groupScene.arranged.parts, ...thing } } })
      .then(compiled => Object.keys(thing).every(id => compiled.initialObjects.some(object => object.id === id)) ? 'compiled' : 'missing', (error: Error) => error.message)

  test('a unit placed in a scene with sides and groups compiles with a declared group of its side, and is refused in the plugin\'s words otherwise', async () => {
    const outcome = (fields: { readonly side?: string; readonly group?: string }) => placedOutcome(unitItem('x', types.roadCarrier, lonLat(0.005), placed(fields)))
    expect(await outcome({ side: 'north', group: 'haul-b' })).toBe('compiled')
    expect(await outcome({ side: 'north' })).toBe('parts.x: group_required: Name a group: haul-a, haul-b, guards, raid')
    expect(await outcome({ side: 'south', group: 'haul-b' })).toBe('parts.x: group_side_mismatch: Group "haul-b" is on side "north", not "south"')
    expect(await outcome({ group: 'haul-b' })).toStartWith('parts.x: side_required: ')
  })

  test('a task placed in a scene with sides compiles with a declared side, and is refused in the plugin\'s words without one', async () => {
    const outcome = (fields: { readonly side?: string }) => placedOutcome(taskItem('y', templates.load, lonLat(0.012), { [low]: 1 }, placed(fields)))
    expect(await outcome({ side: 'north' })).toBe('compiled')
    expect(await outcome({})).toBe('parts.y: side_required: Name a side: north, south')
  })

  test('a placed unit type or task template the scene no longer holds is refused as the scene is saved, naming the thing and its type', async () => {
    expect(await placedOutcome(unitItem('x', 'withdrawn-type', lonLat(0.005), placed({ side: 'north', group: 'haul-b' }))))
      .toBe('parts.x: "withdrawn-type" is neither a component, nor a scene, nor a kept setting of this scene')
    expect(await placedOutcome(taskItem('y', 'withdrawn-template', lonLat(0.012), undefined, placed({ side: 'north' }))))
      .toBe('parts.y: "withdrawn-template" is neither a component, nor a scene, nor a kept setting of this scene')
  })
})
