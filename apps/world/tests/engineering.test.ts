import { afterEach, expect, spyOn, test } from 'bun:test'
import { mkdtemp, rm, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { engineeringContinuationReceiptSchema, newWorkspaceId, type EngineeringInputBasis } from '@leitbild/contracts'
import { createWorldApplicationAssembly, worldPacks } from '../src/app-assembly.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { builtinScene, builtinScenes } from '../src/scenarios/definitions.ts'
import { plantAt, sceneWith } from './fixtures/scene.ts'
import { compileScene } from '../src/core/scenes/compile.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import type { SimulationRunRuntime } from '../src/core/simulation-runs/runtime.ts'
import { worldWorkspacePaths } from '../src/core/workspaces/paths.ts'
import { givenSceneOf, compiledScenarioDigest, type StoredScene } from '../src/core/scenes/stored.ts'
import { guardPlantTests } from './plant-hang-guard.ts'

guardPlantTests()
const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const close of cleanups.splice(0).reverse()) await close() })
/** The Run as if a person had begun a procedure in it, which no engineering profile admits. */
const procedureBegun = (run: SimulationRunRuntime) => {
  const now = run.snapshot()
  return spyOn(run, 'snapshot').mockReturnValue({ ...now, procedures: { runs: [{ status: 'active' }] } } as never)
}
const thermal = { profile: 'plant-thermal' as const, subjectId: 'plant:engineering-thermal' }
const research = builtinScene('engineering-thermal')
const coupled = sceneWith(research, {
  id: 'engineering-coupled-refusal',
  parts: { ...research.arranged.parts, 'grid:engineering-coupled': { is: 'halden-four-unit-grid', label: 'Coupled Grid qualification fixture', at: { lon: 11.47, lat: 59.086 }, set: { start: 'norway.summer-night-low', automation: 'frequency.nordic-2025' } } },
  connections: { 'engineering-coupling': { by: 'electrical', a: { part: thermal.subjectId, port: 'grid-420kv' }, b: { part: 'grid:engineering-coupled', port: 'unit-1-420kv' } } },
})
const qualify = (basis: EngineeringInputBasis) => ({ profile: basis.profile, profileRevision: basis.profileRevision, subjectId: basis.subjectId,
  frame: { epoch: basis.frame.epoch, scenarioDigest: basis.frame.scenarioDigest } })
// Today's prepared scenes, one of them replaced by a changed copy when a test gives one, and the coupled fixture.
const preparedWith = (changed?: StoredScene) => [...builtinScenes.map(scene => scene.arranged.id === changed?.arranged.id ? changed : scene), coupled]
const setup = async (changed?: StoredScene) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'engineering-'))
  const routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing }), workspaceId = newWorkspaceId()
  const config = { dataDir, workspaceId, preparedScenes: preparedWith(changed),
    compileScene: (stored: StoredScene) => compileScene(stored, assembly.packs, { routing }),
    scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }),
    runtimeAdapters: assembly.runtimeAdapters, idleRuntimeCloseTimer: () => () => {} }
  const registry = createSimulationRunRegistry(config)
  cleanups.push(async () => { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
  return { registry, config, dataDir }
}
test('named research fixtures capture finite owner quantities with original qualification, and refuse a procedure begun later and a reset', async () => {
  const { registry } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const basis = await registry.engineering.capture(run.id, thermal)
  expect(basis.quantities.map(row => [row.id, row.quantity, row.unit, row.quality])).toEqual([
    ['TAVG', 'temperature', 'degC', 'good'], ['core.totalThermalPowerMw', 'power', 'MW', 'good'],
  ])
  expect(basis.quantities.every(row => Number.isFinite(row.value))).toBe(true)
  expect(await registry.engineering.qualify(run.id, qualify(basis))).toEqual({ allowed: true })
  const begun = procedureBegun(run)
  expect((await registry.engineering.qualify(run.id, qualify(basis))).allowed).toBe(false)
  await expect(registry.engineering.capture(run.id, thermal)).rejects.toThrow('shared engineering')
  begun.mockRestore()
  const reset = await registry.reset(run.id)
  expect((await registry.engineering.qualify(reset.id, qualify(basis))).allowed).toBe(false)
  const grid = await registry.create({ scenarioId: 'engineering-grid' })
  const gridBasis = await registry.engineering.capture(grid.id, { profile: 'grid-balance', subjectId: 'grid:engineering' })
  expect(gridBasis.quantities).toHaveLength(5)
  expect(gridBasis.quantities.every(row => row.quantity === 'power' && row.unit === 'MW' && Number.isFinite(row.value))).toBe(true)
  const other = await registry.create({ scenarioId: 'nuclear-maintenance-planning' })
  await expect(registry.engineering.capture(other.id, { ...thermal, subjectId: 'plant:train-a' })).rejects.toThrow('shared engineering')
}, 120_000)

test('a real coupled Plant/Grid clone is refused rather than silently dropping the Grid dependency', async () => {
  const { registry } = await setup(), run = await registry.create({ scenarioId: coupled.arranged.id })
  expect(registry.loadedCompiledScenario(run.id).connections).toHaveLength(1)
  expect(run.snapshot().objects.some(object => object.id === 'grid:engineering-coupled')).toBe(true)
  const full = await registry.captureContinuation(run.id, [])
  expect(full.began.engines).toHaveLength(2)
  expect(Object.keys(full.checkpoint.runtimeStates)).toHaveLength(2)
  await expect(registry.engineering.capture(run.id, thermal)).rejects.toThrow('shared engineering')
  await expect(registry.engineering.submit(run.id, 'test', 'coupled', { ...thermal, horizonSeconds: 1, variant: { label: 'Trip', actions: [{ atSeconds: 0, path: 'manualReactorTrip.pushbutton', value: true }] } })).rejects.toThrow('shared engineering')
  expect(registry.engineering.busy()).toBe(false)
}, 120_000)

test('the maintenance profile captures only actual pump flows and keeps its admitted Plant scope', async () => {
  const { registry } = await setup()
  const run = await registry.create({ scenarioId: 'nuclear-maintenance-planning' })
  const selection = { profile: 'plant-maintenance' as const, subjectId: 'plant:maintenance' }
  const before = run.snapshot().seq
  const basis = await registry.engineering.capture(run.id, selection)
  expect(basis.quantities.map(row => [row.id, row.quantity, row.unit, row.value, row.quality])).toEqual([
    ['componentCoolingWaterPumpA.flowKgPerS', 'mass-flow', 'kg/s', 350, 'good'],
    ['componentCoolingWaterPumpB.flowKgPerS', 'mass-flow', 'kg/s', 350, 'good'],
  ])
  expect(run.snapshot().seq).toBe(before)
  expect(await registry.engineering.qualify(run.id, qualify(basis))).toEqual({ allowed: true })
  await expect(registry.engineering.capture(run.id, { ...selection, subjectId: 'plant:train-a' })).rejects.toThrow('shared engineering')
  await expect(registry.engineering.capture(run.id, { ...selection, profile: 'plant-thermal' })).rejects.toThrow('shared engineering')
  const trainA = await registry.create({ scenarioId: 'nuclear-maintenance-planning' })
  await expect(registry.engineering.capture(trainA.id, { ...selection, subjectId: 'plant:train-a' })).rejects.toThrow('shared engineering')
}, 120_000)

test('maintenance capture admits the current Plant configuration independently of presentation and preserves a retained Run clock and digest', async () => {
  const source = builtinScene('nuclear-maintenance-planning'), guide = source.told.guide as { readonly steps: ReadonlyArray<object> }
  const presentation = sceneWith(source, { label: 'Another maintenance presentation', about: 'Different explanatory text',
    conditions: { ...source.arranged.conditions, date: '2026-11-18T08:00:00.000Z' }, opens: { ...source.arranged.opens!, zoom: 12 },
  }, { objectives: ['Inspect the same supported Plant'], guide: { ...guide, title: 'Another guide title', steps: guide.steps.map(step => ({ ...step, instruction: 'Presentation-only guidance.' })) } })
  const { registry, config } = await setup(presentation)
  const run = await registry.create({ scenarioId: presentation.arranged.id })
  const selection = { profile: 'plant-maintenance' as const, subjectId: 'plant:maintenance' }
  const original = await registry.engineering.capture(run.id, selection)
  expect(original.frame.simulationAt).toBe('2026-11-18T08:00:00.000Z')
  expect(original.frame.scenarioDigest).toBe(compiledScenarioDigest(registry.loadedCompiledScenario(run.id)))
  await registry.shutdown()
  // Restarted with the same prepared scenes: the retained Run keeps its clock and digest.
  const restored = createSimulationRunRegistry(config)
  cleanups.push(() => restored.shutdown())
  const retained = await restored.engineering.capture(run.id, selection)
  expect(retained.quantities.map(row => row.value)).toEqual([350, 350])
  expect(retained.frame.simulationAt).toBe(original.frame.simulationAt)
  expect(retained.frame.scenarioDigest).toBe(original.frame.scenarioDigest)
  expect(retained.frame.epoch).toBe(original.frame.epoch)
  expect(givenSceneOf((await restored.storedScene(run.id))!)).toEqual(givenSceneOf(presentation))
  expect(await restored.engineering.qualify(run.id, qualify(original))).toEqual({ allowed: true })
  await restored.shutdown()
  // With today's prepared scene, a new Run is another source.
  const later = createSimulationRunRegistry({ ...config, preparedScenes: preparedWith() })
  cleanups.push(() => later.shutdown())
  const current = await later.create({ scenarioId: source.arranged.id })
  const currentBasis = await later.engineering.capture(current.id, selection)
  expect(currentBasis.frame.simulationAt).toBe('2026-11-18T06:00:00.000Z')
  expect(currentBasis.frame.scenarioDigest).not.toBe(original.frame.scenarioDigest)
  expect((await later.engineering.qualify(current.id, qualify(original))).allowed).toBe(false)
}, 120_000)

test('maintenance admission refuses a changed timeline, extra objects or a plant of other loops; other profiles remain exact but for the name', async () => {
  const source = builtinScene('nuclear-maintenance-planning'), { parts } = source.arranged, plant = parts['plant:maintenance']!
  const changed = [
    sceneWith(source, {}, { says: [{ event: 'told', at: 60, place: 0, guidance: { id: 'told', title: 'Told', message: 'A cue the profile does not have' } }] }),
    sceneWith(source, { parts: { ...parts, 'plant:unexpected': plantAt('Unexpected extra Plant', 11.47, 59.086) } }),
    sceneWith(source, { parts: { 'plant:maintenance': { ...plant, set: { ...plant.set, loops: 3 } } } }),
  ]
  for (const variant of changed) {
    const { registry } = await setup(variant)
    const run = await registry.create({ scenarioId: variant.arranged.id })
    await expect(registry.engineering.capture(run.id, { profile: 'plant-maintenance', subjectId: 'plant:maintenance' })).rejects.toThrow('shared engineering')
    await registry.shutdown()
  }
  for (const [id, profile, subjectId] of [['engineering-thermal', 'plant-thermal', 'plant:engineering-thermal'], ['engineering-grid', 'grid-balance', 'grid:engineering']] as const) {
    const { registry } = await setup(sceneWith(builtinScene(id), { about: 'A presentation change outside the exact profile' }))
    const run = await registry.create({ scenarioId: id })
    await expect(registry.engineering.capture(run.id, { profile, subjectId })).rejects.toThrow('shared engineering')
    await registry.shutdown()
  }
}, 120_000)

test('active cancellation removes private runtimes; restart returns interrupted receipt for the original key and never resumes', async () => {
  const { registry, config, dataDir } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const request = { ...thermal, horizonSeconds: 600, sampleEverySeconds: 1,
    variant: { label: 'Trip at ten seconds', actions: [{ atSeconds: 10, path: 'manualReactorTrip.pushbutton', value: true }] } }
  const first = await registry.engineering.submit(run.id, 'test', 'cancel', request)
  let result = first
  for (let i = 0; i < 200 && result.cases.length === 0; i++) {
    await Bun.sleep(50); result = await registry.engineering.inspect(run.id, { jobId: first.jobId })
  }
  expect(result.status).toBe('running')
  expect(result.cases.length).toBeGreaterThan(0)
  const cancelled = engineeringContinuationReceiptSchema.parse(await registry.engineering.cancel(run.id, { jobId: first.jobId }))
  expect(cancelled.status).toBe('cancelled')
  expect(cancelled.cases.every(row => row.status !== 'running')).toBe(true)
  expect((await registry.engineering.cancel(run.id, { jobId: first.jobId })).jobId).toBe(first.jobId)
  const directory = join(worldWorkspacePaths(dataDir, registry.workspaceId).root, 'engineering', first.jobId)
  expect((await readdir(directory)).sort()).toEqual(['origin.json', 'record.json'])
  await registry.shutdown()
  // The persisted state a killed supervisor leaves before final receipt write.
  const record = await Bun.file(join(directory, 'record.json')).json()
  record.receipt.status = 'running'; delete record.receipt.reason
  await writeFile(join(directory, 'record.json'), JSON.stringify(record))
  const restored = createSimulationRunRegistry(config)
  cleanups.push(() => restored.shutdown())
  const retry = await restored.engineering.submit(run.id, 'test', 'cancel', request)
  expect(retry.status).toBe('interrupted')
  expect(retry.jobId).toBe(first.jobId)
  expect(retry.origin).toEqual(first.origin)
  expect(restored.engineering.busy()).toBe(false)
  const rerun = await restored.engineering.submit(run.id, 'test', 'explicit-rerun', { ...request, replayJobId: first.jobId })
  expect(rerun.jobId).not.toBe(first.jobId)
  expect(rerun.origin).toEqual(first.origin)
  expect((await restored.engineering.cancel(run.id, { jobId: rerun.jobId })).status).toBe('cancelled')
}, 120_000)

test('a comparison an older release saved is refused in words, and its Workspace still resets, arranges and deletes its scenes', async () => {
  const { registry, config, dataDir } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const request = { ...thermal, horizonSeconds: 1, sampleEverySeconds: 1, variant: { label: 'Trip', actions: [{ atSeconds: 0, path: 'manualReactorTrip.pushbutton', value: true }] } }
  const { jobId } = await registry.engineering.submit(run.id, 'test', 'old', request)
  await registry.engineering.cancel(run.id, { jobId })
  await registry.shutdown()
  const file = join(worldWorkspacePaths(dataDir, registry.workspaceId).root, 'engineering', jobId, 'record.json'), record = await Bun.file(file).json()
  record.receipt.origin.frame.restrictionRevision = 0 // a word of the older release
  await writeFile(file, JSON.stringify(record))
  const restored = createSimulationRunRegistry(config), logged = spyOn(console, 'error').mockImplementation(() => {})
  cleanups.push(() => restored.shutdown())
  const refusal = 'This comparison was saved by another release and can no longer be read; compare again'
  await expect(restored.engineering.inspect(run.id, { jobId })).rejects.toThrow(refusal)
  expect(logged.mock.calls).toEqual([['A saved engineering comparison is not in the form this release reads', file]])
  logged.mockRestore()
  await expect(restored.engineering.submit(run.id, 'test', 'again', { ...request, replayJobId: jobId })).rejects.toThrow(refusal)
  await expect(restored.engineering.cancel(run.id, { jobId })).rejects.toThrow('This comparison is unavailable')
  const stored = givenSceneOf((await restored.storedScene(run.id))!)
  await restored.arrange(run.id, { ...stored, arranged: { ...stored.arranged, label: 'Renamed' } }, (await restored.summary(run.id)).digest!)
  await restored.reset(run.id)
  await restored.delete(run.id)
}, 120_000)

test('refused future owner action is recorded and cannot claim the requested horizon', async () => {
  const { registry } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const first = await registry.engineering.submit(run.id, 'test', 'refused', { ...thermal, horizonSeconds: 3, sampleEverySeconds: 1,
    variant: { label: 'Refused instructor-only fault', actions: [{ atSeconds: 1, path: 'pressurizer.reliefValveFailureActive', value: true }] } })
  let result = first
  for (let i = 0; i < 300 && ['queued', 'running'].includes(result.status); i++) {
    await Bun.sleep(50); result = await registry.engineering.inspect(run.id, { jobId: first.jobId })
  }
  expect(result.status).toBe('partial')
  expect(result.cases[0]!.reachedSeconds).toBe(3)
  expect(result.cases[1]!.reachedSeconds).toBeLessThan(3)
  expect(result.cases[1]!.interventions[0]!.status).toBe('refused')
  expect(result.cases[1]!.interventions[0]!.acceptedAt).toBeNull()
}, 120_000)

test('expired keys retain no physics and cannot reexecute until the source epoch is deliberately reset', async () => {
  const { registry, config, dataDir } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const request = { ...thermal, horizonSeconds: 1, variant: { label: 'Trip', actions: [{ atSeconds: 0, path: 'manualReactorTrip.pushbutton', value: true }] } }
  const first = await registry.engineering.submit(run.id, 'test', 'expired', request)
  await registry.engineering.cancel(run.id, { jobId: first.jobId })
  await registry.shutdown()
  const directory = join(worldWorkspacePaths(dataDir, registry.workspaceId).root, 'engineering', first.jobId)
  const record = await Bun.file(join(directory, 'record.json')).json()
  record.receipt.expiresAt = '2026-01-01T00:00:00.000Z'
  await writeFile(join(directory, 'record.json'), JSON.stringify(record))
  const restored = createSimulationRunRegistry(config)
  cleanups.push(() => restored.shutdown())
  await expect(restored.engineering.submit(run.id, 'test', 'expired', request)).rejects.toThrow('submission key expired')
  expect(restored.engineering.busy()).toBe(false)
  expect(await readdir(directory)).toEqual(['expired.json'])
  const tombstone = await Bun.file(join(directory, 'expired.json')).json()
  expect(Object.keys(tombstone).sort()).toEqual(['epoch', 'expiredAt', 'jobId', 'keyDigest', 'requestDigest', 'sourceId', 'status'])
  expect(await restored.engineering.cancel(run.id, { jobId: first.jobId })).toEqual({ jobId: first.jobId, status: 'cancelled', evidenceAvailable: false })
  await restored.reset(run.id)
  const fresh = await restored.engineering.submit(run.id, 'test', 'expired', request)
  expect(fresh.jobId).not.toBe(first.jobId)
  await restored.engineering.cancel(run.id, { jobId: fresh.jobId })
}, 120_000)

test('a procedure begun later still permits safe cancellation; source reset/delete stop active and queued workers and remove deleted-source evidence', async () => {
  const { registry, dataDir } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const request = { ...thermal, horizonSeconds: 600, sampleEverySeconds: 1,
    variant: { label: 'Trip later', actions: [{ atSeconds: 100, path: 'manualReactorTrip.pushbutton', value: true }] } }
  const first = await registry.engineering.submit(run.id, 'test', 'revoked', request)
  const begun = procedureBegun(run)
  expect(await registry.engineering.cancel(run.id, { jobId: first.jobId })).toEqual({ jobId: first.jobId, status: 'cancelled', evidenceAvailable: false })
  begun.mockRestore()
  await registry.reset(run.id)
  const second = await registry.engineering.submit(run.id, 'test', 'delete-active', request)
  let current = second
  for (let i = 0; i < 200 && current.cases.length === 0; i++) {
    await Bun.sleep(50); current = await registry.engineering.inspect(run.id, { jobId: second.jobId })
  }
  expect(current.status).toBe('running')
  const third = await registry.engineering.submit(run.id, 'test', 'delete-queued', request)
  expect(third.status).toBe('queued')
  expect(await registry.delete(run.id)).toBe(true)
  expect(registry.engineering.busy()).toBe(false)
  const root = join(worldWorkspacePaths(dataDir, registry.workspaceId).root, 'engineering')
  expect(await readdir(root)).toEqual([])
  await expect(registry.engineering.inspect(run.id, { jobId: second.jobId })).rejects.toThrow('unavailable')
  await Bun.sleep(100)
  expect(await readdir(root)).toEqual([])
}, 120_000)

test('real private worker reaches both cases, keeps source immutable, supports keyed retries, pinned replay and sample paging', async () => {
  const { registry } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  // Capture off the initial acquisition phase. Both comparison cases deliberately
  // start a new observation grid at this actual reached origin.
  await run.runMaximumPace('2026-11-08T10:00:00.500Z' as never, { shouldStop: () => false })
  const before = run.snapshot(), known = await registry.listKnown()
  const request = { ...thermal, horizonSeconds: 4, sampleEverySeconds: 3,
    variant: { label: 'Manual trip at one second', actions: [{ atSeconds: 1, path: 'manualReactorTrip.pushbutton', value: true }] } }
  const first = await registry.engineering.submit(run.id, 'test', 'first', request)
  expect((await registry.engineering.submit(run.id, 'test', 'first', request)).jobId).toBe(first.jobId)
  await expect(registry.engineering.submit(run.id, 'test', 'first', { ...request, horizonSeconds: 3 })).rejects.toThrow('different comparison')
  let result = first
  for (let i = 0; i < 300 && ['queued', 'running'].includes(result.status); i++) {
    await Bun.sleep(100)
    result = await registry.engineering.inspect(run.id, { jobId: first.jobId, limit: 100 })
  }
  expect(result.reason).toBeUndefined()
  expect(result.cases.map(row => row.reason)).toEqual([undefined, undefined])
  expect(result.status).toBe('completed')
  expect(result.cases.map(row => [row.status, row.reachedSeconds, row.sampleCount])).toEqual([['completed', 4, 4], ['completed', 4, 4]])
  expect(result.cases.map(row => row.samples.map(sample => sample.elapsedSeconds))).toEqual([[0, 1, 3, 4], [0, 1, 3, 4]])
  expect(Object.values(result.timings).every(value => Number.isFinite(value) && value > 0)).toBe(true)
  expect(result.cases[1]!.samples.at(-1)!.quantities.find(row => row.id === 'core.totalThermalPowerMw')!.value).toBeLessThan(result.cases[0]!.samples.at(-1)!.quantities.find(row => row.id === 'core.totalThermalPowerMw')!.value)
  expect(result.cases[1]!.interventions[0]!.status).toBe('accepted')
  expect((await registry.engineering.inspect(run.id, { jobId: first.jobId, offset: 1, limit: 1 })).cases[0]!.samples).toHaveLength(1)
  const after = run.snapshot()
  expect({ ...after, clock: { ...after.clock, updatedAt: null } }).toEqual({ ...before, clock: { ...before.clock, updatedAt: null } })
  expect((await registry.listKnown()).map(row => row.id)).toEqual(known.map(row => row.id))
  const ordinary = await registry.copy(run.id, {})
  for (const sample of result.cases[0]!.samples) {
    const second = sample.elapsedSeconds
    const target = new Date(Date.parse(before.clock!.currentTime) + second * 1000).toISOString() as never
    if (second > 0) {
      await run.runMaximumPace(target, { shouldStop: () => false })
      await ordinary.runMaximumPace(target, { shouldStop: () => false })
    }
    const originalBasis = await registry.engineering.capture(run.id, thermal)
    const ordinaryBasis = await registry.engineering.capture(ordinary.id, thermal)
    expect(originalBasis.quantities).toEqual(sample.quantities)
    expect(ordinaryBasis.quantities).toEqual(originalBasis.quantities)
    expect(sample.simulationAt).toBe(target)
  }
  const replay = await registry.engineering.submit(run.id, 'test', 'replay', { ...request, replayJobId: first.jobId })
  expect(replay.origin).toEqual(first.origin)
  expect((await registry.engineering.cancel(run.id, { jobId: replay.jobId })).status).toBe('cancelled')
}, 120_000)

test('a worker the kernel kills, as it does when memory runs out, fails only its comparison; World runs the next one', async () => {
  const { registry } = await setup(), run = await registry.create({ scenarioId: 'engineering-thermal' })
  const request = { ...thermal, horizonSeconds: 600, sampleEverySeconds: 1,
    variant: { label: 'Trip at ten seconds', actions: [{ atSeconds: 10, path: 'manualReactorTrip.pushbutton', value: true }] } }
  const first = await registry.engineering.submit(run.id, 'test', 'killed', request)
  let result = first
  for (let i = 0; i < 200 && result.cases.length === 0; i++) {
    await Bun.sleep(50); result = await registry.engineering.inspect(run.id, { jobId: first.jobId })
  }
  expect(result.status).toBe('running')
  // The worker is the one process whose arguments name this job.
  let worker: number | undefined
  for (let i = 0; i < 200 && worker === undefined; i++) {
    const row = Bun.spawnSync(['ps', '-axwwo', 'pid=,command=']).stdout.toString().split('\n')
      .find(line => line.includes(first.jobId) && line.includes('engineering-worker.ts'))
    if (row) worker = Number(row.trim().split(/\s+/u)[0]); else await Bun.sleep(50)
  }
  expect(worker).toBeNumber()
  process.kill(worker!, 'SIGKILL')
  for (let i = 0; i < 200 && ['queued', 'running'].includes(result.status); i++) {
    await Bun.sleep(50); result = await registry.engineering.inspect(run.id, { jobId: first.jobId })
  }
  expect(['failed', 'partial']).toContain(result.status)
  expect(result.reason).toStartWith('Worker failed before confirmed completion')
  expect(registry.engineering.busy()).toBe(false)
  expect(run.snapshot().clock).toBeDefined()
  const next = await registry.engineering.submit(run.id, 'test', 'after the kill', request)
  expect(next.jobId).not.toBe(first.jobId)
  expect((await registry.engineering.cancel(run.id, { jobId: next.jobId })).status).toBe('cancelled')
}, 120_000)
