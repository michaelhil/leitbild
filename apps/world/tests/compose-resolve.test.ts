import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { ElectricalConnectionDefinition, ObjectId } from '../src/core/model/index.ts'
import { resolveSubject as resolveTyped, type ComposeScene } from '../src/features/displays/compose/resolve.ts'
import { fixtureComposeScene } from './fixtures/compose-scenes.ts'

// Architecture A2: names resolve as the caller, by the rules in order, never by a guess.

const resolveSubject = async (...args: Parameters<typeof resolveTyped>): Promise<unknown> => resolveTyped(...args)

let fixture: Awaited<ReturnType<typeof fixtureComposeScene>>
let scene: ComposeScene
const tie: ElectricalConnectionDefinition = {
  id: 'tie-1', type: 'electrical', system: { objectId: 'unit-one' as ObjectId, portId: 'out' }, network: { objectId: 'unit-two' as ObjectId, portId: 'in' },
  nominalKv: 20, maximumSystemExportMw: 10, maximumSystemImportMw: 10,
}
beforeAll(async () => {
  fixture = await fixtureComposeScene()
  scene = await fixture.sceneOf({ connections: [tie] })
})
afterAll(async () => { await fixture.close() })

describe('compose resolution, in rule order', () => {
  test('1. a plugin id is refused with its categories', async () => {
    expect(await resolveSubject(scene, 'fixture', 'subjects.0')).toMatchObject({ code: 'plugin_is_not_an_object', path: 'subjects.0', didYouMean: [{ plugin: 'fixture', suggestions: ['units', 'tasks', 'sites'] }] })
  })

  test('2. a scene connection id is a connection', async () => {
    expect(await resolveSubject(scene, 'tie-1', 'subjects.0')).toEqual({ kind: 'connection', connection: tie })
  })

  test('3. an object id is an object, observed or on the entity floor', async () => {
    expect(await resolveSubject(scene, 'unit-one', 's')).toEqual({ kind: 'object', objectId: 'unit-one', observed: true })
    expect(await resolveSubject(scene, 'base', 's')).toEqual({ kind: 'object', objectId: 'base', observed: false })
  })

  test('4. objectId#x: an exact ref, else an element by id or label, else a qualified name (a tag)', async () => {
    expect(await resolveSubject(scene, 'unit-one#speed', 's')).toEqual({ kind: 'observable', objectId: 'unit-one', ref: 'unit-one#speed' })
    expect(await resolveSubject(scene, 'unit-one#engine', 's')).toEqual({ kind: 'element', objectId: 'unit-one', elementId: 'engine' })
    expect(await resolveSubject(scene, 'unit-one#unit one TANK', 's')).toEqual({ kind: 'element', objectId: 'unit-one', elementId: 'tank' })
    expect(await resolveSubject(scene, 'unit-one#SPD', 's')).toEqual({ kind: 'observable', objectId: 'unit-one', ref: 'unit-one#speed' })
  })

  test('5. any other name is a search match of class 3 or better; a looser one is refused with the nearest names', async () => {
    expect(await resolveSubject(scene, 'Unit One#speed', 's')).toEqual({ kind: 'observable', objectId: 'unit-one', ref: 'unit-one#speed' })
    // Every word matched is class 2: World never guesses which one was meant.
    expect(await resolveSubject(scene, 'speed of Unit One', 's')).toMatchObject({ code: 'unknown_name' })
    const typo = await resolveSubject(scene, 'Unit Oen speed', 'views.0.signals.1')
    expect(typo).toMatchObject({ code: 'unknown_name', path: 'views.0.signals.1', didYouMean: [{ plugin: 'fixture', suggestions: expect.arrayContaining(['Unit One speed']) }] })
  })

  test('a free name is searched in the given subjects first', async () => {
    expect(await resolveSubject(scene, 'SPD', 's', ['unit-two' as ObjectId])).toEqual({ kind: 'observable', objectId: 'unit-two', ref: 'unit-two#speed' })
  })

  test('a collection names one category by id, label or "Label (plugin)"; anything else is refused with the categories', async () => {
    const units = { kind: 'collection', of: { pluginId: 'fixture', categoryId: 'units', closed: false } }
    for (const category of ['units', 'Units', 'Units (fixture)']) expect(await resolveSubject(scene, { of: { category, closed: false } }, 's')).toEqual(units)
    expect(await resolveSubject(scene, { of: { category: 'tasks', near: 'unit-one', within: '5km', closed: false } }, 's'))
      .toEqual({ kind: 'collection', of: { pluginId: 'fixture', categoryId: 'tasks', near: 'unit-one', within: '5km', closed: false } })
    expect(await resolveSubject(scene, { of: { category: 'vehicles', closed: false } }, 'subjects.1')).toMatchObject({
      code: 'unknown_name', path: 'subjects.1.of.category', didYouMean: [{ plugin: 'fixture', suggestions: ['Units (fixture)', 'Tasks (fixture)', 'Sites (fixture)'] }],
    })
    expect(await resolveSubject(scene, { of: { category: 'tasks', near: 'unit-one#speed', closed: false } }, 's')).toMatchObject({ code: 'unknown_name', path: 's.of.near' })
  })
})

test('equal free-name matches require owner qualification rather than choosing the first subject', async () => {
  for (const within of [['unit-one', 'unit-two'], ['unit-two', 'unit-one'], []]) {
    const outcome = await resolveSubject(scene, 'SPD', 'views.0.signals.0', within as ObjectId[])
    expect(outcome).toMatchObject({ code: 'unknown_name', path: 'views.0.signals.0', message: expect.stringContaining('objectId#tag-or-label'),
      didYouMean: [{ plugin: 'fixture', suggestions: expect.arrayContaining(['unit-one#speed', 'unit-two#speed']) }] })
  }
  expect(await resolveSubject(scene, 'unit-two#SPD', 's', ['unit-one' as ObjectId, 'unit-two' as ObjectId])).toEqual({ kind: 'observable', objectId: 'unit-two', ref: 'unit-two#speed' })
  const alone = await resolveSubject({ ...scene, objects: scene.objects.filter(object => object.id !== 'unit-one') }, 'SPD', 's', ['unit-one' as ObjectId, 'unit-two' as ObjectId])
  expect(alone).toEqual({ kind: 'observable', objectId: 'unit-two', ref: 'unit-two#speed' })
})
