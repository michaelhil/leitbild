import { afterEach, beforeEach, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import type { PluginRuntimeAdapter } from '../src/simulation/protocol.ts'
import { fixtureRuntimeId } from './fixtures/fixture-plugin.ts'
import { fixtureCommandIds } from './fixtures/fixture-runtime.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'

// A page asks its scene something several times a second. One press of "Reset scene" is one reset: it lets the requests
// under way finish, and those sent meanwhile wait behind it. Until 23 December 2026 it was refused as busy.

let dataDir = ''
let registry: SceneRegistry
let scene: SceneRuntime
/** While set, a command sent to the fixture Runtime answers only once this is resolved. */
let gate: { readonly promise: Promise<void>; readonly entered: () => void } | null = null

const adapters: ReadonlyArray<PluginRuntimeAdapter> = createTestPluginRuntimeAdapters().map(adapter => adapter.id !== fixtureRuntimeId ? adapter : {
  ...adapter,
  connect: async connectConfig => {
    const connection = await adapter.connect(connectConfig)
    return { ...connection, sendCommand: async (command, context) => {
      const result = await connection.sendCommand(command, context)
      if (gate) { gate.entered(); await gate.promise }
      return result
    } }
  },
})

const begin = async (requestsEndWithinMs?: number): Promise<void> => {
  registry = createSceneRegistry({ dataDir, workspaceId: newWorkspaceId(), ...testSceneAuthoring(), runtimeAdapters: adapters, sceneRuntimeResolver: createTestSceneRuntimeResolver(),
    ...(requestsEndWithinMs === undefined ? {} : { requestsEndWithinMs }) })
  scene = await registry.create({ preparedId: 'test-response' })
}
beforeEach(async () => { gate = null; dataDir = await mkdtemp(join(tmpdir(), 'scene-reset-waits-')) })
afterEach(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

const ask = async (method: string, path: string, body?: unknown): Promise<{ readonly status: number; readonly body: any }> => {
  const request = new Request(`http://leitbild.test/api/workspaces/${registry.workspaceId}/world/scenes/${scene.id}${path}`,
    { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  const accessContext = accessContextSchema.parse({ workspaceId: registry.workspaceId, requestId: newRequestId(), actor: { kind: 'anonymous' } })
  const response = await handleSceneApi(request, new URL(request.url), { registry, accessContext, roleHolders: () => ({}) })
  if (!response) throw new Error(`${path} was not handled`)
  return { status: response.status, body: await response.json() }
}
/** A request under way: it holds the scene, as the API's do, and is busy in it until `finish`. */
const requestUnderWay = async () => {
  let finish!: () => void, entered!: () => void
  const inside = new Promise<void>(resolve => { entered = resolve })
  gate = { promise: new Promise<void>(resolve => { finish = resolve }), entered }
  const answer = ask('POST', `/capabilities/${fixtureCommandIds.announce}/invoke`, { input: { text: 'hello' } })
  await inside
  gate = null
  return { answer, finish }
}
const settled = async (promise: Promise<unknown>, ms: number): Promise<boolean> =>
  await Promise.race([promise.then(() => true, () => true), Bun.sleep(ms).then(() => false)])

test('a reset lets the request under way finish, and then resets', async () => {
  await begin()
  const under = await requestUnderWay()
  const reset = ask('POST', '/reset')
  expect(await settled(reset, 100)).toBe(false)
  under.finish()
  expect((await under.answer).status).toBe(200)
  expect((await reset).status).toBe(200)
  expect(registry.get(scene.id)).not.toBe(scene)
}, 60_000)

test('a page that never stops asking does not keep a reset waiting, and every question of it is answered', async () => {
  await begin()
  const under = await requestUnderWay()
  let asking = true
  const statuses: number[] = []
  const page = Array.from({ length: 4 }, async () => { while (asking) { statuses.push((await ask('GET', '/snapshot')).status); await Bun.sleep(0) } })
  await Bun.sleep(20)
  const reset = ask('POST', '/reset')
  await Bun.sleep(20)
  under.finish()
  const answer = await reset
  await Bun.sleep(20)
  asking = false
  await Promise.all(page)
  expect(answer.status).toBe(200)
  expect(new Set(statuses)).toEqual(new Set([200]))
}, 60_000)

test('two people who press at once both get a scene begun again', async () => {
  await begin()
  const under = await requestUnderWay()
  const resets = [ask('POST', '/reset'), ask('POST', '/reset')]
  await Bun.sleep(20)
  under.finish()
  expect((await Promise.all(resets)).map(({ status }) => status)).toEqual([200, 200])
}, 60_000)

test('a request that does not end is said, the scene plays on, and later ones are answered', async () => {
  await begin(50)
  const under = await requestUnderWay()
  const refused = await ask('POST', '/reset')
  expect([refused.status, refused.body.error.code]).toEqual([409, 'scene_busy'])
  expect(registry.get(scene.id)).toBe(scene)
  expect((await ask('GET', '/snapshot')).status).toBe(200)
  under.finish()
  expect((await under.answer).status).toBe(200)
  expect((await ask('POST', '/reset')).status).toBe(200)
}, 60_000)
