import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accessContextSchema, newRequestId, newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../src/core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry, type WorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import type { IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { lfrEvents, type LfrEventId } from '../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../src/engines/lead-plant/laws/sim/orders.ts'
import { letHappen, whatHappened } from '../src/plugins/lfr-1/ui/send.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { discoverScenes } from '../src/scenes/definitions.ts'
import { configureActiveWorkspace } from '../src/ui/workspace-context.ts'
import { operate } from './fixtures/lfr-1-operate.ts'
import { runScene } from './fixtures/lfr-1-scene.ts'

// What an instructor lets go wrong, the Assistant must find as a person does. Here it asks World itself, by its own way in, for
// everything it may read, before and after each thing that can go wrong.

const lfrScenes = discoverScenes(join(import.meta.dir, '../src/scenes/lfr-1'))
let workspaces: WorldWorkspaceRuntimeRegistry, dataDir: string
const workspaceId = newWorkspaceId() as WorkspaceId, plantId = 'lfr-unit'

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'lfr-1-hidden-'))
  const routing = createDirectRoutingAdapter(), { plugins, runtimeAdapters } = createWorldApplicationAssembly({ routing })
  workspaces = createWorldWorkspaceRuntimeRegistry({
    dataDir, moduleState: createWorldModuleState({ dataDir }), idleRuntimeCloseDelayMs: -1, preparedScenes: lfrScenes, runtimeAdapters,
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins }), compileScene: stored => compileScene(stored, plugins, { routing }),
  })
  await workspaces.provision(workspaceId)
})
afterAll(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })

const call = async (path: string, body?: unknown): Promise<{ readonly status: number; readonly body: any }> => {
  const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const response = (await handleWorldModuleApi(request, new URL(request.url), workspaces))!
  return { status: response.status, body: await response.json() }
}
const ask = async (scene: string, actor: 'human' | 'ai', capabilityId: string, input: unknown = {}) => await call(`capabilities/${encodeURIComponent(capabilityId)}/invoke`, {
  workspaceId, capabilityId, input, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: scene },
  access: accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: actor, id: `a-${actor}` } }),
})
const begin = async (preparedId = 'lfr-01'): Promise<string> => String((await (await workspaces.getOrLoad(workspaceId)).scenes.create({ preparedId, paused: true })).id)

/** What is not asked: it reads no unit of this plant, or it waits for a change and gives the same events as `world.scene.changes`. */
const notAsked = /^world\.(?:map\.|scene-authoring\.|scene\.(?:preview|wait|planning-facts)$|procedure\.|(?!lfr-1\.|scene\.)[a-z-]+\.)/u
const isFault = (path: string): boolean => plant.graph.variables.some(variable => String(variable.path) === path && variable.descriptor.actuation === 'faultInjection')
const { plant } = operate().instance, paths = plant.graph.variables.map(({ path }) => String(path)).filter(path => !isFault(path))
const inGroups = <T>(all: ReadonlyArray<T>, size: number): ReadonlyArray<ReadonlyArray<T>> => Array.from({ length: Math.ceil(all.length / size) }, (_, index) => all.slice(index * size, (index + 1) * size))
/** The questions to each read. One that is new in World or in the plant fails the test until it stands here. */
const questions: Readonly<Record<string, ReadonlyArray<unknown>>> = {
  'world.scene.read': [{}], 'world.scene.inspect': [{}], 'world.scene.context': [{}], 'world.scene.execution.read': [{}], 'world.scene.objects.search': [{}], 'world.scene.read-object': [{ objectId: plantId }],
  'world.scene.observables.search': [{ queries: ['leak', 'fault', 'wrong', 'drift', 'reads low', 'sticks', 'lost', 'thermometer'].map(text => ({ text })) }],
  'world.scene.changes': [{ afterSequence: 0, limit: 500 }], 'world.scene.history-series.list': [{ limit: 100 }],
  // It reads one series of the recording, which has the values of the unit's meters (the test after this one).
  'world.scene.history-samples.read': [],
  'world.scene.dashboard.read': [{ scope: { subject: plantId } }], 'world.scene.guide.read': [{}], 'world.scene.presentation.targets': [{}],
  'world.scene.display.compose': [{ title: 'The unit', question: 'How does it stand?', subjects: [plantId], views: [{ kind: 'topology' }, { kind: 'values' }, { kind: 'alerts' }] }],
  // It reports whether a person was shown something.
  'world.scene.presentation.result': [],
  'world.lfr-1.status': [{ plantId }], 'world.lfr-1.alarms.status': [{ plantId }], 'world.lfr-1.log-sheet.read': [{ plantId }], 'world.lfr-1.operations.log': [{ plantId }],
  'world.lfr-1.signals.read': inGroups(paths, 64).map(group => ({ plantId, signals: group.map(path => ({ path })) })),
  'world.lfr-1.procedure.signals': [{ plantId, signals: paths.map(tagId => ({ tagId })) }], 'world.lfr-1.procedure.tags': [{ plantId, tags: [] }], 'world.lfr-1.procedure.assessments': [{ plantId, assessmentIds: ['any'] }],
}
const everything = async (scene: string): Promise<Readonly<Record<string, unknown>>> => {
  const answers: Record<string, unknown> = {}
  for (const [id, asked] of Object.entries(questions)) for (const [index, input] of asked.entries()) {
    const { status, body } = await ask(scene, 'ai', id, input)
    answers[`${id} ${index}`] = { status, body }
  }
  return answers
}
/** An answer without what goes on by itself: wall time and the number of the last event. */
const settled = (answers: Readonly<Record<string, unknown>>): string => {
  const told = structuredClone(answers) as Record<string, { status: number; body: { result?: { withheld?: number } } }>
  delete told['world.scene.changes 0']!.body.result!.withheld
  return JSON.stringify(told, (key, value) => ['snapshotSeq', 'sequence', 'currentSequence', 'nextSequence', 'updatedAt', 'observedAt', 'lastSuccessfulInteractionAt'].includes(key) ? undefined : value, 1)
}
const faults: ReadonlyArray<LfrEventId> = lfrEvents.filter(event => 'group' in event).map(({ id }) => id)
const setBy = (event: LfrEventId): ReadonlyArray<string> => eventOrders(path => path.endsWith('.run'), event, 'any').map(({ path }) => String(path))
/** These work a switch or a button that everybody sees, as a person's own hand would. */
const inTheOpen: ReadonlyArray<LfrEventId> = ['turbine-trip', 'lead-pump-stops', 'all-lead-pumps-stop']
/** What would give a fault away in any answer: its own name, and the paths it sets that are nobody's to read. */
const givesAway = (event: LfrEventId): ReadonlyArray<string> => [event, ...setBy(event).filter(isFault)]
const cause = async (scene: string, event: LfrEventId): Promise<void> => { expect((await ask(scene, 'human', 'world.lfr-1.event.cause', { plantId, event })).status, event).toBe(200) }

test('the Assistant asks everything it may, and no answer changes when something is let go wrong, the operations log as little as the rest', async () => {
  const listed = (await call('capabilities')).body.capabilities as ReadonlyArray<{ id: string; kind: string }>
  expect(listed.filter(({ kind, id }) => kind === 'query' && !notAsked.test(id)).map(({ id }) => id).sort()).toEqual(Object.keys(questions).sort())
  expect(faults.filter(fault => !setBy(fault).every(isFault))).toEqual([...inTheOpen]); expect(faults.length).toBeGreaterThan(20)
  for (const fault of faults.filter(fault => !inTheOpen.includes(fault))) {
    const scene = await begin(), before = await everything(scene)
    expect(Object.entries(before).filter(([, answer]) => (answer as { status: number }).status !== 200), fault).toEqual([])
    await cause(scene, fault)
    expect(settled(await everything(scene)), fault).toBe(settled(before))
  }
}, 120_000)

test('the Assistant is offered no event and is refused one, whatever it is; a person is not', async () => {
  const scene = await begin(), listed = (await call('capabilities')).body.capabilities as ReadonlyArray<{ id: string }>
  expect(listed.some(({ id }) => id === 'world.lfr-1.event.cause')).toBe(false)
  for (const event of ['turbine-trip', faults.find(fault => !inTheOpen.includes(fault))!]) {
    const { status, body } = await ask(scene, 'ai', 'world.lfr-1.event.cause', { plantId, event })
    expect([status, JSON.stringify(body).includes('capability_persons_only')]).toEqual([403, true])
  }
  await cause(scene, 'turbine-trip')
})

test('what an instructor let happen is told to a person who asks for it, stands in no list and is refused to the Assistant', async () => {
  const scene = await begin(), id = 'world.lfr-1.events.log', asked = async () => (await ask(scene, 'human', id, { plantId })).body.result.events.map(({ label }: { label: string }) => label)
  expect(((await call('capabilities')).body.capabilities as ReadonlyArray<{ id: string }>).some(one => one.id === id)).toBe(false)
  expect(await asked()).toEqual([])
  await cause(scene, 'turbine-trip'); await cause(scene, 'feed-valve-sticks')
  expect(await asked()).toEqual(['Feedwater valve 1 sticks', 'Turbine trip'])
  const { status, body } = await ask(scene, 'ai', id, { plantId })
  expect([status, JSON.stringify(body).includes('capability_persons_only'), JSON.stringify(body).includes('sticks')]).toEqual([403, true, false])
  expect((await ask(scene, 'human', 'world.lfr-1.operations.log', { plantId })).body.result.operations).toEqual([])
})

test('the instructor\'s window says that a person presses, and tells what the unit answers', async () => {
  const realFetch = globalThis.fetch, asked: Array<{ readonly url: string; readonly body: unknown }> = []
  configureActiveWorkspace(workspaceId)
  const answering = (status: number, body: unknown): void => { globalThis.fetch = (async (url: string, init: RequestInit) => { asked.push({ url, body: JSON.parse(String(init.body)) }); return Response.json(body, { status }) }) as unknown as typeof fetch }
  const press = async () => await letHappen('scene-of-the-test' as SceneId, plantId, { id: 'turbine-trip', label: 'Turbine trip' })
  try {
    answering(200, { result: { ok: true } }); expect(await press()).toEqual({ text: 'Turbine trip: sent', refused: false })
    expect(asked).toEqual([{ url: `/api/workspaces/${workspaceId}/capabilities/world.lfr-1.event.cause/invoke`, body: { input: { plantId, event: 'turbine-trip' }, actor: { kind: 'human' }, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-of-the-test' } } }])
    const events = [{ id: 'command:1', at: '2026-01-01T00:00:05.000Z', label: 'Turbine trip' }]
    answering(200, { result: { plantId, events } }); expect(await whatHappened('scene-of-the-test' as SceneId, plantId)).toEqual(events)
    expect(asked.at(-1)).toEqual({ url: `/api/workspaces/${workspaceId}/capabilities/world.lfr-1.events.log/invoke`, body: { input: { plantId }, actor: { kind: 'human' }, resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-of-the-test' } } })
    answering(409, { error: { code: 'simulation_command_rejected', message: 'The turbine is tripped already' } }); expect(await press()).toEqual({ text: 'Turbine trip refused: The turbine is tripped already', refused: true })
    answering(503, { error: { code: 'unavailable', message: 'World is not there' } }); expect(await press()).toEqual({ text: 'Turbine trip failed: World is not there', refused: true })
  } finally { globalThis.fetch = realFetch }
})

test('two seconds and a minute later its answers show what the plant does, and never which event it was', async () => {
  for (const fault of faults) {
    const scene = await begin(), whole = (await (await workspaces.getOrLoad(workspaceId)).scenes.load(scene as SceneId))
    await cause(scene, fault)
    for (const seconds of [2, 58]) {
      await whole.runMaximumPace(new Date(Date.parse(whole.snapshot().clock!.currentTime) + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      // An alarm's own id may hold the same word: the plant itself tells that.
      const answers = JSON.stringify(await everything(scene)).replaceAll(/alarm-[a-z-]+/gu, 'alarm')
      for (const words of givesAway(fault)) expect(answers.includes(words), `${fault} after ${seconds} s: ${words}`).toBe(false)
    }
  }
}, 120_000)

test('of the eight steam generators the one that leaks reads as the other seven, for everybody, from the first minute until the alarm that calls for a search and ten minutes on', () => {
  const unit = operate(), kinds = [...new Set(paths.flatMap(path => /^(?:SG|LP)\d\./u.test(path) ? [path.replace(/^([A-Z]+)\d/u, '$1#')] : []))], pairs = [...new Set(paths.flatMap(path => /^(?:SG|FV|SV)[A-D]\./u.test(path) ? [path.replace(/^([A-Z]+)[A-D]\./u, '$1#.')] : []))]
  expect([kinds.length, pairs.length].every(count => count > 5)).toBe(true)
  const alone = (read: (path: string) => unknown): ReadonlyArray<string> => [[kinds, [1, 2, 3, 4, 5, 6, 7, 8]] as const, [pairs, ['A', 'B', 'C', 'D']] as const].flatMap(([names, all]) =>
    names.filter(name => new Set(all.map(one => read(name.replace('#', String(one))))).size > 1))
  unit.run(60); unit.order('SG5.tubeLeaks', true)
  let calcDiffers = 0
  for (let minute = 1; minute <= 28; minute++) {
    unit.run(60)
    expect(alone(path => unit.shown(path)), `minute ${minute}`).toEqual([])
    if (alone(unit.read).length > 0) calcDiffers++
  }
  // The calculation itself knows it all the time. That is why everybody reads the meters.
  expect([calcDiffers, unit.alarms().includes('Much moisture in the gas')]).toEqual([28, true])
// 29 minutes of the plant are about five seconds of computing: the usual limit of five is no measure of it.
}, 120_000)

test('the recording has what the meters show, and no digit more', async () => {
  const scene = await runScene()
  try {
    await scene.advance(5_000)
    const read = await scene.ask('world.lfr-1.signals.read', { signals: ['COLD.temperature', 'CORE.thermalPower', 'VESSEL.moisture'].map(path => ({ path })) })
    for (const { path, value } of read.signals) expect(scene.recorded(path), path).toBe(value)
  } finally { await scene.close() }
})

test('no event of a scene is named after what it does, for its name stands where an AI agent can read it', () => {
  const said = lfrScenes.flatMap(({ arranged }) => Object.entries(arranged.events ?? {}).map(([name, event]) => ({ name, label: (event as { label?: string }).label ?? '', tells: (event as { do: ReadonlyArray<{ tell: string }> }).do.map(({ tell }) => tell) })))
  expect(said.length).toBeGreaterThan(5)
  // The third day begins with it, and its page says so.
  for (const { name, label, tells } of said) if (!tells.some(tell => tell === 'all-power-lost' || tell === 'grid-back')) for (const tell of tells) {
    expect(name, name).not.toBe(tell); expect(`${name} ${label}`, name).not.toMatch(/leak|tube|meter|sensor|\blow\b|high|drift|wrong|[AB] (?:reads|shows)/u)
  }
})
