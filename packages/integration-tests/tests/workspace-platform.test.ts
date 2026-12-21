import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  featuredDefinitionCatalogSchema,
  moduleRegistrationSchema,
  RESERVED_WORKSPACE,
  workspaceActivityCatalogSchema,
  workspaceIdSchema,
  workspaceResourceCatalogSchema,
} from '@leitbild/contracts'
import { sceneIdSchema } from '../../../apps/world/src/core/model/index.ts'
import { createServer as createWorldServer } from '../../../apps/world/src/core/api/server.ts'
import { createWorldModuleState } from '../../../apps/world/src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../../../apps/world/src/core/workspaces/runtime-registry.ts'
import { createWorldApplicationAssembly, worldPlugins } from '../../../apps/world/src/app-assembly.ts'
import { compileScene } from '../../../apps/world/src/core/scenes/compile.ts'
import { formGiven } from '../../../apps/world/src/core/scenes/components.ts'
import { createSceneStore } from '../../../apps/world/src/core/scenes/scene-store.ts'
import { createSceneRuntimeResolver } from '../../../apps/world/src/core/scenes/runtime-resolver.ts'
import { createDirectRoutingAdapter } from '../../../apps/world/src/routing/direct-adapter.ts'
import { builtinWorldStartup } from '../../../apps/world/src/builtin-startup.ts'
import { handleAgentsModuleApi } from '../../../apps/agents/src/api/workspace-module-api.ts'
import { asAIAgent } from '../../../apps/agents/src/agents/shared.ts'
import { effectiveAgentToolSelection } from '../../../apps/agents/src/agents/spawn.ts'
import { introspectAgentSurface } from '../../../apps/agents/src/diagnostics/surface-introspect.ts'
import { BUNDLED_ROOM_DEFINITIONS } from '../../../apps/agents/src/core/definitions/room-definition-catalog.ts'
import { createDeploymentRuntime } from '../../../apps/agents/src/core/deployment-runtime.ts'
import { messageFocus } from '../../../apps/agents/src/core/message-focus.ts'
import { createGetTimeTool, createPlaceResolveTool, createProductKnowledgeTools, createSampleChangesTool } from '../../../apps/agents/src/tools/built-in/index.ts'
import { createAgentsModuleState } from '../../../apps/agents/src/core/workspaces/module-state.ts'
import { loadSkills } from '../../../apps/agents/src/skills/loader.ts'
import {
  createWorkspaceRuntimeRegistry as createAgentsWorkspaceRuntimeRegistry,
  type WorkspaceRuntimeRegistry as AgentsWorkspaceRuntimeRegistry,
} from '../../../apps/agents/src/core/workspaces/runtime-registry.ts'
import { createWorkspaceHost } from '../../../apps/leitbild/src/host.ts'
import { createModuleGateway } from '../../../apps/leitbild/src/module-gateway.ts'
import { createWorkspaceHostServer } from '../../../apps/leitbild/src/server.ts'
import { createWorkspaceStore } from '../../../apps/leitbild/src/store.ts'

// What World starts with, as its src/index.ts takes it.
const { preparedScenes: builtinScenes, featuredDefinitions: builtinFeaturedSceneDefinitions } = builtinWorldStartup(worldPlugins)

type WorldRegistry = ReturnType<typeof createWorldWorkspaceRuntimeRegistry>
/** A session of a prepared scene in the one Workspace, made in process as World's scene requests make it. */
const sessionOf = async (registry: WorldRegistry, preparedId: string): Promise<string> =>
  (await registry.withRuntime(RESERVED_WORKSPACE.id, async runtime => await runtime.scenes.create({ preparedId }))).id

const cleanup: Array<() => Promise<void> | void> = []

afterEach(async () => {
  for (const operation of cleanup.splice(0).reverse()) await operation()
})

describe('Workspace Host with real Modules', () => {
  test('provisions real World and Agents Modules without stored Resource bindings', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'workspace-combined-world-'))
    const uiDir = await mkdtemp(join(tmpdir(), 'workspace-combined-ui-'))
    const leitbildHome = await mkdtemp(join(tmpdir(), 'workspace-combined-leitbild-'))
    const originalLeitbildHome = process.env.LEITBILD_HOME
    const originalProvider = process.env.PROVIDER
    const originalSeed = process.env.LEITBILD_SEED_WORKSPACE
    process.env.LEITBILD_HOME = leitbildHome
    process.env.PROVIDER = 'ollama'
    delete process.env.LEITBILD_SEED_WORKSPACE

    let leitbildRegistry: AgentsWorkspaceRuntimeRegistry | undefined
    cleanup.push(async () => {
      await leitbildRegistry?.shutdown()
      if (originalLeitbildHome === undefined) delete process.env.LEITBILD_HOME
      else process.env.LEITBILD_HOME = originalLeitbildHome
      if (originalProvider === undefined) delete process.env.PROVIDER
      else process.env.PROVIDER = originalProvider
      if (originalSeed === undefined) delete process.env.LEITBILD_SEED_WORKSPACE
      else process.env.LEITBILD_SEED_WORKSPACE = originalSeed
      await rm(leitbildHome, { recursive: true, force: true })
    })
    cleanup.push(() => rm(dataDir, { recursive: true, force: true }))
    cleanup.push(() => rm(uiDir, { recursive: true, force: true }))

    // The shipped World catalogue, assembled as src/index.ts does, with
    // straight-line routing instead of OSRM.
    const routing = createDirectRoutingAdapter()
    const worldAssembly = createWorldApplicationAssembly({ routing })
    const worldRegistry = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1,
      dataDir,
      moduleState: createWorldModuleState({ dataDir }),
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: worldAssembly.plugins }),
      preparedScenes: builtinScenes,
      compileScene: stored => compileScene(stored, worldAssembly.plugins, { routing }),
      runtimeAdapters: worldAssembly.runtimeAdapters,
    })
    const worldServer = createWorldServer({
      workspaces: worldRegistry,
      featuredDefinitions: builtinFeaturedSceneDefinitions,
      bindHost: '127.0.0.1',
      port: 0,
      uiDistPath: uiDir,
      mapArtifacts: { rootDir: join(dataDir, 'maps') },
    })
    cleanup.push(() => worldServer.stop())

    const leitbildState = createAgentsModuleState()
    const leitbildServer = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      async fetch(request) {
        if (!leitbildRegistry) return Response.json({ error: { code: 'runtime_unavailable' } }, { status: 503 })
        const url = new URL(request.url)
        return await handleAgentsModuleApi(request, url, { state: leitbildState, registry: leitbildRegistry })
          ?? new Response('Not found', { status: 404 })
      },
    })
    cleanup.push(() => leitbildServer.stop(true))

    const store = createWorkspaceStore(':memory:')
    cleanup.push(() => store.close())
    const host = createWorkspaceHost({
      store,
      modules: createModuleGateway({
        registrations: [
          moduleRegistrationSchema.parse({
            moduleId: 'world',
            internalBaseUrl: `http://127.0.0.1:${worldServer.port}`,
            manifestPath: '/.well-known/workspace-module',
          }),
          moduleRegistrationSchema.parse({
            moduleId: 'agents',
            internalBaseUrl: `http://127.0.0.1:${leitbildServer.port}`,
            manifestPath: '/.well-known/workspace-module',
          }),
        ],
      }),
    })
    const hostServer = createWorkspaceHostServer({ host, bindHost: '127.0.0.1', port: 0, manualPath: new URL('../../../apps/leitbild/manual/llms.txt', import.meta.url).pathname })
    cleanup.push(() => hostServer.stop(true))
    const baseUrl = `http://127.0.0.1:${hostServer.port}`

    const deployment = createDeploymentRuntime()
    await loadSkills(join(import.meta.dir, '../../../apps/agents/skills'), deployment.sharedSkillStore, deployment.sharedToolRegistry)
    deployment.sharedToolRegistry.registerAll(createProductKnowledgeTools())
    deployment.sharedToolRegistry.register(createPlaceResolveTool())
    deployment.sharedToolRegistry.register(createSampleChangesTool())
    deployment.sharedToolRegistry.register(createGetTimeTool())
    leitbildRegistry = createAgentsWorkspaceRuntimeRegistry({
      deployment,
      moduleState: leitbildState,
      workspaceHostUrl: baseUrl,
      idleMs: 1_000_000,
    })

    // Every session lives in the one Workspace the Host keeps.
    const workspace = await host.ensureReserved()
    expect(workspace.modules.map(module => [String(module.moduleId), module.status])).toEqual([
      ['agents', 'ready'],
      ['world', 'ready'],
    ])

    const capabilityCatalogResponse = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities`)
    expect(capabilityCatalogResponse.status).toBe(200)
    const capabilityIds = new Set((await capabilityCatalogResponse.json() as {
      capabilities: Array<{ id: string }>
    }).capabilities.map(capability => capability.id))
    expect(BUNDLED_ROOM_DEFINITIONS.map(definition => definition.id)).toEqual(['engineering-research', 'leitbild-assistant'])
    for (const definition of BUNDLED_ROOM_DEFINITIONS) {
      for (const agent of definition.room.agents) expect(agent).not.toHaveProperty('toolGrants')
    }
    expect(capabilityIds).toContain('agents.assistance.open')
    expect([...capabilityIds].filter(id => id.startsWith('world.perspective.') || id.startsWith('agents.perspective-room.'))).toEqual([])

    for (const path of ['perspective-assistant', 'perspective-view']) {
      expect((await fetch(`${baseUrl}/api/workspaces/${workspace.id}/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })).status).toBe(404)
    }

    const sceneId = await sessionOf(worldRegistry, 'halden-normal-operation')
    const agentsRuntime = await leitbildRegistry.getOrLoad(workspaceIdSchema.parse(workspace.id))
    expect(agentsRuntime.rooms.listAllRooms()).toHaveLength(0)
    expect(agentsRuntime.team.listByKind('ai')).toHaveLength(0)

    // Exercise the same discovery → Host broker → Agents Definition → Room
    // path as opening a scene in the browser, with both real Modules.
    const resources = workspaceResourceCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/resources`)).json()).resources
    const worldScene = resources.find(resource => resource.ref.type === 'world.scene' && resource.ref.id === sceneId)!
    const assistanceResponse = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/agents.assistance.open/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: {
          scope: { kind: 'resource', resource: worldScene.ref },
          title: worldScene.title,
          focusedSubjects: [worldScene.ref],
        },
        actor: { kind: 'human', id: 'operator', displayName: 'Operator' },
      }),
    })
    const assistanceBody: unknown = await assistanceResponse.json()
    if (assistanceResponse.status !== 200) throw new Error(`Expected HTTP 200, received ${assistanceResponse.status}: ${JSON.stringify(assistanceBody)}`)
    const sceneAssistantRef = (assistanceBody as { result: { resource: { id: string } } }).result.resource
    const sceneAssistantRoom = agentsRuntime.rooms.getRoom(sceneAssistantRef.id)!
    const assistant = sceneAssistantRoom.getParticipantIds().map(id => agentsRuntime.team.getAgent(id)).find(agent => agent?.kind === 'ai')!
    expect(sceneAssistantRoom.getParticipantIds()).toHaveLength(2)
    expect(JSON.stringify(asAIAgent(assistant)!.getConfig())).not.toContain(sceneId)
    const sceneAssistantContext = { callerId: assistant.id, callerName: assistant.name, roomId: sceneAssistantRef.id }
    const sceneAssistantDiscovery = await agentsRuntime.toolRegistry.get('workspace_explore')!.execute({ view: 'scope', moduleId: 'world' }, sceneAssistantContext)
    expect(sceneAssistantDiscovery).toMatchObject({ success: true, data: { scope: { kind: 'resource', resource: worldScene.ref } } })
    expect(await agentsRuntime.toolRegistry.get('workspace_call')!.execute({
      calls: [{ key: 'context', operationId: 'world.scene.context', target: { kind: 'resource', ref: worldScene.ref }, input: {} }],
    }, sceneAssistantContext)).toMatchObject({ success: true, data: { results: [{ key: 'context', success: true }] } })

    // A later what-if copy is a scene of its own, outside the Room scoped to
    // the original until the Room's scope is widened to the Workspace.
    const copyResponse = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.scene.copy/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: worldScene.ref, input: { name: 'Power complex · what-if' } }),
    })
    expect(copyResponse.status).toBe(200)
    const copyId = (await copyResponse.json() as { result: { id: string } }).result.id
    const refreshedResources = workspaceResourceCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/resources`)).json()).resources
    const copiedScene = refreshedResources.find(resource => resource.ref.type === 'world.scene' && resource.ref.id === copyId)!
    expect(copiedScene.links).toContainEqual({ rel: 'copy-of', ref: worldScene.ref })
    expect(agentsRuntime.rooms.listAllRooms()).toHaveLength(1)
    expect(agentsRuntime.team.listByKind('ai')).toHaveLength(1)
    const copyContext = () => agentsRuntime.toolRegistry.get('workspace_call')!.execute({
      calls: [{ key: 'copy-context', operationId: 'world.scene.context', target: { kind: 'resource', ref: copiedScene.ref }, input: {} }],
    }, sceneAssistantContext)
    expect(await copyContext()).toMatchObject({ success: true, data: { results: [{ key: 'copy-context', success: false, error: expect.stringContaining('target_out_of_scope') }] } })

    const roomRef = { workspaceId: workspace.id, moduleId: 'agents', type: 'agents.room', id: sceneAssistantRef.id }
    const setScope = (scope: unknown, expectedRevision: number) => fetch(
      `${baseUrl}/api/workspaces/${workspace.id}/capabilities/agents.room.scope.set/invoke`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resource: roomRef, input: { scope, expectedRevision }, actor: { kind: 'human', id: 'operator' } }),
      },
    )
    expect((await setScope({ kind: 'workspace' }, 0)).status).toBe(200)
    expect(await copyContext()).toMatchObject({ success: true, data: { results: [{ key: 'copy-context', success: true }] } })
    expect((await setScope({ kind: 'resource', resource: worldScene.ref }, 1)).status).toBe(200)
    expect(await agentsRuntime.toolRegistry.get('workspace_call')!.execute({
      calls: [{ key: 'describe', operationId: 'world.weather.describe', target: { kind: 'resource', ref: worldScene.ref }, input: {} }],
    }, sceneAssistantContext)).toMatchObject({ success: true, data: { results: [{ key: 'describe', success: true }] } })
    expect(await agentsRuntime.toolRegistry.get('workspace_call')!.execute({
      calls: [{ key: 'enable', operationId: 'world.weather.set-enabled', target: { kind: 'resource', ref: worldScene.ref }, input: { objectId: 'halden-shower', enabled: true } }],
    }, sceneAssistantContext)).toMatchObject({ success: true, data: { results: [{ key: 'enable', success: true }] } })

    // The Host launcher is only a generic Capability call. Agents owns the
    // reusable Room lifecycle and carries the current World Resource as
    // transient focus on the triggering message.
    const openAssistant = (prompt: string) => fetch(
      `${baseUrl}/api/workspaces/${workspace.id}/capabilities/agents.assistance.open/invoke`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { prompt, focusedSubjects: [worldScene.ref] },
          actor: { kind: 'human', id: 'operator', displayName: 'Operator' },
        }),
      },
    )
    const assistantResponse = await openAssistant('Explain this scene.')
    if (assistantResponse.status !== 200) throw new Error(await assistantResponse.text())
    expect(assistantResponse.status).toBe(200)
    const assistantRoomId = (await assistantResponse.json() as { result: { resource: { id: string }; reused: boolean } }).result.resource.id
    const assistantRoom = agentsRuntime.rooms.getRoom(assistantRoomId)!
    const assistantPrompt = assistantRoom.getRecent(10).find(message => message.content === 'Explain this scene.')!
    expect(messageFocus(assistantPrompt)).toEqual([worldScene.ref])
    const generalAssistant = assistantRoom.getParticipantIds()
      .map(id => agentsRuntime.team.getAgent(id))
      .find(agent => agent?.kind === 'ai')!
    const generalAssistantAI = asAIAgent(generalAssistant)!
    // A fresh Assistant has no task-total round quota; retained explicit settings are tested by the Module API suite.
    expect(generalAssistantAI.getMaxToolIterations()).toBeUndefined()
    expect(generalAssistantAI.getSkills()).toEqual(expect.arrayContaining(['engineering-advice', 'planning-advice']))
    expect(effectiveAgentToolSelection(generalAssistantAI.getConfig())).toEqual(expect.arrayContaining([
      'product_search',
      'product_read',
      'place_resolve',
      'sample_changes',
      'engineering_describe',
      'engineering_calculate',
      'engineering_run',
      'workspace_explore',
      'workspace_call',
    ]))
    await agentsRuntime.refreshAllAgentTools()
    const refreshedSurface = introspectAgentSurface(agentsRuntime, generalAssistant.name, assistantRoomId)
    expect(refreshedSurface).not.toHaveProperty('error')
    expect('tools' in refreshedSurface ? refreshedSurface.tools.map(tool => tool.name) : []).toEqual(expect.arrayContaining([
      'sample_changes',
      'engineering_describe',
      'engineering_calculate',
      'engineering_run',
      'workspace_explore',
      'workspace_call',
    ]))
    const reusedAssistantResponse = await openAssistant('What plugins are active?')
    expect(reusedAssistantResponse.status).toBe(200)
    expect((await reusedAssistantResponse.json() as { result: { resource: { workspaceId: string; moduleId: string; type: string; id: string }; uiPath: string; reused: boolean } }).result).toEqual({
      resource: { workspaceId: workspace.id, moduleId: 'agents', type: 'agents.room', id: assistantRoomId },
      uiPath: `/workspaces/${workspace.id}/agents?room=${assistantRoomId}`,
      reused: true,
    })
    expect(agentsRuntime.rooms.listAllRooms().filter(room => room.sourceDefinition?.id === 'leitbild-assistant')).toHaveLength(2)
    expect(agentsRuntime.rooms.getRoom(assistantRoomId)?.profile.scope).toEqual({ kind: 'workspace' })
    expect(agentsRuntime.rooms.getRoom(sceneAssistantRef.id)?.profile.scope).toEqual({ kind: 'resource', resource: worldScene.ref })

    const runtime = agentsRuntime
    const context = sceneAssistantContext
    const discover = runtime.toolRegistry.get('workspace_explore')
    const invoke = runtime.toolRegistry.get('workspace_call')
    expect(discover).toBeDefined()
    expect(invoke).toBeDefined()
    const discovered = await discover!.execute({ view: 'scope' }, context)
    expect(discovered.success).toBe(true)
    const currentScene = (discovered.data as {
      resources: Array<{
        target: { kind: 'resource'; ref: { workspaceId: string; moduleId: string; type: string; id: string } }
        summary: Array<{ key: string; kind: string; value: unknown }>
      }>
    }).resources.find(resource =>
      resource.target.ref.type === 'world.scene' && resource.target.ref.id === sceneId,
    )!
    expect(currentScene.target.ref.id).toBe(sceneId)
    expect(currentScene.summary.find(item => item.key === 'viewer-count')).toMatchObject({ kind: 'count', value: 0 })

    const invokeOne = async (call: Record<string, unknown>) => {
      const response = await invoke!.execute({ calls: [{ key: 'result', ...call }] }, context)
      if (!response.success) return response
      const result = (response.data as { results: Array<{ success: boolean; data?: unknown; error?: string; details?: unknown }> }).results[0]!
      return result.success
        ? { success: true as const, data: result.data }
        : { success: false as const, error: result.error, data: result.details }
    }

    const read = await invokeOne({
      operationId: 'world.scene.read',
      target: currentScene.target,
      input: {},
    })
    expect(read.success).toBe(true)
    expect((read.data as { id: string }).id).toBe(sceneId)

    // Real Agent tool → Host broker → World query and command, without any
    // model call or stored scene ID in the profile.
    const weatherPoint = { type: 'Point', coordinates: [11.41, 59.13] }
    const weatherRead = await invokeOne(
      { operationId: 'world.weather.sample-at-point', target: currentScene.target, input: { point: weatherPoint } },
    )
    expect(weatherRead.success).toBe(true)
    expect((weatherRead.data as { quality: { model: string } }).quality.model).toBe(
      'prescribed-atmosphere/heuristic-ground',
    )
    const intervention = await invokeOne(
      {
        operationId: 'world.weather.intervene-ground',
        target: currentScene.target,
        input: {
          area: {
            type: 'Polygon',
            coordinates: [
              [
                [11.38, 59.1],
                [11.44, 59.1],
                [11.44, 59.16],
                [11.38, 59.16],
                [11.38, 59.1],
              ],
            ],
          },
          surface: { ice: 0.8 },
        },
      },
    )
    expect(intervention).toMatchObject({ success: true })
    const afterWeather = await invokeOne(
      { operationId: 'world.weather.sample-at-point', target: currentScene.target, input: { point: weatherPoint } },
    )
    expect(afterWeather.success).toBe(true)
    expect((afterWeather.data as { state: { surface: { ice: number } } }).state.surface.ice).toBeCloseTo(0.8, 1)

    // A session of a Fieldwork scene: the open-mode supply-run, where every caller plays everything.
    // The Workspace-scoped Assistant discovers its tasks, asks for a
    // recommendation, sends it, sees the task served, and a second send of the
    // same unit is refused with the plugin's code and words.
    const supplySceneId = await sessionOf(worldRegistry, 'supply-run')
    const workspaceAssistantContext = { callerId: generalAssistant.id, callerName: generalAssistant.name, roomId: assistantRoomId }
    const supplyTarget = { kind: 'resource' as const, ref: { workspaceId: workspace.id, moduleId: 'world', type: 'world.scene', id: supplySceneId } }
    const onSupplyRun = async (operationId: string, input: unknown) => {
      const response = await invoke!.execute({ calls: [{ key: 'result', operationId, target: supplyTarget, input }] }, workspaceAssistantContext)
      expect(response.success).toBe(true)
      return (response.data as { results: Array<{ success: boolean; data?: unknown; error?: string }> }).results[0]!
    }
    const fieldworkConfiguration = await onSupplyRun('world.fieldwork.configuration', {})
    expect(fieldworkConfiguration).toMatchObject({ success: true, data: { revision: 0 } })
    expect((fieldworkConfiguration.data as { config: { taskTemplates: unknown[] } }).config.taskTemplates.length).toBeGreaterThan(0)
    const searchedTasks = await onSupplyRun('world.scene.objects.search', { pluginId: 'fieldwork', kind: 'incident' })
    expect(searchedTasks.success).toBe(true)
    const [taskId, otherTaskId] = (searchedTasks.data as { objects: Array<{ id: string }> }).objects.map(object => object.id)
    expect(taskId).toBeDefined()
    expect(otherTaskId).toBeDefined()
    const recommended = await onSupplyRun('world.fieldwork.recommend', { taskId })
    expect(recommended).toMatchObject({ success: true, data: { taskId, proposal: { covers: { covered: 1, needed: 1 } } } })
    const order = (recommended.data as { proposal: { order: { units: string[]; stops: unknown[] } } }).proposal.order
    const proposal = order.units
    expect(proposal.length).toBeGreaterThan(0)
    expect(await onSupplyRun('world.fieldwork.unit.order', order)).toMatchObject({ success: true, data: { ok: true } })
    expect(await onSupplyRun('world.fieldwork.recommend', { taskId })).toMatchObject({ success: true, data: { taskId, proposal: null } })
    const sentUnit = (await onSupplyRun('world.scene.objects.search', { pluginId: 'fieldwork', text: proposal[0] })).data as { objects: Array<{ id: string; status: string }> }
    const committedUnit = sentUnit.objects.find(object => object.id === proposal[0])
    expect(committedUnit).toBeDefined()
    expect(['mobilizing', 'en-route']).toContain(committedUnit!.status)
    expect(await onSupplyRun('world.fieldwork.unit.order', { units: proposal, stops: [{ taskId: otherTaskId }] }))
      .toMatchObject({ success: false, error: expect.stringContaining('when_required:') })

    // Human role exercises remain available; the ordinary AI path must still
    // refuse them rather than silently acquiring another side's picture.
    const roleSceneId = await sessionOf(worldRegistry, 'halden-border')
    const roleTarget = { kind: 'resource' as const, ref: { workspaceId: workspace.id, moduleId: 'world', type: 'world.scene', id: roleSceneId } }
    const roleRead = await invoke!.execute({ calls: [{ key: 'role-read', operationId: 'world.scene.read', target: roleTarget, input: {} }] }, workspaceAssistantContext)
    expect(roleRead).toMatchObject({ success: true, data: { results: [{ success: false, error: expect.stringContaining('ai_role_scene_unsupported') }] } })
    const retired = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.perspective.prepare/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: { ...roleTarget.ref, type: 'world.perspective', id: 'retired-unregistered' }, input: {} }),
    })
    expect(retired.status).toBe(404)
    expect((await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.scene.delete/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: roleTarget.ref, input: {} }),
    })).status).toBe(200)

    const deleteScene = await fetch(
      `${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.scene.delete/invoke`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resource: currentScene.target.ref, input: {} }),
      },
    )
    expect(deleteScene.status).toBe(200)
    expect(agentsRuntime.rooms.getRoom(sceneAssistantRef.id)).toBeDefined()
    const resourcesAfterDelete = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/resources`)
    expect(resourcesAfterDelete.status).toBe(200)
    expect((await resourcesAfterDelete.json() as {
      resources: Array<{ ref: { type: string; id: string } }>
    }).resources.some(resource => resource.ref.type === 'world.scene' && resource.ref.id === sceneId)).toBe(false)
  }, 120_000)

  test('starts a session of every featured demo and listed scene at its scene link\'s request', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'workspace-featured-world-'))
    const agentsHome = await mkdtemp(join(tmpdir(), 'workspace-featured-agents-'))
    const originalLeitbildHome = process.env.LEITBILD_HOME
    const originalProvider = process.env.PROVIDER
    process.env.LEITBILD_HOME = agentsHome
    process.env.PROVIDER = 'ollama'
    cleanup.push(async () => {
      if (originalLeitbildHome === undefined) delete process.env.LEITBILD_HOME
      else process.env.LEITBILD_HOME = originalLeitbildHome
      if (originalProvider === undefined) delete process.env.PROVIDER
      else process.env.PROVIDER = originalProvider
      await rm(agentsHome, { recursive: true, force: true })
      await rm(dataDir, { recursive: true, force: true })
    })

    // Every demo World features, and every scene it lists beside them, must start this way: a scene link's page asks
    // World for a session (`POST /api/scenes/<S>/sessions`), and it plays.
    const featuredDefinitions = builtinFeaturedSceneDefinitions
    expect(featuredDefinitions.definitions.length).toBeGreaterThan(0)
    expect(featuredDefinitions.listed.length).toBeGreaterThan(0)

    const routing = createDirectRoutingAdapter()
    const worldAssembly = createWorldApplicationAssembly({ routing })
    const worldRegistry = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1,
      dataDir,
      moduleState: createWorldModuleState({ dataDir }),
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: worldAssembly.plugins }),
      preparedScenes: builtinScenes,
      compileScene: stored => compileScene(stored, worldAssembly.plugins, { routing }),
      runtimeAdapters: worldAssembly.runtimeAdapters,
    })
    // Stop the started demos before their data directory goes.
    cleanup.push(() => worldRegistry.shutdown())
    const worldServer = createWorldServer({
      workspaces: worldRegistry,
      featuredDefinitions,
      bindHost: '127.0.0.1',
      port: 0,
      uiDistPath: dataDir,
      mapArtifacts: { rootDir: join(dataDir, 'maps') },
      sceneStore: createSceneStore({ dataDir, compileScene: stored => compileScene(stored, worldAssembly.plugins, { routing }), form: formGiven(worldAssembly.plugins), preparedScenes: builtinScenes }),
    })
    cleanup.push(() => worldServer.stop())
    const agentsState = createAgentsModuleState()
    const agentsRegistry = createAgentsWorkspaceRuntimeRegistry({ deployment: createDeploymentRuntime(), moduleState: agentsState, idleMs: 1_000_000 })
    cleanup.push(() => agentsRegistry.shutdown())
    const agentsServer = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      async fetch(request) {
        return await handleAgentsModuleApi(request, new URL(request.url), { state: agentsState, registry: agentsRegistry })
          ?? new Response('Not found', { status: 404 })
      },
    })
    cleanup.push(() => agentsServer.stop(true))
    const store = createWorkspaceStore(':memory:')
    cleanup.push(() => store.close())
    const host = createWorkspaceHost({
      store,
      modules: createModuleGateway({
        registrations: [
          moduleRegistrationSchema.parse({ moduleId: 'world', internalBaseUrl: `http://127.0.0.1:${worldServer.port}`, manifestPath: '/.well-known/workspace-module' }),
          moduleRegistrationSchema.parse({ moduleId: 'agents', internalBaseUrl: `http://127.0.0.1:${agentsServer.port}`, manifestPath: '/.well-known/workspace-module' }),
        ],
        // Starting four detailed plants and the national grid takes a few
        // seconds; on a busy shared test machine it can pass the 30 s default.
        requestTimeoutMs: 120_000,
      }),
    })
    const hostServer = createWorkspaceHostServer({ host, bindHost: '127.0.0.1', port: 0, manualPath: new URL('../../../apps/leitbild/manual/llms.txt', import.meta.url).pathname })
    cleanup.push(() => hostServer.stop(true))
    const baseUrl = `http://127.0.0.1:${hostServer.port}`

    // 1. The catalogue answers before any Workspace exists and wakes none.
    const catalog = featuredDefinitionCatalogSchema.parse(await (await fetch(`${baseUrl}/api/featured-definitions`)).json())
    expect(catalog.modules.map(outcome => [String(outcome.moduleId), outcome.status])).toEqual([['world', 'ready'], ['agents', 'ready']])
    expect(catalog.definitions).toEqual(featuredDefinitions.definitions)
    expect(catalog.listed).toEqual(featuredDefinitions.listed)
    expect(host.list()).toEqual([])
    expect(await worldRegistry.list()).toEqual([])

    // The Host keeps the one Workspace every session lives in.
    await host.ensureReserved()
    for (const featured of [...catalog.definitions, ...catalog.listed]) {
      // 2. The scene link's one request: a session, playing.
      const opened = await fetch(`http://127.0.0.1:${worldServer.port}/api/scenes/${encodeURIComponent(featured.definition.id)}/sessions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
      expect(opened.status, featured.definition.id).toBe(201)
      const sceneId = ((await opened.json()) as { session: string }).session

      // 3. The scene plays immediately or as soon as its first player takes a role.
      const { scenes: registry } = await worldRegistry.getOrLoad(RESERVED_WORKSPACE.id)
      const runtime = await registry.load(sceneIdSchema.parse(sceneId))
      if (registry.loadedCompiledScene(runtime.id).roles?.length) {
        expect(runtime.snapshot().clock?.paused).toBe(true)
        await registry.screenJoined(runtime.id)
      }
      expect(runtime.snapshot().clock?.paused, featured.definition.id).toBe(false)

      // 4. The session is in the one Workspace, through the Host.
      const resources = workspaceResourceCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${RESERVED_WORKSPACE.id}/resources?moduleId=world`)).json())
      expect(resources.resources.some(resource => resource.ref.type === 'world.scene' && resource.ref.id === sceneId)).toBe(true)
    }
  }, 300_000)

  test('says which Workspaces have simulations running, from the real Modules through the Host, until they are paused', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'workspace-activity-world-'))
    const agentsHome = await mkdtemp(join(tmpdir(), 'workspace-activity-agents-'))
    const originalLeitbildHome = process.env.LEITBILD_HOME
    const originalProvider = process.env.PROVIDER
    process.env.LEITBILD_HOME = agentsHome
    process.env.PROVIDER = 'ollama'
    cleanup.push(async () => {
      if (originalLeitbildHome === undefined) delete process.env.LEITBILD_HOME
      else process.env.LEITBILD_HOME = originalLeitbildHome
      if (originalProvider === undefined) delete process.env.PROVIDER
      else process.env.PROVIDER = originalProvider
      await rm(agentsHome, { recursive: true, force: true })
      await rm(dataDir, { recursive: true, force: true })
    })

    const routing = createDirectRoutingAdapter()
    const worldAssembly = createWorldApplicationAssembly({ routing })
    const worldRegistry = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1,
      dataDir,
      moduleState: createWorldModuleState({ dataDir }),
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: worldAssembly.plugins }),
      preparedScenes: builtinScenes,
      compileScene: stored => compileScene(stored, worldAssembly.plugins, { routing }),
      runtimeAdapters: worldAssembly.runtimeAdapters,
    })
    cleanup.push(() => worldRegistry.shutdown())
    const worldServer = createWorldServer({
      workspaces: worldRegistry,
      featuredDefinitions: builtinFeaturedSceneDefinitions,
      bindHost: '127.0.0.1',
      port: 0,
      uiDistPath: dataDir,
      mapArtifacts: { rootDir: join(dataDir, 'maps') },
    })
    cleanup.push(() => worldServer.stop())
    const agentsState = createAgentsModuleState()
    const agentsRegistry = createAgentsWorkspaceRuntimeRegistry({ deployment: createDeploymentRuntime(), moduleState: agentsState, idleMs: 1_000_000 })
    cleanup.push(() => agentsRegistry.shutdown())
    const agentsServer = Bun.serve({
      hostname: '127.0.0.1',
      port: 0,
      async fetch(request) {
        return await handleAgentsModuleApi(request, new URL(request.url), { state: agentsState, registry: agentsRegistry })
          ?? new Response('Not found', { status: 404 })
      },
    })
    cleanup.push(() => agentsServer.stop(true))
    const store = createWorkspaceStore(':memory:')
    cleanup.push(() => store.close())
    const host = createWorkspaceHost({
      store,
      modules: createModuleGateway({
        registrations: [
          moduleRegistrationSchema.parse({ moduleId: 'world', internalBaseUrl: `http://127.0.0.1:${worldServer.port}`, manifestPath: '/.well-known/workspace-module' }),
          moduleRegistrationSchema.parse({ moduleId: 'agents', internalBaseUrl: `http://127.0.0.1:${agentsServer.port}`, manifestPath: '/.well-known/workspace-module' }),
        ],
      }),
    })
    const hostServer = createWorkspaceHostServer({ host, bindHost: '127.0.0.1', port: 0, manualPath: new URL('../../../apps/leitbild/manual/llms.txt', import.meta.url).pathname })
    cleanup.push(() => hostServer.stop(true))
    const baseUrl = `http://127.0.0.1:${hostServer.port}`
    const activityOf = async (workspaceId: string) => {
      const response = await fetch(`${baseUrl}/api/workspace-activity`)
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-store')
      const catalog = workspaceActivityCatalogSchema.parse(await response.json())
      expect(catalog.modules).toEqual([{ moduleId: 'world', status: 'ready' }, { moduleId: 'agents', status: 'ready' }] as never)
      return catalog.workspaces.find(workspace => workspace.workspaceId === workspaceId)?.items.map(item => ({ ...item, moduleId: String(item.moduleId) }))
    }

    const workspace = await host.ensureReserved()
    expect(await activityOf(workspace.id)).toBeUndefined()

    // A session of a scene starts in the one Workspace.
    const sceneId = await sessionOf(worldRegistry, 'supply-run')
    expect(await activityOf(workspace.id)).toEqual([
      { moduleId: 'world', key: 'simulations', label: '1 simulation', count: 1, active: false },
    ])

    // Guided exercises wait for an explicit shared-clock start.
    const resources = workspaceResourceCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/resources?moduleId=world`)).json())
    const scene = resources.resources.find(resource => resource.ref.type === 'world.scene' && resource.ref.id === sceneId)!
    expect(scene.capabilityIds.map(String)).toContain('world.scene.execution.set')
    const playing = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.scene.execution.set/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: scene.ref, input: { playback: 'playing' }, actor: { kind: 'human' } }),
    })
    expect(playing.status).toBe(200)
    expect(await activityOf(workspace.id)).toEqual([
      { moduleId: 'world', key: 'simulations-running', label: '1 simulation running', count: 1, active: true },
      { moduleId: 'world', key: 'simulations', label: '1 simulation', count: 1, active: false },
    ])

    // Paused through the scene's own published Capability, it is stored but no longer running.
    const paused = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.scene.execution.set/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: scene.ref, input: { playback: 'paused' }, actor: { kind: 'human' } }),
    })
    expect(paused.status).toBe(200)
    expect(await activityOf(workspace.id)).toEqual([{ moduleId: 'world', key: 'simulations', label: '1 simulation', count: 1, active: false }])
  }, 120_000)
})
