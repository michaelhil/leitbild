import { accessContextSchema, newRequestId, newWorkspaceId } from '@leitbild/contracts'
import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWorldApplicationAssembly } from '../../app-assembly.ts'
import { handleWorldModuleApi } from '../../core/api/workspace-module-api.ts'
import { compileScene } from '../../core/scenes/compile.ts'
import { createSceneRuntimeResolver } from '../../core/scenes/runtime-resolver.ts'
import { createWorldModuleState } from '../../core/workspaces/module-state.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../../core/workspaces/runtime-registry.ts'
import { relativeDeadband } from '../../features/historian/policy.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { FIRE_IGNITE } from '../../engines/fire/laws/capabilities.ts'
import { curveOf, thingOf } from '../../engines/fire/laws/law/classes.ts'
import { litFire, second, withTank, type Fire, type FireEvent } from '../../engines/fire/laws/law/fire.ts'
import { fireDataOf, fireObjectId, fireRuntimeId } from '../../engines/fire/laws/model.ts'
import { STAGE_WORD } from '../../engines/fire/laws/report.ts'
import { UNIT_KINDS } from '../../engines/fire/laws/units.ts'

// Fire beside the dispatch plugin in one scene of World as it is assembled: a call, one fire engine and a car that is lit after a
// minute. The scene is made, played at maximum pace and read through World's own doors; nothing of either plugin is reached past them.
// What Fire recorded is held against the law stepped here by hand from the two seconds the scene gives: when it was lit and since when
// the engine stands at the call.

const BEGIN = '2026-09-03T18:00:00.000Z', LIT_S = 60, SENT_S = 120
const CALL = 'car-fire', ENGINE = 'engine-1', WHERE = { lon: 11.4, lat: 59.125 }

const sceneOf = (sent: boolean) => ({
  arranged: {
    format: 'scene/1', id: 'one-fire-one-engine', label: 'One fire, one engine',
    conditions: { date: BEGIN, priorities: [{ id: 'p1', label: 'Emergency', code: 'P1' }] },
    parts: {
      // A unit made straight from the library's fire engine: its own kind in the scene is named after it.
      [ENGINE]: { is: 'fire-engine', label: 'Engine 1', at: { lon: 11.39, lat: 59.12 }, set: { 'speed-factor': 1, 'mobilize-time': 30, provides: ['fire-suppression'], 'on-scene-time': 7_200 } },
      [CALL]: { is: 'fire-call', label: 'Car fire', at: WHERE },
    },
    types: {
      'fire-call': { is: 'call', label: 'Fire', set: { icon: 'flame', priority: 'p1', requires: [{ provides: 'fire-suppression', count: 1, label: { one: 'fire engine', other: 'fire engines' } }] } },
    },
    events: {
      lit: { at: LIT_S, label: 'A car burns', do: [{ tell: 'ignite', by: 'fire', with: { at: [WHERE.lon, WHERE.lat], call: CALL, kind: 'car' } }] },
      ...(sent && { sent: { at: SENT_S, label: 'The engine is sent', do: [{ tell: 'unit.order', by: 'fieldwork', with: { units: [ENGINE], stops: [{ taskId: CALL }] } }] } }),
    },
    opens: { lon: 11.395, lat: 59.1225, zoom: 13 },
  },
  told: { records: { fire: { profileId: 'truth' } } },
})

type Wire = Record<string, any>
type Row = readonly [s: number, value: number | string]

const cleanup: Array<() => Promise<void>> = []
afterEach(async () => { for (const close of cleanup.splice(0).reverse()) await close() })

/** The scene played for so many minutes at maximum pace, and what its doors then give. */
const played = async (sent: boolean, minutes: number) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'world-fire-with-dispatch-')), workspaceId = newWorkspaceId(), routing = createDirectRoutingAdapter()
  const assembly = createWorldApplicationAssembly({ routing })
  const workspaces = createWorldWorkspaceRuntimeRegistry({ idleRuntimeCloseDelayMs: -1, dataDir, moduleState: createWorldModuleState({ dataDir }),
    runtimeAdapters: assembly.runtimeAdapters, workspaceCapabilities: assembly.plugins.flatMap(plugin => plugin.workspaceCapabilities ?? []),
    sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }), preparedScenes: [],
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }),
  })
  cleanup.push(async () => { await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  await workspaces.provision(workspaceId)
  const registry = (await workspaces.getOrLoad(workspaceId)).scenes
  const scene = await registry.load((await registry.create({ scene: sceneOf(sent) as never, paused: true })).id)
  const resource = { workspaceId, moduleId: 'world', type: 'world.scene', id: scene.id }
  const invoke = async (capabilityId: string, input: unknown): Promise<{ status: number; body: Wire }> => {
    const access = accessContextSchema.parse({ workspaceId, requestId: newRequestId(), actor: { kind: 'human', displayName: 'Tester' } })
    const request = new Request(`http://world.test/internal/workspaces/${workspaceId}/capabilities/${capabilityId}/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workspaceId, capabilityId, resource, input, access }) })
    const response = await handleWorldModuleApi(request, new URL(request.url), workspaces)
    if (!response) throw new Error(`World did not answer ${capabilityId}`)
    return { status: response.status, body: await response.json() as Wire }
  }
  const good = async (capabilityId: string, input: unknown): Promise<Wire> => {
    const answer = await invoke(capabilityId, input)
    if (answer.status < 200 || answer.status >= 300) throw new Error(`${capabilityId}: ${answer.status} ${JSON.stringify(answer.body)}`)
    return answer.body.result
  }
  const target = (await good('world.scene.execution.advance', { minutes, onComplete: 'pause' })).acceleration.targetSimulationTime as string
  let waited = await good('world.scene.wait', { untilSimulationTime: target })
  while (waited.reason === 'timeout') waited = await good('world.scene.wait', { untilSimulationTime: target })
  while ((await registry.executionStatus(scene.id)).acceleration?.status === 'running') await new Promise<void>(resolve => setImmediate(resolve))

  const objects = scene.snapshot().objects
  const series = (await good('world.scene.history-series.list', { runtimeId: fireRuntimeId, limit: 500 })).series as ReadonlyArray<Wire>
  /** One signal of the fire as the recording route gives it: [second of the scene, value], in order. */
  const recorded = async (signal: string): Promise<ReadonlyArray<Row>> => {
    const found = series.find(entry => entry.subjectId === fireObjectId(CALL) && entry.signalId === signal)
    if (found === undefined) throw new Error(`the recording has no ${signal} of the fire`)
    const page = await good('world.scene.history-samples.read', { runtimeId: fireRuntimeId, seriesId: found.id, mode: 'raw', limit: 10_000 })
    expect(page.hasMore).toBe(false)
    return (page.samples as ReadonlyArray<Wire>).slice().sort((a, b) => a.sequence - b.sequence).map(sample => [(Date.parse(sample.simulationTime) - Date.parse(BEGIN)) / 1_000, sample.value] as const)
  }
  return {
    series, recorded, invoke,
    clock: scene.snapshot().clock!,
    engine: objects.find(object => object.id === ENGINE)!,
    fire: objects.find(object => object.id === fireObjectId(CALL)),
  }
}

const fine = (value: number): number => Math.round(value * 1_000) / 1_000

/**
 * The law by hand: a car with this seed, lit at LIT_S, with one fire engine at it from `arrivedS` (none: nobody comes), stepped to
 * `untilS`. The engine's tank joins and its hoses open once it has stood there for its set-up time.
 */
const byHand = (seed: string, arrivedS: number | undefined, untilS: number) => {
  const engine = UNIT_KINDS['fire-engine']!, thing = thingOf('car', curveOf('car', seed, fireObjectId(CALL)))
  let fire: Fire = litFire(), joined = false
  const kW: Row[] = [], stage: Row[] = [], left: Row[] = [], flowing: Row[] = [], events: Array<readonly [number, FireEvent]> = [[LIT_S, 'lit']]
  for (let s = LIT_S + 1; s <= untilS; s++) {
    const ready = arrivedS !== undefined && arrivedS + engine.setUpS <= s - 1
    if (ready && !joined) { fire = withTank(fire, engine.tankL); joined = true }
    const step = second(thing, fire, s, { wantedLPerS: ready ? engine.hoses * engine.lPerMinPerHose / 60 : 0, hydrantLPerS: 0 })
    fire = step.fire
    kW.push([s, fine(fire.burning.nowKW)]); stage.push([s, fire.burning.stage]); left.push([s, fine(fire.water.tankL)]); flowing.push([s, fine(step.usedL * 60)])
    for (const event of step.happened) events.push([s, event])
    if (fire.burning.stage === 'out' || fire.burning.stage === 'burnt out') break
  }
  return { thing, fire, kW, stage, left, flowing, events }
}

/**
 * That a recorded signal says what the law gives in every second. The recording leaves out a sample that says nothing its last one did not
 * (features/historian/policy.ts), so each second is held against the last sample at or before it.
 */
const expectSays = (recorded: ReadonlyArray<Row>, law: ReadonlyArray<Row>): void => {
  let k = -1
  const wrong = law.flatMap(([s, value]) => {
    while (k + 1 < recorded.length && recorded[k + 1]![0] <= s) k++
    const said = recorded[k]?.[1]
    const same = typeof value === 'number' && typeof said === 'number' ? Math.abs(said - value) <= relativeDeadband * Math.max(Math.abs(said), Math.abs(value)) : said === value
    return same ? [] : [[s, value, said]]
  })
  expect(wrong).toEqual([])
  expect(recorded[0]![0]).toBe(law[0]![0])
  expect(recorded.at(-1)![0]).toBeLessThanOrEqual(law.at(-1)![0])
}

describe('Fire beside the dispatch plugin in one scene', () => {
  test('the engine that is sent arrives, reports, and its water does to the fire what the law says', async () => {
    const run = await played(true, 30)
    expect(run.clock).toMatchObject({ paused: true, currentTime: new Date(Date.parse(BEGIN) + 30 * 60_000).toISOString() })

    // What Fire reads of the engine: it works at the call, and since when.
    expect(run.engine).toMatchObject({ pluginId: 'fieldwork', operational: { status: 'on-task' }, tasking: { currentTaskId: CALL }, pluginData: { type: 'unit' } })
    const { unitType, phaseSinceMs } = run.engine.pluginData as { unitType: string; phaseSinceMs: number }
    expect(unitType).toMatch(/^fire-engine(:\d+)?$/)
    const arrivedS = Math.ceil((phaseSinceMs - Date.parse(BEGIN)) / 1_000)
    expect(arrivedS).toBeGreaterThan(SENT_S + 30)
    expect(arrivedS).toBeLessThan(15 * 60)

    // The numbers that were drawn stand in the recording, and are the draw of the scene's seed.
    const [[, seed]] = await run.recorded('seed') as [Row]
    const hand = byHand(String(seed), arrivedS, 30 * 60)
    expect(await run.recorded('kind')).toEqual([[LIT_S, 'car']])
    expect(await run.recorded('drawn')).toEqual([[LIT_S, 'growth peakKW energyMJ']])
    expect(await run.recorded('growth')).toEqual([[LIT_S, hand.thing.growth]])
    expect(await run.recorded('peak')).toEqual([[LIT_S, hand.thing.peakKW]])
    expect(await run.recorded('energy')).toEqual([[LIT_S, hand.thing.energyMJ]])

    // Second by second, the recording is the law with the engine's water from its arrival and set-up on.
    expect(await run.recorded('event')).toEqual(hand.events)
    expectSays(await run.recorded('heat-release'), hand.kW)
    expectSays(await run.recorded('stage'), hand.stage)
    expectSays(await run.recorded('water-left'), hand.left)
    expectSays(await run.recorded('water-flowing'), hand.flowing)
    const waterOn = hand.events.find(([, event]) => event === 'water on')!
    expect(waterOn[0]).toBe(arrivedS + UNIT_KINDS['fire-engine']!.setUpS + 1)
    // One engine with two hoses and its own tank puts a car out.
    expect(hand.events.map(([, event]) => event)).toEqual(['lit', 'water on', 'held', 'out'])
    expect(hand.fire.burning.stage).toBe('out')

    // The map shows the one fire, as the engine last reported it: out, in the fixed words, and no number of the truth.
    expect(run.fire).toMatchObject({ pluginId: 'fire', kind: 'incident', label: 'Fire', lifecycle: 'resolved' })
    const { report } = fireDataOf(run.fire!)!
    expect(report).toMatchObject({ smoke: 'none', flames: 'none', stage: STAGE_WORD.out, by: 'Engine 1' })
    expect(Date.parse(report.at)).toBeGreaterThanOrEqual(Date.parse(BEGIN) + hand.events.at(-1)![0] * 1_000)
    expect(JSON.stringify({ ...run.fire!.pluginData as object, report: { ...report, by: '', at: '' } })).not.toMatch(/\d/)
  }, 120_000)

  test('with nobody sent the fire grows as it would alone, and the map shows nothing of it', async () => {
    const run = await played(false, 15)
    expect(run.engine).toMatchObject({ operational: { status: 'available' } })
    expect(run.fire).toBeUndefined()

    const [[, seed]] = await run.recorded('seed') as [Row]
    const hand = byHand(String(seed), undefined, 15 * 60)
    expect(await run.recorded('event')).toEqual([[LIT_S, 'lit']])
    const kW = await run.recorded('heat-release')
    expectSays(kW, hand.kW)
    // It grows to the car's own peak and stays there: nothing wins against it.
    const values = kW.map(([, value]) => value as number)
    expect(values.every((value, k) => k === 0 || value >= values[k - 1]!)).toBe(true)
    expect(values.at(-1)).toBeGreaterThan(3_000)
    expect(values.at(-1)).toBeLessThanOrEqual(fine(hand.thing.peakKW))
    expect(new Set((await run.recorded('stage')).map(([, value]) => value))).toEqual(new Set(['growing']))
    expect(new Set((await run.recorded('water-flowing')).map(([, value]) => value))).toEqual(new Set([0]))
    // A second fire at the same call is refused in plain words.
    const again = await run.invoke(FIRE_IGNITE, { at: [WHERE.lon, WHERE.lat], call: CALL, kind: 'car' })
    expect(again.status).toBe(409)
    expect(again.body.error.message).toContain(`the call ${CALL} has a fire already: one fire a call`)
  }, 120_000)
})
