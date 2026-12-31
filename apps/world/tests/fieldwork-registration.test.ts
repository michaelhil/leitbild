import { afterEach, describe, expect, test } from 'bun:test'
import { rm } from 'node:fs/promises'
import { accessContextSchema, moduleResourceCollectionSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import type { SceneId } from '../src/core/model/index.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { fieldworkCommandIds, fieldworkQueryIds } from '../src/plugins/fieldwork/capabilities.ts'
import { low, templates, types } from '../src/plugins/fieldwork/fixtures/engine-harness.ts'
import { groupScene, groups } from '../src/plugins/fieldwork/fixtures/groups-scene.ts'
import { engineSceneWith, lonLat, taskItem, unitItem } from '../src/plugins/fieldwork/fixtures/scene-harness.ts'
import { fieldworkPluginId, fieldworkRuntimeId } from '../src/engines/dispatch/laws/ids.ts'
import type { RoutingAdapter } from '../src/routing/protocol.ts'
import { createRoleSceneWorkspaces, roleScenePlugins } from './fixtures/role-scenes.ts'
import { sceneWith } from './fixtures/scene.ts'

/**
 * Fieldwork as production registers it: the application
 * assembly hands it the same routing every road plugin gets, a routing outage
 * reaches the caller as a refusal and never as a straight line, and a scene
 * whose Definition declares only a Controller and groups publishes its roles
 * in the scene's catalog summary, which the Host reads to leave the scene
 * Assistant out.
 */

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

/** A router that is down: every call fails, and each is counted. */
const offlineRouting = () => {
  const calls = { route: 0, table: 0 }
  const routing: RoutingAdapter = {
    id: 'offline',
    route: async () => { calls.route += 1; throw new Error('Router offline') },
    table: async () => { calls.table += 1; throw new Error('Router offline') },
  }
  return { routing, calls }
}

// Its unit types and templates are the engine scene's, kept as the scene's own settings.
const openScene = engineSceneWith({ ...unitItem('c1', types.roadCarrier, lonLat(0)), ...taskItem('low1', templates.load, lonLat(0.01), { [low]: 1 }) }, { id: 'fieldwork-registered-open' })

/** Groups and a Controller, and no other declared role: every operator role is derived from a group. */
const groupsOnlyScene = sceneWith(groupScene, { id: 'fieldwork-groups-only', roles: { control: { label: 'Control', class: 'controller', sees: 'all' } } })

const setup = async (routing: RoutingAdapter): Promise<{ readonly workspaces: WorldWorkspaceRuntimeRegistry; readonly workspaceId: WorkspaceId }> => {
  const assembly = createWorldApplicationAssembly({ routing })
  const fieldwork = assembly.plugins.find(plugin => plugin.descriptor.id === fieldworkPluginId)
  const adapter = assembly.runtimeAdapters.find(candidate => candidate.id === fieldworkRuntimeId)
  if (fieldwork === undefined || adapter === undefined) throw new Error('The World application assembly does not register Fieldwork')
  const { workspaces, dataDir } = await createRoleSceneWorkspaces([...roleScenePlugins, fieldwork], [openScene, groupsOnlyScene], [adapter])
  cleanups.push(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  const workspaceId = newWorkspaceId()
  await workspaces.provision(workspaceId)
  return { workspaces, workspaceId }
}

const call = async <T>(workspaces: WorldWorkspaceRuntimeRegistry, path: string, init?: RequestInit): Promise<{ readonly status: number; readonly body: T }> => {
  const request = new Request(`http://world.test${path}`, init)
  const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
  if (!response) throw new Error(`Module route did not handle ${path}`)
  return { status: response.status, body: await response.json() as T }
}

const invoke = async <T>(workspaces: WorldWorkspaceRuntimeRegistry, workspaceId: WorkspaceId, scene: SceneId, capabilityId: string, input: unknown) =>
  await call<T>(workspaces, `/internal/workspaces/${workspaceId}/capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspaceId,
      capabilityId,
      input,
      resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene },
      access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: 'human', id: 'registration-test-person' } }),
    }),
  })

const createScene = async (workspaces: WorldWorkspaceRuntimeRegistry, workspaceId: WorkspaceId, preparedId: string): Promise<SceneId> =>
  await workspaces.withRuntime(workspaceId, async runtime => (await runtime.scenes.create({ preparedId })).id)

describe('Fieldwork registered in the World application assembly', () => {
  test('it is registered with its runtime adapter', () => {
    const assembly = createWorldApplicationAssembly({ routing: offlineRouting().routing })
    expect(assembly.plugins.map(plugin => plugin.descriptor.id)).toContain(fieldworkPluginId)
    expect(assembly.runtimeAdapters.map(adapter => String(adapter.id))).toContain(fieldworkRuntimeId)
  })

  test('a road send goes to the assembly\'s router, and an outage is refused routing_unavailable, never sent in a straight line', async () => {
    const { routing, calls } = offlineRouting()
    const { workspaces, workspaceId } = await setup(routing)
    const scene = await createScene(workspaces, workspaceId, openScene.arranged.id)
    const sent = await invoke<unknown>(workspaces, workspaceId, scene, fieldworkCommandIds.order, { units: ['c1'], stops: [{ taskId: 'low1' }] })
    expect(sent).toEqual({ status: 409, body: { error: { code: 'routing_unavailable', message: 'routing_unavailable: No route for C1: Router offline' } } })
    expect(calls.route).toBe(1)
    const recommended = await invoke<{ result: { proposal: { units: ReadonlyArray<{ unitId: string; eta: { kind: string; reason?: string } }> } | null } }>(workspaces, workspaceId, scene, fieldworkQueryIds.recommend, { taskId: 'low1' })
    expect(recommended.status).toBe(200)
    expect(recommended.body.result.proposal?.units).toMatchObject([{ unitId: 'c1', eta: { kind: 'unavailable', reason: 'routing_unavailable: ETA unavailable: Router offline' } }])
    expect(calls.table).toBe(1)
  })

  test('a scene whose Definition declares only a Controller and groups publishes its derived roles in its summary', async () => {
    const { workspaces, workspaceId } = await setup(offlineRouting().routing)
    const grouped = await createScene(workspaces, workspaceId, groupsOnlyScene.arranged.id)
    const open = await createScene(workspaces, workspaceId, openScene.arranged.id)
    const { resources } = moduleResourceCollectionSchema.parse((await call(workspaces, `/internal/workspaces/${workspaceId}/resources`)).body)
    const summaryOf = (scene: SceneId) => resources.find(resource => resource.ref.type === 'world.scene' && String(resource.ref.id) === scene)!.summary
    expect(summaryOf(grouped)).toContainEqual({ key: 'roles', label: 'Roles', kind: 'count', value: 1 + Object.keys(groups).length })
    expect(summaryOf(open).some(item => item.key === 'roles')).toBe(false)
  })
})
