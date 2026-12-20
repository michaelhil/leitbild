import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accessContextSchema, moduleDefinitionCollectionSchema, moduleResourceCollectionSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import type { Role } from '@shared/components'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import {
  actorIdSchema,
  compiledSceneSchema,
  sceneExecutionStateSchema,
  seesForRoleSet,
  sidedObjectAudienceIssue,
  viewerForRoleSet,
  type ObjectAudience,
  type ObjectId,
  type OperationalObject,
  type SceneRoles,
  type SceneEvent,
  type SceneId,
} from '../src/core/model/index.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { type GivenScene, givenSceneOf, type StoredScene } from '../src/core/scenes/stored.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { eventReach, eventVisibleTo } from '../src/core/scenes/event-audience.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { compiledSceneSideViewRules, executionStateSideViewRules, snapshotSideViewRules } from '../src/core/scenes/side-view.ts'
import { sceneStateSnapshotSchema } from '../src/core/scenes/state-store.ts'
import type { WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { fixturePack, fixtureRuntimeId } from './fixtures/fixture-pack.ts'
import { refusalOf, sceneWith } from './fixtures/scene.ts'
import { createFixturePackRuntimeAdapter, fixtureCommandIds, fixtureQueryIds } from './fixtures/fixture-runtime.ts'
import {
  compileWithRolePacks,
  createRoleSceneRegistry,
  createRoleSceneWorkspaces,
  roleScenePacks,
  sidedNames,
  sidedScene,
  sidedRoles,
  sides,
} from './fixtures/role-scenes.ts'

const nonce = crypto.randomUUID().slice(0, 8)
const names = sidedNames(nonce)
const openedSided = sidedScene(nonce), unsidedScene = sidedScene(nonce, { sided: false })
const declaration: SceneRoles = { roles: [...sidedRoles], presets: [], sides: [...sides] }

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const registryWithSidedScenes = async (): Promise<SceneRegistry> => {
  const registry = await createRoleSceneRegistry([openedSided, unsidedScene])
  cleanups.push(async () => { await registry.shutdown() })
  return registry
}

interface ErrorBody { readonly error: { readonly code: string; readonly message: string } }

const callRoute = async <T>(registry: SceneRegistry, path: string, init?: RequestInit): Promise<{ readonly status: number; readonly body: T }> => {
  const request = new Request(`http://leitbild.test/api/workspaces/${encodeURIComponent(registry.workspaceId)}/world${path}`, init)
  const response = await handleSceneApi(request, new URL(request.url), {
    registry,
    accessContext: accessContextSchema.parse({ workspaceId: registry.workspaceId, requestId: newRequestId(), actor: { kind: 'anonymous' } }),
    roleHolders: () => ({}),
  })
  if (!response) throw new Error(`route did not handle ${init?.method ?? 'GET'} ${path}`)
  return { status: response.status, body: await response.json() as T }
}

const scenePath = (id: SceneId, suffix = '', roles?: string): string =>
  `/scenes/${encodeURIComponent(id)}${suffix}${roles === undefined ? '' : `${suffix.includes('?') ? '&' : '?'}roles=${encodeURIComponent(roles)}`}`
const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const invokePath = (id: SceneId, capabilityId: string, roles?: string): string =>
  scenePath(id, `/capabilities/${encodeURIComponent(capabilityId)}/invoke`, roles)

const issues = (error: unknown): ReadonlyArray<{ readonly path: string; readonly code?: string; readonly message: string }> => {
  const list = (error as { readonly issues?: ReadonlyArray<{ readonly path: ReadonlyArray<PropertyKey>; readonly message: string; readonly params?: { readonly code?: string } }> }).issues
  if (!list) throw new Error(`expected a validation error, got ${String(error)}`)
  return list.map(issue => ({ path: issue.path.map(String).join('.'), ...(issue.params?.code === undefined ? {} : { code: issue.params.code }), message: issue.message }))
}

const compileError = async (arranged: Partial<StoredScene['arranged']>, scene = openedSided): Promise<unknown> => {
  try { await compileWithRolePacks({ ...scene, arranged: { ...scene.arranged, ...arranged } }) } catch (error) { return error }
  throw new Error('expected compilation to be refused')
}

const ids = (objects: ReadonlyArray<{ readonly id: string }>): ReadonlyArray<string> => objects.map(object => object.id).sort()

/** A snapshot as the wire carries it, without the clock, whose reading time moves between two reads. */
const sansClock = (snapshot: unknown): unknown => {
  const { clock: _clock, ...rest } = snapshot as Record<string, unknown>
  return JSON.parse(JSON.stringify(rest))
}

const unit = (id: string, label: string, audience?: ObjectAudience) =>
  ({ item: { type: 'unit', id, label, position: [10.74, 59.92], speedMps: 10, ...(audience === undefined ? {} : { audience }) } })

describe('Scene sides and what each role sees', () => {
  test('a scene declares its sides and what each role sees, and refuses what cannot be played', async () => {
    const roles = openedSided.arranged.roles!, { 'red-lead': red, control } = roles as Record<string, Role>
    const refused = (arranged: object, scene = openedSided) => refusalOf({ ...scene, arranged: { ...scene.arranged, ...arranged } }, roleScenePacks)
    expect(await refused({})).toBeUndefined()
    expect(await refused({ roles: { ...roles, 'red-lead': { label: red!.label, class: 'operator' } } })).toBe('roles.red-lead: a role says what it sees, or which roles it plays')
    expect(await refused({ roles: { ...roles, 'red-lead': { ...red, sees: ['green'] } } })).toBe('roles.red-lead: sees is "all" or a list of sides of this scene')
    expect(await refused({ roles: { ...roles, control: { ...control, sees: ['red'] } } })).toBe('roles.3.sees: role_sees_required: controller role control sees everything; declare sees: \'all\'')
    expect(await refused({ sides: { ...openedSided.arranged.sides, red: { label: 'Red', colour: 'red' } } })).toBe('sides.red.colour: a side colour is #rrggbb')
    expect(await refused({ roles }, unsidedScene)).toContain('roles.red-lead: sees is "all" or a list of sides of this scene')
    const { authority: _authority, ...conditions } = openedSided.arranged.conditions
    expect(await refused({ roles: {}, conditions })).toContain('Sides need declared roles: a side is what a role sees')
  })

  test('a screen\'s view is the union of its roles\' sees, and any truth role makes it a truth view', () => {
    expect(seesForRoleSet(declaration, ['red-lead'])).toEqual(['red'])
    expect(seesForRoleSet(declaration, ['blue-lead', 'red-lead'])).toEqual(['red', 'blue'])
    expect(seesForRoleSet(declaration, ['red-lead', 'umpire'])).toBe('all')
    expect(seesForRoleSet(declaration, ['control'])).toBe('all')
    expect(seesForRoleSet({ roles: sidedRoles.map(({ sees: _sees, ...role }) => role), presets: [] }, ['red-lead'])).toBe('all')
    expect(viewerForRoleSet(declaration, ['control', 'red-lead'])).toEqual({ roleIds: ['red-lead', 'control'], class: 'controller', sees: 'all' })
    expect(viewerForRoleSet(declaration, ['red-lead'])).toEqual({ roleIds: ['red-lead'], class: 'operator', sees: ['red'] })
  })

  test('compiling a sided scene refuses objects without a valid audience, guidance naming sided objects, and Pack configuration its roles cannot honour', async () => {
    const compiled = await compileWithRolePacks(openedSided)
    expect(compiled.sides).toEqual([...sides])
    const audiences: ReadonlyArray<unknown> = compiled.initialObjects.map(object => [object.id, object.audience])
    expect(audiences).toEqual([
      [names.depot.id, 'public'], [names.redUnit.id, ['red']], [names.redTask.id, ['red']],
      [names.blueUnit.id, ['blue']], [names.blueTask.id, ['blue']], [names.hidden.id, []],
    ])
    const { parts } = openedSided.arranged
    const { audience: _audience, ...unheard } = parts[names.redUnit.id]!.set!
    const missing = await compileError({ parts: { ...parts, [names.redUnit.id]: { ...parts[names.redUnit.id]!, set: unheard } } })
    expect(issues(missing)).toContainEqual(expect.objectContaining({ path: 'initialObjects.1.audience', code: 'audience_required' }))
    const undeclared = await compileError({ parts: { ...parts, [names.blueUnit.id]: { ...parts[names.blueUnit.id]!, set: { ...parts[names.blueUnit.id]!.set, audience: ['green'] } } } })
    expect(issues(undeclared)).toContainEqual(expect.objectContaining({ path: 'initialObjects.3.audience', code: 'audience_undeclared_side' }))
    const guidance = await compileError({ events: {} }, { ...openedSided, told: { ...openedSided.told, says: [{ event: 'leak', at: 0, place: 0, guidance: { id: 'g', title: 'G', message: 'M', objectIds: [names.depot.id, names.redUnit.id] } }] } })
    expect(issues(guidance)).toEqual([expect.objectContaining({ path: 'timeline.cues.0.actions.0.guidance.objectIds.1', code: 'guidance_references_sided_object' })])
    expect(issues(guidance)[0]!.message).not.toContain(names.redUnit.id)
    // The Pack checks its own configuration against the roles, and is heard at the scene's condition.
    const authority = await compileError({ conditions: { ...openedSided.arranged.conditions, authority: [{ roleId: 'ghost', crews: ['alpha'] }, { roleId: 'control', crews: ['alpha'] }] } })
    expect(issues(authority)).toEqual([
      expect.objectContaining({ path: 'conditions.authority.0.roleId', code: 'unknown_authority_role' }),
      expect.objectContaining({ path: 'conditions.authority.1.roleId', code: 'controller_authority' }),
    ])
    const { roles: _roles, ...open } = unsidedScene.arranged
    expect(issues(await compileError({ id: 'open-authority' }, { ...unsidedScene, arranged: open }))).toEqual([expect.objectContaining({ path: 'conditions.authority', code: 'authority_without_roles' })])
  })

  test('sides are scene state that snapshots, restores and copies keep', async () => {
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    expect(scene.roles()).toEqual(declaration)
    expect(scene.snapshot().scene?.roles?.sides).toEqual([...sides])
    const copy = await registry.copy(scene.id, {})
    expect(copy.roles()).toEqual(declaration)
    await registry.close(copy.id)
    expect(await registry.sceneRoles(copy.id)).toEqual(declaration)
    expect((await registry.summary(copy.id)).roles?.sides).toEqual([...sides])
    expect((await registry.load(copy.id)).snapshot().scene?.roles).toEqual(declaration)
    const presence = await callRoute<{ roles: { sides: unknown } }>(registry, scenePath(scene.id, '/presence'))
    expect(presence.body.roles.sides).toEqual([...sides])
  })
})

describe('object and event audience in a sided scene', () => {
  test('a Pack write without a valid audience is refused whole, before anything commits, as that Pack\'s fault; an audience never changes', async () => {
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    const seqBefore = scene.snapshot().seq
    const logged = spyOn(console, 'error').mockImplementation(() => {})
    try {
      // The fixture Pack accepts both commands; the scene refuses what it then
      // writes. The refusal is the Pack's fault, so no caller is handed it.
      for (const item of [unit(`unit:loose-${nonce}`, 'Loose'), unit(`unit:green-${nonce}`, 'Green', ['green'])]) {
        const accepted = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, fixtureCommandIds.createItem, 'control'), post({ input: item }))
        expect(accepted).toMatchObject({ status: 200, body: { result: { ok: true } } })
      }
      // Only the server log names the object.
      expect(logged.mock.calls.flat().map(String).join('\n')).toContain(`unit:loose-${nonce}`)
    } finally { logged.mockRestore() }
    expect(scene.snapshot().objects.some(object => object.id.startsWith('unit:loose') || object.id.startsWith('unit:green'))).toBe(false)
    expect(scene.events({ afterSeq: seqBefore }).some(event => event.type === 'object.upserted')).toBe(false)
    expect(scene.health().find(entry => entry.runtimeId === fixtureRuntimeId)).toMatchObject({
      state: 'degraded', failureCount: 2, lastFailure: { operation: 'emission', message: expect.stringMatching(/^audience_undeclared_side: a fixture object /) },
    })
    expect(JSON.stringify(scene.health())).not.toContain(nonce)
    expect(scene.health().some(entry => entry.runtimeId === 'world.core')).toBe(false)
    // A later command of the scene is answered as usual.
    const assigned = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, fixtureCommandIds.assign, 'blue-lead'), post({ input: { unitId: names.blueUnit.id, taskId: names.blueTask.id } }))
    expect(assigned).toMatchObject({ status: 200, body: { result: { ok: true } } })
    const changed = sidedObjectAudienceIssue({ id: 'unit:secret', packId: 'fixture', audience: ['blue'] }, { audience: ['red'] }, sides)
    expect(changed?.code).toBe('audience_changed')
    expect(changed?.message).not.toContain('unit:secret')
    expect(sidedObjectAudienceIssue({ id: 'unit:secret', packId: 'fixture', audience: ['blue', 'red'] }, { audience: ['red', 'blue'] }, sides)).toBeNull()
  })

  test('a deletion carries its object\'s audience from the commit on', async () => {
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    for (const objectId of [names.hidden.id, names.depot.id]) {
      const deleted = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, 'world.object.delete', 'control'), post({ input: { objectId } }))
      expect(deleted.body.result.ok).toBe(true)
    }
    const deletions: ReadonlyArray<unknown> = scene.events().flatMap(event => event.type === 'object.deleted' ? [[event.objectId, event.audience]] : [])
    expect(deletions).toEqual([[names.hidden.id, []], [names.depot.id, 'public']])
  })

  test('every event type is classified: object events by audience, clock, reset and guidance public, the rest truth-only', () => {
    const base = { id: 'event:x', sceneId: 'scene-x', seq: 1, at: '2026-01-01T08:00:00.000Z', provenance: { source: 'system' } }
    const object = { id: names.redUnit.id, audience: ['red'] } as unknown as OperationalObject
    const audiences = new Map<string, ObjectAudience>([[names.redUnit.id, ['red']]])
    const audienceOf = (objectId: ObjectId) => audiences.get(objectId)
    const event = (fields: Record<string, unknown>) => ({ ...base, ...fields }) as unknown as SceneEvent
    const visible = (fields: Record<string, unknown>, sees: ReadonlyArray<string>) => eventVisibleTo(event(fields), sees, audienceOf)
    expect(visible({ type: 'object.upserted', object }, ['red'])).toBe(true)
    expect(visible({ type: 'object.upserted', object }, ['blue'])).toBe(false)
    expect(visible({ type: 'telemetry.sampled', objectId: names.redUnit.id, telemetry: {} }, ['blue'])).toBe(false)
    expect(visible({ type: 'telemetry.sampled', objectId: 'unit:unresolved', telemetry: {} }, ['red', 'blue'])).toBe(false)
    expect(visible({ type: 'object.deleted', objectId: names.redUnit.id, audience: ['red'] }, ['red'])).toBe(true)
    // A deletion without an audience reaches no side, whatever the object was.
    expect(visible({ type: 'object.deleted', objectId: names.redUnit.id }, ['red', 'blue'])).toBe(false)
    for (const type of ['clock.updated', 'scene.reset', 'scene.guidance.shown']) {
      expect({ type, reach: eventReach(event({ type }), audienceOf).kind }).toEqual({ type, reach: 'public' })
    }
    for (const type of ['command.issued', 'command.result', 'interaction.signal.received', 'notification.emitted', 'scene.cue.started', 'procedure.run.started', 'procedure.observation.updated']) {
      expect({ type, visible: visible({ type }, ['red', 'blue']) }).toEqual({ type, visible: false })
      expect(eventVisibleTo(event({ type }), 'all', audienceOf)).toBe(true)
    }
    // A type the filter does not know reaches no side: it is refused, so removing a type never widens what a side sees.
    for (const type of ['scene.objects.highlighted', 'scene.guidance.hidden', 'scene.agent-restrictions.set', 'a.new.event'])
      expect(() => visible({ type }, ['red', 'blue'])).toThrow(`Unclassified scene event: ${type}`)
  })
})

describe('side views on World-direct routes', () => {
  test('every key of the snapshot, execution state and Compiled scene is classified for side views', async () => {
    const classified = (rules: object) => Object.keys(rules).sort()
    expect(classified(snapshotSideViewRules)).toEqual(Object.keys(sceneStateSnapshotSchema.shape).sort())
    expect(classified(executionStateSideViewRules)).toEqual(Object.keys(sceneExecutionStateSchema.shape).sort())
    expect(classified(compiledSceneSideViewRules)).toEqual(Object.keys(compiledSceneSchema.shape).sort())
    // A live sided scene uses no key its schemas do not declare.
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    for (const key of Object.keys(scene.snapshot())) expect(Object.keys(snapshotSideViewRules)).toContain(key)
    for (const key of Object.keys(scene.snapshot().scene ?? {})) expect(Object.keys(executionStateSideViewRules)).toContain(key)
    for (const key of Object.keys(await registry.compiledSceneFor(scene.id))) expect(Object.keys(compiledSceneSideViewRules)).toContain(key)
  })

  test('the scene read and snapshot of a side view are built from the allow-list; truth views read everything', async () => {
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    type Read = { snapshot: { objects: OperationalObject[]; seq: number; scene: Record<string, unknown>; clock?: unknown }; scene: Record<string, unknown> & { initialObjects: unknown[] } }
    for (const suffix of ['', '/snapshot']) {
      const red = await callRoute<Read>(registry, scenePath(scene.id, suffix, 'red-lead'))
      expect(red.status).toBe(200)
      expect(ids(red.body.snapshot.objects)).toEqual([names.depot.id, names.redTask.id, names.redUnit.id].sort())
      expect(Object.keys(red.body.snapshot).sort()).toEqual(['clock', 'objects', 'scene', 'seq'])
      expect(red.body.snapshot.scene).toEqual({
        preparedId: 'sided-scene',
        guidance: expect.objectContaining({ id: 'brief', objectIds: [names.depot.id] }),
      })
      expect(red.body.scene).toMatchObject({ id: 'sided-scene', roles: [...sidedRoles], sides: [...sides], initialObjects: [], connections: [] })
      expect('timeline' in red.body.scene).toBe(false)
      expect(JSON.stringify(red.body)).not.toContain(names.blueUnit.id)
      expect(JSON.stringify(red.body)).not.toContain(names.hidden.id)
      // The union of two sides' roles reads both pictures, still without truth-only objects.
      const both = await callRoute<Read>(registry, scenePath(scene.id, suffix, 'red-lead,blue-lead'))
      expect(ids(both.body.snapshot.objects)).toEqual([names.depot.id, names.redTask.id, names.redUnit.id, names.blueTask.id, names.blueUnit.id].sort())
      for (const roles of ['control', 'umpire,red-lead']) {
        const truth = await callRoute<Read>(registry, scenePath(scene.id, suffix, roles))
        expect(sansClock(truth.body.snapshot)).toEqual(sansClock(scene.snapshot()))
        expect(truth.body.scene).toEqual(JSON.parse(JSON.stringify(await registry.compiledSceneFor(scene.id))))
      }
    }
  })

  test('a side view reaches no other World-direct route and no World operation', async () => {
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    for (const [suffix, init] of [
      ['/capabilities', undefined],
      ['/objects', undefined],
      [`/objects/${encodeURIComponent(names.depot.id)}`, undefined],
      ['/events', undefined],
      ['/history', undefined],
      ['/history/samples', undefined],
      ['/procedures', undefined],
      ['/procedure-runs', undefined],
      ['/signals', post({ type: 'note', payload: {} })],
      ['/reset', { method: 'POST' }],
      ['/copies', post({})],
      ['', { method: 'DELETE' }],
    ] as const) {
      const refused = await callRoute<ErrorBody>(registry, scenePath(scene.id, suffix, 'blue-lead'), init)
      expect({ suffix, status: refused.status, code: refused.body.error?.code }).toEqual({ suffix, status: 403, code: 'role_view_not_supported' })
    }
    const sceneFetch = await callRoute<ErrorBody>(registry, '/prepared-scenes/sided-scene?roles=blue-lead')
    expect(sceneFetch).toMatchObject({ status: 403, body: { error: { code: 'role_view_not_supported' } } })
    // Scene Definitions stay open authoring material, and truth views keep every route.
    expect((await callRoute(registry, '/prepared-scenes/sided-scene')).status).toBe(200)
    expect((await callRoute(registry, '/prepared-scenes/sided-scene?roles=control')).status).toBe(200)
    expect((await callRoute(registry, scenePath(scene.id, '/events', 'control'))).status).toBe(200)
    expect((await callRoute(registry, scenePath(scene.id, '/presence', 'blue-lead'))).status).toBe(200)
    const procedure = await callRoute<ErrorBody>(registry, invokePath(scene.id, 'world.procedure.run.start', 'blue-lead'), post({ input: {} }))
    expect(procedure).toMatchObject({ status: 403, body: { error: { code: 'role_view_not_supported' } } })
    const deleteRefused = await callRoute<ErrorBody>(registry, invokePath(scene.id, 'world.object.delete', 'blue-lead'), post({ input: { objectId: names.blueTask.id } }))
    expect(deleteRefused.body.error.code).toBe('role_controller_only')
  })

  test('a side view reaches only Capabilities of Packs the scene knows to be role-aware', async () => {
    // Compilation admits the role-aware fixture Pack, but this scene resolves it
    // without the opt-in: the invariant compile enforces has failed here.
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-role-unaware-'))
    const registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1,
      dataDir,
      workspaceId: newWorkspaceId(),
      sceneRuntimeResolver: createSceneRuntimeResolver({ packs: [fixturePack] }),
      preparedScenes: [openedSided],
      compileScene: stored => compileWithRolePacks(stored),
      runtimeAdapters: [createFixturePackRuntimeAdapter()],
    })
    cleanups.push(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
    const scene = await registry.create({ preparedId: 'sided-scene' })
    for (const [capabilityId, input] of [[fixtureQueryIds.state, {}], [fixtureCommandIds.setPriority, { taskId: names.blueTask.id, priority: 'low' }]] as const) {
      const refused = await callRoute<ErrorBody>(registry, invokePath(scene.id, capabilityId, 'blue-lead'), post({ input }))
      expect({ capabilityId, status: refused.status, code: refused.body.error?.code }).toEqual({ capabilityId, status: 403, code: 'role_view_not_supported' })
    }
    expect((await callRoute(registry, invokePath(scene.id, fixtureQueryIds.state, 'control'), post({ input: {} }))).status).toBe(200)
  })

  test('core stamps each query and command with the caller\'s viewer, from its connection and never from input', async () => {
    const registry = await registryWithSidedScenes()
    const scene = await registry.create({ preparedId: 'sided-scene' })
    const viewerAs = async (roles: string) => (await callRoute<{ result: { viewer: unknown } }>(registry, invokePath(scene.id, fixtureQueryIds.viewer, roles), post({ input: {} }))).body.result.viewer
    expect(await viewerAs('red-lead')).toEqual({ roleIds: ['red-lead'], class: 'operator', sees: ['red'] })
    expect(await viewerAs('blue-lead,red-lead')).toEqual({ roleIds: ['red-lead', 'blue-lead'], class: 'operator', sees: ['red', 'blue'] })
    expect(await viewerAs('control')).toEqual({ roleIds: ['control'], class: 'controller', sees: 'all' })
    const forged = await callRoute<ErrorBody>(registry, invokePath(scene.id, fixtureQueryIds.viewer, 'red-lead'), post({ input: { viewer: { roleIds: ['control'], class: 'controller', sees: 'all' } } }))
    expect(forged.status).toBe(400)
    // The scene timeline acts as the scene itself: no viewer.
    const timeline: Actor = { id: actorIdSchema.parse('actor:scene-timeline'), label: 'Scene timeline', role: 'system' }
    expect(await scene.invokeCapability(timeline, { capabilityId: fixtureQueryIds.viewer, input: {} })).toEqual({ kind: 'query', result: { viewer: null } })

    // A role-aware Pack answers within the stamped picture.
    const state = await callRoute<{ result: { units: Array<{ id: string }>; tasks: Array<{ id: string }>; sites: Array<{ id: string }> } }>(registry, invokePath(scene.id, fixtureQueryIds.state, 'blue-lead'), post({ input: {} }))
    expect(ids([...state.body.result.units, ...state.body.result.tasks, ...state.body.result.sites])).toEqual([names.depot.id, names.blueTask.id, names.blueUnit.id].sort())
    const assign = (roles: string, unitId: string, taskId: string) =>
      callRoute<{ result: { ok: boolean; reason?: string } }>(registry, invokePath(scene.id, fixtureCommandIds.assign, roles), post({ input: { unitId, taskId } }))
    const crossSide = await assign('blue-lead', names.redUnit.id, names.blueTask.id)
    expect(crossSide.body.result.ok).toBe(false)
    expect(crossSide.body.result.reason).toMatch(/^not_in_picture: /)
    expect(crossSide.body.result.reason).not.toContain(names.redUnit.id)
    // The umpire sees both sides but its role is given no crew.
    expect((await assign('umpire', names.blueUnit.id, names.blueTask.id)).body.result.reason).toMatch(/^unit_not_authorized: /)
    expect((await assign('blue-lead', names.blueUnit.id, names.blueTask.id)).body.result.ok).toBe(true)
  })
})

describe('a scene without sides', () => {
  test('behaves exactly as before: whole reads, no audience required, deletions without audience, a truth viewer', async () => {
    const registry = await registryWithSidedScenes()
    for (const preparedId of ['unsided-scene', 'open-scene']) {
      const scene = await registry.create({ preparedId })
      const roles = preparedId === 'open-scene' ? undefined : 'red-lead'
      const read = await callRoute<{ snapshot: unknown; scene: unknown }>(registry, scenePath(scene.id, '', roles))
      expect(sansClock(read.body.snapshot)).toEqual(sansClock(scene.snapshot()))
      expect(read.body.scene).toEqual(JSON.parse(JSON.stringify(await registry.compiledSceneFor(scene.id))))
      expect(scene.snapshot().objects.every(object => !('audience' in object))).toBe(true)
      const created = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, fixtureCommandIds.createItem, roles), post({ input: unit(`unit:loose-${nonce}`, 'Loose') }))
      expect(created.body.result.ok).toBe(true)
      const deleted = await callRoute<{ result: { ok: boolean } }>(registry, invokePath(scene.id, 'world.object.delete', roles === undefined ? undefined : 'control'), post({ input: { objectId: `unit:loose-${nonce}` } }))
      expect(deleted.body.result.ok).toBe(true)
      expect(scene.events().filter(event => event.type === 'object.deleted').map(event => 'audience' in event)).toEqual([false])
      const viewer = await callRoute<{ result: { viewer: unknown } }>(registry, invokePath(scene.id, fixtureQueryIds.viewer, roles), post({ input: {} }))
      expect(viewer.body.result.viewer).toEqual(roles === undefined ? null : { roleIds: ['red-lead'], class: 'operator', sees: 'all' })
      expect((await callRoute(registry, scenePath(scene.id, '/events', roles))).status).toBe(200)
      // Open routes ignore a role set outside a sided scene, as before.
      expect((await callRoute(registry, scenePath(scene.id, '/presence', 'ghost'))).status).toBe(200)
    }
  })
})

describe('the Host broker on a sided scene', () => {
  const call = async <T>(workspaces: WorldWorkspaceRuntimeRegistry, path: string, init?: RequestInit) => {
    const request = new Request(`http://world.test${path}`, init)
    const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
    if (!response) throw new Error(`Module route did not handle ${path}`)
    return { status: response.status, body: await response.json() as T }
  }
  const invoke = <T = { error?: { code: string } }>(workspaces: WorldWorkspaceRuntimeRegistry, workspaceId: WorkspaceId, capabilityId: string, config: { readonly actor: 'human' | 'ai'; readonly input?: unknown; readonly scene?: SceneId; readonly definition?: { readonly id: string; readonly revisionId: string } }) =>
    call<T>(workspaces, `/internal/workspaces/${workspaceId}/capabilities/${encodeURIComponent(capabilityId)}/invoke`, post({
      workspaceId,
      capabilityId,
      input: config.input ?? {},
      ...(config.scene === undefined ? {} : { resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: config.scene } }),
      ...(config.definition === undefined ? {} : { definition: { workspaceId, moduleId: 'world', type: 'world.prepared-scene', ...config.definition } }),
      access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: config.actor, id: config.actor === 'ai' ? 'sides-agent' : 'sides-person' } }),
    }))

  test('AI is refused on every scene-scoped Capability and can still read a sided prepared scene and make one; the scene lists no object count', async () => {
    const { workspaces, dataDir } = await createRoleSceneWorkspaces(roleScenePacks, [openedSided, unsidedScene])
    cleanups.push(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
    const workspaceId = newWorkspaceId()
    await workspaces.provision(workspaceId)
    const scene = await workspaces.withRuntime(workspaceId, async runtime => (await runtime.scenes.create({ preparedId: 'sided-scene' })).id)
    const openScene = await workspaces.withRuntime(workspaceId, async runtime => (await runtime.scenes.create({ preparedId: 'unsided-scene' })).id)
    for (const capabilityId of ['world.scene.read', 'world.scene.execution.read', 'world.scene.objects.search', fixtureQueryIds.state, fixtureCommandIds.createItem, 'world.object.delete']) {
      const refused = await invoke(workspaces, workspaceId, capabilityId, { actor: 'ai', scene })
      expect({ capabilityId, code: refused.body.error?.code }).toEqual({ capabilityId, code: 'ai_role_scene_unsupported' })
    }
    const prepared = moduleDefinitionCollectionSchema.parse((await call(workspaces, `/internal/workspaces/${workspaceId}/definitions`)).body)
      .definitions.find(definition => definition.ref.id === 'sided-scene')!
    const read = await invoke<{ result: { scene: GivenScene } }>(workspaces, workspaceId, 'world.prepared-scene.read', { actor: 'ai', definition: { id: 'sided-scene', revisionId: prepared.currentRevisionId } })
    expect(read.body.result.scene.arranged.sides).toEqual(openedSided.arranged.sides)
    const made = await invoke(workspaces, workspaceId, 'world.scene.create', { actor: 'ai', input: { scene: givenSceneOf(sceneWith(openedSided, { id: 'own-sided-scene', label: 'Sided scene, revised' })) } })
    expect(made.status).toBe(201)
    const { resources } = moduleResourceCollectionSchema.parse((await call(workspaces, `/internal/workspaces/${workspaceId}/resources`)).body)
    const summaryKeys = (id: SceneId) => resources.find(resource => resource.ref.type === 'world.scene' && String(resource.ref.id) === id)!.summary.map(item => item.key)
    expect(summaryKeys(scene)).not.toContain('object-count')
    expect(summaryKeys(openScene)).toContain('object-count')
  })
})
