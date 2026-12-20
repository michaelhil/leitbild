import { newWorkspaceId } from '@leitbild/contracts'
import { describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electricalPortFromObject, type ActorId, type IsoTimestamp, type ObjectId } from '../src/core/model/index.ts'
import { createSimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import type { SimulationRunRuntime } from '../src/core/simulation-runs/runtime.ts'
import { electricGridPackDataSchema, type GridProjection } from '../src/packs/electric-grid/model.ts'
import { builtinScene } from '../src/scenes/definitions.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { createManualIdleTimer, createTestPackRuntimeAdapters, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'

// Each bundled Electric Grid scene runs headless through the scene Library and a Simulation
// Run at maximum pace (1 s Run slices), so its timeline cues execute as they do for an operator.

const operator = { id: 'actor:grid-scene-test' as ActorId, label: 'Grid scene test operator', role: 'operator' as const }

interface GridSample {
  readonly seconds: number
  readonly projection: GridProjection
}

// Hang guards, not cost budgets. A scene test runs one thread of minutes of CPU (Halden's four PWR
// Plants: about 50 s), and a runnable thread gets about 8/load of a core on this 8-core machine, so at
// load 130 the Halden test took 13 min of wall time. A guard must outlast that, not undercut it.
const sceneWatchdogMs = 1_200_000

/** A Run of one bundled scene, paused, advanced only by `advanceTo` at maximum pace. */
const startSceneRun = async (preparedId: string, gridId: string) => {
  const dataDir = await mkdtemp(join(tmpdir(), `leitbild-${preparedId}-`))
  const registry = createSimulationRunRegistry({
    dataDir,
    workspaceId: newWorkspaceId(),
    ...testSceneAuthoring(),
    runtimeAdapters: createTestPackRuntimeAdapters(),
    sceneRuntimeResolver: createTestSceneRuntimeResolver(),
    // The test drives the Run without a viewer's lease; idle close must not end it mid-scene.
    idleRuntimeCloseTimer: createManualIdleTimer().arm,
  })
  const run: SimulationRunRuntime = await registry.create({ preparedId })
  await run.setClock({ paused: true })
  const startedAtMs = Date.parse(run.snapshot().scene!.timeline!.startedAt)
  const elapsedSeconds = (): number => (Date.parse(run.snapshot().clock!.currentTime) - startedAtMs) / 1_000
  const object = (id: string) => {
    const found = run.snapshot().objects.find(candidate => candidate.id === id as ObjectId)
    if (!found) throw new Error(`Run has no object ${id}`)
    return found
  }
  const projection = (): GridProjection => electricGridPackDataSchema.parse(object(gridId).packData).projection
  const samples: GridSample[] = []
  const advanceTo = async (seconds: number): Promise<void> => {
    await run.runMaximumPace(new Date(startedAtMs + seconds * 1_000).toISOString() as IsoTimestamp, {
      shouldStop: () => false,
      onProgress: () => { samples.push({ seconds: elapsedSeconds(), projection: projection() }) },
    })
  }
  const invoke = async (capabilityId: string, input: Record<string, unknown>) => run.invokeCapability(operator, { capabilityId, input: { gridId, ...input } })
  const query = async <Result>(capabilityId: string, input: Record<string, unknown> = {}): Promise<Result> => {
    const outcome = await invoke(capabilityId, input)
    if (outcome.kind !== 'query') throw new Error(`${capabilityId} is not a query`)
    return outcome.result as Result
  }
  const command = async (capabilityId: string, input: Record<string, unknown>) => {
    const outcome = await invoke(capabilityId, input)
    if (outcome.kind !== 'command') throw new Error(`${capabilityId} is not a command`)
    return outcome.result
  }
  const failedCues = (): ReadonlyArray<string> => run.events().flatMap(event =>
    event.type === 'notification.emitted' && event.notification.id.startsWith('notification:scene-cue-failed:') ? [event.notification.message] : [])
  const firedCueIds = (): ReadonlyArray<string> => run.snapshot().scene?.timeline?.firedCueIds ?? []
  const close = async (): Promise<void> => {
    await registry.shutdown()
    await rm(dataDir, { recursive: true, force: true })
  }
  return { object, projection, samples, advanceTo, query, command, failedCues, firedCueIds, close }
}

type SceneRun = Awaited<ReturnType<typeof startSceneRun>>

/** What happens in a scene, by name: what its events do, and what is only said. */
const eventsOf = ({ arranged, told }: StoredScene) => [...new Set([...Object.keys(arranged.events ?? {}), ...(told.says ?? []).map(say => say.event)])]
const cueIdsOf = (preparedId: string): ReadonlyArray<string> =>
  eventsOf(builtinScene(preparedId))

/** Every authored cue fired, and none was rejected by its Capability. */
const expectTimelineExecuted = (scene: SceneRun, preparedId: string): void => {
  expect(scene.failedCues()).toEqual([])
  expect([...scene.firedCueIds()].sort()).toEqual([...cueIdsOf(preparedId)].sort())
}

interface AssetGetResult {
  readonly asset: {
    readonly state: {
      readonly state: string
      readonly dispatchMw?: number
      readonly mfrrMw?: number
      readonly flowMw?: number
      readonly loadingPercent?: number
      readonly flowModel?: 'ac' | 'dc' | null
    }
  }
}

interface BusGetResult {
  readonly asset: { readonly state: { readonly islandId: string; readonly energized: boolean; readonly frequencyHz: number | null } }
}

interface LoadGetResult {
  readonly asset: {
    readonly definition: { readonly busId: string }
    readonly state: {
      readonly demandMw: number
      readonly servedMw: number
      readonly unservedMw: number
      readonly lfddShedMw: number
      readonly outageMw: number
      readonly manualDemandLimitMw: number | null
    }
  }
}

interface AssetSearchResult {
  readonly total: number
  readonly assets: ReadonlyArray<{ readonly id: string }>
}

interface ScreenedBranch {
  readonly assetId: string
  readonly loadingPercent: number
  readonly preContingencyLoadingPercent: number
}

interface ContingencyResult {
  readonly contingency: { readonly assetId: string }
  readonly islanding: boolean
  readonly overloadedBranches: ReadonlyArray<ScreenedBranch>
  readonly violationCount: number
}

interface ScreeningSummary {
  readonly violatingCount: number
  readonly baseCase: { readonly overloadedCount: number }
}

interface ScreenResult extends ScreeningSummary {
  readonly results: ReadonlyArray<ContingencyResult>
}

interface RemedialResult {
  readonly actionBalances: ReadonlyArray<unknown>
  readonly before: ScreeningSummary
  readonly after: ScreeningSummary
  readonly results: ReadonlyArray<ContingencyResult>
}

const trippedCount = async (scene: SceneRun, kind: 'branch' | 'generator'): Promise<number> =>
  (await scene.query<AssetSearchResult>('world.electric-grid.assets.search', { kinds: [kind], status: ['tripped'], limit: 1 })).total

describe('bundled Electric Grid scenes', () => {
  test('nordic-frequency-event: FCR-D arrests the Kvilldal trip above LFDD and aFRR and mFRR restore 50 Hz', async () => {
    const scene = await startSceneRun('nordic-frequency-event', 'grid:norway')
    const kvilldal = 'generator:nve-hydro-222'
    const tripSeconds = 120
    try {
      await scene.advanceTo(tripSeconds - 1)
      const before = scene.projection()
      expect(Math.abs(before.frequencyHz! - 50)).toBeLessThan(0.01)
      expect(before.unservedLoadMw).toBe(0)
      expect(await trippedCount(scene, 'branch')).toBe(0)
      const lostMw = (await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: kvilldal })).asset.state.dispatchMw!
      expect(lostMw).toBeGreaterThan(900)

      await scene.advanceTo(tripSeconds + 18 * 60)
      expectTimelineExecuted(scene, 'nordic-frequency-event')
      expect((await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: kvilldal })).asset.state.state).toBe('tripped')
      const after = scene.samples.filter(sample => sample.seconds > tripSeconds)
      const nadir = after.reduce((lowest, sample) => sample.projection.frequencyHz! < lowest.projection.frequencyHz! ? sample : lowest)
      const nadirHz = nadir.projection.frequencyHz!
      const nadirAfterSeconds = nadir.seconds - tripSeconds
      const maximumRocof = Math.max(...after.map(sample => Math.abs(sample.projection.islands.find(island => island.id === sample.projection.frequencyIslandId)!.rocofHzPerSecond!)))
      const standardRangeFrom = after.find(sample => after.every(later => later.seconds < sample.seconds || Math.abs(later.projection.frequencyHz! - 50) < 0.1))!.seconds - tripSeconds
      const finalHz = scene.projection().frequencyHz!
      // FCR-D arrests the fall well above the 48.8 Hz first LFDD stage and the 49.0 Hz FCR-D design limit.
      expect(nadirHz).toBeGreaterThan(49.45)
      expect(nadirHz).toBeLessThan(49.8)
      expect(nadirAfterSeconds).toBeGreaterThanOrEqual(3)
      expect(nadirAfterSeconds).toBeLessThanOrEqual(20)
      expect(maximumRocof).toBeGreaterThan(0.02)
      expect(maximumRocof).toBeLessThan(0.2)
      expect(after.every(sample => sample.projection.unservedLoadMw === 0)).toBe(true)
      expect(await trippedCount(scene, 'generator')).toBe(1)
      expect(await trippedCount(scene, 'branch')).toBe(0)
      // mFRR, once activated, brings the frequency into the ±100 mHz standard range within fifteen
      // minutes and to 50 Hz within eighteen.
      expect(standardRangeFrom).toBeLessThanOrEqual(15 * 60)
      expect(Math.abs(finalHz - 50)).toBeLessThan(0.02)
      const largest = await scene.query<AssetSearchResult>('world.electric-grid.assets.search', { kinds: ['generator'], status: ['online'], sort: 'dispatch', limit: 10 })
      const activatedMfrrMw = (await Promise.all(largest.assets.map(async asset =>
        (await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: asset.id })).asset.state.mfrrMw!))).reduce((sum, value) => sum + value, 0)
      expect(activatedMfrrMw).toBeGreaterThan(0)
      console.info(`nordic-frequency-event: Kvilldal ${lostMw.toFixed(0)} MW lost; nadir ${nadirHz.toFixed(3)} Hz ${nadirAfterSeconds} s after the trip, |RoCoF| ≤ ${maximumRocof.toFixed(3)} Hz/s; within ±100 mHz from ${standardRangeFrom} s; f(18 min) ${finalHz.toFixed(4)} Hz; mFRR on the ten largest units ${activatedMfrrMw.toFixed(0)} MW`)
    } finally { await scene.close() }
  }, sceneWatchdogMs)

  const svartisenRana = 'branch:osm-ac345cb49df196e1'
  const smibelgSjona = 'branch:osm-0fb54dfbafcab6d8'

  /**
   * Overloads the outage causes: overloaded branches whose loading it raises by more than 10
   * percentage points. The winter base case already overloads a few branches elsewhere, and a
   * branch at its rating moves by a point as the screening redistributes the outage's flow.
   */
  const outageOverloads = (result: ContingencyResult): ReadonlyArray<ScreenedBranch> =>
    result.overloadedBranches.filter(branch => branch.loadingPercent - branch.preContingencyLoadingPercent > 10)

  test('nordland-corridor-security: N-1 shows the Helgeland overload and sectionalising at Sjona removes it before the trip', async () => {
    const scene = await startSceneRun('nordland-corridor-security', 'grid:norway')
    try {
      await scene.advanceTo(60)
      const corridor = (await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: svartisenRana })).asset.state
      const helgelandBefore = (await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: smibelgSjona })).asset.state
      expect(corridor.state).toBe('closed')
      expect(helgelandBefore.loadingPercent!).toBeLessThan(100)
      const screen = await scene.query<ScreenResult>('world.electric-grid.contingency.screen', { contingencies: 'all-branches', limit: 50 })
      const outage = screen.results.find(result => result.contingency.assetId === svartisenRana)
      expect(outage).toBeDefined()
      expect(outage!.islanding).toBe(false)
      const helgeland = outageOverloads(outage!).find(branch => branch.assetId === smibelgSjona)
      // Above the 150 % instantaneous element: protection would trip it at once.
      expect(helgeland!.loadingPercent).toBeGreaterThan(150)
      const helgelandOverloads = outageOverloads(outage!).length

      const evaluated = await scene.query<RemedialResult>('world.electric-grid.remedial-actions.evaluate', {
        contingencies: [svartisenRana],
        actions: [{ kind: 'open-branch', assetId: smibelgSjona }],
        limit: 1,
      })
      expect(evaluated.actionBalances).toEqual([])
      expect(evaluated.after.baseCase.overloadedCount).toBeLessThanOrEqual(evaluated.before.baseCase.overloadedCount)
      expect(outageOverloads(evaluated.results[0]!)).toEqual([])

      expect((await scene.command('world.electric-grid.open-branch', { assetId: smibelgSjona })).ok).toBe(true)
      const verified = await scene.query<ScreenResult>('world.electric-grid.contingency.screen', { contingencies: [svartisenRana], limit: 1 })
      expect(outageOverloads(verified.results[0]!)).toEqual([])

      await scene.advanceTo(660)
      expectTimelineExecuted(scene, 'nordland-corridor-security')
      expect((await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: svartisenRana })).asset.state.state).toBe('open')
      const transformer = (await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: 'branch:transformer-osm-way-475820066-420-132' })).asset.state
      expect(transformer.loadingPercent!).toBeLessThan(100)
      const afterTrip = scene.projection()
      expect(afterTrip.unservedLoadMw).toBe(0)
      expect(afterTrip.activeIslandCount).toBe(1)
      expect(await trippedCount(scene, 'branch')).toBe(0)
      console.info(`nordland-corridor-security: Svartisen – Rana carries ${Math.abs(corridor.flowMw!).toFixed(0)} MW (AC); its outage overloads ${helgelandOverloads} branches, Smibelg – Sjona to ${helgeland!.loadingPercent} % from ${helgeland!.preContingencyLoadingPercent} % (DC screening); after opening Smibelg – Sjona it overloads none; after the trip the Svartisen 420/132 kV transformer is at ${transformer.loadingPercent!.toFixed(1)} %, no trips, ${afterTrip.unservedLoadMw} MW unserved`)
    } finally { await scene.close() }
  }, sceneWatchdogMs)

  test('nordland-corridor-security: without a remedial action the trip overloads Helgeland and its protection disconnects load', async () => {
    const scene = await startSceneRun('nordland-corridor-security', 'grid:norway')
    try {
      await scene.advanceTo(660)
      expectTimelineExecuted(scene, 'nordland-corridor-security')
      expect((await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: smibelgSjona })).asset.state.state).toBe('tripped')
      const branchTrips = await trippedCount(scene, 'branch')
      const unservedMw = scene.projection().unservedLoadMw
      expect(branchTrips).toBeGreaterThanOrEqual(3)
      expect(unservedMw).toBeGreaterThan(0)
      console.info(`nordland-corridor-security without action: ${branchTrips} branches tripped, ${unservedMw.toFixed(1)} MW unserved`)
    } finally { await scene.close() }
  }, sceneWatchdogMs)

  test('halden-offsite-power-restoration: the busbar fault de-energises the bays and reclosing returns offsite power to the Plants', async () => {
    const gridId = 'grid:halden-four-unit'
    const scene = await startSceneRun('halden-offsite-power-restoration', gridId)
    const plants = [1, 2, 3, 4].map(unit => ({ plantId: `plant:halden-${unit}`, bayId: `unit-${unit}-420kv` }))
    const ports = () => plants.map(({ plantId, bayId }) => ({
      bay: electricalPortFromObject(scene.object(gridId), bayId)!.state!,
      plant: electricalPortFromObject(scene.object(plantId), 'grid-420kv')!.state!,
    }))
    const circuits = ['hasle-1', 'hasle-2', 'hasle-3', 'tegneby-1', 'tegneby-2', 'tegneby-3'].map(name => `branch:curated-halden-pwr-${name}`)
    try {
      await scene.advanceTo(119)
      for (const { bay, plant } of ports()) {
        expect(bay).toMatchObject({ energized: true, connected: true })
        expect(plant).toMatchObject({ energized: true, connected: true })
        expect(bay.activePowerMw).toBeLessThan(-900)
      }
      const exportMw = -ports().reduce((sum, { bay }) => sum + bay.activePowerMw, 0)

      await scene.advanceTo(180)
      expectTimelineExecuted(scene, 'halden-offsite-power-restoration')
      for (const { bay, plant } of ports()) {
        expect(bay).toMatchObject({ energized: false, voltagePu: 0, frequencyHz: null })
        expect(plant).toMatchObject({ connected: false })
      }
      const transient = scene.samples.filter(sample => sample.seconds > 120)
      const nadirHz = Math.min(...transient.map(sample => sample.projection.frequencyHz!))
      const lfddMw = Math.max(...transient.map(sample => sample.projection.unservedLoadMw))
      // About 4.2 GW lost at once: the frequency falls through the LFDD stages, which shed load.
      expect(nadirHz).toBeLessThan(49)
      expect(nadirHz).toBeGreaterThan(47.5)
      expect(lfddMw).toBeGreaterThan(500)

      // Dead-bus closing: one Hasle circuit energises the switchyard from the grid.
      expect((await scene.command('world.electric-grid.close-branch', { assetId: circuits[0]! })).ok).toBe(true)
      await scene.advanceTo(182)
      for (const { bay, plant } of ports()) {
        expect(bay.energized).toBe(true)
        expect(bay.energized && bay.voltagePu).toBeGreaterThan(0.9)
        expect(plant).toMatchObject({ energized: true, connected: true })
        // Each turbine tripped on the loss of grid and sealed in: the unit imports its house load and never exports.
        expect(plant.activePowerMw).toBeLessThan(0)
      }
      // Loop closing under synchro-check: each remaining circuit closes within the angle limit.
      for (const circuit of circuits.slice(1)) expect((await scene.command('world.electric-grid.close-branch', { assetId: circuit })).ok).toBe(true)
      await scene.advanceTo(240)
      for (const circuit of circuits) {
        expect((await scene.query<AssetGetResult>('world.electric-grid.asset.get', { assetId: circuit })).asset.state.state).toBe('closed')
      }
      for (const { bay, plant } of ports()) {
        expect(bay.energized).toBe(true)
        expect(plant).toMatchObject({ energized: true, connected: true })
        expect(plant.activePowerMw).toBeLessThan(0)
      }
      const houseLoadMw = ports().reduce((sum, { plant }) => sum - plant.activePowerMw, 0)
      console.info(`halden-offsite-power-restoration: ${exportMw.toFixed(0)} MW export lost; house load ${houseLoadMw.toFixed(0)} MW imported after reclosing; nadir ${nadirHz.toFixed(3)} Hz; LFDD and outage ${lfddMw.toFixed(0)} MW; bays re-energised by dead-bus closing; f(240 s) ${scene.projection().frequencyHz!.toFixed(3)} Hz`)
    } finally { await scene.close() }
  }, sceneWatchdogMs)
})
