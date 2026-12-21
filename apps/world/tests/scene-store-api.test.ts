// The scene store's requests at World's own server, with the real plugins and data in a temporary folder: a new scene,
// its record read and sent whole with its edit token, and sessions, each a scene of the reserved Workspace made from one
// version of the record (core/api/scene-store-api.ts).
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { builtinWorldStartup } from '../src/builtin-startup.ts'
import { createServer } from '../src/core/api/server.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createSceneStore } from '../src/core/scenes/scene-store.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { sceneIdSchema, type SceneId } from '../src/core/model/index.ts'

let base = '', dataDir = '', workspaces: WorldWorkspaceRuntimeRegistry, stop: () => Promise<void>

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'world-scene-store-api-'))
  const routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing })
  const { preparedScenes } = builtinWorldStartup(assembly.plugins)
  const compile = (stored: Parameters<typeof compileScene>[0]) => compileScene(stored, assembly.plugins, { routing })
  workspaces = createWorldWorkspaceRuntimeRegistry({
    dataDir, idleRuntimeCloseDelayMs: -1,
    moduleState: createWorldModuleState({ dataDir }),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }),
    compileScene: compile, preparedScenes, runtimeAdapters: assembly.runtimeAdapters,
  })
  await workspaces.provision(RESERVED_WORKSPACE.id)
  const server = createServer({
    workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1',
    sceneStore: { store: createSceneStore({ dataDir, compileScene: compile, preparedScenes }), dataDir },
  })
  base = `http://127.0.0.1:${server.port}`
  stop = async () => { await server.stop(); await workspaces.shutdown() }
})
afterAll(async () => { await stop(); await rm(dataDir, { recursive: true, force: true }) })

/** Every answer, but the one that gave its token: none may hold an edit token. */
const answers: string[] = [], tokens: string[] = []
const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const response = await fetch(`${base}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token === undefined ? {} : { 'Edit-Token': token }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text(), parsed = JSON.parse(text) as any
  if (method === 'POST' && path === '/api/scenes' && response.status === 201) tokens.push(parsed.editToken); else answers.push(text)
  return { status: response.status, text, body: parsed }
}
const scenes = async () => (await workspaces.getOrLoad(RESERVED_WORKSPACE.id)).scenes
const started = async (scene: string, input: unknown = {}) => {
  const answer = await call('POST', `/api/scenes/${scene}/sessions`, input)
  expect(answer.status).toBe(201)
  return answer.body as { scene: string; session: SceneId; from: { scene: string; version: number }; door: unknown }
}
/** A new scene made from a shipped one, sent once: its id, token and the record as GET gives it. */
const sentScene = async (from = 'supply-run') => {
  const made = await call('POST', '/api/scenes', { from })
  expect(made.status).toBe(201)
  return { scene: made.body.scene as string, token: made.body.editToken as string }
}

describe('a scene read and sent whole', () => {
  test('a GET followed by an unchanged PUT gives 200 and the same version; an edited PUT gives one more', async () => {
    const { scene, token } = await sentScene()
    const read = await call('GET', `/api/scenes/${scene}`)
    expect(read.status).toBe(200)
    const same = await call('PUT', `/api/scenes/${scene}`, read.body, token)
    expect(same).toMatchObject({ status: 200, body: { scene, version: read.body.told.version } })
    const edited = { ...read.body, arranged: { ...read.body.arranged, label: 'Supply run, edited' } }
    expect(await call('PUT', `/api/scenes/${scene}`, edited, token)).toMatchObject({ status: 200, body: { scene, version: read.body.told.version + 1 } })
    const again = await call('GET', `/api/scenes/${scene}`)
    expect(again.body.arranged.label).toBe('Supply run, edited')
    expect(again.body.told.version).toBe(read.body.told.version + 1)
  }, 60_000)

  test('a new scene has a v4 uuid; before its first send a GET answers 404 and a session start 409', async () => {
    const made = await call('POST', '/api/scenes', {})
    expect(made).toMatchObject({ status: 201, body: { view: `/?scene=${made.body.scene}` } })
    expect(made.body.scene).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(await call('GET', `/api/scenes/${made.body.scene}`)).toMatchObject({ status: 404, body: { error: { code: 'not_sent', message: `Nothing has been sent to scene ${made.body.scene} yet` } } })
    expect(await call('POST', `/api/scenes/${made.body.scene}/sessions`, {})).toMatchObject({ status: 409, body: { error: { code: 'not_sent' } } })
    expect((await call('PUT', `/api/scenes/${made.body.scene}`, { arranged: {}, told: { version: 0 } })).status).toBe(403)
    expect((await call('GET', `/api/scenes/${crypto.randomUUID()}`)).status).toBe(404)
  })
})

describe('sessions', () => {
  test('two session starts give two scenes of the reserved Workspace, each with the arranged id of the scene', async () => {
    const { scene } = await sentScene()
    const [one, two] = [await started(scene), await started(scene)]
    expect(one.session).toMatch(/^scene-/)
    expect(two.session).toMatch(/^scene-/)
    expect(one.session).not.toBe(two.session)
    for (const { session } of [one, two]) {
      expect((await (await scenes()).storedScene(session))!.arranged).toMatchObject({ id: scene, from: { scene, version: 0 } })
    }
    expect(one).toMatchObject({ scene, from: { scene, version: 0 }, door: { resource: { workspaceId: RESERVED_WORKSPACE.id, type: 'world.scene', id: one.session } } })
  }, 60_000)

  test('a session keeps the version it was made from, over Reset; a new one has the version now', async () => {
    const made = await call('POST', '/api/scenes', {}), scene = made.body.scene as string, token = made.body.editToken as string
    const shipped = await call('GET', '/api/scenes/supply-run')
    expect(await call('PUT', `/api/scenes/${scene}`, { ...shipped.body, arranged: { ...shipped.body.arranged, id: scene } }, token)).toMatchObject({ status: 200, body: { version: 1 } })
    const old = await started(scene, { paused: true })
    const read = await call('GET', `/api/scenes/${scene}`)
    expect(await call('PUT', `/api/scenes/${scene}`, { ...read.body, arranged: { ...read.body.arranged, label: 'Version 2' } }, token)).toMatchObject({ status: 200, body: { version: 2 } })
    const fresh = await started(scene, { paused: true })
    expect([old.from.version, fresh.from.version]).toEqual([1, 2])
    expect((await call('GET', `/api/scenes/${scene}/sessions/${old.session}`)).body.from).toEqual({ scene, version: 1 })
    await (await scenes()).reset(old.session)
    expect((await call('GET', `/api/scenes/${scene}/sessions/${old.session}`)).body.from).toEqual({ scene, version: 1 })
    expect((await (await scenes()).storedScene(old.session))!.arranged.label).toBe('Supply run')
    expect((await (await scenes()).storedScene(fresh.session))!.arranged.label).toBe('Version 2')
  }, 60_000)

  test('a session is read without loading anything; one of another scene is not found', async () => {
    const { scene } = await sentScene(), { session } = await started(scene, { paused: true })
    const other = await sentScene()
    await workspaces.close(RESERVED_WORKSPACE.id)
    expect(await call('GET', `/api/scenes/${scene}/sessions/${session}`)).toMatchObject({ status: 200, body: { scene, session, from: { scene, version: 0 } } })
    expect(workspaces.getLoaded(RESERVED_WORKSPACE.id)).toBeUndefined()
    expect(await call('GET', `/api/scenes/${other.scene}/sessions/${session}`)).toMatchObject({ status: 404, body: { error: { code: 'session_not_found' } } })
    expect((await call('GET', `/api/scenes/${scene}/sessions/scene-nothing-here`)).status).toBe(404)
  }, 60_000)

  test('maximum pace plays in a session and is still refused for a screen\'s scene-ext- scene', async () => {
    const { session } = await started('supply-run', { paused: true })
    const registry = await scenes()
    expect(await registry.setExecution(session, { playback: 'playing', pace: 'maximum' })).toMatchObject({ playback: 'playing', pace: 'maximum' })
    await registry.setExecution(session, { playback: 'paused' })
    expect(await registry.setBackgroundExecution(session, true)).toBeDefined()
    await registry.setBackgroundExecution(session, false)
    const screen = sceneIdSchema.parse(`scene-ext-${'a'.repeat(26)}`)
    await registry.ensure(screen, { preparedId: 'supply-run' })
    await expect(registry.setExecution(screen, { playback: 'playing', pace: 'maximum' })).rejects.toMatchObject({ code: 'shared_screens_refused' })
    await expect(registry.setBackgroundExecution(screen, true)).rejects.toMatchObject({ code: 'shared_screens_refused' })
  }, 60_000)

  test('no answer holds an edit token, but the one that gave it', () => {
    expect(tokens.length).toBeGreaterThan(3)
    for (const token of tokens) expect(answers.filter(text => text.includes(token))).toEqual([])
  })
})
