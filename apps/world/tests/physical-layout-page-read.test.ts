import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { builtinScene } from '../src/scenes/definitions.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { pageEventsOf, pageObjectsOf } from '../src/core/plugins/page-objects.ts'
import type { OperationalObject, SceneEvent } from '../src/core/model/index.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { processPlantPlugin } from '../src/plugins/process-plant/plugin.ts'
import { electricGridPlugin } from '../src/plugins/electric-grid/plugin.ts'
import { weatherPlugin } from '../src/plugins/weather/plugin.ts'
import { physicalLayoutPlugin } from '../src/plugins/physical-layout/plugin.ts'
import { physicalLayoutDataSchema } from '../src/plugins/physical-layout/model.ts'
import { physicalLayoutPageDataSchema, physicalLayoutPageObject, physicalLayoutPageObjects } from '../src/plugins/physical-layout/page-object.ts'
import { describePhysicalLayoutPage, loadPhysicalLayoutPage, loadPhysicalLayoutScene } from '../src/plugins/physical-layout/scene.ts'
import { explorerBuildingFootprints } from '../src/plugins/physical-layout/explorer-footprints.ts'
import { physicalInspectionFeatureMetres } from '../src/plugins/physical-layout/inspection-feature.ts'
import { physicalLayoutViewDefaults } from '../src/plugins/physical-layout/view-defaults.ts'
import { physicalLayoutSources } from '../src/ui/physical-layout/sources.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from '../src/plugins/process-plant/sim/adapter.ts'
import { createLocalElectricGridPluginRuntimeAdapter } from '../src/plugins/electric-grid/sim/adapter.ts'
import { createLocalWeatherPluginRuntimeAdapter } from '../src/plugins/weather/sim/adapter.ts'

const plugins = [processPlantPlugin, electricGridPlugin, weatherPlugin, physicalLayoutPlugin]
const compiled = () => compileScene(builtinScene('halden-normal-operation'), plugins, { routing: createDirectRoutingAdapter() })
const layoutsOf = (objects: ReadonlyArray<OperationalObject>) => objects.filter(object => object.pluginId === 'physical-layout')
/** What a browser holds after JSON parsing the scene read. */
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const withScene = async (work: (registry: SceneRegistry, scene: SceneRuntime) => Promise<void>) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-layout-page-read-'))
  const registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, workspaceId: newWorkspaceId(), preparedScenes: [builtinScene('halden-normal-operation')], compileScene: stored => compileScene(stored, plugins, { routing: createDirectRoutingAdapter() }),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }),
    runtimeAdapters: [createLocalProcessPlantPluginRuntimeAdapter(), createLocalElectricGridPluginRuntimeAdapter(), createLocalWeatherPluginRuntimeAdapter()] })
  try { const scene = await registry.create({ preparedId: 'halden-normal-operation' }); await scene.setClock({ paused: true }); await work(registry, scene) }
  finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
}
const sceneRead = async (registry: SceneRegistry, scene: SceneRuntime) => {
  const request = new Request(`http://leitbild.test/api/workspaces/${registry.workspaceId}/world/scenes/${scene.id}?scene=declarations`)
  const response = await handleSceneApi(request, new URL(request.url), { registry, accessContext: accessContextSchema.parse({ workspaceId: registry.workspaceId, requestId: newRequestId(), actor: { kind: 'anonymous' } }), roleHolders: () => ({}) })
  if (!response) throw new Error('Scene read was not handled')
  const text = await response.text()
  return { status: response.status, bytes: text.length, body: JSON.parse(text) as { readonly snapshot: { readonly objects: ReadonlyArray<OperationalObject> } } }
}

describe('A physical layout as a scene page reads it', () => {
  test('carries no retained source, bindings, coverage evidence or unplaced owner subjects, and describes on the map exactly as the source does', async () => {
    const { initialObjects } = await compiled()
    const pages = wire(physicalLayoutPageObjects(initialObjects))
    expect(layoutsOf(initialObjects)).toHaveLength(5)
    for (const object of layoutsOf(initialObjects)) {
      const retained = physicalLayoutDataSchema.parse(object.pluginData), source = retained.source
      const page = pages.find(candidate => candidate.id === object.id)!, data = page.pluginData as Record<string, unknown>
      for (const key of ['source', 'bindings', 'coverageEvidence']) expect(Object.hasOwn(data, key)).toBe(false)
      expect(data.coverage).toEqual({ representedSubjectIds: retained.coverage.representedSubjectIds })
      expect(physicalLayoutPageDataSchema.safeParse(data).success).toBe(true)
      expect(JSON.stringify(data).length * 20).toBeLessThan(JSON.stringify(object.pluginData).length)
      const descriptor = describePhysicalLayoutPage(page, pages)!
      // The source-derived values, computed from the retained source as the map's description always did.
      const authored = explorerBuildingFootprints(source)
      expect(descriptor.overviewFootprints).toEqual(source.northAxis === 'negative-y' ? authored.map(footprint => ({ ...footprint, ring: footprint.ring.map(([x, y]) => [x, -y] as [number, number]) })) : authored)
      expect(descriptor.levels).toEqual(source.levels.map(level => ({ ...level, cutHeight: level.elevation + level.cutHeight })))
      expect(descriptor.inspectionFeatureMetres).toEqual(physicalInspectionFeatureMetres(source))
      expect(descriptor.viewDefaults).toEqual(physicalLayoutViewDefaults(source, retained.presentation.layers))
      expect(descriptor).toMatchObject({ id: object.id, revision: retained.design.digest, targetObjectId: retained.owner.objectId, anchor: retained.placement.anchor, bounds: retained.bounds, subjectIds: retained.coverage.representedSubjectIds, locationValid: true })
    }
    // The campus depends on the four units' physical configurations; the page forms keep that check.
    const campus = describePhysicalLayoutPage(pages.find(object => object.id === 'halden-campus')!, pages.filter(object => object.id !== 'layout-halden-1'))!
    expect(campus.locationValid).toBe(false)
    expect(campus.reason).toContain('Physical layout dependency mismatch')
  }, 120_000)

  test('refuses a page form that names an undeclared layer or an unsupported Design', async () => {
    const layout = layoutsOf((await compiled()).initialObjects)[0]!
    const page = physicalLayoutPageObject(layout), data = page.pluginData as { overview: { viewDefaults: { visibleLayerIds: string[] } }; design: { revision: string } }
    expect(physicalLayoutPageDataSchema.safeParse({ ...data, overview: { ...data.overview, viewDefaults: { visibleLayerIds: ['no-such-layer'] } } }).success).toBe(false)
    expect(physicalLayoutPageDataSchema.safeParse({ ...data, design: { ...data.design, revision: 'r0' } }).success).toBe(false)
    expect(physicalLayoutPageDataSchema.safeParse({ ...data, source: physicalLayoutDataSchema.parse(layout.pluginData).source }).success).toBe(false)
  }, 120_000)

  test('loads its scene from the retained object, and only from the very layout it describes', async () => {
    const { initialObjects } = await compiled()
    const object = initialObjects.find(candidate => candidate.id === 'layout-halden-2')!, page = wire(physicalLayoutPageObject(object))
    const scene = await loadPhysicalLayoutPage(page, async () => object), direct = await loadPhysicalLayoutScene(object)
    expect({ id: scene.id, revision: scene.revision, anchor: scene.anchor, levels: scene.levels, objects: scene.objects.length }).toEqual({ id: direct.id, revision: direct.revision, anchor: direct.anchor, levels: direct.levels, objects: direct.objects.length })
    const other = initialObjects.find(candidate => candidate.id === 'layout-halden-3')!
    await expect(loadPhysicalLayoutPage(page, async () => other)).rejects.toThrow('is another object')
    const moved = { ...object, pluginData: { ...physicalLayoutDataSchema.parse(object.pluginData), placement: { anchor: [11.47, 59.087] as [number, number], bearing: 90 } } }
    await expect(loadPhysicalLayoutPage(page, async () => moved)).rejects.toThrow('changed since this page described it')
  }, 120_000)

  test('loads when the page form\'s source-derived values differ in the last digit from what this engine would compute', async () => {
    // Chromium's Math.sin differs from Bun's in the last digit for some angles, so a round building's outline in the
    // page form (computed on the server) need not equal one computed in the browser. Identity never rests on it.
    const { initialObjects } = await compiled()
    const object = initialObjects.find(candidate => candidate.id === 'layout-halden-1')!, page = wire(physicalLayoutPageObject(object))
    const footprints = (page.pluginData as { overview: { footprints: Array<{ ring: Array<[number, number]> }> } }).overview.footprints
    const nextUp = (value: number): number => { const bits = new DataView(new ArrayBuffer(8)); bits.setFloat64(0, value); bits.setBigUint64(0, bits.getBigUint64(0) + (value >= 0 ? 1n : -1n)); return bits.getFloat64(0) }
    const point = footprints.find(footprint => footprint.ring.length > 5)!.ring[3]!
    point[0] = nextUp(point[0]); point[1] = nextUp(point[1])
    expect(physicalLayoutPageDataSchema.safeParse(page.pluginData).success).toBe(true)
    const scene = await loadPhysicalLayoutPage(page, async () => object)
    expect({ id: scene.id, revision: scene.revision }).toEqual({ id: object.id, revision: physicalLayoutDataSchema.parse(object.pluginData).design.digest })
    const repinned = { ...object, pluginData: { ...physicalLayoutDataSchema.parse(object.pluginData), presentationDigest: 'f'.repeat(64) } }
    await expect(loadPhysicalLayoutPage(page, async () => repinned)).rejects.toThrow('changed since this page described it')
  }, 120_000)

  test('the live channel carries an upserted layout in its page form and leaves every other event as it is', async () => {
    const { initialObjects } = await compiled()
    const layout = initialObjects.find(candidate => candidate.id === 'layout-halden-1')!, plant = initialObjects.find(candidate => candidate.pluginId === 'process-plant')!
    const base = { sceneId: 'scene-page', at: '2026-10-24T00:00:00.000Z', provenance: { source: 'scene' } }
    const events = [{ ...base, id: 'e1', seq: 1, type: 'object.upserted', object: layout }, { ...base, id: 'e2', seq: 2, type: 'object.upserted', object: plant }, { ...base, id: 'e3', seq: 3, type: 'object.deleted', objectId: plant.id }] as unknown as ReadonlyArray<SceneEvent>
    const paged = pageEventsOf(plugins, events)
    expect(paged[0]).toEqual({ ...events[0]!, object: physicalLayoutPageObject(layout) } as SceneEvent)
    expect(paged[1]).toBe(events[1]!)
    expect(paged[2]).toBe(events[2]!)
    expect(pageEventsOf(plugins, [events[1]!, events[2]!])).toEqual([events[1]!, events[2]!])
    expect(pageEventsOf([processPlantPlugin], events)).toBe(events)
    expect(pageObjectsOf([processPlantPlugin], initialObjects)).toBe(initialObjects)
  }, 120_000)

  test('the scene read carries page forms while the scene itself keeps the retained layouts', async () => withScene(async (registry, scene) => {
    const read = await sceneRead(registry, scene)
    expect(read.status).toBe(200)
    const held = scene.snapshot().objects
    for (const object of layoutsOf(held)) {
      expect(physicalLayoutDataSchema.safeParse(object.pluginData).success).toBe(true)
      const page = read.body.snapshot.objects.find(candidate => candidate.id === object.id)!
      expect(page).toEqual(wire(physicalLayoutPageObject(object)))
      expect(describePhysicalLayoutPage(page, read.body.snapshot.objects)?.locationValid).toBe(true)
    }
    const others = read.body.snapshot.objects.filter(object => object.pluginId !== 'physical-layout')
    expect(others).toEqual(wire(held.filter(object => object.pluginId !== 'physical-layout')))
    const retainedBytes = JSON.stringify({ ...read.body, snapshot: { ...read.body.snapshot, objects: held } }).length
    console.log(`Scene read of halden-normal-operation: ${retainedBytes} bytes with retained layouts, ${read.bytes} bytes with page forms`)
    expect(read.bytes * 10).toBeLessThan(retainedBytes)
  }), 120_000)
})

describe('The map explorer\'s scene sources', () => {
  test('describe page forms and load each scene through the retained object read, only when the scene loads', async () => {
    const { initialObjects } = await compiled()
    const pages = wire(physicalLayoutPageObjects(initialObjects))
    const reads: string[] = []
    const sources = physicalLayoutSources({
      bindings: [{ pluginId: 'physical-layout', contribution: physicalLayoutPlugin.physicalScenes! }], objects: pages, hiddenCategoryIds: [],
      // The layout presentation reads no context.
      presentationFor: object => physicalLayoutPlugin.presentation.presentObject(object, {} as never),
      readObject: async objectId => { reads.push(objectId); return initialObjects.find(object => object.id === objectId)! },
    })
    expect(sources.map(source => source.descriptor.id).sort()).toEqual(layoutsOf(initialObjects).map(object => object.id).sort())
    expect(reads).toEqual([])
    const source = sources.find(candidate => candidate.descriptor.id === 'layout-halden-4')!, scene = await source.load()
    expect(reads).toEqual(['layout-halden-4'])
    expect({ id: scene.id, revision: scene.revision, levels: scene.levels }).toEqual({ id: 'layout-halden-4', revision: source.descriptor.revision, levels: source.descriptor.levels })
  }, 120_000)
})
