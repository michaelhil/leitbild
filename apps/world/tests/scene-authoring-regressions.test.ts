import { newWorkspaceId } from '@leitbild/contracts'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { actorIdSchema, geoPointFromLonLat } from '../src/core/model/index.ts'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { isoTimestampSchema, type SimulationClockReader } from '../src/core/model/time.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { createTestPackRuntimeAdapters, createTestSceneRuntimeResolver, testPacks, testSceneAuthoring } from './helpers.ts'
import { builtinScene } from '../src/scenes/definitions.ts'
import { sceneOf, sceneWith } from './fixtures/scene.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'
import type { Texts } from '../src/core/scenes/form.ts'
import type { Scene } from '@shared/components'
import { fixtureDataOf, fixturePackId } from './fixtures/fixture-pack.ts'
import { physicalLayoutDataSchema, canonicalPhysicalJson } from '../src/packs/physical-layout/model.ts'
import { pwrShutdownCoolingCampusPhysicalDesignRef, pwrShutdownCoolingUnitPhysicalDesignRef } from '../src/packs/physical-layout/design.ts'

const unitSettings = { speedMps: 15 }
const taskDataOf = (object: Parameters<typeof fixtureDataOf>[0]) => {
  const data = fixtureDataOf(object)
  if (data.type !== 'task') throw new Error(`${object.id} is not a fixture task`)
  return data
}

/** A scene of its own, as a door takes it. */
const authoring = (arranged: Partial<Scene> = {}, texts: Texts = {}) => givenSceneOf(sceneOf({ id: 'authoring-test', parts: {}, conditions: { date: '2000-01-01T00:00:00.000Z' }, ...arranged }, texts))
const withRegistry = async (testBody: (registry: ReturnType<typeof createSceneRegistry>) => Promise<void>) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-authoring-regressions-'))
  const registry = createSceneRegistry({ dataDir, workspaceId: newWorkspaceId(), ...testSceneAuthoring(), runtimeAdapters: createTestPackRuntimeAdapters(), sceneRuntimeResolver: createTestSceneRuntimeResolver() })
  try { await testBody(registry) }
  finally { for (const scene of registry.list()) await registry.close(scene.id); await rm(dataDir, { recursive: true, force: true }) }
}

test('four runtime Packs share one paused startup clock and retain static layouts through controls and restart', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-shared-clock-'))
  const clocks: SimulationClockReader[] = []
  const adapters = createTestPackRuntimeAdapters().map(adapter => ({
    ...adapter,
    connect: async (config: Parameters<typeof adapter.connect>[0]) => {
      if (!config.sceneClock) throw new Error('Run did not supply its clock')
      expect(config.sceneClock.read().paused).toBe(true)
      clocks.push(config.sceneClock)
      return adapter.connect(config)
    },
  }))
  const registry = createSceneRegistry({ dataDir, workspaceId: newWorkspaceId(), ...testSceneAuthoring(), runtimeAdapters: adapters, sceneRuntimeResolver: createTestSceneRuntimeResolver() })
  try {
    const { arranged, told } = builtinScene('halden-normal-operation'), at = { lon: 11.48, lat: 59.08 }
    const written = givenSceneOf({ told, arranged: { ...arranged, id: 'all-packs-clock', parts: { ...arranged.parts,
      'unit:clock': { is: 'fixture-unit', label: 'Unit', at, set: unitSettings },
    } } })
    const scene = await registry.create({ scene: written })
    expect(clocks).toHaveLength(4)
    expect(new Set(clocks).size).toBe(1)
    await Bun.sleep(40)
    await scene.setClock({ paused: true })
    const frozen = scene.snapshot().clock!.currentTime
    expect(frozen).toBe(isoTimestampSchema.parse(written.arranged.conditions.date)) // The pinned guide starts paused; wall time must not start the exercise.
    expect(clocks.every(clock => clock.read().currentTime === frozen && clock.read().paused)).toBe(true)
    expect(scene.snapshot().objects).toHaveLength(13)
    const layoutObjects = scene.snapshot().objects.filter(object => object.packId === 'physical-layout')
    expect(layoutObjects.map(object => String(object.id)).sort()).toEqual(['layout:halden-1', 'layout:halden-2', 'layout:halden-3', 'layout:halden-4', 'layout:halden-campus'])
    const campus = physicalLayoutDataSchema.parse(layoutObjects.find(object => object.id === 'layout:halden-campus')!.packData)
    expect(campus.design).toEqual(pwrShutdownCoolingCampusPhysicalDesignRef)
    expect(campus.source.planAnnotations!.length).toBeGreaterThan(0)
    expect(campus.owner.objectId).toBe('grid:halden-four-unit')
    expect(campus.coverage.representedSubjectIds).toHaveLength(11)
    expect(campus.relatedMembers).toHaveLength(4)
    expect(campus.relatedMembers.every(member => member.physicalLayout?.physical.id === pwrShutdownCoolingUnitPhysicalDesignRef.id)).toBe(true)
    expect(campus.requirements.connections).toHaveLength(4)
    const retainedLayouts = layoutObjects.map(object => [object.id, canonicalPhysicalJson(object.packData)] as const).sort(([a], [b]) => a.localeCompare(b))
    const retainedConnections = registry.loadedCompiledScene(scene.id).connections
    await Bun.sleep(30)
    expect(scene.snapshot().clock!.currentTime).toBe(frozen)
    expect(scene.snapshot().objects.filter(object => object.packId === 'physical-layout').map(object => [object.id, canonicalPhysicalJson(object.packData)] as const).sort(([a], [b]) => a.localeCompare(b))).toEqual(retainedLayouts)
    await registry.close(scene.id)
    clocks.length = 0
    const restored = await registry.load(scene.id)
    expect(restored.snapshot().clock!.currentTime).toBe(frozen)
    expect(restored.snapshot().objects).toHaveLength(13)
    expect(restored.snapshot().objects.filter(object => object.packId === 'physical-layout').map(object => [object.id, canonicalPhysicalJson(object.packData)] as const).sort(([a], [b]) => a.localeCompare(b))).toEqual(retainedLayouts)
    expect(registry.loadedCompiledScene(restored.id).connections).toEqual(retainedConnections)
    expect(clocks).toHaveLength(4)
    expect(new Set(clocks).size).toBe(1)
    expect(clocks.every(clock => clock.read().currentTime === frozen && clock.read().paused)).toBe(true)
  } finally {
    for (const scene of registry.list()) await registry.close(scene.id)
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('save/preview reject unknown profile, command and missing conditional provider', async () => withRegistry(async registry => {
  const invalid = [
    authoring({}, { records: { [fixturePackId]: { profileId: 'missing-profile' } } }),
    authoring({ events: { invalid: { at: 1, do: [{ tell: 'update', by: 'weather', with: {} }] } } }),
  ]
  for (const scene of invalid) {
    await expect(registry.preview(scene)).rejects.toThrow()
    await expect(registry.create({ scene })).rejects.toThrow()
  }
  // What an event tells is read as its command reads it, and said at the event.
  const unreadable = authoring({ events: { late: { at: 1, do: [{ tell: 'create-item', by: fixturePackId, with: { item: { type: 'site' } } }] } } })
  await expect(registry.preview(unreadable)).rejects.toMatchObject({ issues: expect.arrayContaining([expect.objectContaining({ path: ['events', 'late', 'item', 'label'] })]) })
  const missingProvider = authoring({ conditions: { date: '2000-01-01T00:00:00.000Z', requiredQueries: ['world.weather.sample-at-point'] } })
  await expect(registry.preview(missingProvider)).rejects.toThrow('fixture requires an active query provider: world.weather.sample-at-point')
  await expect(registry.create({ scene: missingProvider })).rejects.toThrow('fixture requires an active query provider: world.weather.sample-at-point')
  // A scene that cannot begin is not stored.
  expect(await registry.listKnown()).toEqual([])
}))

test('forward asset references are independent of item order', async () => {
  // The unit is written before the site it begins at.
  const parts = {
    'unit:forward': { is: 'fixture-unit', label: 'Forward', at: { lon: 11, lat: 59 }, set: { atObject: { to: 'site:later' }, ...unitSettings } },
    'site:later': { is: 'fixture-site', label: 'Later site', at: { lon: 11.4, lat: 59.1 } },
  }
  const scene = sceneOf({ id: 'authoring-test', parts })
  const compiled = await compileScene(scene, testPacks, { routing: createDirectRoutingAdapter() })
  const unit = compiled.initialObjects.find(object => object.id === 'unit:forward')!
  expect(unit.spatial.position?.point).toEqual(geoPointFromLonLat(11.4, 59.1))
  const { 'site:later': _later, ...withoutSite } = parts
  await expect(compileScene(sceneWith(scene, { parts: withoutSite }), testPacks, { routing: createDirectRoutingAdapter() })).rejects.toThrow('site:later')
})

test('same-time cues follow authored order, modify task priority and do not replay after restore', async () => withRegistry(async registry => {
  const written = authoring({ parts: { 'unit:one': { is: 'fixture-unit', label: 'Unit', at: { lon: 11.4, lat: 59.1 }, set: unitSettings } }, events: {
    'z-create-first': { at: 0, do: [
      { tell: 'create-item', by: fixturePackId, with: { item: { type: 'task', id: 'task:live', label: 'Live task', position: [11.41, 59.1], priority: 'low' } } },
      { tell: 'create-item', by: fixturePackId, with: { item: { type: 'site', id: 'site:live', label: 'Live site', atObject: 'task:live' } } },
    ] },
    'a-update-second': { at: 0, do: [{ tell: 'set-priority', by: fixturePackId, with: { taskId: 'task:live', priority: 'normal' } }] },
  } })
  const preview = await registry.preview(written)
  expect(preview.initialInventory).toContainEqual({ packId: fixturePackId, kind: 'mobile_entity', count: 1 })
  expect(preview.timeline.cues[0]?.actions[0]).toMatchObject({
    capabilityId: 'world.fixture.create-item',
    inputKeys: ['item'],
    identifiers: { 'item.id': 'task:live' },
  })
  const scene = await registry.create({ scene: written })
  await scene.setClock({ paused: true })
  expect(scene.snapshot().scene!.timeline!.firedCueIds).toEqual(['z-create-first', 'a-update-second'])
  const actor = { id: actorIdSchema.parse('test:operator'), label: 'Operator', role: 'system' as const }
  expect(scene.snapshot().objects.find(object => object.id === 'site:live')?.spatial.position?.point).toEqual(geoPointFromLonLat(11.41, 59.1))
  expect(taskDataOf(scene.snapshot().objects.find(object => object.id === 'task:live')!).priority).toBe('normal')
  const dispatched = await scene.invokeCapability(actor, { capabilityId: 'world.fixture.assign', input: { unitId: 'unit:one', taskId: 'task:live' } })
  expect(dispatched.kind === 'command' && dispatched.result.ok).toBe(true)
  const before = scene.snapshot().objects.find(object => object.id === 'task:live')!
  expect(String(taskDataOf(before).unitId)).toBe('unit:one')
  const changed = await scene.invokeCapability(actor, { capabilityId: 'world.fixture.set-priority', input: { taskId: 'task:live', priority: 'high' } })
  expect(changed.kind === 'command' && changed.result.ok).toBe(true)
  const after = scene.snapshot().objects.find(object => object.id === 'task:live')!
  expect(after.operational).toEqual(before.operational)
  expect(after.tasking).toEqual(before.tasking)
  expect(taskDataOf(after).priority).toBe('high')
  expect(taskDataOf(after).unitId).toEqual(taskDataOf(before).unitId)
  expect(Date.parse(after.timestamps.createdAt)).toBeGreaterThan(Date.parse('2020-01-01T00:00:00Z'))
  const clock = scene.snapshot().clock!
  await Bun.sleep(30)
  expect(scene.snapshot().clock!.currentTime).toBe(clock.currentTime)
  const id = scene.id
  await registry.close(id)
  const restored = await registry.load(id)
  expect(restored.snapshot().clock!.currentTime).toBe(clock.currentTime)
  expect(restored.snapshot().scene!.timeline!.firedCueIds).toEqual(['z-create-first', 'a-update-second'])
  expect(taskDataOf(restored.snapshot().objects.find(object => object.id === 'task:live')!).priority).toBe('high')
}))

test('compound cue retains accepted, rejected and unattempted outcomes without replay after restore', async () => withRegistry(async registry => {
  // The form refuses removing a thing twice when the scene is saved, so the act refused here is one only the playing
  // engine can refuse: setting the priority of the task the first act removed. What is said comes after both.
  const written = authoring({ parts: { 'task:once': { is: 'fixture-task', label: 'Once', at: { lon: 11.4, lat: 59.1 }, set: { priority: 'low' } } },
    events: { partial: { at: 0, do: [{ remove: ['task:once'] }, { tell: 'set-priority', by: fixturePackId, with: { taskId: 'task:once', priority: 'high' } }] } },
  }, { says: [{ event: 'partial', at: 0, place: 2, guidance: { id: 'never', title: 'Never', message: 'Must not run after refusal', objectIds: [], dismissible: true, tone: 'default' } }] })
  const scene = await registry.create({ scene: written })
  await scene.setClock({ paused: true })
  expect(scene.snapshot().scene?.timeline?.executions).toEqual([{ cueId: 'partial', status: 'failed', actions: ['accepted', 'failed', 'not_attempted'] }])
  expect(scene.snapshot().scene?.guidance).toBeUndefined()
  const id = scene.id
  await registry.close(id)
  const restored = await registry.load(id)
  expect(restored.snapshot().scene?.timeline?.executions).toEqual([{ cueId: 'partial', status: 'failed', actions: ['accepted', 'failed', 'not_attempted'] }])
  expect(restored.snapshot().objects.some(object => object.id === 'task:once')).toBe(false)
  expect(restored.snapshot().scene?.guidance).toBeUndefined()
}))
