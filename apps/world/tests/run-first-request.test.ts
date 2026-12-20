// The first request a scene with sides gets, at the server's own doors. A scene nobody has loaded answers from its
// files, and those must say whose it is: each way in is played as the first request to a scene of its own, once
// changed while it was closed (arranged) and once with its beginning cut short (no began.json). Without a role only
// what is open by design answers, and it is named here with what it may answer; AI is refused everything.
// The ways are read from the code: every route of simulation-run-routes.ts, every Capability World lists for a Run
// and every path of the server and the module door, so one added later is played too, or fails here until it is named.
import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer } from '../src/core/api/server.ts'
import { guideInputs, presentationInputs } from '../src/core/guides/operations.ts'
import type { SimulationRunId } from '../src/core/model/index.ts'
import { givenSceneOf, scenePaths } from '../src/core/scenes/stored.ts'
import { roleRunOpenCapabilityIds } from '../src/core/simulation-runs/role-gates.ts'
import type { SimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import { createRoleRunWorkspaces, openScene, roleScene, sidedNames, sidedRoles, sidedScene } from './fixtures/role-runs.ts'
import { waitForCondition } from './helpers.ts'

const nonce = crypto.randomUUID().slice(0, 8), names = sidedNames(nonce), scene = sidedScene(nonce)
const things = [names.depot, names.redUnit, names.redTask, names.blueUnit, names.blueTask, names.hidden].map(name => name.id)
const workspaceId = newWorkspaceId()

interface World { readonly base: string; readonly dataDir: string; readonly runs: () => Promise<SimulationRunRegistry>; readonly stop: () => Promise<void> }
const open = async (left?: string): Promise<World> => {
  const { workspaces, dataDir } = await createRoleRunWorkspaces(undefined, [scene], [], left)
  await workspaces.provision(workspaceId)
  const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1' })
  return { base: `http://127.0.0.1:${server.port}`, dataDir, runs: async () => (await workspaces.getOrLoad(workspaceId)).simulationRuns, stop: () => server.stop() }
}
let world: World

/** Plays every item, eight at a time: each has a scene of its own. */
const eachOf = async <T>(items: ReadonlyArray<T>, play: (item: T, index: number) => Promise<void>): Promise<void> => {
  for (let at = 0; at < items.length; at += 8) await Promise.all(items.slice(at, at + 8).map((item, index) => play(item, at + index)))
}

/** Arranges scene `id` as the scene with sides. */
const arrangeSided = async (id: SimulationRunId, label: string) => {
  const runs = await world.runs(), given = givenSceneOf(scene)
  return await runs.arrange(id, { ...given, arranged: { ...given.arranged, id: (await runs.storedScene(id))!.arranged.id, label } }, (await runs.summary(id)).digest!)
}
/** A scene without roles, a minute under way and then arranged as the scene with sides: its now plays on without them. */
const arrangedUnderWay = async (): Promise<SimulationRunId> => {
  const runs = await world.runs(), { id } = await runs.create({ scenarioId: openScene.arranged.id, paused: true })
  await runs.advanceExecution(id, { minutes: 1 })
  const { startsAt } = (await runs.compiledScenarioForRun(id)).world
  await waitForCondition('a minute has passed', () => Date.parse(runs.get(id)!.snapshot().clock!.currentTime) - Date.parse(startsAt) >= 60_000 && !runs.isAdvancing(id))
  expect(await arrangeSided(id, 'Sides from the next beginning')).toMatchObject({ began: false })
  return id
}
/** World stopped, `change` made to its files, and started again. */
const restarted = async (change: (pathsOf: (id: SimulationRunId) => ReturnType<typeof scenePaths>) => Promise<void>): Promise<void> => {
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
const arrangedWhileClosed = async (scenarioId = scene.arranged.id): Promise<SimulationRunId> => {
  const runs = await world.runs(), { id } = await runs.create({ scenarioId, paused: true })
  await runs.close(id)
  const given = givenSceneOf((await runs.storedScene(id))!)
  expect(await runs.arrange(id, { ...given, arranged: { ...given.arranged, label: 'Arranged while closed' } }, (await runs.summary(id)).digest!)).toMatchObject({ began: true })
  return id
}
/** `count` scenes whose beginning was cut short: World stopped before began.json was written, and has started again. */
const cutShort = async (count: number, spoil = (began: string): Promise<void> => rm(began)): Promise<SimulationRunId[]> => {
  const runs = await world.runs(), ids: SimulationRunId[] = []
  await eachOf(Array.from({ length: count }), async (_, index) => {
    const { id } = await runs.create({ scenarioId: scene.arranged.id })
    await runs.close(id)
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
const invoke = async (kind: 'ai' | 'human', capabilityId: string, id: SimulationRunId, input: unknown = {}): Promise<Answer> =>
  await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId, capabilityId, input, resource: { workspaceId, moduleId: 'world', type: 'world.simulation-run', id },
      access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind, id: `${kind}-caller` } }) }),
  }))

/** One way to reach a Run, played as the first request to a scene of its own. */
interface Way { readonly name: string; readonly play: (id: SimulationRunId) => Promise<void> }

const source = async (file: string): Promise<string> => await readFile(new URL(`../src/core/api/${file}`, import.meta.url), 'utf8')
const run = '/simulation-runs/([^/]+)'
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
const openRoutes: Readonly<Record<string, (answer: Answer, id: SimulationRunId) => void | Promise<void>>> = {
  // Who may play: the scene's name, its clock, its roles and sides and who holds them.
  [`GET ${run}/presence`]: ({ status, body, text }) => {
    expect([status, keysOf(body), keysOf(body.execution)]).toEqual([200, ['displayEpoch', 'execution', 'loaded', 'roles', 'simulationRunId', 'snapshotSeq', 'title'], execution])
    expect([keysOf(body.roles), body.roles.roles.map((role: { id: string }) => role.id)]).toEqual([['holders', 'presets', 'roles', 'sides'], sidedRoles.map(role => role.id)])
    expect(text).not.toContain(nonce)
  },
  [`GET ${run}/arrangement`]: async ({ status, body }, id) => {
    expect([status, keysOf(body)]).toEqual([200, ['digest', 'players', 'scene']])
    expect(body.scene).toEqual(JSON.parse(JSON.stringify(givenSceneOf((await (await world.runs()).storedScene(id))!))))
  },
  // Where the copy is; the copy itself is a scene with sides like any other.
  [`POST ${run}/copies`]: async ({ status, body }) => {
    expect([status, keysOf(body)]).toEqual([201, ['id', 'uiPath']])
    expect((await route('GET', `/simulation-runs/${body.id}`)).body).toMatchObject({ error: { code: 'role_required' } })
  },
  [`DELETE ${run}`]: ({ status, body }, id) => { expect([status, body]).toEqual([200, { id, deleted: true }]) },
}
/** The Capabilities open to a person without a role, each with an input and what its answer holds; none names a thing. */
const openCapabilities: Readonly<Record<string, { readonly input?: (id: SimulationRunId) => Promise<unknown>; readonly status: number; readonly answers: ReadonlyArray<string> }>> = {
  'world.simulation-run.execution.read': { status: 200, answers: execution },
  'world.simulation-run.execution.set': { input: async () => ({ playback: 'paused' }), status: 200, answers: execution },
  'world.simulation-run.execution.advance': { input: async () => ({ minutes: 1 }), status: 202, answers: execution },
  'world.simulation-run.copy': { status: 201, answers: ['id', 'title'] },
  'world.simulation-run.rename': {
    input: async id => ({ name: 'Renamed', expectedTitle: (await (await world.runs()).storedScene(id))!.arranged.label }), status: 200,
    answers: ['activeCapabilityIds', 'clock', 'createdAt', 'digest', 'from', 'id', 'loaded', 'objectCount', 'roles', 'scenarioId', 'snapshotSeq', 'title'],
  },
  'world.simulation-run.delete': { status: 200, answers: ['deleted', 'simulationRunId'] },
  'world.simulation-run.arrange': {
    input: async id => { const stored = (await (await world.runs()).storedScene(id))!, given = givenSceneOf(stored); return { scene: { ...given, arranged: { ...given.arranged, label: 'Arranged again' } }, seen: (await (await world.runs()).summary(id)).digest } },
    status: 200, answers: ['began', 'digest'],
  },
}

const refused = (way: string, answer: Answer, code: string): void => {
  expect([way, answer.status, answer.body.error?.code]).toEqual([way, 403, code])
  expect(answer.text).not.toContain(nonce)
}
/** Every way to reach a Run without a role, and every Capability for AI. */
const ways = async (): Promise<Way[]> => {
  const { capabilities } = (await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/capabilities`))).body as { capabilities: ReadonlyArray<{ id: string; scope: { resourceType?: string } }> }
  const ofRun = capabilities.filter(capability => capability.scope.resourceType === 'world.simulation-run').map(capability => capability.id)
  const routes = routesOf(await source('simulation-run-routes.ts')).filter(entry => entry.includes(` ${run}`))
  return [
    ...routes.flatMap((entry): Way[] => {
      const [method, pattern] = entry.split(' ') as [string, string], allowed = openRoutes[entry]
      return (pattern.includes('/capabilities/') ? ofRun.map(id => pattern.replace('/capabilities/([^/]+)/', `/capabilities/${id}/`)) : [pattern])
        .flatMap(each => pathsOf(each.slice(run.length))).map(path => ({ name: `${method} …${path}`, play: async id => {
          const answer = await route(method, `/simulation-runs/${id}${path}`)
          if (allowed) await allowed(answer, id)
          else refused(`${method} …${path}`, answer, 'role_required')
        } }))
    }),
    { name: 'the WebSocket', play: async id => {
      const address = `${world.base}/api/workspaces/${workspaceId}/world/ws?simulationRun=${id}`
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
    ...ofRun.map((capabilityId): Way => ({ name: `a person: ${capabilityId}`, play: async id => {
      const allowed = openCapabilities[capabilityId]
      const answer = await invoke('human', capabilityId, id, await allowed?.input?.(id))
      if (!allowed) return refused(capabilityId, answer, 'role_required')
      expect([capabilityId, answer.status, keysOf(answer.body.result)]).toEqual([capabilityId, allowed.status, [...allowed.answers]])
      expect(answer.text).not.toContain(nonce)
      // Nor how many things the sides have together.
      expect([capabilityId, answer.body.result.objectCount ?? null]).toEqual([capabilityId, null])
      if (capabilityId === 'world.simulation-run.copy') refused('the copy', await route('GET', `/simulation-runs/${answer.body.result.id}`), 'role_required')
    } })),
    ...ofRun.map((capabilityId): Way => ({ name: `AI: ${capabilityId}`, play: async id => { refused(capabilityId, await invoke('ai', capabilityId, id), 'ai_role_run_unsupported') } })),
  ]
}

beforeAll(async () => { world = await open() })
afterAll(async () => { await world.stop(); await rm(world.dataDir, { recursive: true, force: true }) })

describe('the first request to a scene with sides', () => {
  test('the ways in are the code\'s own: every route is read, every open one is named, and the server and the module door have no other', async () => {
    const code = await source('simulation-run-routes.ts'), routes = routesOf(code)
    // Every pattern the file matches is read here, with a method; the one other match finds the Run for its role check.
    expect(code.match(/\bpathname\.match\(/g)!.length - code.match(/url\.pathname\.match\(/g)!.length).toBe(new Set(routes.map(entry => entry.split(' ')[1])).size + 1)
    expect(code).not.toMatch(/(?<!\.)\bpathname(\.(?!match\()| [!=]==)/)
    // A prepared scene as it compiles is the one route that reads no Run.
    expect(routes.filter(entry => !entry.includes(` ${run}`))).toEqual(['GET /scenarios/([^/]+)'])
    expect(Object.keys(openRoutes).filter(entry => !routes.includes(entry))).toEqual([])
    expect(Object.keys(openCapabilities).sort()).toEqual([...roleRunOpenCapabilityIds].sort())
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
    const loaded = (await (await world.runs()).create({ scenarioId: scene.arranged.id })).id, [cut] = await cutShort(1)
    const known = await (await world.runs()).load(loaded).then(() => route('GET', `/simulation-runs/${loaded}/presence`))
    for (const id of [await arrangedWhileClosed(), cut!]) {
      const { title: _, simulationRunId: __, displayEpoch: ___, snapshotSeq: ____, execution: first, ...presence } = (await route('GET', `/simulation-runs/${id}/presence`)).body
      const { title: _1, simulationRunId: _2, displayEpoch: _3, snapshotSeq: _4, execution: then, ...same } = known.body
      expect([presence, keysOf(first)]).toEqual([same, keysOf(then)])
    }
  }, 60_000)

  test('sent while a scene without roles is being arranged into one with sides, it hears the old scene or is refused', async () => {
    const runs = await world.runs(), sided = givenSceneOf(scene)
    const first: ReadonlyArray<readonly [string, (id: SimulationRunId) => Promise<Answer>]> = [
      ['role_required', id => route('GET', `/simulation-runs/${id}`)], ['role_required', id => invoke('human', 'world.simulation-run.objects.search', id)],
      ['ai_role_run_unsupported', id => invoke('ai', 'world.simulation-run.objects.search', id)],
    ]
    const refusals = new Set<string>(), cases = [true, false].flatMap(closed => first.map(([code, play], at) => ({ name: `${closed ? 'closed' : 'loaded'} ${at}`, closed, code, play })))
    // One request per scene, each a little later in the change.
    for (let wait = 0; wait < 24; wait += 2) await eachOf(cases, async ({ name, closed, code, play }) => {
      const { id } = await runs.create({ scenarioId: openScene.arranged.id, paused: true })
      if (closed) await runs.close(id)
      const { digest } = await runs.summary(id)
      const changing = runs.arrange(id, { ...sided, arranged: { ...sided.arranged, id: openScene.arranged.id } }, digest!).then(() => 'arranged', (error: { code?: string }) => error.code)
      await Bun.sleep(wait)
      const answer = await play(id), changed = await changing
      expect(answer.text).not.toContain(nonce)
      // Refused as busy, the change left the scene as it was.
      if (changed === 'simulation_run_busy') expect([name, (await runs.summary(id)).digest]).toEqual([name, digest!])
      // Either the request was there first, and the change may be refused, or it is answered as the scene now is.
      if (answer.status === 403) { refusals.add(name); expect([answer.body.error.code, changed]).toEqual([code, 'arranged']) }
      else expect([answer.status, ['arranged', 'simulation_run_busy']]).toEqual([200, expect.arrayContaining([changed])])
    })
    expect([...refusals].sort()).toEqual(cases.map(({ name }) => name).sort())
  }, 120_000)

  test('Reset begins a scene under way from an arrangement with sides, and then tells nobody without a role of it', async () => {
    const id = await arrangedUnderWay()
    expect((await route('GET', `/simulation-runs/${id}`)).status).toBe(200)
    refused('POST …/reset', await route('POST', `/simulation-runs/${id}/reset`), 'role_required')
  })

  test('nor does Reset when another change of the scene, to no roles, waits behind it', async () => {
    const runs = await world.runs(), bare = givenSceneOf(openScene)
    await eachOf([0, 1, 2, 3, 4, 6, 8, 12], async wait => {
      const id = await arrangedUnderWay(), { digest } = await runs.summary(id)
      const reset = route('POST', `/simulation-runs/${id}/reset`)
      await Bun.sleep(wait)
      const changing = runs.arrange(id, { ...bare, arranged: { ...bare.arranged, label: 'Open again' } }, digest!).then(() => 'arranged', (error: { code?: string }) => error.code)
      expect((await reset).text).not.toContain(nonce)
      expect(['arranged', 'simulation_run_busy']).toContain((await changing)!)
    })
  }, 60_000)

  test('where its now no longer fits, it begins again with the sides it was given since, and whoever asked as of the old now is refused', async () => {
    const first: ReadonlyArray<readonly [string, (id: SimulationRunId) => Promise<Answer>]> = [
      ['role_required', id => route('GET', `/simulation-runs/${id}`)], ['role_required', id => invoke('human', 'world.simulation-run.objects.search', id)],
      ['ai_role_run_unsupported', id => invoke('ai', 'world.simulation-run.objects.search', id)], ['ai_role_run_unsupported', id => invoke('ai', 'world.simulation-run.context', id)],
      ['role_required', async id => await answerOf(await fetch(`${world.base}/api/workspaces/${workspaceId}/world/ws?simulationRun=${id}`))],
    ]
    const ids: SimulationRunId[] = []
    for (const _ of first) ids.push(await arrangedUnderWay())
    await restarted(async pathsOf => { for (const id of ids) await rewrite(pathsOf(id).snapshot, saved => { saved.snapshot.scenario.aWordOfAnotherRelease = true }) })
    for (const [at, [code, play]] of first.entries()) {
      const answer = await play(ids[at]!), again = await play(ids[at]!)
      expect([at, answer.status, again.status, again.body.error.code]).toEqual([at, 409, 403, code])
      expect(answer.text + again.text).not.toContain(nonce)
    }
  }, 60_000)

  test('what is wrong with its files is told to the log, never to whoever asks: it names a side\'s things', async () => {
    const red = names.redUnit.id, faults: ReadonlyArray<readonly [boolean, (stored: any) => void]> = [
      [true, stored => { stored.arranged.parts[red].set.speedMps = 'fast' }], [true, stored => { stored.arranged.parts[red].is = 'retired-unit' }], [false, stored => { stored.arranged.parts[red].nonsense = 1 }],
    ]
    const runs = await world.runs(), ids: SimulationRunId[] = []
    for (const _ of faults) { const { id } = await runs.create({ scenarioId: scene.arranged.id }); await runs.close(id); ids.push(id) }
    await restarted(async pathsOf => { for (const [at, [cut, change]] of faults.entries()) { await rewrite(pathsOf(ids[at]!).scene, change); if (cut) await rm(pathsOf(ids[at]!).began) } })
    const logged = spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      for (const id of ids) {
        for (const answer of [await route('GET', `/simulation-runs/${id}`), await invoke('human', 'world.simulation-run.inspect', id), await invoke('ai', 'world.simulation-run.inspect', id)]) {
          expect([answer.status, answer.body.error.code]).toEqual([409, 'scene_unreadable'])
          expect(answer.text).not.toContain(nonce)
        }
        expect((await route('GET', `/simulation-runs/${id}/presence`)).text).not.toContain(nonce)
      }
      expect((await answerOf(await fetch(`${world.base}/internal/workspaces/${workspaceId}/resources`))).text).not.toContain(nonce)
      expect(ids.map(id => logged.mock.calls.filter(([line]) => String(line).includes(id) && String(line).includes(red)).length)).toEqual([1, 1, 1])
    } finally {
      logged.mockRestore()
      for (const id of ids) await (await world.runs()).delete(id)
    }
  }, 60_000)

  test('a screen that joined before the scene had roles hears nothing more of it until it holds one', async () => {
    for (const [given, role] of [[scene, 'red-lead'], [roleScene, 'dispatch']] as const) {
      const runs = await world.runs(), { id } = await runs.create({ scenarioId: openScene.arranged.id, paused: true }), heard: any[] = []
      const socket = new WebSocket(`${world.base.replace('http', 'ws')}/api/workspaces/${workspaceId}/world/ws?simulationRun=${id}`)
      socket.onmessage = message => { heard.push(JSON.parse(String(message.data))) }
      await waitForCondition('the screen is told the scene is ready', () => heard.some(message => message.type === 'realtime.ready'))
      const sided = givenSceneOf(given)
      expect(await runs.arrange(id, { ...sided, arranged: { ...sided.arranged, id: openScene.arranged.id } }, (await runs.summary(id)).digest!)).toMatchObject({ began: true })
      // Any request to the scene's door joins its screens to the new now.
      await route('GET', `/simulation-runs/${id}/presence`)
      await waitForCondition('the screen is told of the new now', () => heard.filter(message => message.type === 'realtime.ready').length === 2)
      expect([heard.at(-1).snapshot, heard.at(-1).compiledScenario]).toEqual([undefined, undefined])
      const before = heard.length
      await runs.setExecution(id, { playback: 'playing' })
      await runs.setExecution(id, { playback: 'paused' })
      socket.send(JSON.stringify({ type: 'role.set', roles: [role] }))
      await waitForCondition('the screen holds a role', () => heard.some(message => message.roleIds?.includes(role)))
      expect(heard.slice(before).map(message => message.type)).toEqual(['realtime.ready'])
      await runs.setExecution(id, { playback: 'playing' })
      await waitForCondition('it hears the scene', () => heard.some(message => message.type === 'events'))
      socket.close()
    }
  }, 60_000)

  test('with a beginning this release cannot read, it begins again and says so, to who holds a role', async () => {
    const [bare, held] = await cutShort(2, began => writeFile(began, '{}'))
    refused('GET …', await route('GET', `/simulation-runs/${bare!}`), 'role_required')
    const { status, text } = await route('GET', `/simulation-runs/${held!}?roles=red-lead`)
    expect([status, things.filter(thing => text.includes(thing))]).toEqual([200, [names.depot.id, names.redUnit.id, names.redTask.id]])
    expect((await world.runs()).get(held!)!.events()[0]).toMatchObject({ type: 'simulationRun.reset', reason: 'Begun again: what was saved no longer fits this release' })
  })

  test('each role gets exactly its own picture', async () => {
    const seen: Readonly<Record<string, ReadonlyArray<string>>> = {
      'red-lead': [names.depot.id, names.redUnit.id, names.redTask.id], 'blue-lead': [names.depot.id, names.blueUnit.id, names.blueTask.id], umpire: things, control: things,
    }
    const cut = await cutShort(sidedRoles.length)
    for (const [index, { id: role }] of sidedRoles.entries()) for (const id of [await arrangedWhileClosed(), cut[index]!]) {
      const { status, body, text } = await route('GET', `/simulation-runs/${id}?roles=${role}`)
      expect([role, status, body.snapshot.objects.map((object: { id: string }) => object.id).sort()]).toEqual([role, 200, [...seen[role]!].sort()])
      expect(things.filter(thing => text.includes(thing))).toEqual(things.filter(thing => seen[role]!.includes(thing)))
    }
  }, 60_000)
})

describe('a scene arranged while it was closed has begun, and its clock stands at its beginning', () => {
  const clockOf = async (id: SimulationRunId) => (await world.runs()).get(id)!.snapshot().clock!
  test('with roles, until the first screen that holds one joins', async () => {
    const id = await arrangedWhileClosed(), runs = await world.runs(), startsAt = (await runs.compiledScenarioForRun(id)).world.startsAt
    expect(await clockOf(id)).toMatchObject({ paused: true, currentTime: startsAt })
    const socket = new WebSocket(`${world.base.replace('http', 'ws')}/api/workspaces/${workspaceId}/world/ws?simulationRun=${id}&roles=control`)
    try { await waitForCondition('the first screen with a role starts it', () => runs.get(id)?.snapshot().clock?.paused === false) }
    finally { socket.close() }
  })

  test('without roles, until somebody plays it; Inspect and presence answer at once', async () => {
    const id = await arrangedWhileClosed(openScene.arranged.id), startsAt = (await (await world.runs()).compiledScenarioForRun(id)).world.startsAt
    await Bun.sleep(50)
    expect(await clockOf(id)).toMatchObject({ paused: true, currentTime: startsAt })
    // Nor does arranging it once more, now that it is loaded, start it.
    const runs = await world.runs(), given = givenSceneOf((await runs.storedScene(id))!)
    expect(await runs.arrange(id, { ...given, arranged: { ...given.arranged, label: 'Arranged twice' } }, (await runs.summary(id)).digest!)).toMatchObject({ began: true })
    expect(await clockOf(id)).toMatchObject({ paused: true, currentTime: startsAt })
    expect((await invoke('human', 'world.simulation-run.inspect', id)).status).toBe(200)
    const presence = await route('GET', `/simulation-runs/${id}/presence`)
    expect([presence.status, presence.body.execution.playback, 'roles' in presence.body]).toEqual([200, 'paused', false])
  })
})
