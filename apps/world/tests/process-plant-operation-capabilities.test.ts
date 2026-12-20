import { newWorkspaceId } from '@leitbild/contracts'
import { describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ActorId, CommandEnvelope, CommandId, CommandResult, IsoTimestamp, SceneId } from '../src/core/model/index.ts'
import { createSimulationClock, type SimulationClock } from '../src/core/model/time.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { createSceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneRuntime } from '../src/core/scenes/runtime.ts'
import type { PluginRuntimeConnection, PluginRuntimeEmission, PluginRuntimeStateStore } from '../src/simulation/protocol.ts'
import {
  createLocalProcessPlantPluginRuntimeAdapter,
  processPlantControlProposeCommandKind,
} from '../src/plugins/process-plant/index.ts'
import type { ListedItem } from '../src/plugins/process-plant/operations/instance-ports.ts'
import type { ProcessPlantControlProposeResult } from '../src/plugins/process-plant/capabilities.ts'
import type { ProcessPlantProposal, ProposalReview } from '../src/plugins/process-plant/operations/proposals.ts'
import { processPlantRuntimeStateSchema } from '../src/plugins/process-plant/sim/runtime-state.ts'
import { scenes } from './fixtures/scenes.ts'
import { createTestPluginRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()

// An AI agent proposes; a person approves in the display window, and World
// executes the stored write under that person's command; every step is a
// durable scene event (plan-final §4.4, QA-1, QA-9).

const operator: Actor = { id: 'actor:human:operations-operator' as ActorId, label: 'Operations test operator', role: 'operator' }
const agent: Actor = { id: 'actor:ai:operations-agent' as ActorId, label: 'Operations test agent', role: 'ai_agent' }

const withScene = async (body: (scene: SceneRuntime, plantId: string) => Promise<void>): Promise<void> => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-operation-capabilities-'))
  const registry = createSceneRegistry({
    dataDir,
    workspaceId: newWorkspaceId(),
    ...testSceneAuthoring(),
    runtimeAdapters: createTestPluginRuntimeAdapters(),
    sceneRuntimeResolver: createTestSceneRuntimeResolver(),
  })
  try {
    const scene = await registry.create({ preparedId: 'test-plant' })
    await scene.setClock({ paused: true })
    await body(scene, scene.snapshot().objects.find(object => object.pluginId === 'process-plant')!.id)
  } finally {
    await registry.shutdown()
    await rm(dataDir, { recursive: true, force: true })
  }
}

const command = async (scene: SceneRuntime, actor: Actor, capabilityId: string, input: Record<string, unknown>): Promise<CommandResult> => {
  const outcome = await scene.invokeCapability(actor, { capabilityId, input })
  if (outcome.kind !== 'command') throw new Error(`${capabilityId} is not a command`)
  return outcome.result
}
const query = async <T,>(scene: SceneRuntime, actor: Actor, capabilityId: string, input: Record<string, unknown>): Promise<T> => {
  const outcome = await scene.invokeCapability(actor, { capabilityId, input })
  if (outcome.kind !== 'query') throw new Error(`${capabilityId} is not a query`)
  return outcome.result as T
}
const proposals = async (scene: SceneRuntime, plantId: string) =>
  (await query<{ readonly proposals: ReadonlyArray<{ readonly proposal: ProcessPlantProposal; readonly label: string; readonly review?: ProposalReview }> }>(scene, agent, 'world.process-plant.control.proposals', { plantId })).proposals
/** A propose result read as accepted: what the agent sees of its proposal. */
type ProposeAccepted = Extract<ProcessPlantControlProposeResult, { readonly ok: true }>
const signalTypes = (scene: SceneRuntime) => scene.events().flatMap(event => event.type === 'interaction.signal.received' && event.signal.type.startsWith('process-plant.proposal.') ? [event.signal.type] : [])

const shutBlockValve = (plantId: string) => ({
  plantId,
  tagId: 'MOV-8000A',
  value: 0,
  reason: 'PORV-456A is open and not following its SHUT demand: isolate the relief line with its block valve',
  procedureStep: 'Isolate a leaking PORV',
  evidence: ['PT-455'],
})

describe('an AI agent proposes, a person approves', () => {
  test('the stored write executes under the person\'s command, and every step is journaled', async () => {
    await withScene(async (scene, plantId) => {
      const proposed = await command(scene, agent, 'world.process-plant.control.propose', shutBlockValve(plantId))
      expect(proposed.ok).toBe(true)
      const [pending] = await proposals(scene, plantId)
      expect(pending!.proposal).toMatchObject({ id: proposed.commandId, status: 'pending', word: 'SHUT', item: 'pressurizer.blockValve', proposer: { actorId: agent.id, origin: 'ai' } })
      expect(pending!.review).toMatchObject({ permitted: true, changed: false })
      // The agent may not decide; the person does.
      expect(await command(scene, agent, 'world.process-plant.control.decide', { plantId, proposalId: proposed.commandId, decision: 'approve' })).toMatchObject({ ok: false, reason: 'Only a person may approve a proposal' })
      const approved = await command(scene, operator, 'world.process-plant.control.decide', { plantId, proposalId: proposed.commandId, decision: 'approve' })
      expect(approved.ok).toBe(true)
      expect((await proposals(scene, plantId))[0]!.proposal).toMatchObject({ status: 'approved', closed: { actorId: operator.id, commandId: approved.commandId } })
      expect(signalTypes(scene)).toEqual(['process-plant.proposal.recorded', 'process-plant.proposal.approved'])
      // The block valve strokes shut within its travel and margin; the log names the approval.
      const startedAt = Date.parse(scene.snapshot().clock!.currentTime)
      await scene.runMaximumPace(new Date(startedAt + 13_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const sample = await query<{ readonly signals: ReadonlyArray<{ readonly variable: { readonly value: number } }>; readonly operations: { readonly log: ReadonlyArray<{ readonly kind: string; readonly proposalId?: string; readonly origin: string; readonly actorId: string }> } }>(
        scene, operator, 'world.process-plant.signals.read', { plantId, signals: [{ path: 'pressurizer.blockValveEffectivePositionFraction' }, { path: 'pressurizer.blockValvePositionFraction' }], operations: true })
      expect(sample.signals[0]!.variable.value).toBeLessThanOrEqual(0.05)
      expect(sample.operations.log).toEqual([expect.objectContaining({ kind: 'approval', proposalId: proposed.commandId, origin: 'person', actorId: operator.id })])
    })
  })

  test('what is not on offer, a fault and an AI proposal without published evidence are refused with why', async () => {
    await withScene(async (scene, plantId) => {
      expect(await command(scene, agent, 'world.process-plant.control.propose', { ...shutBlockValve(plantId), tagId: 'RCP-A-RUN', value: true }))
        .toMatchObject({ ok: false, reason: 'Not offered to operators: An RCP start needs seal injection and oil lift, which the model does not have: not started from the display' })
      const fault = await command(scene, agent, 'world.process-plant.control.propose', { ...shutBlockValve(plantId), tagId: undefined, path: 'pressurizer.reliefValveFailureActive', value: false })
      expect(fault.ok).toBe(false)
      if (!fault.ok) expect(fault.reason).toContain('is a fault the scene injects')
      expect((await command(scene, agent, 'world.process-plant.control.propose', { ...shutBlockValve(plantId), evidence: ['NO-SUCH-TAG'] })).ok).toBe(false)
      expect(await proposals(scene, plantId)).toEqual([])
    })
  })

  test('controls.list gives the derivation with where its rules stand and the travel time', async () => {
    await withScene(async (scene, plantId) => {
      const listed = await query<{ readonly items: ReadonlyArray<ListedItem> }>(scene, agent, 'world.process-plant.controls.list', { plantId, items: ['pressurizer.blockValve', 'core'] })
      expect(listed.items.map(item => item.id)).toEqual(['core', 'pressurizer.blockValve'])
      const [block] = listed.items.find(item => item.id === 'pressurizer.blockValve')!.offered
      expect(block).toMatchObject({ control: { tagId: 'MOV-8000A', form: 'twoState' }, travelMs: 10_000 })
      expect(block!.standing.length).toBe(block!.control.options.length)
      const trip = listed.items.find(item => item.id === 'core')!.offered.find(entry => entry.control.tagId === 'RX-TRIP-MAN')!
      expect(trip.standing[0]!.consequences.map(rule => [rule.action, rule.state])).toEqual([['RX TRIP', 'armed']])
    })
  })
})

describe('a modulating valve set to a % (owner feedback, plan-final §12 item 3)', () => {
  test('controls.list gives its span and where it stands; a proposal reads "OPEN to 40 %", and approved it opens the valve there', async () => {
    await withScene(async (scene, plantId) => {
      const listed = await query<{ readonly items: ReadonlyArray<ListedItem> }>(scene, agent, 'world.process-plant.controls.list', { plantId, items: ['auxFeedwaterValveA', 'feedwaterControlValveA'] })
      const afw = listed.items.find(item => item.id === 'auxFeedwaterValveA')!
      const [valve] = afw.offered
      expect(valve).toMatchObject({ control: { tagId: 'AFW-A-CV', form: 'demand', demand: { min: 0, max: 1, step: 0.01, unit: 'fraction', shownUnit: '%' } }, now: { demand: 0, position: 0 } })
      expect(afw.position).toEqual({ path: valve!.control.state!, value: 0 })
      // An opted-in controller exposes mode/target while AUTO refuses its manual position demand.
      const feed = listed.items.find(item => item.id === 'feedwaterControlValveA')!
      expect(feed.offered.find(control => control.control.tagId === 'MFW-A-CV')).toMatchObject({ control: { form: 'demand' }, unavailable: expect.stringContaining('Select MAN') })
      expect(feed.offered.find(control => control.control.tagId === 'MFW-A-CTRL-AUTO')).toMatchObject({ control: { form: 'twoState', options: [{ word: 'AUTO', value: true }, { word: 'MAN', value: false }] } })
      expect(feed.offered.find(control => control.control.tagId === 'MFW-A-CTRL-SP')).toMatchObject({ control: { form: 'setpoint', setpoint: { unit: 'percent' } } })
      expect(await query(scene, operator, 'world.process-plant.control.validate', { plantId, tagId: 'MFW-A-CV', value: 0.4 })).toMatchObject({ accepted: false, reason: expect.stringContaining('select MAN') })
      expect(feed.position!.value).toBeGreaterThan(0)
      // World checks the exact % write as a person's.
      expect(await query(scene, operator, 'world.process-plant.control.validate', { plantId, tagId: 'AFW-A-CV', value: 0.4 })).toMatchObject({ accepted: true })
      const throttle = { ...shutBlockValve(plantId), tagId: 'AFW-A-CV', value: 0.4, reason: 'Feed steam generator A at 40 % of its auxiliary feedwater valve', procedureStep: undefined, evidence: ['SG-A-LVL-NR'] }
      expect(await command(scene, agent, 'world.process-plant.control.propose', { ...throttle, value: 0.405 }))
        .toMatchObject({ ok: false, reason: 'Not offered to operators: AFW-A-CV AFW valve A is set from 0 % to 100 % in steps of 1 %' })
      const proposed = await command(scene, agent, 'world.process-plant.control.propose', throttle)
      expect(proposed.ok).toBe(true)
      expect((await proposals(scene, plantId))[0]!.proposal).toMatchObject({ word: 'OPEN to 40 %', item: 'auxFeedwaterValveA', write: { value: 0.4 } })
      // The read names the item as a person reads it on the drawing (W7.4: labels, not ids).
      expect((await proposals(scene, plantId))[0]!.label).toBe('AFW valve A')
      expect((await command(scene, operator, 'world.process-plant.control.decide', { plantId, proposalId: proposed.commandId, decision: 'approve' })).ok).toBe(true)
      // Within a second: the fixture's own feedwater line-up trips the unit on steam generator A level a second later.
      const startedAt = Date.parse(scene.snapshot().clock!.currentTime)
      await scene.runMaximumPace(new Date(startedAt + 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const after = await query<{ readonly items: ReadonlyArray<ListedItem> }>(scene, operator, 'world.process-plant.controls.list', { plantId, items: ['auxFeedwaterValveA'] })
      expect(after.items[0]!.offered[0]!.now!.demand).toBe(0.4)
      expect(after.items[0]!.position!.value).toBeCloseTo(0.4, 2)
    })
  })
})

describe('a throttle under a standing actuation', () => {
  test('after the trip, an AI proposal to shut AFW-A-CV is refused and one to throttle it to 40 % executes on a person\'s approval, logged and listed as a throttle, and holds', async () => {
    await withScene(async (scene, plantId) => {
      // The fixture's own feedwater line-up trips the unit on steam generator A level within seconds; AFW opens its valves.
      const startedAt = Date.parse(scene.snapshot().clock!.currentTime)
      await scene.runMaximumPace(new Date(startedAt + 5_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const listed = async () => (await query<{ readonly items: ReadonlyArray<ListedItem> }>(scene, operator, 'world.process-plant.controls.list', { plantId, items: ['auxFeedwaterValveA'] })).items[0]!.offered[0]!
      const opened = await listed()
      expect(opened.now!.demand).toBe(1)
      expect(opened.throttledUnder).toBeUndefined()
      // The actuation lets it be throttled to its declared floor, and says why.
      expect(opened.actuationHold!.floor).toMatchObject({ value: 0.2 })
      expect(opened.actuationHold!.floor!.basis).toContain('FR-H.1')
      expect(opened.throttleLine!.text).toMatch(/^throttles [0-9.]+ kg\/s aux feedwater AFW header → SG A \(\d+ % of aux feedwater flow\)/)
      const throttle = { ...shutBlockValve(plantId), tagId: 'AFW-A-CV', reason: 'Steam generator A level is recovering: control AFW flow', procedureStep: undefined, evidence: ['SG-A-LVL-NR'] }
      const shut = await command(scene, agent, 'world.process-plant.control.propose', { ...throttle, value: 0 })
      expect(shut.ok).toBe(false)
      if (!shut.ok) expect(shut.reason).toMatch(/ \(AFW START\) stands (active|sealed in) and holds AFW-A-CV: a command against it is refused until it is reset; it cannot be reset yet: condition still present: SG-A-LVL-NR < 20 %$/)
      const belowFloor = await command(scene, agent, 'world.process-plant.control.propose', { ...throttle, value: 0.1 })
      expect(belowFloor.ok).toBe(false)
      if (!belowFloor.ok) expect(belowFloor.reason).toMatch(/AFW-A-CV is throttled no lower than 20 % under it, which keeps every steam generator's auxiliary feedwater line open/)
      const proposed = await command(scene, agent, 'world.process-plant.control.propose', { ...throttle, value: 0.4 }) as ProposeAccepted
      expect(proposed.ok).toBe(true)
      // Below where it stands, it reads THROTTLE; the agent sees what it takes away, and so does the stored proposal.
      expect(proposed).toMatchObject({ word: 'THROTTLE to 40 %', consequence: { verb: 'throttles' } })
      expect((await proposals(scene, plantId))[0]!.proposal).toMatchObject({ word: 'THROTTLE to 40 %', status: 'pending', consequence: proposed.consequence })
      expect((await command(scene, operator, 'world.process-plant.control.decide', { plantId, proposalId: proposed.commandId, decision: 'approve' })).ok).toBe(true)
      // The approved write is queued and applied with the next step.
      const approvedAt = Date.parse(scene.snapshot().clock!.currentTime)
      await scene.runMaximumPace(new Date(approvedAt + 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const throttled = await listed()
      expect(throttled.now!.demand).toBe(0.4)
      expect(throttled.throttledUnder!.length).toBeGreaterThan(0)
      expect(throttled.throttledUnder!.every(rule => rule.action === 'AFW START' && rule.label !== rule.ruleId)).toBe(true)
      const sample = await query<{ readonly operations: { readonly log: ReadonlyArray<{ readonly kind: string; readonly throttledUnder?: ReadonlyArray<{ readonly ruleId: string; readonly label: string }> }> } }>(
        scene, operator, 'world.process-plant.signals.read', { plantId, signals: [{ path: throttled.control.path }, { path: throttled.control.state! }], operations: true })
      expect(sample.operations.log).toEqual([expect.objectContaining({ kind: 'approval', throttledUnder: throttled.throttledUnder })])
      // It holds: nothing rewrites the demand after the actuation's edge.
      await scene.runMaximumPace(new Date(approvedAt + 13_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const held = await listed()
      expect(held.now!.demand).toBe(0.4)
      expect(held.now!.position).toBeCloseTo(0.4, 2)
    })
  })
})

describe('the consequence of an operation that stops, shuts or disconnects', () => {
  test('an MSIV shut at power names the steam it stops, its share, the mode and the trips that may actuate, in controls.list, the propose result and the proposal', async () => {
    await withScene(async (scene, plantId) => {
      const [msiv] = (await query<{ readonly items: ReadonlyArray<ListedItem> }>(scene, agent, 'world.process-plant.controls.list', { plantId, items: ['mainSteamIsolationValveA'] })).items[0]!.offered
      const shutIndex = msiv!.control.options.findIndex(option => option.word === 'SHUT')
      const line = msiv!.consequenceLines[shutIndex]!
      expect(msiv!.consequenceLines[msiv!.control.options.findIndex(option => option.word === 'OPEN')]).toBeNull()
      expect(line).toMatchObject({ verb: 'shuts off', flow: { service: 'mainSteam', from: 'SG A', to: 'Steam header' }, mode: { id: 'powerOperation' } })
      expect(line.flow!.value).toBeGreaterThan(0)
      expect(line.flow!.sharePercent).toBeCloseTo(25, 0)
      expect(line.mayActuate.map(rule => rule.ruleId)).toContain('sg-a-level-low-low-reactor-trip')
      expect(line.text).toMatch(/^shuts off \d+ kg\/s main steam SG A → Steam header \(25 % of main steam flow\), with the unit in power operation; may actuate: .*Steam generator A low-low level reactor trip/)
      const proposed = await command(scene, agent, 'world.process-plant.control.propose', { ...shutBlockValve(plantId), tagId: 'MSIV-A', reason: 'Isolate steam generator A', evidence: ['SG-A-LVL-NR'] }) as ProposeAccepted
      expect(proposed).toMatchObject({ ok: true, word: 'SHUT', consequence: { verb: 'shuts off', mode: { id: 'powerOperation' } } })
      expect(proposed.consequence!.text).toContain('may actuate: ')
      expect((await proposals(scene, plantId))[0]!.proposal.consequence).toEqual(proposed.consequence)
    })
  })
})

describe('an actuation reset', () => {
  test('an authorized direct AI reset uses the same interlocks and records its own actor', async () => {
    await withScene(async (scene, plantId) => {
      expect((await command(scene, agent, 'world.process-plant.control.write', { plantId, tagId: 'RX-TRIP-MAN', value: true })).ok).toBe(true)
      const startedAt = Date.parse(scene.snapshot().clock!.currentTime)
      await scene.runMaximumPace(new Date(startedAt + 5_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const listing = await query<{ readonly resets: ReadonlyArray<{ readonly ruleId: string; readonly holds: ReadonlyArray<string> }> }>(scene, agent, 'world.process-plant.controls.list', { plantId })
      const manual = listing.resets.find(reset => reset.ruleId === 'reactor-manual-trip')!
      const reset = await command(scene, agent, 'world.process-plant.actuation.reset', { plantId, ruleId: 'reactor-manual-trip' })
      expect(reset.ok).toBe(true)
      const sample = await query<{ readonly operations: { readonly resets: ReadonlyArray<unknown> } }>(scene, agent, 'world.process-plant.signals.read', { plantId, signals: [{ path: manual.holds[0]! }], operations: true })
      expect(sample.operations.resets).toEqual([expect.objectContaining({ kind: 'reset', ruleId: 'reactor-manual-trip', origin: 'ai', actorId: agent.id, commandId: reset.commandId })])
    })
  })

  test('a requested proposal retains human approval and logs the actual approver', async () => {
    await withScene(async (scene, plantId) => {
      expect((await command(scene, operator, 'world.process-plant.control.write', { plantId, tagId: 'RX-TRIP-MAN', value: true })).ok).toBe(true)
      const startedAt = Date.parse(scene.snapshot().clock!.currentTime)
      await scene.runMaximumPace(new Date(startedAt + 5_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
      const resets = async () => (await query<{ readonly resets: ReadonlyArray<{ readonly ruleId: string; readonly word: string; readonly offered: boolean; readonly reason?: string; readonly items: ReadonlyArray<string>; readonly holds: ReadonlyArray<string> }> }>(scene, agent, 'world.process-plant.controls.list', { plantId })).resets
      const manual = (await resets()).find(reset => reset.ruleId === 'reactor-manual-trip')!
      expect(manual).toMatchObject({ word: 'RESET Manual reactor trip', offered: true })
      expect(manual.items.length).toBeGreaterThan(0)
      // Not offered while its condition holds, for a person too.
      const lowLow = (await resets()).find(reset => reset.ruleId === 'sg-a-level-low-low-afw-actuation')!
      expect(await command(scene, operator, 'world.process-plant.actuation.reset', { plantId, ruleId: lowLow.ruleId }))
        .toMatchObject({ ok: false, reason: `RESET Steam generator A low-low level auxiliary feedwater actuation is not offered: ${lowLow.reason}` })
      const proposed = await command(scene, agent, 'world.process-plant.control.propose', { plantId, reset: 'reactor-manual-trip', reason: 'The manual trip has acted and its demand has cleared', evidence: ['PT-455'] }) as ProposeAccepted
      expect(proposed).toMatchObject({ ok: true, word: 'RESET Manual reactor trip' })
      expect((await proposals(scene, plantId))[0]!.proposal).toMatchObject({ reset: { ruleId: 'reactor-manual-trip', label: 'Manual reactor trip' }, item: manual.items[0], status: 'pending' })
      const approved = await command(scene, operator, 'world.process-plant.control.decide', { plantId, proposalId: proposed.commandId, decision: 'approve' })
      expect(approved.ok).toBe(true)
      expect((await resets()).some(reset => reset.ruleId === 'reactor-manual-trip')).toBe(false)
      const sample = await query<{ readonly operations: { readonly resets: ReadonlyArray<unknown> } }>(scene, operator, 'world.process-plant.signals.read', { plantId, signals: [{ path: manual.holds[0]! }], operations: true })
      expect(sample.operations.resets).toEqual([expect.objectContaining({ kind: 'reset', ruleId: 'reactor-manual-trip', origin: 'person', actorId: operator.id, proposalId: proposed.commandId, commandId: approved.commandId })])
    })
  })
})

describe('a pending proposal across a restore', () => {
  const builtIn = scenes.find(scene => scene.id === 'test-plant')!
  const plant = builtIn.initialObjects.find(object => object.pluginId === 'process-plant')!
  const scene = { preparedId: builtIn.id, runtimeIds: ['process-plant.local'], connections: [], world: builtIn.world, initialObjects: [plant], runtimeConfig: {} }
  const clockAt = (currentTime: string): SimulationClock => createSimulationClock({ currentTime: currentTime as IsoTimestamp, updatedAt: '2026-01-01T09:00:00.000Z' as IsoTimestamp, paused: true })

  test('restores pending and lapses at its plant time once its minute of wall time has passed', async () => {
    let state: unknown | null = null
    const store: PluginRuntimeStateStore = { load: async () => state, save: async next => { state = structuredClone(next) } }
    const first = await createLocalProcessPlantPluginRuntimeAdapter().connect({ sceneId: 'run:proposal-restore' as SceneId, scene, runtimeStateStore: store, sceneClock: clockAt(builtIn.world.startsAt) })
    try {
      const proposed = await first.sendCommand({
        id: 'command:proposal-restore' as CommandId,
        sceneId: 'run:proposal-restore' as SceneId,
        actorId: agent.id,
        kind: processPlantControlProposeCommandKind,
        targetObjectIds: [],
        payload: shutBlockValve(String(plant.id)),
        issuedAt: builtIn.world.startsAt,
      } satisfies CommandEnvelope, { origin: 'ai' })
      expect(proposed.ok).toBe(true)
    } finally {
      await first.close()
    }
    // Restored a while later: its minute of wall time has passed.
    const saved = processPlantRuntimeStateSchema.parse(state)
    const book = saved.plants[0]!.operations!.proposals
    expect(book.map(proposal => proposal.status)).toEqual(['pending'])
    state = { ...saved, plants: saved.plants.map(entry => ({ ...entry, operations: { ...entry.operations!, proposals: book.map(proposal => ({ ...proposal, proposedAtWallMs: 0 })) } })) }
    const clock = clockAt(builtIn.world.startsAt)
    const restored: PluginRuntimeConnection = await createLocalProcessPlantPluginRuntimeAdapter().connect({ sceneId: 'run:proposal-restore' as SceneId, scene, runtimeStateStore: store, sceneClock: clock })
    const emitted: string[] = []
    restored.subscribe((emission: PluginRuntimeEmission) => {
      if (emission.type === 'event.emission') for (const event of emission.events) if (event.type === 'interaction.signal') emitted.push(event.signal.type)
    })
    try {
      const read = async () => ((await restored.invokeQuery({ capabilityId: 'world.process-plant.control.proposals', input: { plantId: String(plant.id) } })) as { readonly proposals: ReadonlyArray<{ readonly proposal: ProcessPlantProposal }> }).proposals[0]!.proposal.status
      expect(await read()).toBe('pending')
      const advance = async (ms: number) => {
        const next = { ...clock.read(), currentTime: new Date(Date.parse(clock.read().currentTime) + ms).toISOString() as IsoTimestamp }
        await restored.advanceTo!(next)
        clock.set(next)
      }
      await advance(110_000)
      expect(await read()).toBe('pending')
      await advance(12_000)
      expect(await read()).toBe('expired')
      expect(emitted).toContain('process-plant.proposal.expired')
    } finally {
      await restored.close()
    }
  })
})
