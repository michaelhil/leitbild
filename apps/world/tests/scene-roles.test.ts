import { describe, expect, test } from 'bun:test'
import { accessContextSchema, newRequestId } from '@leitbild/contracts'
import { actorIdSchema, deleteObjectCommandKind, type SceneEvent, type SceneId } from '../src/core/model/index.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { createSceneRealtimeManager } from '../src/core/api/realtime.ts'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { displayRuntimeIdentity } from '../src/core/api/display-provenance.ts'
import type { SceneRegistry } from '../src/core/scenes/registry.ts'
import { givenSceneOf } from '../src/core/scenes/stored.ts'
import { weatherPlugin } from '../src/plugins/weather/plugin.ts'
import { fixturePlugin } from './fixtures/fixture-plugin.ts'
import { fixtureCommandIds } from './fixtures/fixture-runtime.ts'
import { waitForCondition } from './helpers.ts'
import {
  compileWithRolePlugins,
  createRoleSceneRegistry,
  declaredPresets,
  declaredRoles,
  openScene,
  roleAwareFixturePlugin,
  roleScenePlugins,
  roleScene,
  weatherOverTheScene,
} from './fixtures/role-scenes.ts'
import { refusalOf } from './fixtures/scene.ts'

interface ApiResponse<T> {
  readonly status: number
  readonly body: T
}

interface ErrorBody {
  readonly error: { readonly code: string; readonly message: string; readonly details?: Record<string, unknown> }
}

const callRoute = async <T>(
  registry: SceneRegistry,
  path: string,
  init?: RequestInit,
  roleHolders: Readonly<Record<string, number>> = {},
): Promise<ApiResponse<T>> => {
  const request = new Request(`http://leitbild.test/api/workspaces/${encodeURIComponent(registry.workspaceId)}/world${path}`, init)
  const response = await handleSceneApi(request, new URL(request.url), {
    registry,
    accessContext: accessContextSchema.parse({ workspaceId: registry.workspaceId, requestId: newRequestId(), actor: { kind: 'anonymous' } }),
    roleHolders: () => roleHolders,
  })
  if (!response) throw new Error(`route did not handle ${init?.method ?? 'GET'} ${path}`)
  return { status: response.status, body: await response.json() as T }
}

const scenePath = (id: SceneId, suffix = '', roles?: string): string =>
  `/scenes/${encodeURIComponent(id)}${suffix}${roles === undefined ? '' : `?roles=${encodeURIComponent(roles)}`}`

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const invokePath = (id: SceneId, capabilityId: string, roles?: string): string =>
  scenePath(id, `/capabilities/${encodeURIComponent(capabilityId)}/invoke`, roles)

const issuedCommands = (registry: SceneRegistry, id: SceneId) =>
  registry.get(id)!.events().flatMap(event => event.type === 'command.issued' ? [event.command] : [])

const issueOf = (error: unknown): { readonly message: string; readonly params?: { readonly code?: string } } => {
  const issues = (error as { readonly issues?: ReadonlyArray<{ readonly message: string; readonly params?: { readonly code?: string } }> }).issues
  if (!issues?.[0]) throw new Error(`expected a validation error, got ${String(error)}`)
  return issues[0]
}

describe('Scene roles', () => {
  test('a scene declares its roles and the presets that play them strictly', async () => {
    const roles = roleScene.arranged.roles!, dispatch = roles.dispatch!
    const refused = (changed: object) => refusalOf({ ...roleScene, arranged: { ...roleScene.arranged, roles: { ...roles, ...changed } } }, roleScenePlugins)
    expect(await refused({})).toBeUndefined()
    expect(await refused({ dispatch: { ...dispatch, loud: true } })).toBe('roles.dispatch: "loud" is not a word here; the words are label, class, sees, plays')
    expect(await refused({ dispatch: { label: 'Dispatcher' } })).toBe('roles.dispatch: a role says what it sees, or which roles it plays')
    expect(await refused({ dispatch: { ...dispatch, class: 'observer' } })).toStartWith('roles.dispatch.class: ')
    for (const plays of [['ghost'], []]) expect(await refused({ p: { label: 'P', plays } })).toBe('roles.p: plays is a list of other roles, or of things a person may play')
    expect(await refused({ p: { label: 'P', plays: ['dispatch', 'dispatch'] } })).toBe('rolePresets.1.roles.1: role preset names a role twice: dispatch')
    expect(await refused({ p: { label: 'P', plays: ['solo'] } })).toBe('rolePresets.1.roles.0: role preset names an undeclared role: solo')
  })

  test('compiling a role scene refuses every plugin that is not role-aware', async () => {
    for (const plugins of [[fixturePlugin], [roleAwareFixturePlugin, weatherPlugin]]) {
      const scene = plugins.length === 1 ? roleScene : { ...roleScene, arranged: { ...roleScene.arranged, parts: { ...roleScene.arranged.parts, 'role-scene': weatherOverTheScene } } }
      let error: unknown
      try { await compileWithRolePlugins(scene, plugins) } catch (caught) { error = caught }
      const issue = issueOf(error)
      expect(issue.params?.code).toBe('role_scene_plugin_not_role_aware')
      expect(issue.message).toStartWith('role_scene_plugin_not_role_aware: plugin ')
    }
    // The same scene without roles is open mode and needs no opt-in.
    await expect(compileWithRolePlugins(openScene, [fixturePlugin])).resolves.toMatchObject({ id: 'open-scene' })
  })

  test('roles compile into durable scene state that scene copies keep', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const compiled = await compileWithRolePlugins(roleScene)
      expect(compiled.roles).toEqual([...declaredRoles])
      expect(compiled.rolePresets).toEqual([...declaredPresets])
      const declaration = { roles: [...declaredRoles], presets: [...declaredPresets] }

      const scene = await registry.create({ preparedId: 'role-scene' })
      expect(scene.roles()).toEqual(declaration)
      expect(scene.snapshot().scene?.roles).toEqual(declaration)
      expect((await registry.compiledSceneFor(scene.id)).roles).toEqual([...declaredRoles])

      const copy = await registry.copy(scene.id, {})
      expect(copy.snapshot().scene?.roles).toEqual(declaration)
      expect(copy.roles()).toEqual(declaration)
      await registry.close(copy.id)
      expect(await registry.sceneRoles(copy.id)).toEqual(declaration)
      expect((await registry.summary(copy.id)).roles).toEqual(declaration)
      const reloaded = await registry.load(copy.id)
      expect(reloaded.snapshot().scene?.roles).toEqual(declaration)

      const open = await registry.create({ preparedId: 'open-scene' })
      expect(open.roles()).toBeNull()
      expect(open.snapshot().scene && 'roles' in open.snapshot().scene!).toBe(false)
      expect((await registry.summary(open.id)).roles).toBeNull()
    } finally { await registry.shutdown() }
  })

  test('a copy of a scene given other roles while it was under way begins from its arrangement, with those roles', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const { id } = await registry.create({ preparedId: 'open-scene', paused: true }), given = givenSceneOf(roleScene)
      await registry.advanceExecution(id, { minutes: 1 })
      const { startsAt } = (await registry.compiledSceneFor(id)).world
      await waitForCondition('a minute has passed', () => Date.parse(registry.get(id)!.snapshot().clock!.currentTime) - Date.parse(startsAt) >= 60_000 && !registry.isAdvancing(id))
      expect(await registry.arrange(id, { ...given, arranged: { ...given.arranged, id: 'open-scene' } }, (await registry.summary(id)).digest!)).toMatchObject({ began: false })
      const copy = await registry.copy(id, {})
      expect([copy.roles()?.roles, copy.snapshot().clock?.currentTime]).toEqual([[...declaredRoles], startsAt])
      expect(copy.events()[0]).toMatchObject({ type: 'scene.reset', reason: 'Begun again: what was saved no longer fits this release' })
      // It opens and begins again like any other.
      await registry.close(copy.id)
      expect((await registry.load(copy.id)).roles()?.roles).toEqual([...declaredRoles])
      expect((await registry.reset(copy.id)).roles()?.roles).toEqual([...declaredRoles])
    } finally { await registry.shutdown() }
  })

  test('asked for its roles while it is being made, a copy answers once it is made', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const { id } = await registry.create({ preparedId: 'role-scene', paused: true })
      for (let turn = 0; turn < 6; turn += 1) {
        const known = new Set((await registry.listKnown()).map(scene => scene.id)), making = registry.copy(id, {})
        let made
        while ((made = (await registry.listKnown()).find(scene => !known.has(scene.id) && scene.preparedId !== null)) === undefined) await Bun.sleep(0)
        expect((await registry.sceneRoles(made.id))?.roles).toEqual([...declaredRoles])
        const copy = await making
        expect([copy.id, copy.events()]).toEqual([made.id, []])
      }
    } finally { await registry.shutdown() }
  })

  test('an arrangement refused as busy leaves the scene as it was', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'open-scene', paused: true }), before = (await registry.summary(scene.id)).digest!, given = givenSceneOf(roleScene)
      const arranged = { ...given, arranged: { ...given.arranged, id: 'open-scene' } }
      // A request that comes in while the now is ending, after it was found free.
      let release: (() => void) | undefined
      scene.subscribe(({ events }) => { if (events.some(event => event.type === 'scene.reset')) release ??= registry.acquireLease(scene.id, 'api') })
      await expect(registry.arrange(scene.id, arranged, before)).rejects.toMatchObject({ code: 'scene_busy' })
      expect([(await registry.summary(scene.id)).digest, registry.get(scene.id), scene.roles()]).toEqual([before, scene, null])
      release!()
      expect(await registry.arrange(scene.id, arranged, before)).toMatchObject({ began: true })
    } finally { await registry.shutdown() }
  })
})

describe('Role scene gates on World-direct REST', () => {
  test('a screen without a role reaches only presence, copy, delete and scene Definitions', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      for (const [suffix, init] of [
        ['', undefined],
        ['/snapshot', undefined],
        ['/capabilities', undefined],
        ['/objects', undefined],
        ['/objects/unit-one', undefined],
        ['/events', undefined],
        ['/history', undefined],
        ['/procedure-runs', undefined],
        ['/capabilities/world.fixture.assign/invoke', post({ input: { unitId: 'unit-one', taskId: 'task-one' } })],
        ['/reset', { method: 'POST' }],
        ['/signals', post({ type: 'note', payload: {} })],
      ] as const) {
        const response = await callRoute<ErrorBody>(registry, scenePath(scene.id, suffix), init)
        expect({ suffix, status: response.status, code: response.body.error?.code }).toEqual({ suffix, status: 403, code: 'role_required' })
      }
      expect(issuedCommands(registry, scene.id)).toEqual([])

      const presence = await callRoute<{ roles: { roles: unknown; presets: unknown; holders: Record<string, number> } }>(registry, scenePath(scene.id, '/presence'), undefined, { control: 2 })
      expect(presence.status).toBe(200)
      expect(presence.body.roles).toEqual({ roles: [...declaredRoles], presets: [...declaredPresets], holders: { control: 2 } })
      expect((await callRoute(registry, '/prepared-scenes/role-scene')).status).toBe(200)
      const copied = await callRoute<{ id: SceneId }>(registry, scenePath(scene.id, '/copies'), post({}))
      expect(copied.status).toBe(201)
      expect((await callRoute(registry, scenePath(copied.body.id), { method: 'DELETE' })).status).toBe(200)
    } finally { await registry.shutdown() }
  })

  test('unknown role ids are refused with a structured reason', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      const unknown = await callRoute<ErrorBody>(registry, scenePath(scene.id, '', 'dispatch,ghost'))
      expect(unknown.status).toBe(400)
      expect(unknown.body.error).toMatchObject({ code: 'unknown_role', details: { unknownRoleIds: ['ghost'], declaredRoleIds: ['dispatch', 'field', 'control'] } })
      // A scene without roles declares none, so any role id is unknown there.
      const open = await registry.create({ preparedId: 'open-scene' })
      const openUnknown = await callRoute<ErrorBody>(registry, scenePath(open.id, '', 'dispatch'))
      expect(openUnknown.status).toBe(400)
      expect(openUnknown.body.error).toMatchObject({ code: 'unknown_role', details: { unknownRoleIds: ['dispatch'], declaredRoleIds: [] } })
    } finally { await registry.shutdown() }
  })

  test('a role set reads the scene and journals its roles on every command it issues', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      const joined = await callRoute<{ snapshot: { objects: unknown[] }; scene: { roles: unknown } }>(registry, scenePath(scene.id, '', 'dispatch'))
      expect(joined.status).toBe(200)
      expect(joined.body.snapshot.objects).toHaveLength(4)
      expect(joined.body.scene.roles).toEqual([...declaredRoles])
      const assigned = await callRoute<{ kind: string; result: { ok: boolean } }>(registry, invokePath(scene.id, fixtureCommandIds.assign, 'field,dispatch'), post({ input: { unitId: 'unit-one', taskId: 'task-one' } }))
      expect(assigned.body).toMatchObject({ kind: 'command', result: { ok: true } })
      expect(issuedCommands(registry, scene.id).map(command => command.roleIds)).toEqual([['dispatch', 'field']])
      const journaled = (await registry.get(scene.id)!.events()).find((event): event is Extract<SceneEvent, { type: 'command.issued' }> => event.type === 'command.issued')
      expect(journaled?.command.roleIds).toEqual(['dispatch', 'field'])
      // The journal keeps them: a closed and reloaded scene reads the same roles back.
      expect(await registry.close(scene.id)).toBe(true)
      expect(registry.get(scene.id)).toBeUndefined()
      await registry.load(scene.id)
      expect(issuedCommands(registry, scene.id).map(command => command.roleIds)).toEqual([['dispatch', 'field']])
    } finally { await registry.shutdown() }
  })

  test('delete, signal and reset need a controller-class role in the set', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      const deleteUnit = (roles: string) => callRoute<ErrorBody & { result?: { ok: boolean } }>(registry, invokePath(scene.id, deleteObjectCommandKind, roles), post({ input: { objectId: 'unit-two' } }))
      for (const roles of ['dispatch', 'dispatch,field']) {
        const deleted = await deleteUnit(roles)
        expect({ roles, status: deleted.status, code: deleted.body.error?.code }).toEqual({ roles, status: 403, code: 'role_controller_only' })
        const reset = await callRoute<ErrorBody>(registry, scenePath(scene.id, '/reset', roles), { method: 'POST' })
        expect(reset.body.error.code).toBe('role_controller_only')
        const signal = await callRoute<ErrorBody>(registry, scenePath(scene.id, '/signals', roles), post({ type: 'note', payload: {} }))
        expect(signal.body.error.code).toBe('role_controller_only')
      }
      expect(registry.get(scene.id)!.snapshot().objects.some(object => object.id === 'unit-two')).toBe(true)
      // The union counts: one controller-class role makes the screen a controller.
      const deleted = await deleteUnit('dispatch,control')
      expect(deleted.body.result?.ok).toBe(true)
      expect(issuedCommands(registry, scene.id).at(-1)?.roleIds).toEqual(['dispatch', 'control'])
      expect((await callRoute(registry, scenePath(scene.id, '/signals', 'control'), post({ type: 'note', payload: {} }))).status).toBe(202)
      expect((await callRoute(registry, scenePath(scene.id, '/reset', 'control'), { method: 'POST' })).status).toBe(200)
    } finally { await registry.shutdown() }
  })

  test('the scene itself refuses AI, and lets the scene timeline act', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      const actor = (role: Actor['role'], roleIds?: ReadonlyArray<string>): Actor => ({ id: actorIdSchema.parse(`actor:${role}`), label: role, role, ...(roleIds === undefined ? {} : { roleIds }) })
      const assign = { capabilityId: fixtureCommandIds.assign, input: { unitId: 'unit-one', taskId: 'task-one' } }
      await expect(scene.invokeCapability(actor('ai_agent'), assign)).rejects.toMatchObject({ code: 'ai_role_scene_unsupported' })
      await expect(scene.invokeCapability(actor('ai_agent', ['control']), assign)).rejects.toMatchObject({ code: 'ai_role_scene_unsupported' })
      await expect(scene.invokeCapability(actor('operator'), assign)).rejects.toMatchObject({ code: 'role_required' })
      await expect(scene.invokeCapability(actor('operator', ['ghost']), assign)).rejects.toMatchObject({ code: 'unknown_role' })
      // The timeline acts as the system actor: no role, and no roles journaled.
      const timeline = await scene.invokeCapability(actor('system'), assign)
      expect(timeline).toMatchObject({ kind: 'command', result: { ok: true } })
      expect(issuedCommands(registry, scene.id).map(command => 'roleIds' in command)).toEqual([false])
    } finally { await registry.shutdown() }
  })

  test('a new role scene waits, paused, for its first screen to join with roles; a choice made before that, a later join or an open scene is untouched', async () => {
    const registry = await createRoleSceneRegistry()
    interface Screen { readonly roleIds: ReadonlyArray<string> }
    const realtime = createSceneRealtimeManager<Screen>({
      registry,
      send: () => undefined,
      sendReady: () => undefined,
      perspectiveOf: screen => screen.roleIds.length === 0 ? null : { roleIds: screen.roleIds, epoch: 1 },
    })
    const playback = async (id: SceneId) => (await registry.executionStatus(id)).playback
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      expect(await playback(scene.id)).toBe('paused')
      // A screen without roles, choosing them, starts nothing.
      realtime.addClient(scene.id, { roleIds: [] })
      await Bun.sleep(20)
      expect(await playback(scene.id)).toBe('paused')
      realtime.addClient(scene.id, { roleIds: ['control'] })
      await waitForCondition('the first screen with roles starts the scene', () => registry.get(scene.id)!.snapshot().clock?.paused === false)
      expect(await playback(scene.id)).toBe('playing')
      // Paused afterwards, it stays paused when another screen joins.
      await registry.setExecution(scene.id, { playback: 'paused' })
      realtime.addClient(scene.id, { roleIds: ['control'] })
      await Bun.sleep(20)
      expect(await playback(scene.id)).toBe('paused')

      // The Host's choice before anyone joined wins.
      const chosen = await registry.create({ preparedId: 'role-scene' })
      await registry.setExecution(chosen.id, { playback: 'paused' })
      realtime.addClient(chosen.id, { roleIds: ['control'] })
      await Bun.sleep(20)
      expect(await playback(chosen.id)).toBe('paused')

      const open = await registry.create({ preparedId: 'open-scene' })
      expect(await playback(open.id)).toBe('playing')
    } finally {
      realtime.stop()
      await registry.shutdown()
    }
  })

  test('a role scene closed while its players still choose waits for them after it is loaded again', async () => {
    const registry = await createRoleSceneRegistry()
    interface Screen { readonly roleIds: ReadonlyArray<string> }
    const realtime = createSceneRealtimeManager<Screen>({
      registry,
      send: () => undefined,
      sendReady: () => undefined,
      perspectiveOf: screen => screen.roleIds.length === 0 ? null : { roleIds: screen.roleIds, epoch: 1 },
    })
    try {
      const scene = await registry.create({ preparedId: 'role-scene' })
      expect(await registry.close(scene.id)).toBe(true)
      await registry.load(scene.id)
      expect((await registry.executionStatus(scene.id)).playback).toBe('paused')
      realtime.addClient(scene.id, { roleIds: ['control'] })
      await waitForCondition('the first screen with roles starts the reloaded scene', () => registry.get(scene.id)?.snapshot().clock?.paused === false)
      expect((await registry.executionStatus(scene.id)).playback).toBe('playing')
    } finally {
      realtime.stop()
      await registry.shutdown()
    }
  })

  test('a scene without roles behaves exactly as before', async () => {
    const registry = await createRoleSceneRegistry()
    try {
      const scene = await registry.create({ preparedId: 'open-scene' })
      const joined = await callRoute<{ snapshot: { objects: unknown[]; scene: Record<string, unknown> }; scene: Record<string, unknown> }>(registry, scenePath(scene.id))
      expect(joined.status).toBe(200)
      expect(Object.keys(joined.body.snapshot.scene).sort()).toEqual(['preparedId'])
      expect('roles' in joined.body.scene || 'rolePresets' in joined.body.scene).toBe(false)
      const presence = await callRoute<Record<string, unknown>>(registry, scenePath(scene.id, '/presence'))
      expect(Object.keys(presence.body).sort()).toEqual(['displayEpoch', 'execution', 'loaded', 'sceneId', 'snapshotSeq', 'title'])
      expect(presence.status).toBe(200)
      expect(presence.body.loaded).toBe(true)
      expect(typeof presence.body.displayEpoch).toBe('string')
      expect(presence.body.displayEpoch).toMatch(/\S/)
      expect(presence.body.displayEpoch).toBe(displayRuntimeIdentity(scene).epoch)
      expect(Number.isSafeInteger(presence.body.snapshotSeq)).toBe(true)
      expect(presence.body.snapshotSeq).toBe(scene.snapshot().seq)
      const assigned = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, fixtureCommandIds.assign), post({ input: { unitId: 'unit-one', taskId: 'task-one' } }))
      expect(assigned.body.result.ok).toBe(true)
      const deleted = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, deleteObjectCommandKind), post({ input: { objectId: 'unit-two' } }))
      expect(deleted.body.result.ok).toBe(true)
      expect(issuedCommands(registry, scene.id).every(command => !('roleIds' in command))).toBe(true)
      expect((await callRoute(registry, scenePath(scene.id, '/signals'), post({ type: 'note', payload: {} }))).status).toBe(202)
      expect((await callRoute(registry, scenePath(scene.id, '/reset'), { method: 'POST' })).status).toBe(200)
    } finally { await registry.shutdown() }
  })
})
