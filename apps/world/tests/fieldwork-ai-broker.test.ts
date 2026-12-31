import { accessContextSchema, moduleCapabilityCollectionSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import type { IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import type { RecommendAnswer } from '../src/engines/dispatch/laws/recommendation-schema.ts'
import type { Situation } from '../src/engines/dispatch/laws/situation/schema.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScenes } from '../src/scenes/definitions.ts'

/**
 * E.4, unpaid: an AI agent dispatches in the open halden-emergency scene
 * through the World Capability path the Host broker calls (the World module
 * API, actor kind `ai`): situation, recommend, unit.order, undo, and a
 * two-stop delivery, each refusal with its own code. The same agent in the
 * sided halden-border scene is refused by the role gate.
 */

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
const prepared = builtinScenes.filter(scene => ['halden-emergency', 'halden-border'].includes(scene.arranged.id))
let dataDir = ''
let workspaces: WorldWorkspaceRuntimeRegistry
const workspaceId: WorkspaceId = newWorkspaceId()

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'fieldwork-ai-broker-'))
  workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir, moduleState: createWorldModuleState({ dataDir }), runtimeAdapters: assembly.runtimeAdapters,
    workspaceCapabilities: assembly.plugins.flatMap(plugin => plugin.workspaceCapabilities ?? []),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }), preparedScenes: prepared,
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
  })
  await workspaces.provision(workspaceId)
})
afterAll(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

const route = async (path: string, init?: RequestInit): Promise<{ readonly status: number; readonly body: any }> => {
  const request = new Request(`http://world.test${path}`, init)
  const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
  if (!response) throw new Error(`Module route did not handle ${path}`)
  return { status: response.status, body: await response.json() }
}
const ai = async (capabilityId: string, scene: SceneId, input: unknown = {}) => await route(`/internal/workspaces/${workspaceId}/capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ workspaceId, capabilityId, input, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene }, access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: 'ai', id: 'fieldwork-test-agent' } }) }),
})
const startScene = async (preparedId: string): Promise<SceneId> => await workspaces.withRuntime(workspaceId, async runtime => {
  const scene = await runtime.scenes.create({ preparedId })
  await scene.setClock({ paused: true })
  return scene.id
})
const sceneOf = async (id: SceneId) => await workspaces.withRuntime(workspaceId, async runtime => runtime.scenes.get(id)!)
const forward = async (id: SceneId, seconds: number): Promise<void> => {
  const scene = await sceneOf(id)
  const at = Date.parse(scene.snapshot().clock!.currentTime)
  await scene.runMaximumPace(new Date(at + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
}

const unitRow = (situation: Situation, unitId: string) => situation.units.find(unit => unit.id === unitId)!

describe('an AI agent dispatches in the open halden-emergency scene', () => {
  test('the dispatch surface is found by its words: situation says start here and carries the search terms', async () => {
    const listed = moduleCapabilityCollectionSchema.parse((await route(`/internal/workspaces/${workspaceId}/capabilities`)).body)
    const situation = listed.capabilities.find(capability => capability.id === 'world.fieldwork.situation')!
    expect(situation.searchTerms).toEqual(expect.arrayContaining(['dispatch', 'what is running']))
    expect(situation.description).toContain('Start here')
    expect(listed.capabilities.filter(capability => capability.id.startsWith('world.fieldwork.')).map(capability => String(capability.id)).sort()).toEqual([
      'world.fieldwork.configuration', 'world.fieldwork.outcomes', 'world.fieldwork.recommend', 'world.fieldwork.site.set', 'world.fieldwork.situation', 'world.fieldwork.task.advice.shown', 'world.fieldwork.task.ask', 'world.fieldwork.task.close', 'world.fieldwork.task.create', 'world.fieldwork.task.package', 'world.fieldwork.task.type.set',
      'world.fieldwork.unit.adjust', 'world.fieldwork.unit.create', 'world.fieldwork.unit.engage', 'world.fieldwork.unit.halt', 'world.fieldwork.unit.options', 'world.fieldwork.unit.order',
      'world.fieldwork.unit.place', 'world.fieldwork.unit.plan.routes', 'world.fieldwork.unit.recall', 'world.fieldwork.unit.set-roe',
      'world.fieldwork.unit.stop.remove', 'world.fieldwork.unit.undo',
    ])
  })

  test('situation, recommend, unit.order: three calls dispatch the waiting call, attributed to the agent', async () => {
    const scene = await startScene('halden-emergency')
    const situation = (await ai('world.fieldwork.situation', scene)).body.result as Situation
    const waiting = situation.calls[0]!
    expect(waiting).toMatchObject({ id: 'tistedal-fall', priority: { code: 'P2' } })
    const recommendation = (await ai('world.fieldwork.recommend', scene, { taskId: waiting.id })).body.result as RecommendAnswer
    const suggested = recommendation.proposal!.units[0]!.unitId
    expect(recommendation.proposal?.order).toEqual({ units: [suggested], stops: [{ taskId: waiting.id }] })
    const ordered = await ai('world.fieldwork.unit.order', scene, recommendation.proposal!.order)
    expect(ordered).toMatchObject({ status: 200, body: { result: { ok: true, commandId: expect.stringMatching(/^command:/) } } })
    const after = (await ai('world.fieldwork.situation', scene)).body.result as Situation
    expect(unitRow(after, suggested)).toMatchObject({ phase: 'mobilizing', lastOrder: { by: { label: 'AI agent' }, commandId: ordered.body.result.commandId } })
    expect(after.calls[0]!.assigned).toMatchObject([{ unitId: suggested, by: { label: 'AI agent' } }])
  })

  test('a busy unit without when, and now with the wrong drops, are refused each with its own code', async () => {
    const scene = await startScene('halden-emergency')
    await ai('world.fieldwork.unit.order', scene, { units: ['amb-4'], stops: [{ taskId: 'tistedal-fall' }] })
    await forward(scene, 45)
    const situation = (await ai('world.fieldwork.situation', scene)).body.result as Situation
    const crash = situation.calls.find(call => call.label.startsWith('C-2'))!
    expect(await ai('world.fieldwork.unit.order', scene, { units: ['amb-4'], stops: [{ taskId: crash.id }] })).toMatchObject({ status: 409, body: { error: { code: 'when_required' } } })
    expect(await ai('world.fieldwork.unit.order', scene, { units: ['amb-4'], stops: [{ taskId: crash.id }], when: 'now', drops: crash.id })).toMatchObject({ status: 409, body: { error: { code: 'drops_mismatch' } } })
  })

  test('undo is bound to its order: a stale command id is refused newer_order_exists, the latest is accepted', async () => {
    const scene = await startScene('halden-emergency')
    const first = await ai('world.fieldwork.unit.order', scene, { units: ['amb-1'], stops: [{ point: { type: 'Point', coordinates: [11.39, 59.13] } }] })
    const second = await ai('world.fieldwork.unit.order', scene, { units: ['amb-1'], stops: [{ taskId: 'tistedal-fall' }] })
    expect(await ai('world.fieldwork.unit.undo', scene, { unitId: 'amb-1', commandId: first.body.result.commandId })).toMatchObject({ status: 409, body: { error: { code: 'newer_order_exists' } } })
    expect(await ai('world.fieldwork.unit.undo', scene, { unitId: 'amb-1', commandId: second.body.result.commandId })).toMatchObject({ status: 200, body: { result: { ok: true } } })
  })

  test('two recommendations with an order between never propose the same unit', async () => {
    const scene = await startScene('halden-emergency')
    const first = (await ai('world.fieldwork.recommend', scene, { taskId: 'tistedal-fall' })).body.result as RecommendAnswer
    await ai('world.fieldwork.unit.order', scene, first.proposal!.order)
    const again = (await ai('world.fieldwork.recommend', scene, { taskId: 'tistedal-fall' })).body.result as RecommendAnswer
    for (const unitId of first.proposal!.order.units) expect(again.proposal?.order.units ?? []).not.toContain(unitId)
  })

  test('pick up at C-2 and deliver to the triage post: one order, delivered there', async () => {
    const scene = await startScene('halden-emergency')
    await forward(scene, 45)
    const crash = ((await ai('world.fieldwork.situation', scene)).body.result as Situation).calls.find(call => call.label.startsWith('C-2'))!
    const ordered = await ai('world.fieldwork.unit.order', scene, { units: ['amb-2'], stops: [{ taskId: crash.id }, { siteId: 'remmen-triage' }] })
    expect(ordered.status).toBe(200)
    expect(unitRow((await ai('world.fieldwork.situation', scene)).body.result, 'amb-2').plan.map((stop: { verb: string }) => stop.verb)).toEqual(['pick-up', 'deliver'])
    await forward(scene, 20 * 60)
    const triage = ((await ai('world.fieldwork.situation', scene)).body.result as Situation).sites.find(site => site.id === 'remmen-triage')
    expect(triage).toBeDefined()
    const received = (await sceneOf(scene)).snapshot().objects.find(object => object.id === 'remmen-triage')!.pluginData as { readonly received?: Readonly<Record<string, number>> }
    expect(received.received).toEqual({ urgent: 1 })
  }, 120_000)
})

describe('the same agent in a sided scene', () => {
  test('is refused by the role gate', async () => {
    const scene = await startScene('halden-border')
    expect(await ai('world.fieldwork.situation', scene)).toMatchObject({ status: 403, body: { error: { code: 'ai_role_scene_unsupported' } } })
    expect(await ai('world.fieldwork.unit.order', scene, { units: ['unit-x'], stops: [{ taskId: 'task-y' }] })).toMatchObject({ status: 403, body: { error: { code: 'ai_role_scene_unsupported' } } })
  })
})
