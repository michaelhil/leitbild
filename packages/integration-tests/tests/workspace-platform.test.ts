import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  featuredDefinitionCatalogSchema,
  moduleRegistrationSchema,
  workspaceCapabilityCatalogSchema,
  workspaceDefinitionCatalogSchema,
  workspaceActivityCatalogSchema,
  workspaceIdSchema,
  workspaceResourceCatalogSchema,
  workspaceSchema,
} from '@leitbild/contracts'
import { simulationRunIdSchema } from '../../../apps/world/src/core/model/index.ts'
import { createServer as createWorldServer } from '../../../apps/world/src/core/api/server.ts'
import { createWorldModuleState } from '../../../apps/world/src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../../../apps/world/src/core/workspaces/runtime-registry.ts'
import { createWorldApplicationAssembly, worldPacks } from '../../../apps/world/src/app-assembly.ts'
import { scenarioAuthoringCatalogFor } from '../../../apps/world/src/core/scenarios/authoring.ts'
import { compileScene } from '../../../apps/world/src/core/scenes/compile.ts'
import { createScenarioRuntimeResolver } from '../../../apps/world/src/core/scenarios/runtime-resolver.ts'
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
import { cardCapability } from '../../../apps/leitbild/src/ui/card-actions.ts'
import { createModuleGateway } from '../../../apps/leitbild/src/module-gateway.ts'
import { createWorkspaceHostServer } from '../../../apps/leitbild/src/server.ts'
import { createWorkspaceStore } from '../../../apps/leitbild/src/store.ts'

// What World starts with, as its src/index.ts takes it.
const { scenarioDefinitions: builtinScenarioDefinitions, featuredDefinitions: builtinFeaturedScenarioDefinitions } = builtinWorldStartup(worldPacks)

const cleanup: Array<() => Promise<void> | void> = []

afterEach(async () => {
  for (const operation of cleanup.splice(0).reverse()) await operation()
})

describe('Workspace Host with real Modules', () => {
  test('starts every featured demo and listed scenario in a new Workspace through that Workspace\'s own Definition and primary Capability', async () => {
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

    // Every demo World features, and every scenario it lists beside them, must start this way.
    const featuredDefinitions = builtinFeaturedScenarioDefinitions
    expect(featuredDefinitions.definitions.length).toBeGreaterThan(0)
    expect(featuredDefinitions.listed.length).toBeGreaterThan(0)

    const routing = createDirectRoutingAdapter()
    const worldAssembly = createWorldApplicationAssembly({ routing })
    const worldRegistry = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1,
      dataDir,
      moduleState: createWorldModuleState({ dataDir }),
      scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: worldAssembly.packs }),
      scenarioDefinitions: builtinScenarioDefinitions,
      compileScene: stored => compileScene(stored, worldAssembly.packs, { routing }),
      scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(worldAssembly.packs),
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
    const hostServer = createWorkspaceHostServer({ host, bindHost: '127.0.0.1', port: 0 })
    cleanup.push(() => hostServer.stop(true))
    const baseUrl = `http://127.0.0.1:${hostServer.port}`

    // 1. The catalogue answers before any Workspace exists and wakes none.
    const catalog = featuredDefinitionCatalogSchema.parse(await (await fetch(`${baseUrl}/api/featured-definitions`)).json())
    expect(catalog.modules.map(outcome => [String(outcome.moduleId), outcome.status])).toEqual([['world', 'ready'], ['agents', 'ready']])
    expect(catalog.definitions).toEqual(featuredDefinitions.definitions)
    expect(catalog.listed).toEqual(featuredDefinitions.listed)
    expect(host.list()).toEqual([])
    expect(await worldRegistry.list()).toEqual([])

    for (const featured of [...catalog.definitions, ...catalog.listed]) {
      // 2. A new Workspace, with every core Module ready.
      const created = await fetch(`${baseUrl}/api/workspaces`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'New Workspace' }),
      })
      expect(created.status).toBe(201)
      const workspace = workspaceSchema.parse((await created.json() as { workspace: unknown }).workspace)
      expect(workspace.modules.every(state => state.status === 'ready')).toBe(true)

      // 3. That Workspace's own Definition, matched by identity and exact revision.
      const moduleId = featured.definition.moduleId
      const definitions = workspaceDefinitionCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/definitions?moduleId=${moduleId}`)).json())
      const capabilities = workspaceCapabilityCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities?moduleId=${moduleId}`)).json())
      const descriptor = definitions.definitions.find(definition =>
        definition.ref.moduleId === moduleId && definition.ref.type === featured.definition.type && definition.ref.id === featured.definition.id)
      expect(descriptor?.currentRevisionId).toBe(featured.revisionId)

      // 4. Its published primary Capability, never a guessed id.
      const primary = cardCapability(descriptor!, 'primary', capabilities.capabilities)
      expect(primary).toBeDefined()
      const invoked = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/${primary!.id}/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ definition: { ...descriptor!.ref, revisionId: featured.revisionId }, input: { playback: 'playing' }, actor: { kind: 'human' } }),
      })
      expect(invoked.status).toBe(200)
      const runId = (await invoked.json() as { result: { id: string } }).result.id

      // 5. The Run plays immediately or as soon as its first player takes a role.
      const { simulationRuns: registry } = await worldRegistry.getOrLoad(workspace.id)
      const runtime = await registry.load(simulationRunIdSchema.parse(runId))
      if (registry.loadedCompiledScenario(runtime.id).roles?.length) {
        expect(runtime.snapshot().clock?.paused).toBe(true)
        await registry.screenJoined(runtime.id)
      }
      expect(runtime.snapshot().clock?.paused, featured.definition.id).toBe(false)

      // 6. The Run exists in that Workspace.
      const resources = workspaceResourceCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/resources?moduleId=${moduleId}`)).json())
      expect(resources.resources.some(resource => resource.ref.type === 'world.simulation-run' && resource.ref.id === runId)).toBe(true)
    }
  }, 300_000)

  test('says which Workspaces have simulations running, from the real Modules through the Host, until they are paused or deleted', async () => {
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
      scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: worldAssembly.packs }),
      scenarioDefinitions: builtinScenarioDefinitions,
      compileScene: stored => compileScene(stored, worldAssembly.packs, { routing }),
      scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(worldAssembly.packs),
      runtimeAdapters: worldAssembly.runtimeAdapters,
    })
    cleanup.push(() => worldRegistry.shutdown())
    const worldServer = createWorldServer({
      workspaces: worldRegistry,
      featuredDefinitions: builtinFeaturedScenarioDefinitions,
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
    const hostServer = createWorkspaceHostServer({ host, bindHost: '127.0.0.1', port: 0 })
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

    const created = await fetch(`${baseUrl}/api/workspaces`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Activity' }),
    })
    expect(created.status).toBe(201)
    const workspace = workspaceSchema.parse((await created.json() as { workspace: unknown }).workspace)
    expect(await activityOf(workspace.id)).toBeUndefined()

    // A Run starts through the scenario's own published primary Capability.
    const definitions = workspaceDefinitionCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/definitions?moduleId=world`)).json())
    const capabilities = workspaceCapabilityCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities?moduleId=world`)).json())
    const scenario = definitions.definitions.find(definition => definition.ref.type === 'world.scenario' && definition.ref.id === 'supply-run')!
    const start = cardCapability(scenario, 'primary', capabilities.capabilities)!
    const started = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/${start.id}/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ definition: { ...scenario.ref, revisionId: scenario.currentRevisionId }, input: {}, actor: { kind: 'human' } }),
    })
    expect(started.status).toBe(200)
    const runId = (await started.json() as { result: { id: string } }).result.id
    expect(await activityOf(workspace.id)).toEqual([
      { moduleId: 'world', key: 'simulations', label: '1 simulation', count: 1, active: false },
    ])

    // Guided exercises wait for an explicit shared-clock start.
    const resources = workspaceResourceCatalogSchema.parse(await (await fetch(`${baseUrl}/api/workspaces/${workspace.id}/resources?moduleId=world`)).json())
    const run = resources.resources.find(resource => resource.ref.type === 'world.simulation-run' && resource.ref.id === runId)!
    expect(run.capabilityIds.map(String)).toContain('world.simulation-run.execution.set')
    const playing = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.simulation-run.execution.set/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: run.ref, input: { playback: 'playing' }, actor: { kind: 'human' } }),
    })
    expect(playing.status).toBe(200)
    expect(await activityOf(workspace.id)).toEqual([
      { moduleId: 'world', key: 'simulations-running', label: '1 simulation running', count: 1, active: true },
      { moduleId: 'world', key: 'simulations', label: '1 simulation', count: 1, active: false },
    ])

    // Paused through the Run's own published Capability, it is stored but no longer running.
    const paused = await fetch(`${baseUrl}/api/workspaces/${workspace.id}/capabilities/world.simulation-run.execution.set/invoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resource: run.ref, input: { playback: 'paused' }, actor: { kind: 'human' } }),
    })
    expect(paused.status).toBe(200)
    expect(await activityOf(workspace.id)).toEqual([{ moduleId: 'world', key: 'simulations', label: '1 simulation', count: 1, active: false }])

    // Deleted, the Workspace and what it held are gone from the answer.
    expect((await fetch(`${baseUrl}/api/workspaces/${workspace.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(await activityOf(workspace.id)).toBeUndefined()
    expect(await worldRegistry.list()).toEqual([])
  }, 120_000)
})
