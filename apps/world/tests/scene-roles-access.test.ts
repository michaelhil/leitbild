import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { rm } from 'node:fs/promises'
import {
  accessContextSchema,
  moduleCapabilityCollectionSchema,
  moduleDefinitionCollectionSchema,
  moduleResourceCollectionSchema,
  newRequestId,
  newWorkspaceId,
  type WorkspaceId,
} from '@leitbild/contracts'
import { createServer } from '../src/core/api/server.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { actorIdSchema, type SceneId } from '../src/core/model/index.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import type { WorldPlugin } from '../src/core/plugins/protocol.ts'
import { weatherPlugin } from '../src/plugins/weather/plugin.ts'
import { rejectCapabilityTarget } from '../src/simulation/capability-rejection.ts'
import type { PluginRuntimeAdapter } from '../src/simulation/protocol.ts'
import { createFixturePluginRuntimeAdapter } from './fixtures/fixture-runtime.ts'
import { createRoleSceneWorkspaces, declaredRoles, openScene, roleAwareFixturePlugin, roleScene, weatherOverTheScene } from './fixtures/role-scenes.ts'
import { sceneWith } from './fixtures/scene.ts'
import { waitForCondition } from './helpers.ts'
import { givenSceneOf, type GivenScene } from '../src/core/scenes/stored.ts'

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const setup = async (plugins?: ReadonlyArray<WorldPlugin>): Promise<{ readonly workspaces: WorldWorkspaceRuntimeRegistry; readonly workspaceId: WorkspaceId }> => {
  const { workspaces, dataDir } = await createRoleSceneWorkspaces(plugins)
  cleanups.push(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  const workspaceId = newWorkspaceId()
  await workspaces.provision(workspaceId)
  return { workspaces, workspaceId }
}

const createScene = async (workspaces: WorldWorkspaceRuntimeRegistry, workspaceId: WorkspaceId, preparedId: string): Promise<SceneId> =>
  await workspaces.withRuntime(workspaceId, async runtime => (await runtime.scenes.create({ preparedId })).id)

const call = async <T>(workspaces: WorldWorkspaceRuntimeRegistry, path: string, init?: RequestInit): Promise<{ readonly status: number; readonly body: T }> => {
  const request = new Request(`http://world.test${path}`, init)
  const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
  if (!response) throw new Error(`Module route did not handle ${path}`)
  return { status: response.status, body: await response.json() as T }
}

const invoke = async <T = { error?: { code: string } }>(
  workspaces: WorldWorkspaceRuntimeRegistry,
  workspaceId: WorkspaceId,
  capabilityId: string,
  config: { readonly actor: 'human' | 'ai'; readonly input?: unknown; readonly scene?: SceneId; readonly definition?: { readonly id: string; readonly revisionId: string } },
) => await call<T>(workspaces, `/internal/workspaces/${workspaceId}/capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    workspaceId,
    capabilityId,
    input: config.input ?? {},
    ...(config.scene === undefined ? {} : { resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: config.scene } }),
    ...(config.definition === undefined ? {} : { definition: { workspaceId, moduleId: 'world', type: 'world.prepared-scene', ...config.definition } }),
    access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: config.actor, id: config.actor === 'ai' ? 'role-test-agent' : 'role-test-person' } }),
  }),
})

describe('Role scenes through the Host broker', () => {
  test('AI is refused on every scene-scoped Capability of a role scene and keeps the prepared scenes', async () => {
    const { workspaces, workspaceId } = await setup()
    const scene = await createScene(workspaces, workspaceId, 'role-scene')
    const listed = moduleCapabilityCollectionSchema.parse((await call(workspaces, `/internal/workspaces/${workspaceId}/capabilities`)).body)
    const sceneScoped = listed.capabilities.filter(capability => capability.scope.kind === 'resource' && capability.scope.resourceType === 'world.scene')
    expect(sceneScoped.length).toBeGreaterThan(20)
    expect(sceneScoped.some(capability => capability.id === 'world.fixture.assign')).toBe(true)
    for (const capability of sceneScoped) {
      const refused = await invoke(workspaces, workspaceId, capability.id, { actor: 'ai', scene })
      expect({ id: capability.id, status: refused.status, code: refused.body.error?.code }).toEqual({ id: capability.id, status: 403, code: 'ai_role_scene_unsupported' })
    }
    expect((await workspaces.withRuntime(workspaceId, async runtime => runtime.scenes.get(scene)))?.events().some(event => event.type === 'command.issued')).toBe(false)

    // Prepared scenes are authoring material outside play: AI reads them and makes a scene of one.
    const prepared = moduleDefinitionCollectionSchema.parse((await call(workspaces, `/internal/workspaces/${workspaceId}/definitions`)).body)
      .definitions.find(definition => definition.ref.id === 'role-scene')!
    const read = await invoke<{ result: { scene: GivenScene } }>(workspaces, workspaceId, 'world.prepared-scene.read', { actor: 'ai', definition: { id: 'role-scene', revisionId: prepared.currentRevisionId } })
    expect(read.status).toBe(200)
    expect(read.body.result.scene.arranged.roles).toEqual(roleScene.arranged.roles)
    const made = await invoke(workspaces, workspaceId, 'world.scene.create', { actor: 'ai', input: { scene: givenSceneOf(sceneWith(roleScene, { id: 'own-role-scene', label: 'Role scene, revised' })) } })
    expect(made.status).toBe(201)
  })

  test('a person without a role reaches only the open scene controls', async () => {
    const { workspaces, workspaceId } = await setup()
    const scene = await createScene(workspaces, workspaceId, 'role-scene')
    for (const capabilityId of ['world.scene.read', 'world.scene.context', 'world.scene.inspect', 'world.scene.objects.search', 'world.scene.observables.search', 'world.scene.background.set', 'world.fixture.assign', 'world.object.delete']) {
      const refused = await invoke(workspaces, workspaceId, capabilityId, { actor: 'human', scene })
      expect({ capabilityId, status: refused.status, code: refused.body.error?.code }).toEqual({ capabilityId, status: 403, code: 'role_required' })
    }
    expect((await invoke(workspaces, workspaceId, 'world.scene.execution.read', { actor: 'human', scene })).status).toBe(200)
    expect((await invoke(workspaces, workspaceId, 'world.scene.execution.set', { actor: 'human', scene, input: { playback: 'paused' } })).status).toBe(200)
    const scenes = (await workspaces.getOrLoad(workspaceId)).scenes
    const seen = (await scenes.summary(scene)).digest!
    const given = givenSceneOf((await scenes.storedScene(scene))!)
    expect((await invoke(workspaces, workspaceId, 'world.scene.arrange', { actor: 'human', scene, input: { scene: { ...given, arranged: { ...given.arranged, label: 'Role scene, arranged' } }, seen } })).status).toBe(200)
    expect((await invoke(workspaces, workspaceId, 'world.scene.rename', { actor: 'human', scene, input: { name: 'Exercise one', expectedTitle: 'Role scene, arranged' } })).status).toBe(200)
    const copied = await invoke<{ result: { id: SceneId } }>(workspaces, workspaceId, 'world.scene.copy', { actor: 'human', scene })
    expect(copied.status).toBe(201)
    expect((await invoke(workspaces, workspaceId, 'world.scene.delete', { actor: 'human', scene: copied.body.result.id })).status).toBe(200)
  })

  test('a role scene lists no Inspect; a scene without roles keeps it', async () => {
    const { workspaces, workspaceId } = await setup()
    const roleScene = await createScene(workspaces, workspaceId, 'role-scene')
    const openScene = await createScene(workspaces, workspaceId, 'open-scene')
    const { resources } = moduleResourceCollectionSchema.parse((await call(workspaces, `/internal/workspaces/${workspaceId}/resources`)).body)
    const role = resources.find(resource => resource.ref.type === 'world.scene' && String(resource.ref.id) === roleScene)!
    const open = resources.find(resource => resource.ref.type === 'world.scene' && String(resource.ref.id) === openScene)!
    expect(role.capabilityIds.filter(id => id === 'world.scene.inspect')).toEqual([])
    expect('inspectionCapabilityId' in role).toBe(false)
    expect(role.summary).toContainEqual({ key: 'roles', label: 'Roles', kind: 'count', value: 3 })
    expect(open.capabilityIds.map(String)).toEqual(expect.arrayContaining(['world.scene.inspect']))
    expect(String(open.inspectionCapabilityId)).toBe('world.scene.inspect')
    expect(open.summary.some(item => item.key === 'roles')).toBe(false)
    expect(role.capabilityIds).toEqual(open.capabilityIds.filter(id => id !== 'world.scene.inspect'))
  })

  test('saving a role scene names the refusal code of a non-role-aware plugin; AI restrictions have no place in a scene', async () => {
    const { workspaces, workspaceId } = await setup([roleAwareFixturePlugin, weatherPlugin])
    const withWeather = givenSceneOf(sceneWith(roleScene, { id: 'role-weather', parts: { ...roleScene.arranged.parts, 'role-scene': weatherOverTheScene } }))
    const notRoleAware = await invoke(workspaces, workspaceId, 'world.scene.create', { actor: 'human', input: { scene: withWeather } })
    expect(notRoleAware).toMatchObject({ status: 400, body: { error: { code: 'role_scene_plugin_not_role_aware' } } })
    // A scene sets no AI restrictions, with roles or without: refused, naming them.
    for (const { arranged, told } of [sceneWith(roleScene, { id: 'role-restricted' }), sceneWith(openScene, { id: 'open-restricted' })].map(givenSceneOf))
      expect(await invoke(workspaces, workspaceId, 'world.scene.create', { actor: 'ai', input: { scene: { arranged: { ...arranged, agentRestrictions: { operationIds: ['world.fixture.assign'] } }, told } } }))
        .toMatchObject({ status: 422, body: { error: { code: 'scene_form_refused', message: expect.stringContaining('"agentRestrictions" is not a word here') } } })
  })
})

interface ReceivedMessage { readonly type: string; readonly epoch?: number; readonly [key: string]: unknown }

const openSocket = async (url: string): Promise<{ readonly socket: WebSocket; readonly messages: ReceivedMessage[] }> => {
  const socket = new WebSocket(url)
  const messages: ReceivedMessage[] = []
  socket.onmessage = event => { messages.push(JSON.parse(String(event.data)) as ReceivedMessage) }
  await new Promise<void>((resolve, reject) => { socket.onopen = () => resolve(); socket.onerror = () => reject(new Error(`WebSocket failed: ${url}`)) })
  cleanups.push(async () => { socket.close() })
  return { socket, messages }
}

const nextOf = async (messages: ReceivedMessage[], type: string, after: number): Promise<ReceivedMessage> => {
  await waitForCondition(`${type} after ${after}`, () => messages.slice(after).some(message => message.type === type))
  return messages.slice(after).find(message => message.type === type)!
}

describe('Role sets on the WebSocket', () => {
  const startServer = async () => {
    const { workspaces, workspaceId } = await setup()
    const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1' })
    cleanups.push(async () => { await server.stop() })
    const base = `127.0.0.1:${server.port}/api/workspaces/${workspaceId}/world`
    return { workspaces, workspaceId, http: `http://${base}`, ws: `ws://${base}/ws` }
  }

  test('switches a connection role set in place with a fresh snapshot in a new epoch', async () => {
    const { workspaces, workspaceId, http, ws } = await startServer()
    const scene = await createScene(workspaces, workspaceId, 'role-scene')
    const unroled = await fetch(`${ws.replace('ws://', 'http://')}?scene=${scene}`)
    expect(unroled.status).toBe(403)
    expect(await unroled.json()).toMatchObject({ error: { code: 'role_required' } })
    const unknown = await fetch(`${ws.replace('ws://', 'http://')}?scene=${scene}&roles=ghost`)
    expect(unknown.status).toBe(400)
    expect(await unknown.json()).toMatchObject({ error: { code: 'unknown_role' } })

    const { socket, messages } = await openSocket(`${ws}?scene=${scene}&roles=dispatch`)
    const first = await nextOf(messages, 'realtime.ready', 0)
    expect(first).toMatchObject({ epoch: 1, roleIds: ['dispatch'], compiledScene: { id: 'role-scene', roles: [...declaredRoles] } })
    expect((first.snapshot as { objects: unknown[] }).objects).toHaveLength(4)
    const presence = async () => (await (await fetch(`${http}/scenes/${scene}/presence`)).json() as { roles: { holders: Record<string, number> } }).roles.holders
    expect(await presence()).toEqual({ dispatch: 1 })

    const remove = (roles: string) => fetch(`${http}/scenes/${scene}/capabilities/world.object.delete/invoke?roles=${roles}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: { objectId: 'unit-two' } }),
    })
    const refusedDelete = await remove('dispatch')
    expect(refusedDelete.status).toBe(403)
    expect(await refusedDelete.json()).toMatchObject({ error: { code: 'role_controller_only' } })
    const steer = (sequence: number) => socket.send(JSON.stringify({ type: 'runtime.input', input: {
      type: 'fixture.steer', session: 'ungranted', sequence, payload: {},
    } }))
    let mark = messages.length
    steer(1)
    expect(await nextOf(messages, 'runtime.input.error', mark)).toMatchObject({ message: 'Live steering is only available in open scenes', epoch: 1 })

    mark = messages.length
    socket.send(JSON.stringify({ type: 'role.set', roles: ['ghost'] }))
    expect(await nextOf(messages, 'role.refused', mark)).toMatchObject({ code: 'unknown_role', epoch: 1 })
    mark = messages.length
    socket.send(JSON.stringify({ type: 'role.set', roles: [] }))
    expect(await nextOf(messages, 'role.refused', mark)).toMatchObject({ code: 'role_required', epoch: 1 })

    mark = messages.length
    const switchedAt = performance.now()
    socket.send(JSON.stringify({ type: 'role.set', roles: ['control', 'dispatch'] }))
    const second = await nextOf(messages, 'realtime.ready', mark)
    expect(performance.now() - switchedAt).toBeLessThan(500)
    expect(second).toMatchObject({ epoch: 2, roleIds: ['dispatch', 'control'], compiledScene: { id: 'role-scene', roles: [...declaredRoles] } })
    expect((second.snapshot as { objects: unknown[] }).objects).toHaveLength(4)
    expect((second.compiledScene as { initialObjects: unknown[] }).initialObjects).toHaveLength(4)
    expect(await presence()).toEqual({ dispatch: 1, control: 1 })

    mark = messages.length
    steer(2)
    expect(await nextOf(messages, 'runtime.input.error', mark)).toMatchObject({ message: 'Live steering is only available in open scenes', epoch: 2 })
    mark = messages.length
    const removed = await remove('dispatch,control')
    expect(removed.status).toBe(200)
    expect(await removed.json()).toMatchObject({ kind: 'command', result: { ok: true } })
    const events = await nextOf(messages, 'events', mark)
    expect(events.epoch).toBe(2)
    const issued = (await workspaces.withRuntime(workspaceId, async runtime => runtime.scenes.get(scene)))!.events()
      .flatMap(event => event.type === 'command.issued' ? [event.command] : [])
    expect(issued.map(command => command.roleIds)).toEqual([['dispatch', 'control']])
  })

  test('a scene without roles grants an input session and keeps events free of role epochs', async () => {
    const { workspaces, workspaceId, ws, http } = await startServer()
    const scene = await createScene(workspaces, workspaceId, 'open-scene')
    const { socket, messages } = await openSocket(`${ws}?scene=${scene}`)
    const ready = await nextOf(messages, 'realtime.ready', 0)
    expect(Object.keys(ready).sort()).toEqual(['clock', 'inputSession', 'preparedId', 'sceneId', 'snapshotSeq', 'type', 'workspaceId'])
    expect(ready.inputSession).toMatch(/^realtime:/)
    let mark = messages.length
    const removed = await fetch(`${http}/scenes/${scene}/capabilities/world.object.delete/invoke`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: { objectId: 'unit-two' } }),
    })
    expect(removed.status).toBe(200)
    expect(await removed.json()).toMatchObject({ kind: 'command', result: { ok: true } })
    expect('epoch' in await nextOf(messages, 'events', mark)).toBe(false)
    mark = messages.length
    socket.send(JSON.stringify({ type: 'role.set', roles: ['dispatch'] }))
    const refused = await nextOf(messages, 'role.refused', mark)
    expect(refused).toMatchObject({ code: 'unknown_role' })
    expect('epoch' in refused).toBe(false)
    const roled = await fetch(`${ws.replace('ws://', 'http://')}?scene=${scene}&roles=dispatch`)
    expect(roled.status).toBe(400)
  })
})

test('live input reaches its runtime with server identity and receipt time, in socket order, and only from the connection of the active scene', async () => {
  const steerType = 'fixture.steer'
  interface Received { readonly label: string; readonly at: string; readonly actorId: string; readonly clientId: string }
  const received: Received[] = []
  const delayedInput = () => ({ entered: Promise.withResolvers<() => boolean>(), release: Promise.withResolvers<void>(), processed: Promise.withResolvers<void>() })
  const queued = delayedInput()
  const closing = delayedInput()
  const delays = new Map([['queued', queued], ['closed while queued', closing]])
  // The fixture runtime with a live input of its own: like any runtime it ignores an input whose connection is no longer
  // current, keeps what reaches it and refuses a target it does not know.
  const fixture = createFixturePluginRuntimeAdapter()
  const steered: PluginRuntimeAdapter = { ...fixture, realtimeInputTypes: [steerType], connect: async config => ({
    ...await fixture.connect(config),
    receiveRealtimeInput: async input => {
      const { label, target } = input.payload as { label: string; target: string }
      const delay = delays.get(label)
      if (delay) { delay.entered.resolve(input.isCurrent); await delay.release.promise }
      try {
        if (!input.isCurrent()) return
        if (target !== 'unit-one') rejectCapabilityTarget(`unknown steering target: ${target}`)
        received.push({ label, at: input.at, actorId: input.actorId, clientId: input.clientId })
      } finally { delay?.processed.resolve() }
    },
  }) }
  const { workspaces, dataDir } = await createRoleSceneWorkspaces(undefined, [], [steered])
  cleanups.push(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  const workspaceId = newWorkspaceId()
  await workspaces.provision(workspaceId)
  const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1' })
  cleanups.push(async () => { for (const delay of delays.values()) delay.release.resolve(); await server.stop() })
  const scene = await createScene(workspaces, workspaceId, openScene.arranged.id)
  const runtime = (await workspaces.withRuntime(workspaceId, async workspace => workspace.scenes.get(scene)))!
  const base = `127.0.0.1:${server.port}/api/workspaces/${workspaceId}/world`
  const url = `ws://${base}/ws?scene=${scene}`
  const waitFor = async (description: string, check: () => boolean): Promise<void> => {
    const deadline = performance.now() + 10_000
    while (!check()) {
      if (performance.now() > deadline) throw new Error(`Timed out waiting for ${description}`)
      await Bun.sleep(10)
    }
  }
  const labels = () => received.map(input => input.label)
  const last = () => received.at(-1)!
  const steer = (socket: WebSocket, session: unknown, sequence: number, label: string, target = 'unit-one') => socket.send(JSON.stringify({
    type: 'runtime.input', input: { type: steerType, session, sequence, payload: { label, target } },
  }))
  const first = await openSocket(url)
  const firstSession = (await nextOf(first.messages, 'realtime.ready', 0)).inputSession
  const firstSteer = (...args: [sequence: number, label: string, target?: string]) => steer(first.socket, firstSession, ...args)
  let wall = Date.now()
  const advanceWall = (elapsedMs: number) => setSystemTime(new Date(wall += elapsedMs))
  advanceWall(0)
  cleanups.push(async () => { setSystemTime() })

  // A client cannot name who it is: the server says that.
  first.socket.send(JSON.stringify({ type: 'runtime.input', input: { type: steerType,
    session: firstSession, sequence: 0, actorId: 'actor:system', clientId: 'pretend', payload: { label: 'forged', target: 'unit-one' } } }))
  await nextOf(first.messages, 'runtime.input.error', 0)
  const mark = first.messages.length
  firstSteer(10, 'accepted')
  firstSteer(10, 'duplicate')
  firstSteer(9, 'reordered')
  firstSteer(11, 'unknown target', 'unit-nowhere')
  expect(await nextOf(first.messages, 'runtime.input.error', mark)).toMatchObject({ inputType: steerType, message: 'unknown steering target: unit-nowhere' })
  await waitFor('accepted input', () => labels().includes('accepted'))
  expect(labels()).toEqual(['accepted'])
  const firstInput = last()
  expect(firstInput.actorId).toBe(actorIdSchema.parse('actor:operator'))
  expect(firstInput.clientId).toMatch(/^realtime:/)
  expect(firstInput.at).toBe(new Date(wall).toISOString())

  // The time an input carries is when the server received it, however long it waits before its runtime takes it.
  const sentAt = new Date(wall).toISOString()
  firstSteer(12, 'queued')
  await queued.entered.promise
  advanceWall(60_000)
  queued.release.resolve()
  await queued.processed.promise
  expect(last()).toMatchObject({ label: 'queued', at: sentAt })

  // The connection an input came on stops being current when its socket closes.
  firstSteer(13, 'closed while queued')
  const isCurrent = await closing.entered.promise
  expect(isCurrent()).toBe(true)
  const closed = new Promise<void>(resolve => { first.socket.onclose = () => resolve() })
  first.socket.close()
  await closed
  await waitFor('server observes socket closure', () => !isCurrent())
  closing.release.resolve()
  await closing.processed.promise

  // A new connection is a new client with its own sequence.
  const second = await openSocket(url)
  const secondSession = (await nextOf(second.messages, 'realtime.ready', 0)).inputSession
  steer(second.socket, secondSession, 1, 'reconnected')
  await waitFor('fresh connection accepts a fresh sequence', () => last().label === 'reconnected')
  expect(last().clientId).not.toBe(firstInput.clientId)
  expect(runtime.events().filter(event => event.type === 'command.issued')).toEqual([])

  // A reset makes a new scene: the old session is refused, the new one is heard.
  const beforeReset = second.messages.length
  expect((await fetch(`http://${base}/scenes/${scene}/reset`, { method: 'POST' })).status).toBe(200)
  const resetSession = (await nextOf(second.messages, 'realtime.ready', beforeReset)).inputSession
  expect(resetSession).not.toBe(secondSession)
  const afterReset = second.messages.length
  steer(second.socket, secondSession, 3, 'before reset')
  expect(await nextOf(second.messages, 'runtime.input.error', afterReset)).toMatchObject({ message: 'This connection no longer represents the active scene' })
  steer(second.socket, resetSession, 4, 'after reset')
  await waitFor('fresh input on reset scene', () => last().label === 'after reset')
  expect(labels()).not.toContain('before reset')
})
