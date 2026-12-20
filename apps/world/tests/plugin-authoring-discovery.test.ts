import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { validateWorldAssembly } from '../src/core/plugins/assembly.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'

test('owned pre-run model and exact Design capabilities work through the published Module API without connecting any runtime', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-cold-authoring-')), workspaceId = newWorkspaceId(), routing = createDirectRoutingAdapter()
  const assembly = createWorldApplicationAssembly({ routing })
  let connections = 0
  const workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, moduleState: createWorldModuleState({ dataDir }),
    runtimeAdapters: assembly.runtimeAdapters.map(adapter => ({ ...adapter, connect: async config => { connections++; return adapter.connect(config) } })),
    workspaceCapabilities: assembly.plugins.flatMap(plugin => plugin.workspaceCapabilities ?? []),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }), preparedScenes: [],
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
  })
  const invoke = async (capabilityId: string, input: unknown, actor: 'ai' | 'human') => {
    const access = accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: actor, id: `discovery-${actor}` } })
    const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, capabilityId, input, access }) })
    const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
    if (!response) throw Error('Module did not handle authoring discovery')
    return { status: response.status, body: await response.json() as any }
  }
  try {
    await workspaces.provision(workspaceId)
    for (const actor of ['human', 'ai'] as const) {
      const plant = await invoke('world.process-plant.models.describe', {}, actor)
      expect(plant.status).toBe(200)
      expect(plant.body.result.liveModelReplacement).toBe(false)
      expect(plant.body.result.models[0].parameters.properties.loopCount).toMatchObject({ minimum: 2, maximum: 6, description: expect.stringContaining("scene's arrangement") })
      expect(plant.body.result.models[0].description).not.toContain('Validated')
      const designs = await invoke('world.physical-layout.designs.list', {}, actor)
      expect(designs.status).toBe(200)
      expect(designs.body.result.designs.map((row: { design: { revision: string } }) => row.design.revision)).toEqual(['pwr-full-unit-20261220-r14', 'pwr-campus-20261220-r16'])
      const exact = designs.body.result.designs[0].design
      const described = await invoke('world.physical-layout.design.describe', { design: exact }, actor)
      expect(described.status).toBe(200)
      expect(described.body.result).toMatchObject({ manifest: { design: exact }, liveDesignReplacement: false })
      expect(described.body.result.manifest).not.toHaveProperty('source')
      expect((await invoke('world.physical-layout.design.describe', { design: { ...exact, digest: '0'.repeat(64) } }, actor)).status).toBe(400)
      expect((await invoke('world.process-plant.models.describe', { modelRef: 'unknown' }, actor)).status).toBe(400)
      expect((await invoke('world.scene-authoring.describe', { detail: 'authoring', pluginIds: ['weather'] }, actor)).body.result.plugins[0].conditions.gridResolution.description).toContain('H3 ground-cell resolution')
    }
    expect(connections).toBe(0)
  } finally { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
  const plantCapability = assembly.plugins.find(plugin => plugin.descriptor.id === 'process-plant')!.workspaceCapabilities![0]!
  expect(() => validateWorldAssembly({ ...assembly, plugins: assembly.plugins.map(plugin => plugin.descriptor.id === 'physical-layout' ? { ...plugin, workspaceCapabilities: [plantCapability] } : plugin) })).toThrow('duplicate Workspace Capability')
  expect(() => validateWorldAssembly({ ...assembly, plugins: assembly.plugins.map(plugin => plugin.descriptor.id === 'physical-layout' ? { ...plugin, workspaceCapabilities: [{ ...plantCapability, id: 'world.weather.foreign' }] } : plugin) })).toThrow('not owned by its plugin')
})
