import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { afterAll, beforeAll, expect, spyOn, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { handleSceneApi } from '../src/core/api/scene-routes.ts'
import { createServer } from '../src/core/api/server.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import { answerProcessPlantObservationQuery, processPlantObservationCapabilityIds } from '../src/plugins/process-plant/observation/query.ts'
import { processPlantPlugin } from '../src/plugins/process-plant/plugin.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from '../src/plugins/process-plant/sim/adapter.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { plantAt, sceneOf } from './fixtures/scene.ts'

// What a plugin refuses reaches the page as JSON with the plugin's own code and words. It went on as an error nobody caught,
// so Bun answered 500 in plain text, and the display window showed "Unexpected token 'S'" (LD-01, 24 December 2026).

let registry: SceneRegistry, scene: SceneRuntime, dataDir: string
const plugins = [processPlantPlugin], written = sceneOf({ id: 'refusal', parts: { unit: plantAt('Unit', 11.47, 59.087) } })
beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'leitbild-refusal-'))
  registry = createSceneRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, workspaceId: newWorkspaceId(), preparedScenes: [written],
    compileScene: stored => compileScene(stored, plugins, { routing: createDirectRoutingAdapter() }),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), runtimeAdapters: [createLocalProcessPlantPluginRuntimeAdapter()] })
  scene = await registry.create({ preparedId: 'refusal' })
  await scene.setClock({ paused: true })
})
afterAll(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

const ask = async (suffix: string, body?: unknown) => {
  const request = new Request(`http://world.test/api/workspaces/${registry.workspaceId}/world/scenes/${scene.id}/${suffix}`,
    body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const accessContext = accessContextSchema.parse({ workspaceId: registry.workspaceId, requestId: newRequestId(), actor: { kind: 'human', id: 'human-refusal' } })
  const response = (await handleSceneApi(request, new URL(request.url), { registry, accessContext, roleHolders: () => ({}) }))!
  return { status: response.status, body: await response.json() as { readonly error?: { readonly code: string; readonly message: string } } }
}

test('the display of a unit that does not run: the plant\'s own refusal, not a 500 in plain text', async () => {
  expect((await ask('displays/default', { subject: 'unit' })).status).toBe(200)
  // The unit stands in the scene, and its plugin runs no plant for it.
  const original = scene.observations.bind(scene), spy = spyOn(scene, 'observations').mockImplementation(actor => ({ ...original(actor),
    declarations: async objectIds => answerProcessPlantObservationQuery({ request: { capabilityId: processPlantObservationCapabilityIds.declarations, input: { objectIds } } as never, plants: new Map(), recording: {} as never }) as never }))
  try {
    expect(await ask('displays/default', { subject: 'unit' })).toMatchObject({ status: 404, body: { error: { code: 'capability_target_not_found', message: 'No Process Plant unit in this scene' } } })
  } finally { spy.mockRestore() }
})

test('a procedure source nobody has: World\'s own refusal', async () => {
  const refused = await ask('procedures?sourceId=nobody')
  expect(refused).toMatchObject({ status: 404, body: { error: { code: 'capability_target_not_found' } } })
  expect(refused.body.error!.message).toStartWith('Unknown procedure source: nobody')
})

test('an error nobody answered for: the platform\'s form with 500, and the reason only in the log', async () => {
  const log = spyOn(console, 'error').mockImplementation(() => {})
  const server = createServer({ workspaces: { list: async () => { throw new Error('a path of the server') }, shutdown: async () => {} } as never, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1' })
  try {
    const response = await fetch(`http://127.0.0.1:${server.port}/health/details`)
    expect([response.status, await response.json()]).toEqual([500, { error: { code: 'internal_error', message: 'World could not answer; its log says why' } }])
    expect(log).toHaveBeenCalledTimes(1)
  } finally { log.mockRestore(); await server.stop() }
})
