import { physicalTargetsDigest } from '../src/core/plugins/physical-targets.ts'
import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { plantAt, sceneOf } from './fixtures/scene.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { givenSceneOf, type StoredScene } from '../src/core/scenes/stored.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { geoPointFromLonLat, objectIdSchema, type OperationalObject } from '../src/core/model/index.ts'
import { expandPhysicalLayout, physicalLayoutPlugin } from '../src/plugins/physical-layout/plugin.ts'
import { pwrShutdownCoolingUnitPhysicalDesignRef, resolvePhysicalDesign } from '../src/plugins/physical-layout/design.ts'
import { canonicalPhysicalJson, physicalLayoutDataSchema } from '../src/plugins/physical-layout/model.ts'
import { describePhysicalLayoutScene, loadPhysicalLayoutScene } from '../src/plugins/physical-layout/scene.ts'
import { physicalSourceSchema } from '../src/plugins/physical-layout/native/drafting/source.ts'
import { processPlantPlugin } from '../src/plugins/process-plant/plugin.ts'
import { describeProcessPlantPhysicalTargets } from '../src/plugins/process-plant/physical-targets.ts'
import { compileProcessPlant } from '../src/plugins/process-plant/plant-compiler.ts'
import type { Thing } from '@shared/components'
import type { PluginPhysicalTargetDescription, WorldPlugin } from '../src/core/plugins/protocol.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from '../src/plugins/process-plant/sim/adapter.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { draftingPhysicalCompilerFiles, draftingPhysicalCompilerRef } from '../src/plugins/physical-layout/compiler-identity.ts'
import { sideViewOfSnapshot } from '../src/core/scenes/side-view.ts'
import type { SceneStateSnapshot } from '../src/core/scenes/state-store.ts'

const plugins = [physicalLayoutPlugin, processPlantPlugin]
const layoutItem = (id: string, owner: string) => ({ type: 'site-layout', id, label: 'Current unit layout', members: { unit: owner }, design: { id: pwrShutdownCoolingUnitPhysicalDesignRef.id }, bearing: 0 })
const source = () => sceneOf({ id: 'physical-layout-test', parts: {
  'plant-a': plantAt('Same unit label', 11.47, 59.087, { 'layout-a': 'Current unit layout' }),
  'plant-b': plantAt('Same unit label', 11.477, 59.085, { 'layout-b': 'Current unit layout' }),
} })
const compile = (scene: StoredScene, read: ReadonlyArray<WorldPlugin> = plugins) => compileScene(scene, read, { routing: createDirectRoutingAdapter() })
/** The scene with its first plant changed. */
const withPlantA = (change: (plant: Thing) => Thing): StoredScene => {
  const scene = source()
  return { ...scene, arranged: { ...scene.arranged, parts: { ...scene.arranged.parts, 'plant-a': change(scene.arranged.parts['plant-a']!) } } }
}
const find = (objects: ReadonlyArray<OperationalObject>, id: string): OperationalObject => {
  const object = objects.find(object => object.id === id)
  if (!object) throw new Error(`Missing test object: ${id}`)
  return object
}

describe('Physical layout admission and retained scene', () => {
  test('retained physical source inherits its owner audience before any side-view delivery', async () => {
    const compiled = await compile(source())
    const originalOwner = find(compiled.initialObjects, 'plant-a')
    const owner = { ...originalOwner, audience: ['blue'] }
    const expanded = await expandPhysicalLayout({ ...layoutItem('audience', owner.id), plugin: 'physical-layout' }, {
      at: originalOwner.timestamps.createdAt, objects: [owner], objectById: id => id === owner.id ? owner : undefined,
      routing: createDirectRoutingAdapter(), pluginConfigs: {}, sides: [{ id: 'blue', label: 'Blue', colour: 'blue' }, { id: 'red', label: 'Red', colour: 'red' }],
      physicalTargetsFor: () => describeProcessPlantPhysicalTargets(owner),
    })
    const layout = expanded.objects[0]!
    expect(layout.audience).toEqual(owner.audience)
    const snapshot = { seq: 0, objects: [owner, layout] } as SceneStateSnapshot
    expect(sideViewOfSnapshot(snapshot, ['red']).objects).toEqual([])
    expect(sideViewOfSnapshot(snapshot, ['blue']).objects.map(object => object.id)).toEqual([owner.id, layout.id])
    expect(sideViewOfSnapshot(snapshot, ['blue']).objects[1]!.pluginData).toEqual(layout.pluginData)
    expect(JSON.stringify(sideViewOfSnapshot(snapshot, ['red']))).not.toContain('pwr-full-unit')
  })
  test('pins the exact installed geometry compiler and rejects incompatible retained inputs', async () => {
    const hash = createHash('sha256')
    for (const name of draftingPhysicalCompilerFiles) {
      hash.update(name).update('\0').update(new Uint8Array(await Bun.file(new URL(`../src/plugins/physical-layout/native/${name}`, import.meta.url)).arrayBuffer()))
    }
    expect(hash.digest('hex')).toBe(draftingPhysicalCompilerRef.digest)
    const compiled = await compile(source()), object = find(compiled.initialObjects, 'layout-a')
    const data = physicalLayoutDataSchema.parse(object.pluginData)
    expect(data.compiler).toEqual(draftingPhysicalCompilerRef)
    const incompatible = { ...object, pluginData: { ...data, compiler: { id: draftingPhysicalCompilerRef.id, digest: '0'.repeat(64) } } }
    await expect(loadPhysicalLayoutScene(incompatible)).rejects.toThrow()
  })
  test('compiles owner dependencies first and qualifies identical design identities by owner', async () => {
    const compiled = await compile(source())
    const a = find(compiled.initialObjects, 'layout-a'), b = find(compiled.initialObjects, 'layout-b')
    const da = describePhysicalLayoutScene(a, compiled.initialObjects)!, db = describePhysicalLayoutScene(b, compiled.initialObjects)!
    expect(da.locationValid).toBe(true)
    expect(da.id).not.toBe(db.id)
    expect(da.targetObjectId).toBe('plant-a')
    expect(db.targetObjectId).toBe('plant-b')
    expect(da.anchor).not.toEqual(db.anchor)
    expect(da.revision).toBe(db.revision)
    expect(da.subjectIds).toContain('condenser')
    expect(da.levels.map(level => level.elevation)).toEqual([0, 8, 15, 22])
    expect(physicalLayoutPlugin.runtime).toBeUndefined()
    const owner = describeProcessPlantPhysicalTargets(find(compiled.initialObjects, 'plant-a'))
    const data = physicalLayoutDataSchema.parse(a.pluginData)
    expect(data.owner.targetsDigest).toBe(physicalTargetsDigest(owner))
    expect(data.coverageEvidence.dispositions).toHaveLength(data.coverage.totalSubjects)
  })

  test('refuses an unknown design, a pinned revision, changed owner model and missing correspondence', async () => {
    const drawnAs = (is: string) => compile(withPlantA(plant => ({ ...plant, parts: { 'layout-a': { is, label: 'Current unit layout' } } })))
    // A drawing is a component of the library, so one there is not is refused.
    await expect(drawnAs('pwr-unknown')).rejects.toThrow('parts.plant-a.parts.layout-a: "pwr-unknown" is neither a component')
    // A scene names a drawing, not its release.
    await expect(drawnAs(`pwr-full-unit#${pwrShutdownCoolingUnitPhysicalDesignRef.digest}`)).rejects.toThrow()
    await expect(compile(withPlantA(plant => ({ ...plant, set: { ...plant.set, loops: 3 } })))).rejects.toThrow('owner model mismatch')
    // Subjects the layout reads are gone: refused by the digest of what it reads, before its subject check (step 8).
    const missingTarget = { ...processPlantPlugin, physicalTargets: (object: OperationalObject) => ({ ...describeProcessPlantPhysicalTargets(object), subjects: [] }) }
    await expect(compile(source(), [physicalLayoutPlugin, missingTarget])).rejects.toThrow('owner model mismatch')
  })

  test('a solver number the layout does not read admits it; a subject, connection end, kind or name it reads refuses it (step 8)', async () => {
    // Two solver numbers changed through the operating point: a pressurizer setpoint and a pump's coastdown.
    const compiled = await compile(withPlantA(plant => ({ ...plant, set: { ...plant.set, 'start-overrides': { parameterOverrides: { pressurizer: { reliefSetpointMPa: 16.3 }, rcpA: { coastdownTimeConstantS: 7 } } } } })))
    const [plantA, plantB] = [find(compiled.initialObjects, 'plant-a'), find(compiled.initialObjects, 'plant-b')]
    const digestOf = (object: OperationalObject) => { const data = object.pluginData as { model: never; operatingPoint: never; automation: never }; return compileProcessPlant({ id: object.id, model: data.model, operatingPoint: data.operatingPoint, automation: data.automation }).modelDigest }
    expect(digestOf(plantA)).not.toBe(digestOf(plantB))
    const [a, b] = [physicalLayoutDataSchema.parse(find(compiled.initialObjects, 'layout-a').pluginData), physicalLayoutDataSchema.parse(find(compiled.initialObjects, 'layout-b').pluginData)]
    expect(a.owner.targetsDigest).toBe(b.owner.targetsDigest)
    expect(a.design).toEqual(b.design)
    // What the layout reads, changed one thing at a time, refuses it.
    const changes: ReadonlyArray<(description: PluginPhysicalTargetDescription) => PluginPhysicalTargetDescription> = [
      description => ({ ...description, subjects: description.subjects.map((subject, index) => index === 0 ? { ...subject, id: `${subject.id}-renamed` } : subject) }),
      description => ({ ...description, subjects: [...description.subjects, { id: 'extraPump', label: 'Extra pump', kind: 'centrifugalPump' }] }),
      description => ({ ...description, subjects: description.subjects.map((subject, index) => index === 0 ? { ...subject, kind: `${subject.kind}-other` } : subject) }),
      description => ({ ...description, connections: description.connections!.map((connection, index) => index === 0 ? { ...connection, kind: `${connection.kind}-other` } : connection) }),
      description => ({ ...description, connections: description.connections!.map((connection, index) => index === 0 ? { ...connection, from: { ...connection.from, port: 'elsewhere' } } : connection) }),
      description => ({ ...description, connections: description.connections!.slice(1) }),
      description => ({ ...description, modelRef: 'process-plant.other' }),
    ]
    for (const change of changes) {
      const changed = { ...processPlantPlugin, physicalTargets: (object: OperationalObject) => change(describeProcessPlantPhysicalTargets(object)) }
      await expect(compile(source(), [physicalLayoutPlugin, changed])).rejects.toThrow('owner model mismatch')
    }
    // Labels are not read: changed, they admit the same layout.
    const relabelled = { ...processPlantPlugin, physicalTargets: (object: OperationalObject) => {
      const description = describeProcessPlantPhysicalTargets(object)
      return { ...description, subjects: description.subjects.map(subject => ({ ...subject, label: 'Another wording' })), connections: description.connections!.map(connection => ({ ...connection, label: 'Another wording' })) }
    } }
    const admitted = await compile(source(), [physicalLayoutPlugin, relabelled])
    expect(physicalLayoutDataSchema.parse(find(admitted.initialObjects, 'layout-a').pluginData).owner.targetsDigest).toBe(a.owner.targetsDigest)
  }, 120_000)

  test('source-only scene retains shaped machinery, actual wall openings, plan lines and palette roles', async () => {
    const compiled = await compile(source())
    const object = find(compiled.initialObjects, 'layout-a'), scene = await loadPhysicalLayoutScene(object)
    expect(scene.objects.length).toBeGreaterThan(800)
    expect(scene.objects.some(object => object.subjectIds.includes('mainFeedwaterPumpA'))).toBe(true)
    expect(scene.planDrawing?.views.map(view => view.levelId)).toEqual(scene.levels.map(level => level.id))
    const data = physicalLayoutDataSchema.parse(object.pluginData)
    expect(physicalSourceSchema.safeParse({ ...data.source, arbitraryCode: 'rejected' }).success).toBe(false)
    const damaged = structuredClone(object), damagedData = physicalLayoutDataSchema.parse(damaged.pluginData)
    damagedData.source.elements[0]!.pose.position[0] += 100
    await expect(loadPhysicalLayoutScene({ ...damaged, pluginData: damagedData })).rejects.toThrow('digest mismatch')
  })

  test('placement mismatch invalidates detail without moving the owner or source', async () => {
    const compiled = await compile(source()), layout = find(compiled.initialObjects, 'layout-a')
    const before = canonicalPhysicalJson(layout.pluginData)
    const moved = compiled.initialObjects.map(object => object.id !== 'plant-a' ? object : { ...object, spatial: { ...object.spatial, position: { ...object.spatial.position!, point: geoPointFromLonLat(11.48, 59.087) } } })
    const descriptor = describePhysicalLayoutScene(layout, moved)!
    expect(descriptor.locationValid).toBe(false)
    expect(descriptor.reason).toContain('Location mismatch')
    expect(describePhysicalLayoutScene(layout, compiled.initialObjects)!.locationValid).toBe(true)
    expect(canonicalPhysicalJson(layout.pluginData)).toBe(before)
    const retained = await resolvePhysicalDesign(pwrShutdownCoolingUnitPhysicalDesignRef)
    retained.source.elements[0]!.pose.position[0] += 10
    expect((await resolvePhysicalDesign(pwrShutdownCoolingUnitPhysicalDesignRef)).source).not.toEqual(retained.source)
  })

  test('real scene restore retains exact admitted source and binding', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-physical-layout-'))
    const workspaceId = newWorkspaceId()
    const config = { idleRuntimeCloseDelayMs: -1, dataDir, workspaceId, preparedScenes: [], compileScene: (stored: StoredScene) => compile(stored), sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), runtimeAdapters: [createLocalProcessPlantPluginRuntimeAdapter()] }
    const registry = createSceneRegistry(config)
    try {
      const scene = await registry.create({ scene: givenSceneOf(source()) })
      await scene.setClock({ paused: true })
      const first = find(scene.snapshot().objects, 'layout-a'), firstText = canonicalPhysicalJson(first.pluginData)
      await registry.close(scene.id)
      const restored = await registry.load(scene.id)
      const after = find(restored.snapshot().objects, 'layout-a')
      expect(canonicalPhysicalJson(after.pluginData)).toBe(firstText)
      const drawing = await loadPhysicalLayoutScene(after)
      expect(drawing.revision).toBe(pwrShutdownCoolingUnitPhysicalDesignRef.digest)
      expect(drawing.targetObjectId).toBe(objectIdSchema.parse('plant-a'))
      expect(drawing.bearing).toBe(0)
    } finally {
      await registry.shutdown()
      await rm(dataDir, { recursive: true, force: true })
    }
  })

  // Every read of a scene parses its layouts in full (page-object.ts), so the check of a stored scene before it loads does too:
  // a layout an older World compiled with another compiler is refused with the same advice as a retired Design.
  test('a stored layout of another compiler, or one this World cannot read, is refused with the advice to start a fresh scene', async () => {
    const layout = find((await compile(source())).initialObjects, 'layout-a')
    const data = physicalLayoutDataSchema.parse(layout.pluginData)
    const refused = (pluginData: unknown) => () => physicalLayoutPlugin.validateRetainedObjects!([{ ...layout, pluginData }])
    expect(refused(data)).not.toThrow()
    expect(refused({ ...data, compiler: { ...data.compiler, digest: 'f'.repeat(64) } })).toThrow('Start a fresh scene from a current Physical Design')
    expect(refused({ ...data, presentation: undefined })).toThrow('Start a fresh scene from a current Physical Design')
  })

  test('a scene saved with a retired layout begins again with the current Physical Design when opened, and says why', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-retired-layout-'))
    const workspaceId = newWorkspaceId(), written = source()
    const { validateRetainedObjects: _currentAdmission, ...historicalPlugin } = physicalLayoutPlugin
    const oldPlugins = [historicalPlugin, processPlantPlugin]
    const config = { dataDir, workspaceId, preparedScenes: [written], runtimeAdapters: [createLocalProcessPlantPluginRuntimeAdapter()] }
    const historicalRegistry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1, ...config,
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: oldPlugins }), compileScene: async stored => {
        const compiled = await compile(stored)
        return { ...compiled, initialObjects: compiled.initialObjects.map(object => {
          if (object.id !== 'layout-a') return object
          const data = physicalLayoutDataSchema.parse(object.pluginData)
          return { ...object, pluginData: { ...data, design: { ...data.design, revision: 'pwr-full-unit-20261030-r9' } } }
        }) }
      },
    })
    const registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1, ...config,
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), compileScene: stored => compile(stored),
    })
    try {
      const scene = await historicalRegistry.create({ preparedId: written.arranged.id })
      await historicalRegistry.close(scene.id)
      await historicalRegistry.shutdown()
      const request = async (method: string, suffix = '') => {
        const req = new Request(`http://leitbild.test/api/workspaces/${workspaceId}/world/scenes/${scene.id}${suffix}`, { method })
        const accessContext = accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: 'anonymous' } })
        return (await handleSceneApi(req, new URL(req.url), { registry, accessContext, roleHolders: () => ({}) }))!
      }
      const revision = () => physicalLayoutDataSchema.parse(find(registry.get(scene.id)!.snapshot().objects, 'layout-a').pluginData).design.revision
      // The saved now no longer fits (the retired layout is refused): the scene begins again from what it is arranged
      // from, compiled today, and its first event says why.
      expect((await request('GET')).status).toBe(200)
      expect(registry.get(scene.id)!.events()[0]).toMatchObject({ type: 'scene.reset', reason: 'Begun again: what was saved no longer fits this release' })
      expect(revision()).not.toBe('pwr-full-unit-20261030-r9')
      expect((await request('POST', '/reset')).status).toBe(200)
      expect(revision()).not.toBe('pwr-full-unit-20261030-r9')
      expect((await request('DELETE')).status).toBe(200)
      expect((await request('GET')).status).toBe(404)
    } finally {
      await historicalRegistry.shutdown()
      await registry.shutdown()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})
