import { accessContextSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { objectIdSchema, type ActorId } from '../src/core/model/index.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { fixtureObservationIds, fixturePlugin } from './fixtures/fixture-plugin.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { createFixturePluginRuntimeAdapter } from './fixtures/fixture-runtime.ts'
import { compileWithRolePlugins, createRoleSceneRegistry, createRoleSceneWorkspaces, sidedNames, sidedScene } from './fixtures/role-scenes.ts'

// T25 (public half) and T06 for the observation port (plan v3.1 Appendix F, R10): a plugin's observation
// Capabilities are World's own, never in a catalog or on the public path, and World reads them only as the
// original caller, so that caller's role and picture apply.

const person: Actor = { id: 'actor:human:observer' as ActorId, label: 'Observer', role: 'operator' }
const ai: Actor = { id: 'actor:ai:assistant' as ActorId, label: 'Assistant', role: 'ai_agent' }
const unitOne = objectIdSchema.parse('unit-one')
const cleanups: Array<() => Promise<void>> = []
afterAll(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const roleRegistry = async (extra: ReadonlyArray<StoredScene> = []): Promise<SceneRegistry> => {
  const registry = await createRoleSceneRegistry(extra)
  cleanups.push(async () => { await registry.shutdown() })
  return registry
}
const codeOf = (entry: unknown): string | undefined => (entry as { refused?: { code: string } }).refused?.code

describe('T25: observation Capabilities are World\'s own', () => {
  test('no catalog lists them and neither the broker nor the scene serves them to a caller', async () => {
    const { workspaces, dataDir } = await createRoleSceneWorkspaces()
    cleanups.push(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
    const workspaceId = newWorkspaceId() as WorkspaceId
    const call = async (path: string, init?: RequestInit) => {
      const request = new Request(`http://world.test${path}`, init)
      const response = (await handleWorldModuleApi(request, new URL(request.url), workspaces as WorldWorkspaceRuntimeRegistry))!
      return { status: response.status, body: await response.json() as any }
    }
    await call(`/internal/workspaces/${workspaceId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId }) })
    const scenes = workspaces.getLoaded(workspaceId)!.scenes
    const scene = await scenes.create({ preparedId: 'open-scene' })
    const ids = Object.values(fixtureObservationIds)
    const catalog = (await call(`/internal/workspaces/${workspaceId}/capabilities`)).body.capabilities.map((entry: { id: string }) => entry.id)
    expect(catalog).toContain('world.fixture.state')
    expect(catalog.filter((id: string) => ids.includes(id as never))).toEqual([])
    expect(scene.capabilities().capabilities.map(entry => entry.id).filter(id => ids.includes(id as never))).toEqual([])
    expect((await scenes.summary(scene.id)).activeCapabilityIds.filter(id => ids.includes(id as never))).toEqual([])
    for (const kind of ['ai', 'human'] as const) {
      const access = accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind, id: `${kind}-caller` } })
      const refused = await call(`/internal/workspaces/${workspaceId}/capabilities/${fixtureObservationIds.read}/invoke`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, capabilityId: fixtureObservationIds.read, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene.id }, input: { refs: ['unit-one#speed'] }, access }),
      })
      expect([refused.status, refused.body.error.code]).toEqual([404, 'capability_not_found'])
    }
    await expect(scene.invokeCapability(person, { capabilityId: fixtureObservationIds.read, input: { refs: ['unit-one#speed'] } }))
      .rejects.toMatchObject({ code: 'capability_not_public' })
  })
})

describe('the observation port', () => {
  test('reads declarations, values and topology as the caller; warm calls come back unchanged from the plugin', async () => {
    const scene = await (await roleRegistry()).create({ preparedId: 'open-scene' })
    const port = scene.observations(person)
    const [declared, task, missing] = await port.declarations([unitOne, objectIdSchema.parse('task-one'), objectIdSchema.parse('none')])
    expect(declared).toMatchObject({ objectId: 'unit-one', revision: 'fixture-observation-1' })
    expect((declared as { observables: Array<{ ref: string }> }).observables.map(observable => observable.ref)).toEqual(['unit-one#speed', 'unit-one#status'])
    expect([codeOf(task), codeOf(missing)]).toEqual(['not_observed', 'unknown_object'])
    expect((await port.declarations([unitOne]))[0]).toBe(declared)

    const read = await port.read({ refs: ['unit-one#speed', 'unit-one#odometer', 'unit-two#status'] })
    expect(read.observations.map(observation => [observation.ref, observation.clock])).toEqual([['unit-one#speed', 'simulation'], ['unit-two#status', 'simulation']])
    expect([read.unknown, read.refused]).toEqual([['unit-one#odometer'], []])
    // One the port refuses takes nothing from the others.
    const partly = await port.read({ refs: ['unit-one#speed', 'task-one#priority', 'none#speed'] })
    expect([partly.observations.map(observation => observation.ref), partly.refused.map(entry => [entry.objectId, codeOf(entry)] as unknown[])]).toEqual([['unit-one#speed'], [['task-one', 'not_observed'], ['none', 'unknown_object']]])
    const lead = await port.read({ leads: [{ objectId: unitOne, count: 1 }] })
    expect([lead.observations.map(observation => observation.ref), lead.leads]).toEqual([['unit-one#speed'], [['unit-one#speed']]])

    const graph = await port.topology(unitOne)
    expect(graph).toMatchObject({ objectId: 'unit-one', family: 'flow' })
    expect(await port.topology(unitOne)).toBe(graph)
    expect(codeOf(await port.topology(objectIdSchema.parse('task-one')))).toBe('not_observed')
    // The cache is the scene's: another caller's warm call still runs, and gets the same validated graph.
    expect(await scene.observations(ai).topology(unitOne)).toBe(graph)
  })
})

describe('T06: the port reads only what its caller may', () => {
  test('the AI is refused in a scene that declares roles', async () => {
    const scene = await (await roleRegistry()).create({ preparedId: 'role-scene' })
    expect(codeOf((await scene.observations(ai).declarations([unitOne]))[0])).toBe('ai_role_scene_unsupported')
    expect(codeOf(await scene.observations(ai).topology(unitOne))).toBe('ai_role_scene_unsupported')
  })

  test('a side view reads observations only of role-aware plugins, and those answer within its picture', async () => {
    const nonce = crypto.randomUUID().slice(0, 8)
    const names = sidedNames(nonce)
    const red: Actor = { id: 'actor:human:red' as ActorId, label: 'Red lead', role: 'operator', roleIds: ['red-lead'] }
    const redUnit = objectIdSchema.parse(names.redUnit.id)
    // Role-aware: the red lead reads its own unit.
    const aware = await (await roleRegistry([sidedScene(nonce)])).create({ preparedId: 'sided-scene' })
    expect((await aware.observations(red).declarations([redUnit]))[0]).toMatchObject({ objectId: redUnit })
    // The same scene on a plugin that never accepted the role obligations: refused before it reaches the plugin.
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-observation-side-'))
    const registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1,
      dataDir, workspaceId: newWorkspaceId(),
      sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: [fixturePlugin] }),
      preparedScenes: [sidedScene(nonce)],
      compileScene: stored => compileWithRolePlugins(stored),
      runtimeAdapters: [createFixturePluginRuntimeAdapter()],
    })
    cleanups.push(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
    const unaware: SceneRuntime = await registry.create({ preparedId: 'sided-scene' })
    expect(codeOf((await unaware.observations(red).declarations([redUnit]))[0])).toBe('role_view_not_supported')
    expect(codeOf((await unaware.observations(red).read({ refs: [`${redUnit}#speed`] })).refused[0])).toBe('role_view_not_supported')
  })
})
