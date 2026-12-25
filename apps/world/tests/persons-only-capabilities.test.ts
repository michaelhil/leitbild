import { accessContextSchema, newRequestId, newWorkspaceId, type ActorContext, type WorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { rm } from 'node:fs/promises'
import { z } from 'zod'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { commandResultSchema, nowIso, type ActorId } from '../src/core/model/index.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import { createOpenAccessContext } from '../src/core/workspaces/request-context.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { defineSimulationCommandCapability, defineSimulationQueryCapability } from '../src/simulation/capabilities.ts'
import type { PluginRuntimeAdapter } from '../src/simulation/protocol.ts'
import { createFixturePluginRuntimeAdapter } from './fixtures/fixture-runtime.ts'
import { createRoleSceneWorkspaces, roleScenePlugins } from './fixtures/role-scenes.ts'

// What a plugin keeps for persons (SimulationCapability.audience 'persons'; D-88): World answers it only where the call
// itself says that a person makes it, on every way in, and the plugin is not even asked by anybody else.

const readId = 'world.fixture.secret.read', actId = 'world.fixture.secret.set', secret = 'pump two is broken'
const nothing = z.object({}).strict()
/** Who reached the plugin: a refused call must not. */
const asked: string[] = []

/** The tests' own small plugin with a secret: one query and one command for persons only. */
const withSecret = (): PluginRuntimeAdapter => {
  const adapter = createFixturePluginRuntimeAdapter()
  return {
    ...adapter,
    capabilities: [
      ...adapter.capabilities,
      defineSimulationQueryCapability({ id: readId, title: 'Read the secret', description: 'What only a person may know.', audience: 'persons', input: nothing, output: z.object({ secret: z.string() }).strict() }),
      defineSimulationCommandCapability({ id: actId, title: 'Set the secret', description: 'What only a person may do.', audience: 'persons', idempotent: true, input: nothing, output: commandResultSchema, buildCommand: () => ({ targetObjectIds: [], payload: {} }) }),
    ],
    connect: async config => {
      const connection = await adapter.connect(config)
      return {
        ...connection,
        invokeQuery: async query => { if (query.capabilityId !== readId) return await connection.invokeQuery(query); asked.push(readId); return { secret } },
        sendCommand: async (command, context) => { if (command.kind !== actId) return await connection.sendCommand(command, context); asked.push(actId); return { ok: true, commandId: command.id, acceptedAt: nowIso() } },
      }
    },
  }
}

const workspaceId = newWorkspaceId() as WorkspaceId
let workspaces: WorldWorkspaceRuntimeRegistry, dataDir: string, scene: SceneRuntime
const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const answer = async (response: Response | null) => ({ status: response!.status, body: await response!.json() as any })
const broker = async (path: string, init?: RequestInit) => {
  const request = new Request(`http://world.test${path}`, init)
  return await answer(await handleWorldModuleApi(request, new URL(request.url), workspaces))
}
/** A call through the Host, as this caller. */
const callAs = async (actor: ActorContext, capabilityId: string, input: unknown = {}) => await broker(`/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, json({
  workspaceId, capabilityId, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene.id }, input,
  access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor }),
}))

beforeAll(async () => {
  ({ workspaces, dataDir } = await createRoleSceneWorkspaces(roleScenePlugins, [], [withSecret()]) as { workspaces: WorldWorkspaceRuntimeRegistry; dataDir: string })
  await broker(`/internal/workspaces/${workspaceId}`, { ...json({ workspaceId }), method: 'PUT' })
  scene = await workspaces.getLoaded(workspaceId)!.scenes.create({ preparedId: 'open-scene' }) as SceneRuntime
})
afterAll(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

test('a caller that says it is a person is answered; an agent, a service and a caller that says nothing are refused before the plugin is asked', async () => {
  asked.length = 0
  for (const actor of [{ kind: 'ai', id: 'assistant' }, { kind: 'anonymous' }, { kind: 'system', id: 'service' }] satisfies ReadonlyArray<ActorContext>) {
    for (const id of [readId, actId]) {
      const refused = await callAs(actor, id)
      expect([actor.kind, id, refused.status, refused.body.error.code]).toEqual([actor.kind, id, 403, 'capability_persons_only'])
      expect(JSON.stringify(refused.body)).not.toContain(secret)
    }
  }
  expect(asked).toEqual([])
  expect(await callAs({ kind: 'human' }, readId)).toEqual({ status: 200, body: { result: { secret } } })
  expect(await callAs({ kind: 'human' }, actId)).toMatchObject({ status: 200, body: { result: { ok: true } } })
  expect(asked).toEqual([readId, actId])
  // A refused command leaves nothing in the scene's journal: the one there is the person's.
  expect(scene.events().filter(event => event.type === 'command.issued' && event.command.kind === actId)).toHaveLength(1)
})

test('what a person did with it stands in the journal for persons; an AI caller finds only that something is withheld', async () => {
  const from = scene.snapshot().seq
  expect((await callAs({ kind: 'human' }, actId)).status).toBe(200)
  const changesFor = async (actor: ActorContext) => (await callAs(actor, 'world.scene.changes', { afterSequence: from, limit: 500 })).body.result
  const seen = await changesFor({ kind: 'human' }), withheld = await changesFor({ kind: 'ai', id: 'assistant' })
  expect(seen.events.map((event: { type: string }) => event.type)).toEqual(['command.issued', 'command.result'])
  expect(JSON.stringify(seen)).toContain(actId)
  expect(seen.withheld).toBeUndefined()
  expect(withheld.events).toEqual([])
  expect(withheld.withheld).toBe(2)
  expect(JSON.stringify(withheld)).not.toContain(actId)
})

test('the page\'s own way in, which does not say who calls, and a caller inside World are refused too', async () => {
  asked.length = 0
  for (const id of [readId, actId]) {
    const request = new Request(`http://world.test/scenes/${scene.id}/capabilities/${id}/invoke`, json({ input: {} }))
    const response = await handleSceneApi(request, new URL(`http://world.test/api/workspaces/${workspaceId}/world/scenes/${scene.id}/capabilities/${id}/invoke`), {
      registry: workspaces.getLoaded(workspaceId)!.scenes, accessContext: createOpenAccessContext(workspaceId, request), roleHolders: () => ({}),
    })
    expect((await answer(response)).body.error.message).toContain('for persons only')
    for (const role of ['operator', 'ai_agent', 'system'] as const) {
      const actor: Actor = { id: 'actor:some:caller' as ActorId, label: 'A caller', role }
      await expect(scene.invokeCapability(actor, { capabilityId: id, input: {} })).rejects.toMatchObject({ code: 'capability_persons_only' })
    }
  }
  expect(asked).toEqual([])
})

test('nobody is offered it: it stands in no list of what can be called', async () => {
  const lists = [
    (await broker(`/internal/workspaces/${workspaceId}/capabilities`)).body.capabilities.map((entry: { id: string }) => entry.id),
    scene.capabilities().capabilities.map(entry => entry.id),
    (await workspaces.getLoaded(workspaceId)!.scenes.summary(scene.id)).activeCapabilityIds,
  ]
  for (const ids of lists) {
    expect(ids).toContain('world.fixture.state')
    expect(ids.filter((id: string) => id === readId || id === actId)).toEqual([])
  }
})
