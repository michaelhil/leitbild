// The Leitbild manual (apps/leitbild/manual/llms.txt) against the site as it runs: World and the Host in-process, as
// workspace-platform.test.ts builds them, with the real plugins and data in a temporary folder. Every request the manual
// names answers on its path, every capability it names is in the registry, the Host serves it at /llms.txt, it stays under
// 25 KB, the skeleton it shows compiles, plays and reads as text, and the answers hold the words it tells an agent to read.
// It fails when the manual and the site part.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { chmod, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { RESERVED_WORKSPACE, moduleRegistrationSchema } from '@leitbild/contracts'
import { createServer as createWorldServer } from '../../../apps/world/src/core/api/server.ts'
import { createWorldModuleState } from '../../../apps/world/src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../../../apps/world/src/core/workspaces/runtime-registry.ts'
import { createWorldApplicationAssembly } from '../../../apps/world/src/app-assembly.ts'
import { compileScene } from '../../../apps/world/src/core/scenes/compile.ts'
import { formGiven } from '../../../apps/world/src/core/scenes/components.ts'
import { createSceneStore } from '../../../apps/world/src/core/scenes/scene-store.ts'
import { createSceneRuntimeResolver } from '../../../apps/world/src/core/scenes/runtime-resolver.ts'
import { createDirectRoutingAdapter } from '../../../apps/world/src/routing/direct-adapter.ts'
import { builtinWorldStartup } from '../../../apps/world/src/builtin-startup.ts'
import { handleAgentsModuleApi } from '../../../apps/agents/src/api/workspace-module-api.ts'
import { createDeploymentRuntime } from '../../../apps/agents/src/core/deployment-runtime.ts'
import { createAgentsModuleState } from '../../../apps/agents/src/core/workspaces/module-state.ts'
import {
  createWorkspaceRuntimeRegistry as createAgentsWorkspaceRuntimeRegistry,
  type WorkspaceRuntimeRegistry as AgentsWorkspaceRuntimeRegistry,
} from '../../../apps/agents/src/core/workspaces/runtime-registry.ts'
import { createWorkspaceHost } from '../../../apps/leitbild/src/host.ts'
import { createModuleGateway } from '../../../apps/leitbild/src/module-gateway.ts'
import { createWorkspaceHostServer } from '../../../apps/leitbild/src/server.ts'
import { createWorkspaceStore } from '../../../apps/leitbild/src/store.ts'

const manualPath = join(import.meta.dir, '../../../apps/leitbild/manual/llms.txt')
const manual = await Bun.file(manualPath).text()
const reserved = RESERVED_WORKSPACE.id

/** Every request the manual names, as `METHOD /path` in code: once each. */
const requests = [...new Set([...manual.matchAll(/`(GET|POST|PUT) (\/[^`\s]*)/g)].map(([, method, path]) => `${method} ${path}`))]
/** The skeleton under "The shape of a scene": the manual's first JSON block, `<S>` standing for the scene's id. */
const skeleton = manual.slice(manual.indexOf('## The shape of a scene')).match(/```json\n([\s\S]*?)\n```/)![1]!
/** The scripts the manual shows, as an agent saves them: `lb`, then `door`. */
const scripts = [...manual.matchAll(/```sh\n([\s\S]*?)\n```/g)].map(([, text]) => text!)
/** Every capability the manual names, as an id in code. */
const capabilities = [...new Set([...manual.matchAll(/`(world\.[a-z0-9-]+(?:\.[a-z0-9-]+)+)`/g)].map(([, id]) => id!))]

const cleanup: Array<() => Promise<void> | void> = []
let worldBase = '', hostBase = ''

beforeAll(async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-manual-'))
  const originalHome = process.env.LEITBILD_HOME, originalProvider = process.env.PROVIDER, originalWiki = process.env.LEITBILD_KNOWLEDGE_SNAPSHOT
  process.env.LEITBILD_HOME = join(dataDir, 'agents')
  process.env.PROVIDER = 'ollama'
  // A wiki of one page: the published wiki is private, and GitHub's runner does not have it.
  process.env.LEITBILD_KNOWLEDGE_SNAPSHOT = join(dataDir, 'knowledge.json')
  await Bun.write(process.env.LEITBILD_KNOWLEDGE_SNAPSHOT, JSON.stringify({ revision: 'a'.repeat(40), documents: [{ path: 'index.md', content: '# A scene\n\nWhat stands where, and what is said about it.' }] }))
  cleanup.push(async () => {
    if (originalHome === undefined) delete process.env.LEITBILD_HOME; else process.env.LEITBILD_HOME = originalHome
    if (originalProvider === undefined) delete process.env.PROVIDER; else process.env.PROVIDER = originalProvider
    if (originalWiki === undefined) delete process.env.LEITBILD_KNOWLEDGE_SNAPSHOT; else process.env.LEITBILD_KNOWLEDGE_SNAPSHOT = originalWiki
    await rm(dataDir, { recursive: true, force: true })
  })

  // World as src/index.ts makes it, with its store of scenes and straight-line routing.
  const routing = createDirectRoutingAdapter()
  const assembly = createWorldApplicationAssembly({ routing })
  const { preparedScenes, featuredDefinitions } = builtinWorldStartup(assembly.plugins)
  const compile = (stored: Parameters<typeof compileScene>[0]) => compileScene(stored, assembly.plugins, { routing })
  const workspaces = createWorldWorkspaceRuntimeRegistry({
    dataDir, idleRuntimeCloseDelayMs: -1,
    moduleState: createWorldModuleState({ dataDir }),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }),
    compileScene: compile, preparedScenes, runtimeAdapters: assembly.runtimeAdapters,
    workspaceCapabilities: assembly.plugins.flatMap(plugin => plugin.workspaceCapabilities ?? []),
  })
  const world = createWorldServer({
    workspaces, featuredDefinitions, bindHost: '127.0.0.1', port: 0, uiDistPath: dataDir,
    sceneStore: createSceneStore({ dataDir, compileScene: compile, form: formGiven(assembly.plugins), preparedScenes }),
  })
  cleanup.push(() => world.stop())

  let agentsRegistry: AgentsWorkspaceRuntimeRegistry | undefined
  const agentsState = createAgentsModuleState()
  const agents = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    async fetch(request) {
      if (!agentsRegistry) return Response.json({ error: { code: 'runtime_unavailable' } }, { status: 503 })
      return await handleAgentsModuleApi(request, new URL(request.url), { state: agentsState, registry: agentsRegistry })
        ?? new Response('Not found', { status: 404 })
    },
  })
  cleanup.push(() => agents.stop(true))

  const store = createWorkspaceStore(':memory:')
  cleanup.push(() => store.close())
  const registration = (moduleId: string, port: number) =>
    moduleRegistrationSchema.parse({ moduleId, internalBaseUrl: `http://127.0.0.1:${port}`, manifestPath: '/.well-known/workspace-module' })
  const host = createWorkspaceHost({ store, modules: createModuleGateway({ registrations: [registration('world', world.port), registration('agents', agents.port!)] }) })
  // As src/index.ts gives it: the Host serves the manual file (a variable, so a Host without the field still takes it).
  const hostConfig = { host, bindHost: '127.0.0.1', port: 0, uiDistPath: dataDir, manualPath }
  const site = createWorkspaceHostServer(hostConfig)
  cleanup.push(() => site.stop(true))
  hostBase = `http://127.0.0.1:${site.port}`
  worldBase = `http://127.0.0.1:${world.port}`
  agentsRegistry = createAgentsWorkspaceRuntimeRegistry({ deployment: createDeploymentRuntime(), moduleState: agentsState, workspaceHostUrl: hostBase, idleMs: 1_000_000 })
  cleanup.push(() => agentsRegistry?.shutdown())
  await host.ensureReserved()
})

afterAll(async () => {
  for (const operation of cleanup.splice(0).reverse()) await operation()
})

/** The public site's split (leitbild.caddy): World answers /api/scenes, the Host everything else. */
const baseOf = (path: string) => /^\/api\/scenes(?:[/?]|$)/.test(path) ? worldBase : hostBase
const ask = async (method: string, path: string, body?: unknown, token?: string) => {
  const response = await fetch(`${baseOf(path)}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Synergon': '1', ...(token === undefined ? {} : { 'Edit-Token': token }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await response.text()
  let json: any = null
  try { json = JSON.parse(text) } catch {}
  return { status: response.status, json, text }
}
/** A capability invoked through the door, as the manual says. */
const invoke = (capability: string, input: unknown, resource?: unknown) =>
  ask('POST', `/api/workspaces/${reserved}/capabilities/${capability}/invoke`, { ...(resource === undefined ? {} : { resource }), input })

/** A scene of one's own made from the shipped supply run and sent once with another label: version 1. */
const sentScene = async (label = 'Supply run, sent by the manual test') => {
  const made = await ask('POST', '/api/scenes', { from: 'supply-run' })
  expect(made.status).toBe(201)
  const { scene, editToken } = made.json as { scene: string; editToken: string }
  const record = (await ask('GET', `/api/scenes/${scene}`)).json
  const sent = await ask('PUT', `/api/scenes/${scene}`, { ...record, arranged: { ...record.arranged, label } }, editToken)
  expect(sent.status).toBe(200)
  return { scene, editToken, record: (await ask('GET', `/api/scenes/${scene}`)).json }
}

describe('the manual', () => {
  test('is under 25 KB', () => {
    expect(Buffer.byteLength(manual)).toBeLessThan(25_000)
    expect(requests.length).toBeGreaterThan(10)
    expect(capabilities.length).toBeGreaterThan(5)
  })

  test('is served by the Host at /llms.txt as plain text', async () => {
    const response = await fetch(`${hostBase}/llms.txt`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    expect(await response.text()).toBe(manual)
  })
})

describe('the skeleton the manual shows', () => {
  test('compiles when sent to a new scene, starts a session that plays, and reads as text', async () => {
    const { scene, editToken } = (await ask('POST', '/api/scenes', {})).json
    const sent = await ask('PUT', `/api/scenes/${scene}`, JSON.parse(skeleton.replaceAll('<S>', scene)), editToken)
    expect({ status: sent.status, error: sent.json.error }).toEqual({ status: 200, error: undefined })
    const started = await ask('POST', `/api/scenes/${scene}/sessions`, { paused: true })
    expect(started.status).toBe(201)
    const { door } = started.json
    const advanced = await invoke('world.scene.execution.advance', { minutes: 2 }, door.resource)
    await invoke('world.scene.wait', { untilSimulationTime: advanced.json.result.acceleration.targetSimulationTime }, door.resource)
    const changes = (await invoke('world.scene.changes', { afterSequence: 0, limit: 500 }, door.resource)).json.result
    const acts = changes.events.filter((event: { type: string }) => event.type === 'scene.cue.action')
    expect(acts.length).toBeGreaterThan(0)
    expect(acts.filter((act: { outcome: string }) => act.outcome === 'failed')).toEqual([])
    const text = await ask('GET', `/api/scenes/${scene}/text?view=full`)
    expect([text.status, text.text.startsWith('# One call, one ambulance')]).toEqual([200, true])
    expect(await fetch(`${worldBase}/api/scenes/${scene}/text`).then(response => response.headers.get('content-type'))).toStartWith('text/markdown')
  })
})

describe('the wrappers the manual shows', () => {
  // Left out on Windows: the wrappers are shell scripts that need jq.
  test.skipIf(process.platform === 'win32')('lb asks for a scene and sends the skeleton; door advances a session to a scene time and waits for it', async () => {
    // One origin, as the public site is: World answers /api/scenes, the Host the rest.
    const site = Bun.serve({
      hostname: '127.0.0.1', port: 0,
      async fetch(request) {
        const url = new URL(request.url), headers = new Headers()
        for (const name of ['content-type', 'x-synergon', 'edit-token']) if (request.headers.has(name)) headers.set(name, request.headers.get(name)!)
        return await fetch(`${baseOf(url.pathname)}${url.pathname}${url.search}`, { method: request.method, headers, ...(request.method === 'GET' ? {} : { body: await request.text() }) })
      },
    })
    const folder = await mkdtemp(join(tmpdir(), 'leitbild-folder-'))
    try {
      for (const [name, text] of [['lb', scripts[0]!], ['door', scripts[1]!]] as const) {
        await Bun.write(join(folder, name), `${text}\n`)
        await chmod(join(folder, name), 0o755)
      }
      // asynchronously: the site answers in this process
      const run = async (...args: string[]) => {
        const child = Bun.spawn(args, { cwd: folder, env: { ...process.env, SITE: `http://127.0.0.1:${site.port}` }, stdout: 'pipe', stderr: 'pipe' })
        const [stdout, stderr, exit] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
        expect({ args, exit, stderr }).toMatchObject({ args, exit: 0, stderr: expect.stringContaining('kept in answers/') })
        return JSON.parse(stdout)
      }
      const { scene, editToken } = (await run('./lb', 'POST', '/api/scenes', '{}'))
      await Bun.write(join(folder, 'scene.key'), `${editToken}\n`)
      await Bun.write(join(folder, 'scene.json'), skeleton.replaceAll('<S>', scene))
      expect((await run('./lb', 'PUT', `/api/scenes/${scene}`, 'scene.json')).version).toBe(1)
      const { session } = (await run('./lb', 'POST', `/api/scenes/${scene}/sessions`, '{"paused": true}'))
      const start = (await run('./door', session, 'world.scene.execution.read', '{}')).result.currentSimulationTime
      // 62 s as a shell's arithmetic gives it: to the millisecond all the same
      const target = (await run('./door', session, 'world.scene.execution.advance', '{"minutes": 1.033333}')).result.acceleration.targetSimulationTime
      expect(Date.parse(target) - Date.parse(start)).toBe(62_000)
      let waited = (await run('./door', session, 'world.scene.wait', JSON.stringify({ untilSimulationTime: target }))).result
      while (waited.reason === 'timeout') waited = (await run('./door', session, 'world.scene.wait', JSON.stringify({ untilSimulationTime: target }))).result
      expect([waited.reason, waited.simulationTime]).toEqual(['simulation-time', target])
    } finally {
      site.stop(true)
      await rm(folder, { recursive: true, force: true })
    }
  }, 60_000)
})

describe('every request the manual names answers on its path', () => {
  // A request answers on its path unless the site has no such route: 405, or a 404 that is not a refusal of its own
  // (World's plain "Not found", the Host's route_not_found).
  const values = async (): Promise<Record<string, string>> => {
    const { scene } = await sentScene()
    const session = (await ask('POST', `/api/scenes/${scene}/sessions`, {})).json.session as string
    const found = (await ask('GET', '/api/knowledge/search?query=scene')).json.matches[0].path as string
    return { S: scene, R: session, n: '1', id: 'supply-run', reserved, capability: 'world.scene.read', text: 'manual test', words: 'scene', path: found }
  }
  let filled: Promise<Record<string, string>> | undefined
  for (const request of requests) {
    test(request, async () => {
      const value = await (filled ??= values())
      const [method, written] = request.split(' ') as [string, string]
      const path = written.replace(/<([a-z]+)>/g, (_, name: string) => {
        if (value[name] === undefined) throw new Error(`The test has no value for <${name}> in ${request}`)
        return encodeURIComponent(value[name]!)
      })
      const answer = await ask(method, path, method === 'GET' ? undefined : {})
      const unknown = answer.status === 405 || answer.status === 404 && (answer.json?.error?.code === undefined || answer.json.error.code === 'route_not_found')
      expect({ request, unknown, status: answer.status }).toEqual({ request, unknown: false, status: answer.status })
    })
  }
})

describe('every capability the manual names is in the registry', () => {
  let listed: Promise<Set<string>> | undefined
  for (const capability of capabilities) {
    test(capability, async () => {
      const ids = await (listed ??= ask('GET', `/api/workspaces/${reserved}/capabilities`).then(answer =>
        new Set((answer.json.capabilities as Array<{ id: string }>).map(entry => entry.id))))
      expect(ids.has(capability)).toBe(true)
    })
  }
})

describe('the answers hold the words the manual tells an agent to read', () => {
  test('a new scene answers its id, token, scene link and edit link', async () => {
    const made = await ask('POST', '/api/scenes', {})
    expect(made.status).toBe(201)
    const { scene, editToken } = made.json
    expect(made.json).toEqual({ scene, editToken, view: `/?scene=${scene}`, edit: `/?scene=${scene}#edit=${editToken}` })
  })

  test('a send answers its version and what changed; an old version is refused with the version now', async () => {
    const { scene, editToken, record } = await sentScene()
    const same = await ask('PUT', `/api/scenes/${scene}`, record, editToken)
    expect(same.json).toEqual({ scene, version: 1, changes: { came: [], gone: [], other: [] } })
    const relabelled = await ask('PUT', `/api/scenes/${scene}`, { ...record, arranged: { ...record.arranged, label: 'Supply run, again' } }, editToken)
    expect(relabelled.json).toEqual({ scene, version: 2, changes: { came: [], gone: [], other: ['label'] } })
    const old = await ask('PUT', `/api/scenes/${scene}`, record, editToken)
    expect([old.status, old.json.error.code, old.json.error.details.version]).toEqual([409, 'version', 2])
    expect((await ask('PUT', `/api/scenes/${scene}`, record)).json.error.code).toBe('edit_token')
  })

  test('a scene is listed by its author in told.notes', async () => {
    const { scene, editToken, record } = await sentScene()
    const author = `Manual test ${crypto.randomUUID()}`
    const notes = { author, brief: 'Keep the shelters supplied.', checks: 'Every shelter is reached within 20 minutes, by world.fieldwork.outcomes.' }
    const sent = await ask('PUT', `/api/scenes/${scene}`, { ...record, told: { ...record.told, notes } }, editToken)
    expect(sent.status).toBe(200)
    const listed = await ask('GET', `/api/scenes?author=${encodeURIComponent(author)}`)
    expect(listed.json).toEqual({ scenes: [{ scene, label: record.arranged.label, version: 2, view: `/?scene=${scene}` }] })
    const notText = await ask('PUT', `/api/scenes/${scene}`, { ...record, told: { ...record.told, version: 2, notes: { author: 3 } } }, editToken)
    expect([notText.status, notText.json.error.code]).toEqual([422, 'faults'])
  })

  test('every version is kept, and a session starts at one, paused, or under a name the caller worked out', async () => {
    const { scene } = await sentScene()
    const versions = await ask('GET', `/api/scenes/${scene}/versions`)
    expect(versions.json.versions.map((entry: { version: number }) => entry.version)).toEqual([0, 1])
    expect((await ask('GET', `/api/scenes/${scene}/versions/0`)).json.arranged.label).toBe('Supply run')
    expect((await ask('GET', `/api/scenes/${scene}/versions/9`)).json.error.code).toBe('version_not_found')

    const atZero = await ask('POST', `/api/scenes/${scene}/sessions`, { version: 0, paused: true })
    expect(atZero.status).toBe(201)
    expect(atZero.json.from).toEqual({ scene, version: 0 })
    expect(atZero.json.view).toBe(`/?scene=${scene}&session=${atZero.json.session}`)
    expect((await ask('GET', `/api/scenes/${scene}/sessions/${atZero.json.session}`)).json).toEqual(atZero.json)

    const named = `scene-${crypto.randomUUID()}`
    expect((await ask('POST', `/api/scenes/${scene}/sessions`, { session: named })).status).toBe(201)
    expect((await ask('POST', `/api/scenes/${scene}/sessions`, { session: named })).status).toBe(200)
    const other = await sentScene()
    expect((await ask('POST', `/api/scenes/${other.scene}/sessions`, { session: named })).json.error.code).toBe('session_of_another_scene')
  })

  test('a session is sent to the scene with the token', async () => {
    const { scene, editToken } = await sentScene()
    const session = (await ask('POST', `/api/scenes/${scene}/sessions`, {})).json.session
    expect((await ask('PUT', `/api/scenes/${scene}`, { session })).json.error.code).toBe('edit_token')
    const kept = await ask('PUT', `/api/scenes/${scene}`, { session }, editToken)
    expect(kept.json).toEqual({ scene, version: 1, changes: { came: [], gone: [], other: [] } })
    expect((await ask('PUT', `/api/scenes/${scene}`, { session: `scene-${crypto.randomUUID()}` }, editToken)).json.error.code).toBe('session_not_found')
  })

  test('a scene of things this site does not play is refused with the other site', async () => {
    const { scene, editToken, record } = await sentScene()
    const door = { is: 'door', label: 'A door', at: { lon: 11.39, lat: 59.13 } }
    const sent = await ask('PUT', `/api/scenes/${scene}`, { ...record, arranged: { ...record.arranged, parts: { door }, events: {} }, told: { version: 1 } }, editToken)
    expect([sent.status, sent.json.error.code, sent.json.error.details?.site]).toEqual([422, 'other_site', 'https://synergon.mightwork.ai'])
  })

  test('a play is advanced, waited for and read as the changes with the outcome of each act', async () => {
    const { scene } = await sentScene()
    const { door } = (await ask('POST', `/api/scenes/${scene}/sessions`, { paused: true })).json
    const advanced = await invoke('world.scene.execution.advance', { minutes: 10 }, door.resource)
    expect(advanced.status).toBe(200)
    const waited = await invoke('world.scene.wait', { untilSimulationTime: advanced.json.result.acceleration.targetSimulationTime }, door.resource)
    expect(waited.json.result.simulationTime).toBe(advanced.json.result.acceleration.targetSimulationTime)
    const changes = (await invoke('world.scene.changes', { afterSequence: 0, limit: 500 }, door.resource)).json.result
    expect(changes).toMatchObject({ hasMore: expect.any(Boolean), nextSequence: expect.any(Number) })
    const acts = changes.events.filter((event: { type: string }) => event.type === 'scene.cue.action')
    expect(acts.length).toBeGreaterThan(0)
    for (const act of acts) expect(['accepted', 'failed', 'unknown']).toContain(act.outcome)
  })

  test('a dispatch play is measured with the outcome read, in scene time', async () => {
    const { scene } = await sentScene()
    const { door } = (await ask('POST', `/api/scenes/${scene}/sessions`, { paused: true })).json
    const advanced = await invoke('world.scene.execution.advance', { minutes: 10 }, door.resource)
    await invoke('world.scene.wait', { untilSimulationTime: advanced.json.result.acceleration.targetSimulationTime }, door.resource)
    const outcomes = await invoke('world.fieldwork.outcomes', {}, door.resource)
    expect(outcomes.status).toBe(200)
    const { calls, totals } = structuredClone(outcomes.json.result) as { calls: { createdS: number }[]; totals: Record<string, number> }
    expect(outcomes.json.result).toMatchObject({ calls: expect.any(Array), totals: { calls: expect.any(Number), closed: expect.any(Number), neverReached: expect.any(Number), ordersRefused: expect.any(Number) } })
    // The play counted: calls came within the ten minutes played.
    expect(totals.calls).toBeGreaterThan(0)
    expect(calls.some(call => call.createdS >= 0 && call.createdS <= 600)).toBe(true)
  })

  test('icons are found by a word, and an unknown icon is refused by its id', async () => {
    const found = await invoke('world.map.symbols', { text: 'heart', limit: 100 })
    expect(found.json.result.icons.map((icon: { id: string }) => icon.id)).toContain('heart-pulse')
    const unknown = await invoke('world.map.symbols', { ids: ['no-such-icon'] })
    expect([unknown.status, unknown.json.error.message]).toEqual([400, expect.stringContaining('no-such-icon')])
  })

  test('a call with the wrong target is answered as the caller\'s mistake, and the manual says which calls take none', async () => {
    const { door } = (await ask('POST', `/api/scenes/${(await sentScene()).scene}/sessions`, { paused: true })).json
    // What `door` sends to a capability of the whole Workspace, and a session's capability called without the session.
    for (const refused of [await invoke('world.map.symbols', {}, door.resource), await invoke('world.scene.execution.read', {})]) {
      expect([refused.status, refused.json.error.code, refused.json.error.retryable]).toEqual([400, 'capability_scope_mismatch', false])
    }
    expect(manual).toContain('These calls name no session: send them with `lb`, never with `door`')
  })

  test('describe gives the form and each plugin, and the shipped scenes are listed and read', async () => {
    const described = await invoke('world.scene-authoring.describe', {})
    expect(described.status).toBe(200)
    expect(described.json.result.form).toContain('A scene is { arranged, told }.')
    expect(described.json.result.plugins.length).toBeGreaterThan(0)
    const catalog = (await ask('GET', '/api/featured-definitions')).json
    const listed = [...catalog.definitions, ...catalog.listed].map((entry: { definition: { id: string } }) => entry.definition.id)
    expect(listed).toContain('supply-run')
    expect((await ask('GET', '/api/scenes/supply-run')).json.arranged.id).toBe('supply-run')
  })
})
