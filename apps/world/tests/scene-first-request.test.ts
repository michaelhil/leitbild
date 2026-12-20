// The first request a scene with sides gets, at the server's own doors. A scene nobody has loaded answers from its
// files, and those must say whose it is: each way in is played as the first request to a scene of its own, once
// changed while it was closed (arranged) and once with its beginning cut short (no began.json). Without a role only
// what is open by design answers, and it is named here with what it may answer; AI is refused everything.
// The ways are read from the code: every route of scene-routes.ts, every Capability World lists for a scene
// and every path of the server and the module door, so one added later is played too, or fails here until it is named.
import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer } from '../src/core/api/server.ts'
import { guideInputs, presentationInputs } from '../src/core/guides/operations.ts'
import type { SceneId } from '../src/core/model/index.ts'
import { givenSceneOf, scenePaths } from '../src/core/scenes/stored.ts'
import { roleSceneOpenCapabilityIds } from '../src/core/scenes/role-gates.ts'
import type { SceneRegistry } from '../src/core/scenes/registry.ts'
import { createRoleSceneWorkspaces, openScene, roleScene, sidedNames, sidedRoles, sidedScene } from './fixtures/role-scenes.ts'
import { waitForCondition } from './helpers.ts'

const nonce = crypto.randomUUID().slice(0, 8), names = sidedNames(nonce), written = sidedScene(nonce)
const things = [names.depot, names.redUnit, names.redTask, names.blueUnit, names.blueTask, names.hidden].map(name => name.id)
const workspaceId = newWorkspaceId()

interface World { readonly base: string; readonly dataDir: string; readonly runs: () => Promise<SceneRegistry>; readonly stop: () => Promise<void> }
const open = async (left?: string): Promise<World> => {
  const { workspaces, dataDir } = await createRoleSceneWorkspaces(undefined, [written], [], left)
  await workspaces.provision(workspaceId)
  const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1' })
  return { base: `http://127.0.0.1:${server.port}`, dataDir, runs: async () => (await workspaces.getOrLoad(workspaceId)).scenes, stop: () => server.stop() }
}
let world: World

/** Plays every item, eight at a time: each has a scene of its own. */
const eachOf = async <T>(items: ReadonlyArray<T>, play: (item: T, index: number) => Promise<void>): Promise<void> => {
  for (let at = 0; at < items.length; at += 8) await Promise.all(items.slice(at, at + 8).map((item, index) => play(item, at + index)))
}

/** Arranges scene `id` as the scene with sides. */
const arrangeSided = async (id: SceneId, label: string) => {
  const scenes = await world.runs(), given = givenSceneOf(written)
  return await scenes.arrange(id, { ...given, arranged: { ...given.arranged, id: (await scenes.storedScene(id))!.arranged.id, label } }, (await scenes.summary(id)).digest!)
}
/** A scene without roles, a minute under way and then arranged as the scene with sides: its now plays on without them. */
const arrangedUnderWay = async (): Promise<SceneId> => {
  const scenes = await world.runs(), { id } = await scenes.create({ preparedId: openScene.arranged.id, paused: true })
  await scenes.advanceExecution(id, { minutes: 1 })
  const { startsAt } = (await scenes.compiledSceneFor(id)).world
  await waitForCondition('a minute has passed', () => Date.parse(scenes.get(id)!.snapshot().clock!.currentTime) - Date.parse(startsAt) >= 60_000 && !scenes.isAdvancing(id))
  expect(await arrangeSided(id, 'Sides from the next beginning')).toMatchObject({ began: false })
  return id
}
/** World stopped, `change` made to its files, and started again. */
const restarted = async (change: (pathsOf: (id: SceneId) => ReturnType<typeof scenePaths>) => Promise<void>): Promise<void> => {
  await world.stop()
  await change(id => scenePaths(join(world.dataDir, 'workspaces', workspaceId, 'world', 'scenes'), id))
  world = await open(world.dataDir)
}
/** One JSON file with a change made to it. */
const rewrite = async (path: string, change: (value: any) => void): Promise<void> => {
  const value = JSON.parse(await readFile(path, 'utf8'))
  change(value)
  await writeFile(path, JSON.stringify(value))
}
/** A scene made from a prepared one and arranged anew while it was closed. */
const arrangedWhileClosed = async (preparedId = written.arranged.id): Promise<SceneId> => {
  const scenes = await world.runs(), { id } = await scenes.create({ preparedId, paused: true })
  await scenes.close(id)
  const given = givenSceneOf((await scenes.storedScene(id))!)
  expect(await scenes.arrange(id, { ...given, arranged: { ...given.arranged, label: 'Arranged while closed' } }, (await scenes.summary(id)).digest!)).toMatchObject({ began: true })
  return id
}
/** `count` scenes whose beginning was cut short: World stopped before began.json was written, and has started again. */
const cutShort = async (count: number, spoil = (began: string): Promise<void> => rm(began)): Promise<SceneId[]> => {
  const scenes = await world.runs(), ids: SceneId[] = []
  await eachOf(Array.from({ length: count }), async (_, index) => {
    const { id } = await scenes.create({ preparedId: written.arranged.id })
    await scenes.close(id)
    ids[index] = id
  })
  await restarted(async pathsOf => { for (const id of ids) await spoil(pathsOf(id).began) })
  return ids
}

interface Answer { readonly status: number; readonly body: any; readonly text: string }
const answerOf = async (response: Response): Promise<Answer> => {
  const text = await response.text()
  return { status: response.status, text, body: text.startsWith('{') ? JSON.parse(text) : text }
}
const route = async (method: string, path: string): Promise<Answer> => await answerOf(await fetch(`${world.base}/api/workspaces/${workspaceId}/world${path}`,
  { method, ...(method === 'POST' && { headers: { 'Content-Type': 'application/json' }, body: '{}' }) }))
const invoke = async (kind: 'ai' | 'human', capabilityId: string, id: SceneId, input: unknown = {}): Promise<Answer> =>
  await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId, capabilityId, input, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id },
      access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind, id: `${kind}-caller` } }) }),
  }))

/** One way to reach a scene, played as the first request to a scene of its own. */
interface Way { readonly name: string; readonly play: (id: SceneId) => Promise<void> }

const source = async (file: string): Promise<string> => await readFile(new URL(`../src/core/api/${file}`, import.meta.url), 'utf8')
const scene = '/scenes/([^/]+)'
/** Every route of the route file as `METHOD pattern`, the pattern as the code writes it, its slashes plain. */
const routesOf = (code: string): string[] => [...code.matchAll(/const (\w+) = pathname\.match\(\/\^(.+)\$\/\)/g)].flatMap(([, name, pattern]) =>
  [...code.matchAll(new RegExp(`\\b${name} && req\\.method === '(\\w+)'`, 'g'))].map(([, method]) => `${method} ${pattern!.replaceAll('\\/', '/')}`))
/** The paths a pattern takes: each of its alternatives, each operation of a guide or a presentation, and a thing of Red's wherever it takes any name. */
const pathsOf = (pattern: string): string[] => {
  const choice = /\((?!\[)([^()]+)\)/.exec(pattern)
  if (choice) return choice[1]!.split('|').flatMap(word => pathsOf(pattern.replace(choice[0], word)))
  if (pattern.endsWith('/([a-z]+)')) return Object.keys(pattern.includes('/guide/') ? guideInputs : presentationInputs).map(operation => pattern.replace('([a-z]+)', operation))
  return [pattern.replaceAll('([^/]+)', encodeURIComponent(names.redUnit.id))]
}

const keysOf = (value: object): string[] => Object.keys(value).sort()
const execution = ['acceleration', 'currentSimulationTime', 'maximumPace', 'pace', 'playback', 'updatedAt']
/** The routes open without a role, each with what it may answer. Only the arrangement names a side's things: it is the scene as written, for whoever arranges it. */
const openRoutes: Readonly<Record<string, (answer: Answer, id: SceneId) => void | Promise<void>>> = {
  // Who may play: the scene's name, its clock, its roles and sides and who holds them.
  [`GET ${scene}/presence`]: ({ status, body, text }) => {
    expect([status, keysOf(body), keysOf(body.execution)]).toEqual([200, ['displayEpoch', 'execution', 'loaded', 'roles', 'sceneId', 'snapshotSeq', 'title'], execution])
    expect([keysOf(body.roles), body.roles.roles.map((role: { id: string }) => role.id)]).toEqual([['holders', 'presets', 'roles', 'sides'], sidedRoles.map(role => role.id)])
    expect(text).not.toContain(nonce)
  },
  [`GET ${scene}/arrangement`]: async ({ status, body }, id) => {
    expect([status, keysOf(body)]).toEqual([200, ['digest', 'players', 'scene']])
    expect(body.scene).toEqual(JSON.parse(JSON.stringify(givenSceneOf((await (await world.runs()).storedScene(id))!))))
  },
  // Where the copy is; the copy itself is a scene with sides like any other.
  [`POST ${scene}/copies`]: async ({ status, body }) => {
    expect([status, keysOf(body)]).toEqual([201, ['id', 'uiPath']])
    expect((await route('GET', `/scenes/${body.id}`)).body).toMatchObject({ error: { code: 'role_required' } })
  },
  [`DELETE ${scene}`]: ({ status, body }, id) => { expect([status, body]).toEqual([200, { id, deleted: true }]) },
}
/** The Capabilities open to a person without a role, each with an input and what its answer holds; none names a thing. */
const openCapabilities: Readonly<Record<string, { readonly input?: (id: SceneId) => Promise<unknown>; readonly status: number; readonly answers: ReadonlyArray<string> }>> = {
  'world.scene.execution.read': { status: 200, answers: execution },
  'world.scene.execution.set': { input: async () => ({ playback: 'paused' }), status: 200, answers: execution },
  'world.scene.execution.advance': { input: async () => ({ minutes: 1 }), status: 202, answers: execution },
  'world.scene.copy': { status: 201, answers: ['id', 'title'] },
  'world.scene.rename': {
    input: async id => ({ name: 'Renamed', expectedTitle: (await (await world.runs()).storedScene(id))!.arranged.label }), status: 200,
    answers: ['activeCapabilityIds', 'clock', 'createdAt', 'digest', 'from', 'id', 'loaded', 'objectCount', 'preparedId', 'roles', 'snapshotSeq', 'title'],
  },
  'world.scene.delete': { status: 200, answers: ['deleted', 'sceneId'] },
  'world.scene.arrange': {
    input: async id => { const stored = (await (await world.runs()).storedScene(id))!, given = givenSceneOf(stored); return { scene: { ...given, arranged: { ...given.arranged, label: 'Arranged again' } }, seen: (await (await world.runs()).summary(id)).digest } },
    status: 200, answers: ['began', 'digest'],
  },
}

const refused = (way: string, answer: Answer, code: string): void => {
  expect([way, answer.status, answer.body.error?.code]).toEqual([way, 403, code])
  expect(answer.text).not.toContain(nonce)
}
/** Every way to reach a scene without a role, and every Capability for AI. */
const ways = async (): Promise<Way[]> => {
  const { capabilities } = (await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/capabilities`))).body as { capabilities: ReadonlyArray<{ id: string; scope: { resourceType?: string } }> }
  const ofScene = capabilities.filter(capability => capability.scope.resourceType === 'world.scene').map(capability => capability.id)
  const routes = routesOf(await source('scene-routes.ts')).filter(entry => entry.includes(` ${scene}`))
  return [
    ...routes.flatMap((entry): Way[] => {
      const [method, pattern] = entry.split(' ') as [string, string], allowed = openRoutes[entry]
      return (pattern.includes('/capabilities/') ? ofScene.map(id => pattern.replace('/capabilities/([^/]+)/', `/capabilities/${id}/`)) : [pattern])
        .flatMap(each => pathsOf(each.slice(scene.length))).map(path => ({ name: `${method} …${path}`, play: async id => {
          const answer = await route(method, `/scenes/${id}${path}`)
          if (allowed) await allowed(answer, id)
          else refused(`${method} …${path}`, answer, 'role_required')
        } }))
    }),
    { name: 'the WebSocket', play: async id => {
      const address = `${world.base}/api/workspaces/${workspaceId}/world/ws?scene=${id}`
      refused('the WebSocket', await answerOf(await fetch(address)), 'role_required')
      const received: unknown[] = [], socket = new WebSocket(address.replace('http', 'ws'))
      socket.onmessage = message => { received.push(message.data) }
      await new Promise<void>(resolve => { socket.onclose = () => resolve() })
      expect(received).toEqual([])
    } },
    { name: 'the Workspace\'s list', play: async id => {
      const { body, text } = await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/resources`))
      const listed = body.resources.find((resource: { ref: { id: string } }) => resource.ref.id === id)
      // No count of its things, which would tell how much each side has.
      expect(listed.summary.map((item: { key: string }) => item.key)).not.toContain('object-count')
      expect(text).not.toContain(nonce)
    } },
    ...ofScene.map((capabilityId): Way => ({ name: `a person: ${capabilityId}`, play: async id => {
      const allowed = openCapabilities[capabilityId]
      const answer = await invoke('human', capabilityId, id, await allowed?.input?.(id))
      if (!allowed) return refused(capabilityId, answer, 'role_required')
      expect([capabilityId, answer.status, keysOf(answer.body.result)]).toEqual([capabilityId, allowed.status, [...allowed.answers]])
      expect(answer.text).not.toContain(nonce)
      // Nor how many things the sides have together.
      expect([capabilityId, answer.body.result.objectCount ?? null]).toEqual([capabilityId, null])
      if (capabilityId === 'world.scene.copy') refused('the copy', await route('GET', `/scenes/${answer.body.result.id}`), 'role_required')
    } })),
    ...ofScene.map((capabilityId): Way => ({ name: `AI: ${capabilityId}`, play: async id => { refused(capabilityId, await invoke('ai', capabilityId, id), 'ai_role_scene_unsupported') } })),
  ]
}

beforeAll(async () => { world = await open() })
afterAll(async () => { await world.stop(); await rm(world.dataDir, { recursive: true, force: true }) })

describe('the first request to a scene with sides', () => {
  test('the ways in are the code\'s own: every route is read, every open one is named, and the server and the module door have no other', async () => {
    const code = await source('scene-routes.ts'), routes = routesOf(code)
    // Every pattern the file matches is read here, with a method; the one other match finds the scene for its role check.
    expect(code.match(/\bpathname\.match\(/g)!.length - code.match(/url\.pathname\.match\(/g)!.length).toBe(new Set(routes.map(entry => entry.split(' ')[1])).size + 1)
    expect(code).not.toMatch(/(?<!\.)\bpathname(\.(?!match\()| [!=]==)/)
    // A prepared scene as it compiles is the one route that reads no scene.
    expect(routes.filter(entry => !entry.includes(` ${scene}`))).toEqual(['GET /prepared-scenes/([^/]+)'])
    expect(Object.keys(openRoutes).filter(entry => !routes.includes(entry))).toEqual([])
    expect(Object.keys(openCapabilities).sort()).toEqual([...roleSceneOpenCapabilityIds].sort())
    expect([...(await source('server.ts')).matchAll(/\/world\/(\w[\w-]*)/g)].map(([, word]) => word)).toEqual(['ws'])
    expect([...(await source('workspace-module-api.ts')).matchAll(/url\.pathname\.match\(\/\^(.+)\$\/\)/g)].map(([, pattern]) => pattern!.replaceAll('\\/', '/').replaceAll('([^/]+)', '…')))
      .toEqual(['/internal/workspaces/…', '/internal/workspaces/…/resources', '/internal/workspaces/…/definitions', '/internal/workspaces/…/capabilities', '/internal/workspaces/…/capabilities/…/invoke'])
  })

  test('arranged while it was closed, it answers nobody without a role, AI included, but for what is open', async () => {
    await eachOf(await ways(), async way => { await way.play(await arrangedWhileClosed()) })
  }, 120_000)

  test('with its beginning cut short, the same', async () => {
    const all = await ways(), ids = await cutShort(all.length)
    await eachOf(all, async (way, index) => { await way.play(ids[index]!) })
  }, 120_000)

  test('what is open gives away no more than it does for a loaded one', async () => {
    const loaded = (await (await world.runs()).create({ preparedId: written.arranged.id })).id, [cut] = await cutShort(1)
    const known = await (await world.runs()).load(loaded).then(() => route('GET', `/scenes/${loaded}/presence`))
    for (const id of [await arrangedWhileClosed(), cut!]) {
      const { title: _, sceneId: __, displayEpoch: ___, snapshotSeq: ____, execution: first, ...presence } = (await route('GET', `/scenes/${id}/presence`)).body
      const { title: _1, sceneId: _2, displayEpoch: _3, snapshotSeq: _4, execution: then, ...same } = known.body
      expect([presence, keysOf(first)]).toEqual([same, keysOf(then)])
    }
  }, 60_000)

  test('sent while a scene without roles is being arranged into one with sides, it hears the old scene or is refused', async () => {
    const scenes = await world.runs(), sided = givenSceneOf(written)
    const first: ReadonlyArray<readonly [string, (id: SceneId) => Promise<Answer>]> = [
      ['role_required', id => route('GET', `/scenes/${id}`)], ['role_required', id => invoke('human', 'world.scene.objects.search', id)],
      ['ai_role_scene_unsupported', id => invoke('ai', 'world.scene.objects.search', id)],
    ]
    const refusals = new Set<string>(), cases = [true, false].flatMap(closed => first.map(([code, play], at) => ({ name: `${closed ? 'closed' : 'loaded'} ${at}`, closed, code, play })))
    // One request per scene, each a little later in the change; on a busy computer the change takes longer, so who was not refused yet asks later still.
    const waits = [...Array.from({ length: 12 }, (_, at) => at * 2), 50, 100, 200, 400, 800, 1600, 3200]
    for (const wait of waits) await eachOf(wait < 24 ? cases : cases.filter(({ name }) => !refusals.has(name)), async ({ name, closed, code, play }) => {
      const { id } = await scenes.create({ preparedId: openScene.arranged.id, paused: true })
      if (closed) await scenes.close(id)
      const { digest } = await scenes.summary(id)
      const changing = scenes.arrange(id, { ...sided, arranged: { ...sided.arranged, id: openScene.arranged.id } }, digest!).then(() => 'arranged', (error: { code?: string }) => error.code)
      await Bun.sleep(wait)
      const answer = await play(id), changed = await changing
      expect(answer.text).not.toContain(nonce)
      // Refused as busy, the change left the scene as it was.
      if (changed === 'scene_busy') expect([name, (await scenes.summary(id)).digest]).toEqual([name, digest!])
      // Either the request was there first, and the change may be refused, or it is answered as the scene now is.
      if (answer.status === 403) { refusals.add(name); expect([answer.body.error.code, changed]).toEqual([code, 'arranged']) }
      else expect([answer.status, ['arranged', 'scene_busy']]).toEqual([200, expect.arrayContaining([changed])])
    })
    expect([...refusals].sort()).toEqual(cases.map(({ name }) => name).sort())
  }, 120_000)

  test('Reset begins a scene under way from an arrangement with sides, and then tells nobody without a role of it', async () => {
    const id = await arrangedUnderWay()
    expect((await route('GET', `/scenes/${id}`)).status).toBe(200)
    refused('POST …/reset', await route('POST', `/scenes/${id}/reset`), 'role_required')
  })

  test('nor does Reset when another change of the scene, to no roles, waits behind it', async () => {
    const scenes = await world.runs(), bare = givenSceneOf(openScene)
    await eachOf([0, 1, 2, 3, 4, 6, 8, 12], async wait => {
      const id = await arrangedUnderWay(), { digest } = await scenes.summary(id)
      const reset = route('POST', `/scenes/${id}/reset`)
      await Bun.sleep(wait)
      const changing = scenes.arrange(id, { ...bare, arranged: { ...bare.arranged, label: 'Open again' } }, digest!).then(() => 'arranged', (error: { code?: string }) => error.code)
      expect((await reset).text).not.toContain(nonce)
      expect(['arranged', 'scene_busy']).toContain((await changing)!)
    })
  }, 60_000)

  test('where its now no longer fits, it begins again with the sides it was given since, and everyone who asks at that moment is judged by those', async () => {
    const first: ReadonlyArray<readonly [string, (id: SceneId) => Promise<Answer>]> = [
      ['role_required', id => route('GET', `/scenes/${id}`)], ['role_required', id => invoke('human', 'world.scene.objects.search', id)],
      ['ai_role_scene_unsupported', id => invoke('ai', 'world.scene.objects.search', id)], ['ai_role_scene_unsupported', id => invoke('ai', 'world.scene.context', id)],
      ['role_required', async id => await answerOf(await fetch(`${world.base}/api/workspaces/${workspaceId}/world/ws?scene=${id}`))],
    ]
    const ids: SceneId[] = []
    for (const _ of first) ids.push(await arrangedUnderWay())
    await restarted(async pathsOf => { for (const id of ids) await rewrite(pathsOf(id).snapshot, saved => { saved.snapshot.scene.aWordOfAnotherRelease = true }) })
    for (const [at, [code, play]] of first.entries()) {
      // Sent together: the first to come wakes the scene, and the others find it awake.
      const answers = await Promise.all([1, 2, 3].map(() => play(ids[at]!)))
      for (const answer of [...answers, await play(ids[at]!)]) refused(`${at}`, answer, code)
    }
  }, 60_000)

  test('what is wrong with its files is told to the log, never to whoever asks: it names a side\'s things', async () => {
    const red = names.redUnit.id, faults: ReadonlyArray<readonly [boolean, (stored: any) => void]> = [
      [true, stored => { stored.arranged.parts[red].set.speedMps = 'fast' }], [true, stored => { stored.arranged.parts[red].is = 'retired-unit' }], [false, stored => { stored.arranged.parts[red].nonsense = 1 }],
    ]
    const scenes = await world.runs(), ids: SceneId[] = []
    for (const _ of faults) { const { id } = await scenes.create({ preparedId: written.arranged.id }); await scenes.close(id); ids.push(id) }
    await restarted(async pathsOf => { for (const [at, [cut, change]] of faults.entries()) { await rewrite(pathsOf(ids[at]!).scene, change); if (cut) await rm(pathsOf(ids[at]!).began) } })
    const logged = spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      for (const id of ids) {
        for (const answer of [await route('GET', `/scenes/${id}`), await invoke('human', 'world.scene.inspect', id), await invoke('ai', 'world.scene.inspect', id)]) {
          expect([answer.status, answer.body.error.code]).toEqual([409, 'scene_unreadable'])
          expect(answer.text).not.toContain(nonce)
        }
        expect((await route('GET', `/scenes/${id}/presence`)).text).not.toContain(nonce)
      }
      expect((await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/resources`))).text).not.toContain(nonce)
      expect(ids.map(id => logged.mock.calls.filter(([line]) => String(line).includes(id) && String(line).includes(red)).length)).toEqual([1, 1, 1])
    } finally {
      logged.mockRestore()
      for (const id of ids) await (await world.runs()).delete(id)
    }
  }, 60_000)

  test('why it stopped is told to the log too, where it has sides; an open scene says it', async () => {
    const scenes = await world.runs(), logged = spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      for (const [preparedId, says] of [[written.arranged.id, false], [openScene.arranged.id, true]] as const) {
        const { id } = await scenes.create({ preparedId, paused: true }), scene = await scenes.load(id)
        scene.failStop(new Error(`no such object: ${names.redUnit.id}`))
        const answer = await route('POST', `/scenes/${id}/capabilities/world.scene.read-object/invoke?${says ? '' : 'roles=blue-lead'}`)
        expect([answer.text, scene.failure()!].map(text => text.includes(names.redUnit.id))).toEqual([false, says])
        expect(logged.mock.calls.some(([line]) => String(line).includes(id) && String(line).includes(names.redUnit.id))).toBe(!says)
        await scenes.delete(id)
      }
    } finally { logged.mockRestore() }
  })

  test('a screen that joined before the scene had roles hears nothing more of it until it holds one', async () => {
    for (const [given, role] of [[written, 'red-lead'], [roleScene, 'dispatch']] as const) {
      const scenes = await world.runs(), { id } = await scenes.create({ preparedId: openScene.arranged.id, paused: true }), heard: any[] = []
      const socket = new WebSocket(`${world.base.replace('http', 'ws')}/api/workspaces/${workspaceId}/world/ws?scene=${id}`)
      socket.onmessage = message => { heard.push(JSON.parse(String(message.data))) }
      await waitForCondition('the screen is told the scene is ready', () => heard.some(message => message.type === 'realtime.ready'))
      const sided = givenSceneOf(given)
      expect(await scenes.arrange(id, { ...sided, arranged: { ...sided.arranged, id: openScene.arranged.id } }, (await scenes.summary(id)).digest!)).toMatchObject({ began: true })
      // Any request to the scene's door joins its screens to the new now.
      await route('GET', `/scenes/${id}/presence`)
      await waitForCondition('the screen is told of the new now', () => heard.filter(message => message.type === 'realtime.ready').length === 2)
      expect([heard.at(-1).snapshot, heard.at(-1).compiledScene]).toEqual([undefined, undefined])
      const before = heard.length
      await scenes.setExecution(id, { playback: 'playing' })
      await scenes.setExecution(id, { playback: 'paused' })
      socket.send(JSON.stringify({ type: 'role.set', roles: [role] }))
      await waitForCondition('the screen holds a role', () => heard.some(message => message.roleIds?.includes(role)))
      expect(heard.slice(before).map(message => message.type)).toEqual(['realtime.ready'])
      await scenes.setExecution(id, { playback: 'playing' })
      await waitForCondition('it hears the scene', () => heard.some(message => message.type === 'events'))
      socket.close()
    }
  }, 60_000)

  test('with a beginning this release cannot read, it begins again and says so, to who holds a role', async () => {
    const [bare, held] = await cutShort(2, began => writeFile(began, '{}'))
    refused('GET …', await route('GET', `/scenes/${bare!}`), 'role_required')
    const { status, text } = await route('GET', `/scenes/${held!}?roles=red-lead`)
    expect([status, things.filter(thing => text.includes(thing))]).toEqual([200, [names.depot.id, names.redUnit.id, names.redTask.id]])
    expect((await world.runs()).get(held!)!.events()[0]).toMatchObject({ type: 'scene.reset', reason: 'Begun again: what was saved no longer fits this release' })
  })

  test('each role gets exactly its own picture', async () => {
    const seen: Readonly<Record<string, ReadonlyArray<string>>> = {
      'red-lead': [names.depot.id, names.redUnit.id, names.redTask.id], 'blue-lead': [names.depot.id, names.blueUnit.id, names.blueTask.id], umpire: things, control: things,
    }
    const cut = await cutShort(sidedRoles.length)
    for (const [index, { id: role }] of sidedRoles.entries()) for (const id of [await arrangedWhileClosed(), cut[index]!]) {
      const { status, body, text } = await route('GET', `/scenes/${id}?roles=${role}`)
      expect([role, status, body.snapshot.objects.map((object: { id: string }) => object.id).sort()]).toEqual([role, 200, [...seen[role]!].sort()])
      expect(things.filter(thing => text.includes(thing))).toEqual(things.filter(thing => seen[role]!.includes(thing)))
    }
  }, 60_000)
})

describe('a scene arranged while it was closed has begun, and its clock stands at its beginning', () => {
  const clockOf = async (id: SceneId) => (await world.runs()).get(id)!.snapshot().clock!
  test('with roles, until the first screen that holds one joins', async () => {
    const id = await arrangedWhileClosed(), scenes = await world.runs(), startsAt = (await scenes.compiledSceneFor(id)).world.startsAt
    expect(await clockOf(id)).toMatchObject({ paused: true, currentTime: startsAt })
    const socket = new WebSocket(`${world.base.replace('http', 'ws')}/api/workspaces/${workspaceId}/world/ws?scene=${id}&roles=control`)
    try { await waitForCondition('the first screen with a role starts it', () => scenes.get(id)?.snapshot().clock?.paused === false) }
    finally { socket.close() }
  })

  test('without roles, until somebody plays it; Inspect and presence answer at once', async () => {
    const id = await arrangedWhileClosed(openScene.arranged.id), startsAt = (await (await world.runs()).compiledSceneFor(id)).world.startsAt
    await Bun.sleep(50)
    expect(await clockOf(id)).toMatchObject({ paused: true, currentTime: startsAt })
    // Nor does arranging it once more, now that it is loaded, start it.
    const scenes = await world.runs(), given = givenSceneOf((await scenes.storedScene(id))!)
    expect(await scenes.arrange(id, { ...given, arranged: { ...given.arranged, label: 'Arranged twice' } }, (await scenes.summary(id)).digest!)).toMatchObject({ began: true })
    expect(await clockOf(id)).toMatchObject({ paused: true, currentTime: startsAt })
    expect((await invoke('human', 'world.scene.inspect', id)).status).toBe(200)
    const presence = await route('GET', `/scenes/${id}/presence`)
    expect([presence.status, presence.body.execution.playback, 'roles' in presence.body]).toEqual([200, 'paused', false])
  })
})
