// The scene store's requests at World's own server, with the real plugins and data in a temporary folder, one test for
// each request of the contract both sites answer (Leitbild wiki, world/scenes-and-sessions.md) and each status and code
// in it: a new scene, its record read and sent whole with its edit token or from a session, its versions, the list by
// author, and sessions, each a scene of the reserved Workspace made from one version of the record
// (core/api/scene-store-api.ts).
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { builtinWorldStartup } from '../src/builtin-startup.ts'
import { createServer } from '../src/core/api/server.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { formGiven } from '../src/core/scenes/components.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createSceneStore } from '../src/core/scenes/scene-store.ts'
import { scenePaths } from '../src/core/scenes/stored.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { worldWorkspacePaths } from '../src/core/workspaces/paths.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import type { SceneId } from '../src/core/model/index.ts'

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
    sceneStore: createSceneStore({ dataDir, compileScene: compile, form: formGiven(assembly.plugins), preparedScenes }),
  })
  base = `http://127.0.0.1:${server.port}`
  stop = async () => { await server.stop(); await workspaces.shutdown() }
})
afterAll(async () => { await stop(); await rm(dataDir, { recursive: true, force: true }) })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
/** Every answer, but the one that gave its token: none may hold an edit token. */
const answers: string[] = [], tokens: string[] = []
const call = async (method: string, path: string, body?: unknown, token?: string, raw?: string) => {
  const response = await fetch(`${base}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token === undefined ? {} : { 'Edit-Token': token }) },
    ...(raw !== undefined ? { body: raw } : body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text(), parsed = JSON.parse(text) as any
  if (method === 'POST' && path === '/api/scenes' && response.status === 201) tokens.push(parsed.editToken); else answers.push(text)
  return { status: response.status, text, body: parsed, headers: response.headers }
}
const scenes = async () => (await workspaces.getOrLoad(RESERVED_WORKSPACE.id)).scenes
type Session = { scene: string; session: SceneId; from: { scene: string; version: number }; door: unknown; view: string }
const started = async (scene: string, input: unknown = {}, status = 201) => {
  const answer = await call('POST', `/api/scenes/${scene}/sessions`, input)
  expect(answer.status).toBe(status)
  return answer.body as Session
}
/** A new scene made from a shipped one: its id and token. */
const copied = async (from = 'supply-run') => {
  const made = await call('POST', '/api/scenes', { from })
  expect(made.status).toBe(201)
  return { scene: made.body.scene as string, token: made.body.editToken as string }
}
const read = async (scene: string) => (await call('GET', `/api/scenes/${scene}`)).body
const relabelled = async (scene: string, token: string, label: string) => {
  const record = await read(scene)
  return await call('PUT', `/api/scenes/${scene}`, { ...record, arranged: { ...record.arranged, label } }, token)
}
const newSessionId = () => `scene-${crypto.randomUUID()}`

describe('a new scene', () => {
  test('{} gives a v4 uuid, its token once, the view and the edit link; until its first send a read is 404 not_sent and a session start 409', async () => {
    const made = await call('POST', '/api/scenes', {}), { scene, editToken } = made.body
    expect(made).toMatchObject({ status: 201, body: { view: `/?scene=${scene}`, edit: `/?scene=${scene}#edit=${editToken}` } })
    expect(scene).toMatch(UUID)
    expect(editToken).toMatch(UUID)
    expect(await call('GET', `/api/scenes/${scene}`)).toMatchObject({ status: 404, body: { error: { code: 'not_sent', message: `Nothing has been sent to scene ${scene} yet` } } })
    expect(await call('POST', `/api/scenes/${scene}/sessions`, {})).toMatchObject({ status: 409, body: { error: { code: 'not_sent' } } })
    expect(await call('POST', `/api/scenes/${scene}/sessions`, { version: 0 })).toMatchObject({ status: 409, body: { error: { code: 'not_sent' } } })
    expect(await call('POST', '/api/scenes', { from: scene })).toMatchObject({ status: 404, body: { error: { code: 'not_sent' } } })
  })

  test('made from another, it holds that one\'s record at version 0, from it at its version; a scene there is not is 404', async () => {
    const { scene } = await copied()
    expect((await read(scene)).arranged).toMatchObject({ id: scene, label: 'Supply run', from: { scene: 'supply-run', version: 0 } })
    expect((await read(scene)).told.version).toBe(0)
    expect(await call('POST', '/api/scenes', { from: 'no-such-scene' })).toMatchObject({ status: 404, body: { error: { code: 'scene_not_found' } } })
  })

  test('another method is 405, a body that is not JSON or holds other words 400', async () => {
    expect(await call('DELETE', '/api/scenes')).toMatchObject({ status: 405, body: { error: { code: 'method_not_allowed' } } })
    expect(await call('POST', '/api/scenes', undefined, undefined, '{not json')).toMatchObject({ status: 400, body: { error: { code: 'invalid_request' } } })
    expect(await call('POST', '/api/scenes', { from: 'supply-run', label: 'x' })).toMatchObject({ status: 400, body: { error: { code: 'invalid_request' } } })
  })
})

describe('a scene read and sent whole', () => {
  test('a read is the record as stored, not kept by a browser, to any origin; one there is not is 404 scene_not_found, to any origin too', async () => {
    const shipped = await call('GET', '/api/scenes/supply-run')
    expect(shipped.status).toBe(200)
    expect([shipped.headers.get('cache-control'), shipped.headers.get('access-control-allow-origin')]).toEqual(['no-store', '*'])
    const none = await call('GET', `/api/scenes/${crypto.randomUUID()}`)
    expect(none).toMatchObject({ status: 404, body: { error: { code: 'scene_not_found' } } })
    expect(none.headers.get('access-control-allow-origin')).toBe('*')
    expect(await call('POST', '/api/scenes/supply-run')).toMatchObject({ status: 405 })
  })

  test('a GET followed by an unchanged PUT gives 200, the same version and empty changes; an edited PUT one more and what changed', async () => {
    const { scene, token } = await copied(), record = await read(scene)
    expect(await call('PUT', `/api/scenes/${scene}`, record, token)).toMatchObject({ status: 200, body: { scene, version: 0, changes: { came: [], gone: [], other: [] } } })
    expect(await relabelled(scene, token, 'Supply run, edited')).toMatchObject({ status: 200, body: { scene, version: 1, changes: { came: [], gone: [], other: ['label'] } } })
    expect(await read(scene)).toMatchObject({ arranged: { label: 'Supply run, edited' }, told: { version: 1 } })
  }, 60_000)

  test('without the token, with a wrong one, or to a shipped scene: 403 edit_token, naming the copy to make; nothing is stored', async () => {
    const { scene } = await copied(), record = await read(scene)
    for (const token of [undefined, crypto.randomUUID()]) {
      expect(await call('PUT', `/api/scenes/${scene}`, record, token)).toMatchObject({ status: 403, body: { error: { code: 'edit_token', message: expect.stringContaining(`POST /api/scenes {"from": "${scene}"}`) } } })
    }
    expect(await call('PUT', '/api/scenes/supply-run', await read('supply-run'), crypto.randomUUID())).toMatchObject({ status: 403, body: { error: { code: 'edit_token' } } })
    expect(await call('PUT', `/api/scenes/${crypto.randomUUID()}`, record, crypto.randomUUID())).toMatchObject({ status: 404, body: { error: { code: 'scene_not_found' } } })
    expect(await read(scene)).toEqual(record)
  })

  test('an old version is 409 with the version now; another id, a changed from, a scene that does not compile or a note that is not a text is 422 with every fault', async () => {
    const { scene, token } = await copied(), old = await read(scene)
    await relabelled(scene, token, 'Version 1')
    expect(await call('PUT', `/api/scenes/${scene}`, old, token)).toMatchObject({ status: 409, body: { error: { code: 'version', details: { version: 1 } } } })
    const now = await read(scene)
    const both = await call('PUT', `/api/scenes/${scene}`, { ...now, arranged: { ...now.arranged, id: 'another', from: { scene: 'supply-run', version: 7 } } }, token)
    expect(both).toMatchObject({ status: 422, body: { error: { code: 'faults' } } })
    expect(both.body.error.details.faults.map((fault: { code: string }) => fault.code)).toEqual(['id', 'from'])
    const { date: _, ...undated } = now.arranged.conditions
    expect(await call('PUT', `/api/scenes/${scene}`, { ...now, arranged: { ...now.arranged, conditions: undated } }, token))
      .toMatchObject({ status: 422, body: { error: { code: 'faults', details: { faults: [{ text: 'conditions.date: a scene World plays says when it begins' }] } } } })
    expect(await call('PUT', `/api/scenes/${scene}`, { ...now, told: { ...now.told, notes: { author: 3 } } }, token))
      .toMatchObject({ status: 422, body: { error: { code: 'faults', details: { faults: [{ text: 'told.notes.author: is a text' }] } } } })
    expect(await read(scene)).toEqual(now)
  }, 60_000)

  test('a scene with more faults than five is refused with all of them, each with its code', async () => {
    const { scene, token } = await copied(), now = await read(scene)
    const lacking = Object.fromEntries(Array.from({ length: 7 }, (_, index) => [`x${index}`, { is: 'call', label: 'X' }]))
    const refused = await call('PUT', `/api/scenes/${scene}`, { ...now, arranged: { ...now.arranged, parts: { ...now.arranged.parts, ...lacking } } }, token)
    expect(refused).toMatchObject({ status: 422, body: { error: { code: 'faults' } } })
    const faults = refused.body.error.details.faults as { text: string; code?: string }[]
    expect(faults.filter(fault => fault.code === 'needs').map(fault => fault.text.split(':')[0])).toEqual(Object.keys(lacking).map(name => `parts.${name}`))
  }, 60_000)

  test('a scene of things none of which World plays is 422 other_site, naming the other site; a mix is refused as faults', async () => {
    const { scene, token } = await copied(), now = await read(scene)
    const room = { arranged: { format: 'scene/1', id: scene, label: 'A control room', from: now.arranged.from, conditions: { date: '2026-09-03T08:00:00Z' }, parts: { desk: { is: 'desk-station' }, wall: { is: 'video-wall' } } }, told: { version: 0 } }
    expect(await call('PUT', `/api/scenes/${scene}`, room, token)).toMatchObject({ status: 422, body: { error: { code: 'other_site', details: { site: 'https://synergon.mightwork.ai' } } } })
    const mixed = await call('PUT', `/api/scenes/${scene}`, { ...now, arranged: { ...now.arranged, parts: { ...now.arranged.parts, desk: { is: 'desk-station' } } } }, token)
    expect(mixed).toMatchObject({ status: 422, body: { error: { code: 'faults' } } })
    expect(await read(scene)).toEqual(now)
  }, 60_000)
})

describe('a session sent to its scene', () => {
  test('the session\'s record as it stands becomes the next version, with the scene\'s own id and from; unchanged, the same version', async () => {
    const { scene, token } = await copied(), { session } = await started(scene, { paused: true })
    const registry = await scenes(), stored = (await registry.storedScene(session))!
    await registry.arrange(session, { arranged: { ...stored.arranged, from: undefined, label: 'Changed in the session' }, told: (({ version: _, ...texts }) => texts)(stored.told) }, (await import('../src/core/scenes/stored.ts')).sceneDigest(stored))
    expect(await call('PUT', `/api/scenes/${scene}`, { session }, token)).toMatchObject({ status: 200, body: { scene, version: 1, changes: { came: [], gone: [], other: ['label'] } } })
    expect((await read(scene)).arranged).toMatchObject({ id: scene, label: 'Changed in the session', from: { scene: 'supply-run', version: 0 } })
    const again = await started(scene, { paused: true })
    expect(await call('PUT', `/api/scenes/${scene}`, { session: again.session }, token)).toMatchObject({ status: 200, body: { version: 1, changes: { came: [], gone: [], other: [] } } })
  }, 60_000)

  test('403 without the token; 404 session_not_found for no session of this scene; 409 when the scene has moved past the session\'s version', async () => {
    const { scene, token } = await copied(), other = await copied()
    const { session } = await started(scene, { paused: true })
    expect(await call('PUT', `/api/scenes/${scene}`, { session })).toMatchObject({ status: 403, body: { error: { code: 'edit_token' } } })
    expect(await call('PUT', `/api/scenes/${other.scene}`, { session }, other.token)).toMatchObject({ status: 404, body: { error: { code: 'session_not_found' } } })
    expect(await call('PUT', `/api/scenes/${scene}`, { session: newSessionId() }, token)).toMatchObject({ status: 404, body: { error: { code: 'session_not_found' } } })
    await relabelled(scene, token, 'Version 1')
    expect(await call('PUT', `/api/scenes/${scene}`, { session }, token)).toMatchObject({ status: 409, body: { error: { code: 'version', details: { version: 1 } } } })
  }, 60_000)
})

describe('sessions', () => {
  test('two session starts give two scenes of the reserved Workspace, each with the arranged id of the scene, its from and its view', async () => {
    const { scene } = await copied()
    const [one, two] = [await started(scene), await started(scene)]
    expect(one.session).toMatch(/^scene-/)
    expect(one.session).not.toBe(two.session)
    for (const { session } of [one, two]) {
      expect((await (await scenes()).storedScene(session))!.arranged).toMatchObject({ id: scene, from: { scene, version: 0 } })
    }
    expect(one).toMatchObject({ scene, from: { scene, version: 0 }, view: `/?scene=${scene}&session=${one.session}`, door: { resource: { workspaceId: RESERVED_WORKSPACE.id, type: 'world.scene', id: one.session } } })
  }, 60_000)

  test('a session keeps the version it was made from, over Reset; a new one has the newest, or the version asked for', async () => {
    const { scene, token } = await copied()
    const old = await started(scene, { paused: true })
    await relabelled(scene, token, 'Version 1')
    const fresh = await started(scene, { paused: true }), back = await started(scene, { paused: true, version: 0 })
    expect([old.from.version, fresh.from.version, back.from.version]).toEqual([0, 1, 0])
    await (await scenes()).reset(old.session)
    expect((await call('GET', `/api/scenes/${scene}/sessions/${old.session}`)).body.from).toEqual({ scene, version: 0 })
    expect((await (await scenes()).storedScene(old.session))!.arranged.label).toBe('Supply run')
    expect((await (await scenes()).storedScene(fresh.session))!.arranged.label).toBe('Version 1')
    expect((await (await scenes()).storedScene(back.session))!.arranged.label).toBe('Supply run')
    expect(await call('POST', `/api/scenes/${scene}/sessions`, { version: 9 })).toMatchObject({ status: 404, body: { error: { code: 'version_not_found' } } })
    expect(await call('POST', `/api/scenes/${crypto.randomUUID()}/sessions`, {})).toMatchObject({ status: 404, body: { error: { code: 'scene_not_found' } } })
    expect(await call('POST', `/api/scenes/${scene}/sessions`, { paused: true, speed: 2 })).toMatchObject({ status: 400, body: { error: { code: 'invalid_request' } } })
    expect(await call('GET', `/api/scenes/${scene}/sessions`)).toMatchObject({ status: 405 })
  }, 60_000)

  test('a named session is made under its name (201), joined as it stands (200), refused when of another scene (409) or not of World\'s form (400)', async () => {
    const { scene, token } = await copied(), other = await copied(), name = newSessionId()
    const [first, second] = await Promise.all([call('POST', `/api/scenes/${scene}/sessions`, { session: name }), call('POST', `/api/scenes/${scene}/sessions`, { session: name })])
    expect([first.status, second.status].sort()).toEqual([200, 201])
    expect(first.body).toMatchObject({ scene, session: name, from: { scene, version: 0 }, view: `/?scene=${scene}&session=${name}` })
    await relabelled(scene, token, 'Version 1')
    expect(await call('POST', `/api/scenes/${scene}/sessions`, { session: name, version: 1, paused: true })).toMatchObject({ status: 200, body: { session: name, from: { version: 0 } } })
    expect(await call('POST', `/api/scenes/${other.scene}/sessions`, { session: name })).toMatchObject({ status: 409, body: { error: { code: 'session_of_another_scene' } } })
    for (const session of ['scene-nothing', `scene-${crypto.randomUUID().toUpperCase()}`, crypto.randomUUID()]) {
      expect(await call('POST', `/api/scenes/${scene}/sessions`, { session })).toMatchObject({ status: 400, body: { error: { code: 'invalid_request' } } })
    }
  }, 60_000)

  test('a named session that no longer loads is made again under its name', async () => {
    const { scene } = await copied(), name = newSessionId()
    await started(scene, { session: name, paused: true })
    await workspaces.close(RESERVED_WORKSPACE.id)
    // Its record no longer compiles and it has no saved moment to go on from, so it cannot load.
    const paths = scenePaths(worldWorkspacePaths(dataDir, RESERVED_WORKSPACE.id).scenes, name as SceneId)
    const broken = JSON.parse(await readFile(paths.scene, 'utf8'))
    for (const part of Object.values(broken.arranged.parts) as { is: string }[]) part.is = 'no-such-component'
    await writeFile(paths.scene, JSON.stringify(broken))
    await rm(paths.now, { recursive: true, force: true })
    expect((await started(scene, { session: name, paused: true })).session).toBe(name as SceneId)
    expect((await (await scenes()).load(name as SceneId)).failure()).toBeNull()
  }, 60_000)

  test('a session is read without loading anything; one of another scene is not found', async () => {
    const { scene } = await copied(), { session } = await started(scene, { paused: true })
    const other = await copied()
    await workspaces.close(RESERVED_WORKSPACE.id)
    expect(await call('GET', `/api/scenes/${scene}/sessions/${session}`)).toMatchObject({ status: 200, body: { scene, session, from: { scene, version: 0 }, view: `/?scene=${scene}&session=${session}` } })
    expect(workspaces.getLoaded(RESERVED_WORKSPACE.id)).toBeUndefined()
    expect(await call('GET', `/api/scenes/${other.scene}/sessions/${session}`)).toMatchObject({ status: 404, body: { error: { code: 'session_not_found' } } })
    expect((await call('GET', `/api/scenes/${scene}/sessions/scene-nothing-here`)).status).toBe(404)
    expect(await call('POST', `/api/scenes/${scene}/sessions/${session}`)).toMatchObject({ status: 405 })
  }, 60_000)

  test('a copy of a session is another session of the same scene and version', async () => {
    const { scene } = await copied(), { session } = await started(scene, { paused: true })
    const copy = await (await scenes()).copy(session, { name: 'What-if' })
    expect(await call('GET', `/api/scenes/${scene}/sessions/${copy.id}`)).toMatchObject({ status: 200, body: { scene, session: copy.id, from: { scene, version: 0, at: 0 } } })
  }, 60_000)

  test('maximum pace and background execution play in a session', async () => {
    const { session } = await started('supply-run', { paused: true })
    const registry = await scenes()
    expect(await registry.setExecution(session, { playback: 'playing', pace: 'maximum' })).toMatchObject({ playback: 'playing', pace: 'maximum' })
    await registry.setExecution(session, { playback: 'paused' })
    expect(await registry.setBackgroundExecution(session, true)).toBeDefined()
    await registry.setBackgroundExecution(session, false)
  }, 60_000)
})

describe('versions', () => {
  test('every version stored is listed, oldest first, with when; a new scene lists none, a shipped one its one without at', async () => {
    const { scene, token } = await copied()
    await relabelled(scene, token, 'Version 1')
    const listed = await call('GET', `/api/scenes/${scene}/versions`)
    expect(listed).toMatchObject({ status: 200, body: { scene } })
    expect(listed.body.versions.map((entry: { version: number }) => entry.version)).toEqual([0, 1])
    for (const entry of listed.body.versions) expect(Date.parse(entry.at)).not.toBeNaN()
    const fresh = await call('POST', '/api/scenes', {})
    expect((await call('GET', `/api/scenes/${fresh.body.scene}/versions`)).body).toEqual({ scene: fresh.body.scene, versions: [] })
    expect((await call('GET', '/api/scenes/supply-run/versions')).body).toEqual({ scene: 'supply-run', versions: [{ version: 0 }] })
    expect(await call('GET', `/api/scenes/${crypto.randomUUID()}/versions`)).toMatchObject({ status: 404, body: { error: { code: 'scene_not_found' } } })
  }, 60_000)

  test('a version is read as it was stored; one never stored is 404 version_not_found', async () => {
    const { scene, token } = await copied(), zero = await read(scene)
    await relabelled(scene, token, 'Version 1')
    expect((await call('GET', `/api/scenes/${scene}/versions/0`)).body).toEqual(zero)
    expect((await call('GET', `/api/scenes/${scene}/versions/1`)).body.arranged.label).toBe('Version 1')
    for (const n of ['2', '01', 'one']) expect(await call('GET', `/api/scenes/${scene}/versions/${n}`)).toMatchObject({ status: 404, body: { error: { code: 'version_not_found' } } })
    expect(await call('GET', `/api/scenes/${crypto.randomUUID()}/versions/0`)).toMatchObject({ status: 404, body: { error: { code: 'scene_not_found' } } })
    expect(await call('PUT', `/api/scenes/${scene}/versions/0`, zero, token)).toMatchObject({ status: 405 })
  }, 60_000)
})

describe('read as text', () => {
  /** A text answer, and an error's body read as JSON. */
  const text = async (path: string, method = 'GET') => {
    const response = await fetch(`${base}${path}`, { method }), body = await response.text()
    answers.push(body)
    const type = response.headers.get('content-type') ?? ''
    return { status: response.status, body, error: type.startsWith('application/json') ? JSON.parse(body).error : undefined, type, headers: response.headers }
  }
  /** The checks every text path answers alike, from a path that reads the record and its label. */
  const readsAsText = async (path: string, label: string) => {
    const full = await text(path)
    expect([full.status, full.type, full.headers.get('cache-control'), full.headers.get('access-control-allow-origin')])
      .toEqual([200, 'text/markdown; charset=utf-8', 'no-store', '*'])
    expect(full.body).toStartWith(`# ${label}\n`)
    expect((await text(`${path}?view=full`)).body).toBe(full.body)
    const briefing = await text(`${path}?view=briefing`)
    expect(briefing.body).toStartWith(`# ${label}\n`)
    expect(briefing.body).not.toContain('## What happens')
    const other = await text(`${path}?view=x`)
    expect([other.status, other.error?.code, other.headers.get('access-control-allow-origin')]).toEqual([400, 'invalid_request', '*'])
    expect((await text(path, 'POST')).status).toBe(405)
    return full.body
  }

  test('a scene is its record as people read it, with what happens in the full view only; one there is not is 404 scene_not_found, one never sent 404 not_sent', async () => {
    expect(await readsAsText('/api/scenes/supply-run/text', 'Supply run')).toContain('## What happens')
    expect((await text(`/api/scenes/${crypto.randomUUID()}/text`)).error?.code).toBe('scene_not_found')
    const fresh = await call('POST', '/api/scenes', {})
    expect((await text(`/api/scenes/${fresh.body.scene}/text`)).error?.code).toBe('not_sent')
  })

  test('a version is read as it was stored; one never stored is 404 version_not_found, a scene there is not 404 scene_not_found', async () => {
    const { scene, token } = await copied()
    await relabelled(scene, token, 'Version 1')
    await readsAsText(`/api/scenes/${scene}/versions/0/text`, 'Supply run')
    await readsAsText(`/api/scenes/${scene}/versions/1/text`, 'Version 1')
    for (const n of ['2', 'one']) expect((await text(`/api/scenes/${scene}/versions/${n}/text`)).error?.code).toBe('version_not_found')
    expect((await text(`/api/scenes/${crypto.randomUUID()}/versions/0/text`)).error?.code).toBe('scene_not_found')
  }, 60_000)

  test('a session is read as it stands, made from its scene; one of another scene is 404 session_not_found', async () => {
    const { scene } = await copied(), { session } = await started(scene, { paused: true })
    expect(await readsAsText(`/api/scenes/${scene}/sessions/${session}/text`, 'Supply run')).toContain(`made from \`${scene}\` version 0`)
    const other = await copied()
    expect((await text(`/api/scenes/${other.scene}/sessions/${session}/text`)).error?.code).toBe('session_not_found')
    expect((await text(`/api/scenes/${scene}/sessions/scene-nothing-here/text`)).error?.code).toBe('session_not_found')
  }, 60_000)
})

describe('the list by author', () => {
  test('every scene whose told.notes.author is exactly the text, the most recently sent first, never a session or a shipped scene; 400 without author', async () => {
    const author = `Kari ${crypto.randomUUID()}`
    const noted = async (label: string, who = author) => {
      const { scene, token } = await copied(), record = await read(scene)
      expect((await call('PUT', `/api/scenes/${scene}`, { ...record, arranged: { ...record.arranged, label }, told: { ...record.told, notes: { author: who } } }, token)).status).toBe(200)
      return scene
    }
    const first = await noted('First'), second = await noted('Second')
    await noted('Someone else\'s', `${author}, not`)
    await started(second, { paused: true })
    const listed = await call('GET', `/api/scenes?author=${encodeURIComponent(author)}`)
    expect(listed).toMatchObject({ status: 200, body: { scenes: [{ scene: second, label: 'Second', version: 1, view: `/?scene=${second}` }, { scene: first, label: 'First', version: 1, view: `/?scene=${first}` }] } })
    expect(listed.body.scenes).toHaveLength(2)
    // A copy keeps the notes but not their author, until its own author sends it.
    const copy = await call('POST', '/api/scenes', { from: first })
    expect((await read(copy.body.scene)).told.notes?.author).toBeUndefined()
    expect((await call('GET', `/api/scenes?author=${encodeURIComponent(author)}`)).body.scenes).toHaveLength(2)
    expect(await call('GET', '/api/scenes')).toMatchObject({ status: 400, body: { error: { code: 'invalid_request' } } })
  }, 60_000)
})

describe('a stored record this release cannot read', () => {
  test('is refused saying what is wrong (409 scene_unreadable) on read, text, session start and copy; its author\'s list names it and still lists the rest; its author\'s correct send replaces it', async () => {
    const author = `Kari ${crypto.randomUUID()}`
    const noted = async (label: string) => {
      const { scene, token } = await copied(), record = await read(scene)
      expect((await call('PUT', `/api/scenes/${scene}`, { ...record, arranged: { ...record.arranged, label }, told: { ...record.told, notes: { author } } }, token)).status).toBe(200)
      return { scene, token }
    }
    const good = await noted('Readable'), bad = await noted('Spoiled'), mine = await read(bad.scene)
    const file = join(dataDir, 'scenes', bad.scene, 'scene.json'), list = `/api/scenes?author=${encodeURIComponent(author)}`
    // As a release with another form would find it: a label that is no text.
    await writeFile(file, JSON.stringify({ ...mine, arranged: { ...mine.arranged, label: 5 } }))
    /** The status alone: an answer that is no JSON has one too. */
    const status = async (method: string, path: string, body?: unknown) => (await fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })).status
    expect(await status('GET', `/api/scenes/${bad.scene}`)).toBe(409)
    const refused = await call('GET', `/api/scenes/${bad.scene}`)
    expect(refused.body.error).toMatchObject({ code: 'scene_unreadable', message: expect.stringContaining(bad.scene) })
    expect(refused.body.error.details.faults).toEqual([{ code: 'bad-shape', text: 'label: a scene has a label' }])
    expect(await status('GET', `/api/scenes/${bad.scene}/text`)).toBe(409)
    expect(await status('POST', `/api/scenes/${bad.scene}/sessions`, {})).toBe(409)
    expect(await status('POST', '/api/scenes', { from: bad.scene })).toBe(409)
    // The list goes on without it, and names it to its author only.
    const listed = await call('GET', list)
    expect(listed).toMatchObject({ status: 200, body: { scenes: [{ scene: good.scene, label: 'Readable' }], unreadable: [{ scene: bad.scene, view: `/?scene=${bad.scene}` }] } })
    expect(listed.body.scenes).toHaveLength(1)
    expect((await call('GET', '/api/scenes?author=Nobody%20at%20all')).body).toEqual({ scenes: [] })
    // Only its author replaces it, with the file as it was read: at the newest version kept, with its from.
    expect((await call('PUT', `/api/scenes/${bad.scene}`, mine)).status).toBe(403)
    expect(await call('PUT', `/api/scenes/${bad.scene}`, { ...mine, told: { ...mine.told, version: 0 } }, bad.token)).toMatchObject({ status: 409, body: { error: { code: 'version', details: { version: 1 } } } })
    expect(await call('PUT', `/api/scenes/${bad.scene}`, mine, bad.token)).toMatchObject({ status: 200, body: { version: 2 } })
    expect(await read(bad.scene)).toMatchObject({ arranged: { label: 'Spoiled', from: mine.arranged.from }, told: { version: 2, notes: { author } } })
    expect((await call('GET', list)).body).toMatchObject({ scenes: [{ scene: bad.scene, version: 2 }, { scene: good.scene }] })
    expect((await call('GET', list)).body.unreadable).toBeUndefined()
    // A file that is no JSON names no author: refused the same, and the lists go on.
    await writeFile(file, '{ "arranged": ')
    expect((await call('GET', `/api/scenes/${bad.scene}`)).body.error.code).toBe('scene_unreadable')
    expect((await call('GET', list)).body).toEqual({ scenes: [{ scene: good.scene, label: 'Readable', version: 1, view: `/?scene=${good.scene}` }] })
  }, 60_000)
})

test('the requests the scene store replaces are gone: the screens\' list, their runs and ensure, and the prepared scene as it compiles', async () => {
  const world = `/api/workspaces/${RESERVED_WORKSPACE.id}/world`
  for (const [method, path] of [['GET', '/live-surfaces'], ['GET', '/live-surfaces/scenes'], ['POST', '/live-surfaces/ensure'], ['GET', '/prepared-scenes/supply-run']] as const) {
    const response = await fetch(`${base}${world}${path}`, { method, headers: { 'Content-Type': 'application/json', Origin: base }, ...(method === 'POST' ? { body: '{}' } : {}) })
    expect([path, response.status]).toEqual([path, 404])
  }
})

test('no answer holds an edit token, but the one that gave it', () => {
  expect(tokens.length).toBeGreaterThan(10)
  for (const token of tokens) expect(answers.filter(text => text.includes(token))).toEqual([])
})
