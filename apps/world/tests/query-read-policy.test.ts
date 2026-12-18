import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly, worldPacks } from '../src/app-assembly.ts'
import { handleWorldModuleApi } from '../src/core/api/workspace-module-api.ts'
import type { SimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import { actorIdSchema, objectIdSchema, operationalObjectSchema, type OperationalObject } from '../src/core/model/index.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { scenarioDefinitionSchema } from '../src/core/scenarios/definition.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import type { PackRuntimeAdapter } from '../src/simulation/protocol.ts'
import { arrangementOf } from '../src/core/scenes/stored.ts'
import { builtinScene, worldForm } from '../src/scenarios/definitions.ts'
import { weatherPack } from '../src/packs/weather/pack.ts'
import { createQueryReadPolicy, unrestrictedQueryReadPolicy } from '../src/simulation/query-read-policy.ts'
import { validateWorldAssembly } from '../src/core/packs/assembly.ts'
import { rawObjectReadPolicy } from '../src/core/packs/inspection.ts'

const operator = { id: actorIdSchema.parse('actor:policy-person'), label: 'Policy person', role: 'operator' as const }
const smallSource = () => scenarioDefinitionSchema.parse({
  id: 'read-policy', title: 'Read policy', world: { startsAt: '2026-01-01T00:00:00.000Z' }, view: { map: { center: [11.4, 59.1], zoom: 12 } },
  packs: [
    { id: 'situation-monitor', config: { areas: [{ id: 'halden', name: 'Halden', bounds: [11.3, 59.0, 11.5, 59.2] }] }, items: [] },
  ],
})

/** A shipped scene under another id, with nothing timed: no events and nothing said at one; in the old words, which the
 *  registry's door still takes. */
const untimed = (id: string, as: string) => {
  const { arranged: { events: _events, ...arranged }, told: { says: _says, ...told } } = builtinScene(id)
  return arrangementOf({ arranged: { ...arranged, id: as }, told }, worldForm)
}

/** The supply run's units: one the AI is denied, one it still reads, both at a depot of the scene. */
const hiddenUnit = objectIdSchema.parse('unit:truck-4')
const shownUnit = objectIdSchema.parse('unit:truck-3')
const situationId = 'world.einsatz.situation'

const withWorld = async (body: (context: {
  registry: SimulationRunRegistry
  invoke: (runId: string, capabilityId: string, input: unknown, actor?: 'ai' | 'human') => Promise<{ status: number; body: any }>
}) => Promise<void>, wrap?: (adapter: PackRuntimeAdapter) => PackRuntimeAdapter) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-read-policy-'))
  const workspaceId = newWorkspaceId(), routing = createDirectRoutingAdapter()
  const assembly = createWorldApplicationAssembly({ routing })
  const workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, moduleState: createWorldModuleState({ dataDir }),
    runtimeAdapters: wrap ? assembly.runtimeAdapters.map(wrap) : assembly.runtimeAdapters,
    scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }), preparedScenes: [],
    compileScene: stored => compileScene(stored, assembly.packs, { routing }), scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(worldPacks),
  })
  try {
    await workspaces.provision(workspaceId)
    const registry = (await workspaces.getOrLoad(workspaceId)).simulationRuns
    const invoke = async (runId: string, capabilityId: string, input: unknown, actor: 'ai' | 'human' = 'ai') => {
      const access = accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: actor, id: `policy-${actor}` } })
      const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, capabilityId, input, access, resource: { workspaceId, moduleId: 'world', type: 'world.simulation-run', id: runId } }),
      })
      const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
      if (!response) throw Error('Module did not handle the read')
      return { status: response.status, body: await response.json() }
    }
    await body({ registry, invoke })
  } finally { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
}

/** The Einsatz runtime with its first `world.einsatz.situation` read held until the test lets it go. */
const holdFirstSituation = (held: { delay: boolean; entered: () => void; gate: Promise<void> }) => (adapter: PackRuntimeAdapter): PackRuntimeAdapter =>
  adapter.packId !== 'einsatz' ? adapter : { ...adapter, connect: async config => {
    const connection = await adapter.connect(config)
    return { ...connection, invokeQuery: async query => {
      if (held.delay && query.capabilityId === situationId) { held.delay = false; held.entered(); await held.gate }
      return connection.invokeQuery(query)
    } }
  } }

test('published Pack reads and the Run\'s own reads leave a restricted object out; safe catalog reads and person reads remain usable, also after a restore', async () => withWorld(async ({ registry, invoke }) => {
  const run = await registry.create({ source: untimed('supply-run', 'read-policy') }); await run.setClock({ paused: true })
  // The hidden unit is sent to a call everyone sees, so the call relates to it.
  const ordered = await run.invokeCapability(operator, { capabilityId: 'world.einsatz.unit.order', input: { units: [hiddenUnit], stops: [{ taskId: 'task:field-kitchen' }] } })
  expect(ordered).toMatchObject({ kind: 'command', result: { ok: true } })
  await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: hiddenUnit, deny: ['inspect'] }] }, 0)
  for (const [id, input] of [
    [situationId, {}],
    ['world.simulation-run.objects.search', {}], ['world.simulation-run.inspect', {}], ['world.simulation-run.changes', { afterSequence: 0, limit: 500 }],
  ] as const) {
    const answer = await invoke(run.id, id, input)
    expect(answer.status).toBe(200)
    expect(JSON.stringify(answer.body)).not.toContain(hiddenUnit)
  }
  expect((await invoke(run.id, 'world.simulation-run.read-object', { objectId: hiddenUnit })).status).toBe(403)
  const person = await invoke(run.id, situationId, {}, 'human')
  expect(JSON.stringify(person.body)).toContain(hiddenUnit)
  expect((await invoke(run.id, 'world.einsatz.configuration', {})).status).toBe(200)
  await registry.close(run.id)
  const restored = await registry.load(run.id)
  const after = JSON.stringify((await invoke(restored.id, situationId, {})).body)
  expect(after).not.toContain(hiddenUnit)
  expect(after).toContain(shownUnit)
}))

test('a context reference to a denied object hides every object that reaches it, around a cycle too, and nothing else', () => {
  const at = '2026-01-01T00:00:00.000Z'
  const gridObject = (id: string, references: ReadonlyArray<string>): OperationalObject => operationalObjectSchema.parse({
    id, kind: 'facility', packId: 'electric-grid', label: id, lifecycle: 'active', revision: 0,
    spatial: { frame: { kind: 'wgs84' }, position: { point: { type: 'Point', coordinates: [11.4, 59.1] }, observedAt: at } },
    operational: { status: 'normal', mode: 'simulated' }, alerts: [], provenance: { source: 'simulator' }, timestamps: { createdAt: at, updatedAt: at },
    ...(references.length === 0 ? {} : { context: { schemaVersion: 1, facts: [], activity: [], summaries: [], references: references.map(ref => ({ kind: 'object', id: ref })) } }),
  }) as OperationalObject
  const free = gridObject('free', []), one = gridObject('one', ['two']), two = gridObject('two', ['one', 'deleted-secret'])
  const policy = rawObjectReadPolicy(createQueryReadPolicy('cycle', ['deleted-secret']), [free, one, two], worldPacks)
  expect(policy.canInspect('one')).toBe(false)
  expect(policy.canInspect('two')).toBe(false)
  expect(policy.canInspect('free')).toBe(true)
})

test('Einsatz recommendations filter candidates before routing; merged Weather refuses only unsupported restricted-derived reads', async () => withWorld(async ({ registry, invoke }) => {
  const source = untimed('supply-run', 'einsatz-policy')
  const run = await registry.create({ source }); await run.setClock({ paused: true })
  await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: objectIdSchema.parse('unit:truck-4'), deny: ['inspect'] }] }, 0)
  const recommendation = await invoke(run.id, 'world.einsatz.recommend', { taskId: 'task:field-kitchen' })
  expect(recommendation.status).toBe(200)
  expect(JSON.stringify(recommendation.body)).not.toContain('unit:truck-4')
  expect(JSON.stringify(recommendation.body)).toContain('unit:truck-3')
  expect((await invoke(run.id, 'world.einsatz.configuration', {})).status).toBe(200)

  const weather = smallSource()
  weather.id = 'weather-policy'
  const defaults = weatherPack.authoring!.itemTypes.find(item => item.id === 'weather_area')!.defaultItem
  weather.packs.push({ id: 'weather', config: {}, items: [{ ...defaults, type: 'weather_area', id: objectIdSchema.parse('weather:hidden'), label: 'Hidden forcing', center: [11.4, 59.1] }] })
  const weatherRun = await registry.create({ source: weather }); await weatherRun.setClock({ paused: true })
  await weatherRun.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: objectIdSchema.parse('weather:hidden'), deny: ['inspect'] }] }, 0)
  const input = { point: { type: 'Point', coordinates: [11.4, 59.1] } }
  expect(await invoke(weatherRun.id, 'world.weather.sample-at-point', input)).toMatchObject({ status: 403, body: { error: { code: 'query_read_scope_unavailable' } } })
  expect((await invoke(weatherRun.id, 'world.weather.describe', {})).status).toBe(200)
  expect((await invoke(weatherRun.id, 'world.weather.sample-at-point', input, 'human')).status).toBe(200)
  expect(weatherRun.health().every(health => health.state === 'ready')).toBe(true)
}))

test('every assembled runtime query explicitly declares read scope; an omitted classification is rejected before use', () => {
  const assembly = createWorldApplicationAssembly({ routing: createDirectRoutingAdapter() })
  for (const capability of assembly.runtimeAdapters.flatMap(adapter => adapter.capabilities).filter(capability => capability.kind === 'query')) {
    expect(['catalog', 'object', 'collection']).toContain(capability.readScope!)
  }
  const adapter = assembly.runtimeAdapters.find(adapter => adapter.packId === 'einsatz')!
  const query = adapter.capabilities.find(capability => capability.kind === 'query')!
  const { readScope: _readScope, ...unclassified } = query
  expect(() => validateWorldAssembly({ packs: assembly.packs, runtimeAdapters: assembly.runtimeAdapters.map(candidate => candidate === adapter ? { ...adapter, capabilities: adapter.capabilities.map(capability => capability === query ? unclassified : capability) } : candidate) })).toThrow('must declare its read scope')
  expect(unrestrictedQueryReadPolicy.canInspect('not-denied')).toBe(true)
})

test('an asynchronous query cannot return under a superseded AI policy, while human and later reads recover', async () => {
  let entered!: () => void, release!: () => void
  const waiting = new Promise<void>(resolve => { entered = resolve }), gate = new Promise<void>(resolve => { release = resolve })
  await withWorld(async ({ registry, invoke }) => {
    const run = await registry.create({ source: untimed('supply-run', 'read-superseded') }); await run.setClock({ paused: true })
    const pending = invoke(run.id, situationId, {})
    await waiting
    await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: hiddenUnit, deny: ['inspect'] }] }, 0)
    release()
    expect(await pending).toMatchObject({ status: 409, body: { error: { code: 'query_policy_superseded' } } })
    const later = JSON.stringify((await invoke(run.id, situationId, {})).body)
    expect(later).not.toContain(hiddenUnit)
    expect(later).toContain(shownUnit)
    expect(JSON.stringify((await invoke(run.id, situationId, {}, 'human')).body)).toContain(hiddenUnit)
    expect(run.health().every(health => health.state === 'ready')).toBe(true)
  }, holdFirstSituation({ delay: true, entered: () => entered(), gate }))
})

test('a suspended AI read retains its caller policy while a person reads the same runtime', async () => {
  let entered!: () => void, release!: () => void
  const waiting = new Promise<void>(resolve => { entered = resolve }), gate = new Promise<void>(resolve => { release = resolve })
  await withWorld(async ({ registry, invoke }) => {
    const run = await registry.create({ source: untimed('supply-run', 'read-suspended') }); await run.setClock({ paused: true })
    await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: hiddenUnit, deny: ['inspect'] }] }, 0)
    const pending = invoke(run.id, situationId, {})
    await waiting
    const person = await invoke(run.id, situationId, {}, 'human')
    expect(person.status).toBe(200)
    expect(JSON.stringify(person.body)).toContain(hiddenUnit)
    release()
    const ai = await pending
    expect(ai.status).toBe(200)
    expect(JSON.stringify(ai.body)).not.toContain(hiddenUnit)
    expect(JSON.stringify(ai.body)).toContain(shownUnit)
  }, holdFirstSituation({ delay: true, entered: () => entered(), gate }))
})

test('Plant, Grid, retained layout and history reads do not rediscover a restricted owner through other projections', async () => withWorld(async ({ registry, invoke }) => {
  const source = untimed('halden-offsite-power-restoration', 'owner-policy')
  const run = await registry.create({ source }); await run.setClock({ paused: true })
  const hidden = objectIdSchema.parse('plant:halden-1')
  await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: hidden, deny: ['inspect'] }] }, 0)
  for (const [id, input] of [
    ['world.process-plant.plants.list', {}], ['world.process-plant.runtime.status', {}], ['world.process-plant.signals.search', { text: 'level', limit: 2 }],
    ['world.electric-grid.connection-points.list', { gridId: 'grid:halden-four-unit' }], ['world.simulation-run.inspect', {}], ['world.simulation-run.changes', { afterSequence: 0, limit: 500 }],
  ] as const) {
    const result = await invoke(run.id, id, input)
    expect(result.status).toBe(200)
    expect(JSON.stringify(result.body)).not.toContain(hidden)
  }
  expect((await invoke(run.id, 'world.simulation-run.read-object', { objectId: 'layout:halden-1' })).status).toBe(403)
  expect((await invoke(run.id, 'world.process-plant.catalog.list', {})).status).toBe(200)
  const person = await invoke(run.id, 'world.process-plant.plants.list', {}, 'human')
  expect(person.body.result.plants).toHaveLength(4)
  await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: objectIdSchema.parse('grid:halden-four-unit'), deny: ['inspect'] }] }, 1)
  const grids = await invoke(run.id, 'world.electric-grid.catalog.list', {})
  expect(grids.body.result.grids).toEqual([])
  expect(grids.body.result.models.length).toBeGreaterThan(0)
}))

test('a suspended AI query refuses a changed restriction revision', async () => {
  let entered!: () => void, release!: () => void
  const waiting = new Promise<void>(resolve => { entered = resolve }), gate = new Promise<void>(resolve => { release = resolve })
  const held = { delay: false, entered: () => entered(), gate }
  await withWorld(async ({ registry }) => {
    const run = await registry.create({ source: untimed('supply-run', 'read-revision') }); await run.setClock({ paused: true })
    const actor = { ...operator, id: actorIdSchema.parse('actor:ai:policy-read'), role: 'ai_agent' as const }
    held.delay = true
    const pending = run.invokeCapability(actor, { capabilityId: situationId, input: {} })
    await waiting
    await run.setAgentRestrictions(operator, { operationIds: [], objects: [{ objectId: hiddenUnit, deny: ['inspect'] }] }, 0)
    release()
    await expect(pending).rejects.toMatchObject({ code: 'query_policy_superseded' })
  }, holdFirstSituation(held))
})
