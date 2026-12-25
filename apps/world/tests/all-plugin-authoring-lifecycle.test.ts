import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { compileScene, sceneCast, sceneConfigs } from '../src/core/scenes/compile.ts'
import { formGiven, playersOf } from '../src/core/scenes/components.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { currentPhysicalDesignRef } from '../src/plugins/physical-layout/design.ts'
import { allPluginAuthoringExample } from './fixtures/all-plugin-authoring.ts'

test('all seven owner selections survive discovered schema, preview, making a scene, the scene it stores, live changes and restore', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-all-plugin-authoring-')), workspaceId = newWorkspaceId(), routing = createDirectRoutingAdapter()
  const assembly = createWorldApplicationAssembly({ routing })
  let connections = 0
  const workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, moduleState: createWorldModuleState({ dataDir }),
    runtimeAdapters: assembly.runtimeAdapters.map(adapter => ({ ...adapter, connect: async config => { connections++; return adapter.connect(config) } })),
    workspaceCapabilities: assembly.plugins.flatMap(plugin => plugin.workspaceCapabilities ?? []),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }), preparedScenes: [],
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
  })
  const invoke = async (capabilityId: string, input: unknown, actor: 'ai' | 'human', target?: { definition?: unknown; resource?: unknown }) => {
    const access = accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: actor, id: `example-${actor}` } })
    const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, capabilityId, input, access, ...target }) })
    const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
    if (!response) throw Error('Module did not handle example lifecycle')
    return { status: response.status, body: await response.json() as any }
  }
  try {
    await workspaces.provision(workspaceId)
    const registry = (await workspaces.getOrLoad(workspaceId)).scenes, example = allPluginAuthoringExample()
    // A writer's edit: the weather area's label.
    const written = { ...example, arranged: { ...example.arranged, parts: { ...example.arranged.parts, 'example-weather': { ...example.arranged.parts['example-weather']!, label: 'Edited weather area' } } } }
    // Every plugin that has things plays one of it; the traffic has none, only its condition, and the fire only its event.
    const form = formGiven(assembly.plugins), cast = sceneCast(written.arranged, form), pluginIds = new Set(cast.things.map(({ plugin }) => plugin.descriptor.id))
    expect(pluginIds).toEqual(new Set(assembly.plugins.filter(plugin => plugin.plays !== undefined).map(plugin => plugin.descriptor.id)))
    // A plugin's config schema reads its config as the scene compiles it: the library's values in force, as at each beginning.
    const { pluginConfigs } = sceneConfigs(written.arranged, written.told, form, cast)
    for (const id of pluginIds) {
      assembly.plugins.find(plugin => plugin.descriptor.id === id)!.sceneConfigSchema.parse(pluginConfigs[id])
      for (const actor of ['human', 'ai'] as const) {
        const discovered = await invoke('world.scene-authoring.describe', { detail: 'authoring', pluginIds: [id] }, actor)
        expect(discovered.status).toBe(200)
        // The plugin as describe gives it: the roles it plays, with the components of each, and its guide.
        expect(discovered.body.result.plugins).toMatchObject([{ id, plays: expect.any(Object), guide: { beforeStart: expect.any(String) } }])
      }
    }
    // The doors take the scene in the form.
    const players = playersOf(written.arranged, form)
    // Each refusal names what it refuses: the plugin's, as it reads its thing (400), or the scene's, as it is saved (422),
    // for a thing of a component the library has not.
    const thingOf = (plugin: string) => Object.entries(written.arranged.parts).find(([, thing]) => players[thing.is]?.plugin === plugin)!
    const [weatherId, weather] = thingOf('weather')
    const unknownTo = (plugin: string) => {
      const [id, thing] = thingOf(plugin)
      return [plugin, { ...written.arranged.parts, [id]: { ...thing, is: 'unknown-component' } }, 422, `parts.${id}: "unknown-component" is neither a component, nor a scene, nor a kept setting of this scene`] as const
    }
    for (const [pluginId, parts, status, reason] of [
      ['weather', { ...written.arranged.parts, [weatherId]: { ...weather, set: { ...weather.set, atmosphere: { ...(weather.set?.atmosphere as object), precipitation: { type: 'none', intensityMmPerHour: 1 } } } } }, 422, `parts.${weatherId}.set.atmosphere.`],
      ...['fieldwork', 'process-plant', 'electric-grid', 'physical-layout'].map(unknownTo),
    ] as const) {
      const rejected = await invoke('world.scene.preview', { scene: { ...written, arranged: { ...written.arranged, parts } } }, 'ai')
      expect([pluginId, rejected.status]).toEqual([pluginId, status])
      // As the body's JSON says it.
      expect(JSON.stringify(rejected.body)).toContain(JSON.stringify(reason).slice(1, -1))
    }
    for (const actor of ['human', 'ai'] as const) {
      const preview = await invoke('world.scene.preview', { scene: written }, actor)
      expect(preview.status).toBe(200)
      expect(preview.body.result.initialInventory.length).toBeGreaterThan(0)
    }
    expect(connections).toBe(0)
    // Made as a person's scene is made (the scene store's session), then worked by the AI.
    const scene = await registry.load((await registry.create({ scene: written, paused: true })).id)
    const resource = { workspaceId, moduleId: 'world', type: 'world.scene', id: scene.id }
    // The scene is stored as it was given.
    expect(givenSceneOf((await registry.storedScene(scene.id))!)).toEqual(written)
    // A drawing: the first thing the layout plugin plays.
    const { thing: layout } = cast.things.find(({ plugin }) => plugin.descriptor.id === 'physical-layout')!
    const reads = [
      ['weather', 'world.weather.describe', {}], ['situation-monitor', 'world.situation-monitor.status', {}],
      ['fieldwork', 'world.fieldwork.configuration', {}], ['process-plant', 'world.process-plant.plants.list', {}],
      ['electric-grid', 'world.electric-grid.catalog.list', {}], ['railway', 'world.railway.line', {}], ['maritime', 'world.maritime.vessels', {}], ['physical-layout', 'world.scene.read-object', { objectId: layout.id }],
      ['shared-place', 'world.shared-place.view', {}],
    ] as const
    for (const [plugin, capabilityId, input] of reads) for (const actor of ['human', 'ai'] as const) {
      expect((await invoke(capabilityId, input, actor, { resource })).status).toBe(200)
      expect(pluginIds.has(plugin)).toBe(true)
    }
    for (const [capabilityId, input] of [
      ['world.weather.set-enabled', { objectId: 'example-weather', enabled: false }],
      ['world.situation-monitor.configuration.replace', { expectedRevision: 0, config: { sources: [], areas: [] } }],
      ['world.fieldwork.unit.order', { units: ['truck-3'], stops: [{ point: { type: 'Point', coordinates: [11.36, 59.14] } }] }],
      ['world.railway.seat.take', { seat: 'dispatcher', name: 'Example', holder: 'example-mark' }],
      ['world.fire.ignite', { at: [11.36, 59.142], call: 'sports-hall-tank', kind: 'bin' }],
      ['world.process-plant.control.write', { plantId: 'halden-1', tagId: 'MOV-8000A', value: 0 }],
    ] as const) {
      const answer = await invoke(capabilityId, input, 'human', { resource })
      expect(answer.status).toBe(200)
      expect(answer.body.result.ok).toBe(true)
    }
    const branch = (await invoke('world.electric-grid.assets.search', { gridId: 'halden-four-unit', kinds: ['branch'], status: ['closed'], limit: 1 }, 'ai', { resource })).body.result.assets[0]
    expect(branch.id).toEqual(expect.any(String))
    expect((await invoke('world.electric-grid.derate-branch', { gridId: 'halden-four-unit', assetId: branch.id, availability: 0.5 }, 'human', { resource })).body.result.ok).toBe(true)
    // Plant control writes enter its validated write queue and take effect in
    // the next physics step. Read that actual result before testing restore.
    await scene.setClock({ paused: false })
    const deadline = performance.now() + 5_000
    let plantValue: unknown
    do {
      plantValue = (await invoke('world.process-plant.signals.read', { plantId: 'halden-1', signals: [{ tagId: 'MOV-8000A' }] }, 'ai', { resource })).body.result.signals[0].variable.value
      if (plantValue === 0) break
      await Bun.sleep(20)
    } while (performance.now() < deadline)
    await scene.setClock({ paused: true })
    expect(plantValue).toBe(0)
    expect((await registry.compiledSceneFor(scene.id)).pluginConfigs['situation-monitor']).toMatchObject({ sources: [{ id: 'example-disabled', enabled: false }] })
    expect((await invoke('world.physical-layout.design.describe', { design: currentPhysicalDesignRef(layout.is) }, 'ai')).body.result.liveDesignReplacement).toBe(false)
    expect((await invoke('world.process-plant.models.describe', {}, 'ai')).body.result.liveModelReplacement).toBe(false)
    // Restore retains the persisted JSON value. IEEE signed zero in runtime
    // telemetry is encoded as 0 on that boundary, so compare the complete JSON
    // objects rather than requiring a non-persistable -0 distinction.
    const frozen = JSON.stringify(scene.snapshot().objects)
    await registry.close(scene.id)
    const restored = await registry.load(scene.id)
    expect(JSON.parse(JSON.stringify(restored.snapshot().objects))).toEqual(JSON.parse(frozen))
    expect((await invoke('world.situation-monitor.status', {}, 'ai', { resource })).body.result.config.sources).toEqual([])
    expect((await invoke('world.scene.read-object', { objectId: 'example-weather' }, 'ai', { resource })).body.result.pluginData.definition.enabled).toBe(false)
    expect((await invoke('world.electric-grid.asset.get', { gridId: 'halden-four-unit', assetId: branch.id }, 'ai', { resource })).body.result.asset.state.availability).toBe(0.5)
    expect((await invoke('world.scene.read-object', { objectId: 'truck-3' }, 'ai', { resource })).body.result.pluginData.orders).toMatchObject([{ kind: 'move', state: 'active' }])
    expect((await invoke('world.process-plant.signals.read', { plantId: 'halden-1', signals: [{ tagId: 'MOV-8000A' }] }, 'ai', { resource })).body.result.signals[0].variable.value).toBe(0)
  } finally { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})
