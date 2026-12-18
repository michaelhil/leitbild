import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScene, sceneConfigs } from '../src/core/scenes/compile.ts'
import { formGiven } from '../src/core/scenes/components.ts'
import { givenSceneOf, storedSceneOf, textsOf } from '../src/core/scenes/stored.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { currentPhysicalDesignRef } from '../src/packs/physical-layout/design.ts'
import { deepCopy, setValueAtPath } from '../src/ui/scenario-builder-model.ts'
import { allPackAuthoringExample } from './fixtures/all-pack-authoring.ts'

test('all six owner selections survive discovered schema, preview, making a scene, the scene it stores, live changes and restore', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-all-pack-authoring-')), workspaceId = newWorkspaceId(), routing = createDirectRoutingAdapter()
  const assembly = createWorldApplicationAssembly({ routing })
  let connections = 0
  const workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, moduleState: createWorldModuleState({ dataDir }),
    runtimeAdapters: assembly.runtimeAdapters.map(adapter => ({ ...adapter, connect: async config => { connections++; return adapter.connect(config) } })),
    workspaceCapabilities: assembly.packs.flatMap(pack => pack.workspaceCapabilities ?? []),
    scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }), preparedScenes: [],
    compileScene: stored => compileScene(stored, assembly.packs, { routing }), scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs),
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
    const registry = (await workspaces.getOrLoad(workspaceId)).simulationRuns, source = deepCopy(allPackAuthoringExample())
    const weatherIndex = source.packs.findIndex(pack => pack.id === 'weather' && pack.items[0]?.id === 'example:weather')
    setValueAtPath(source, ['packs', weatherIndex, 'items', 0, 'label'], 'Edited weather area')
    expect(new Set(source.packs.map(pack => pack.id))).toEqual(new Set(assembly.packs.map(pack => pack.descriptor.id)))
    // A plugin's config schema reads its config as the scene compiles it: the library's values in force, as at each beginning.
    const form = formGiven(assembly.packs), stored = storedSceneOf(source, form), { packConfigs } = sceneConfigs(stored.arranged, textsOf(stored), form)
    for (const selection of source.packs) {
      const owner = assembly.packs.find(pack => pack.descriptor.id === selection.id)!
      owner.scenarioConfigSchema.parse(packConfigs[selection.id])
      for (const item of selection.items) owner.scenario!.itemSchemas![item.type]!.parse({ ...item, pack: selection.id })
      for (const actor of ['human', 'ai'] as const) {
        const discovered = await invoke('world.scenario-authoring.describe', { detail: 'authoring', packIds: [selection.id] }, actor)
        expect(discovered.status).toBe(200)
        // The plugin as describe gives it: the roles it plays, with the components of each, and its guide.
        expect(discovered.body.result.plugins).toMatchObject([{ id: selection.id, plays: expect.any(Object), guide: { beforeStart: expect.any(String) } }])
      }
    }
    // The doors take the scene in the form.
    const scene = givenSceneOf(stored), players = registry.players(scene.arranged)
    // Each refusal names what it refuses: the plugin's, as it reads its thing (400), or the scene's, as it is saved (422),
    // for a thing of a component the library has not.
    const thingOf = (plugin: string) => Object.entries(scene.arranged.parts).find(([, thing]) => players[thing.is]?.plugin === plugin)!
    const [weatherId, weather] = thingOf('weather')
    const unknownTo = (plugin: string) => {
      const [id, thing] = thingOf(plugin)
      return [plugin, { ...scene.arranged.parts, [id]: { ...thing, is: 'unknown-component' } }, 422, `parts.${id}: "unknown-component" is neither a component, nor a scene, nor a kept setting of this scene`] as const
    }
    for (const [packId, parts, status, reason] of [
      ['weather', { ...scene.arranged.parts, [weatherId]: { ...weather, set: { ...weather.set, atmosphere: { ...(weather.set?.atmosphere as object), precipitation: { type: 'none', intensityMmPerHour: 1 } } } } }, 400, 'No precipitation'],
      ...['einsatz', 'process-plant', 'electric-grid', 'physical-layout'].map(unknownTo),
    ] as const) {
      const rejected = await invoke('world.scenario.preview', { scene: { ...scene, arranged: { ...scene.arranged, parts } } }, 'ai')
      expect([packId, rejected.status]).toEqual([packId, status])
      // As the body's JSON says it.
      expect(JSON.stringify(rejected.body)).toContain(JSON.stringify(reason).slice(1, -1))
    }
    for (const actor of ['human', 'ai'] as const) {
      const preview = await invoke('world.scenario.preview', { scene }, actor)
      expect(preview.status).toBe(200)
      expect(preview.body.result.initialInventory.length).toBeGreaterThan(0)
    }
    expect(connections).toBe(0)
    const made = await invoke('world.scenario.create', { scene }, 'ai')
    expect(made).toMatchObject({ status: 201 })
    const run = await registry.load(made.body.result.scene.id); await run.setClock({ paused: true })
    const resource = { workspaceId, moduleId: 'world', type: 'world.simulation-run', id: run.id }
    // The scene is stored as it was given.
    expect(givenSceneOf((await registry.storedScene(run.id))!)).toEqual(scene)
    const reads = [
      ['weather', 'world.weather.describe', {}], ['situation-monitor', 'world.situation-monitor.status', {}],
      ['einsatz', 'world.einsatz.configuration', {}], ['process-plant', 'world.process-plant.plants.list', {}],
      ['electric-grid', 'world.electric-grid.catalog.list', {}], ['physical-layout', 'world.simulation-run.read-object', { objectId: source.packs.find(pack => pack.id === 'physical-layout')!.items[0]!.id }],
    ] as const
    for (const [pack, capabilityId, input] of reads) for (const actor of ['human', 'ai'] as const) {
      expect((await invoke(capabilityId, input, actor, { resource })).status).toBe(200)
      expect(source.packs.some(selection => selection.id === pack)).toBe(true)
    }
    for (const [capabilityId, input] of [
      ['world.weather.set-enabled', { objectId: 'example:weather', enabled: false }],
      ['world.situation-monitor.configuration.replace', { expectedRevision: 0, config: { sources: [], areas: [] } }],
      ['world.einsatz.unit.order', { units: ['unit:truck-3'], stops: [{ point: { type: 'Point', coordinates: [11.36, 59.14] } }] }],
      ['world.process-plant.control.write', { plantId: 'plant:halden-1', tagId: 'MOV-8000A', value: 0 }],
    ] as const) {
      const answer = await invoke(capabilityId, input, 'human', { resource })
      expect(answer.status).toBe(200)
      expect(answer.body.result.ok).toBe(true)
    }
    const branch = (await invoke('world.electric-grid.assets.search', { gridId: 'grid:halden-four-unit', kinds: ['branch'], status: ['closed'], limit: 1 }, 'ai', { resource })).body.result.assets[0]
    expect(branch.id).toEqual(expect.any(String))
    expect((await invoke('world.electric-grid.derate-branch', { gridId: 'grid:halden-four-unit', assetId: branch.id, availability: 0.5 }, 'human', { resource })).body.result.ok).toBe(true)
    // Plant control writes enter its validated write queue and take effect in
    // the next physics step. Read that actual result before testing restore.
    await run.setClock({ paused: false })
    const deadline = performance.now() + 5_000
    let plantValue: unknown
    do {
      plantValue = (await invoke('world.process-plant.signals.read', { plantId: 'plant:halden-1', signals: [{ tagId: 'MOV-8000A' }] }, 'ai', { resource })).body.result.signals[0].variable.value
      if (plantValue === 0) break
      await Bun.sleep(20)
    } while (performance.now() < deadline)
    await run.setClock({ paused: true })
    expect(plantValue).toBe(0)
    expect((await registry.compiledScenarioForRun(run.id)).packConfigs['situation-monitor']).toMatchObject({ sources: [{ id: 'example-disabled', enabled: false }] })
    expect((await invoke('world.physical-layout.design.describe', { design: currentPhysicalDesignRef((source.packs.find(pack => pack.id === 'physical-layout')!.items[0] as { readonly design?: { readonly id: string } }).design!.id) }, 'ai')).body.result.liveDesignReplacement).toBe(false)
    expect((await invoke('world.process-plant.models.describe', {}, 'ai')).body.result.liveModelReplacement).toBe(false)
    // Restore retains the persisted JSON value. IEEE signed zero in runtime
    // telemetry is encoded as 0 on that boundary, so compare the complete JSON
    // objects rather than requiring a non-persistable -0 distinction.
    const frozen = JSON.stringify(run.snapshot().objects)
    await registry.close(run.id)
    const restored = await registry.load(run.id)
    expect(JSON.parse(JSON.stringify(restored.snapshot().objects))).toEqual(JSON.parse(frozen))
    expect((await invoke('world.situation-monitor.status', {}, 'ai', { resource })).body.result.config.sources).toEqual([])
    expect((await invoke('world.simulation-run.read-object', { objectId: 'example:weather' }, 'ai', { resource })).body.result.packData.definition.enabled).toBe(false)
    expect((await invoke('world.electric-grid.asset.get', { gridId: 'grid:halden-four-unit', assetId: branch.id }, 'ai', { resource })).body.result.asset.state.availability).toBe(0.5)
    expect((await invoke('world.simulation-run.read-object', { objectId: 'unit:truck-3' }, 'ai', { resource })).body.result.packData.orders).toMatchObject([{ kind: 'move', state: 'active' }])
    expect((await invoke('world.process-plant.signals.read', { plantId: 'plant:halden-1', signals: [{ tagId: 'MOV-8000A' }] }, 'ai', { resource })).body.result.signals[0].variable.value).toBe(0)
  } finally { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
})
