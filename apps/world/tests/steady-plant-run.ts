import { newWorkspaceId } from '@leitbild/contracts'
import type { Settings, Thing } from '@shared/components'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ActorId, IsoTimestamp, ObjectId, OperationalObject } from '../src/core/model/index.ts'
import type { Actor } from '../src/core/simulation-runs/actors.ts'
import { createSimulationRunRegistry, type IdleRuntimeCloseTimer } from '../src/core/simulation-runs/registry.ts'
import type { SimulationRunRuntime } from '../src/core/simulation-runs/runtime.ts'
import type { StoredScene } from '../src/core/scenes/stored.ts'
import { testScene } from './fixtures/scene.ts'
import { createTestPackRuntimeAdapters, createTestScenarioRuntimeResolver, testScenarioAuthoring } from './helpers.ts'

// One four-loop Plant at full power that holds there: the persistence
// fixture (test-plant) without its operating-point overrides, which trip it
// within two plant seconds. Paused, driven at maximum pace, recorded with the
// operations profile.

export const plantOperator: Actor = { id: 'actor:human:plant-operator' as ActorId, label: 'Plant operator', role: 'operator' }
export const plantAgent: Actor = { id: 'actor:ai:plant-agent' as ActorId, label: 'Plant agent', role: 'ai_agent' }
/** The Run itself, as its Scenario writes a boundary condition or a fault. */
export const plantScenario: Actor = { id: 'actor:plant-scenario' as ActorId, label: 'Plant scenario', role: 'system' }

/** The scene of it, with any more the plant sets. */
export const steadyPlantScene = (id = 'test-plant-steady', set: Settings = {}): StoredScene => {
  const { arranged, told } = testScene('test-plant'), [[plantId, plant]] = Object.entries(arranged.parts) as [[string, Thing]]
  const { 'start-overrides': _, ...steady } = plant.set!
  return { told, arranged: { ...arranged, id, label: 'Steady Plant at full power', parts: { [plantId]: { ...plant, set: { ...steady, ...set } } } } }
}
const steady = steadyPlantScene()

export interface SteadyPlantRun {
  readonly run: SimulationRunRuntime
  readonly plantId: ObjectId
  readonly dataDir: string
  /** Maximum pace to this many plant milliseconds after the start. */
  readonly runTo: (offsetMs: number) => Promise<unknown>
  readonly unit: () => OperationalObject
  readonly invoke: (actor: Actor, capabilityId: string, input: Record<string, unknown>) => Promise<any>
  /** Shuts the registry down, so the journal is flushed; the data directory stays until `remove`. */
  readonly shutdown: () => Promise<void>
  readonly remove: () => Promise<void>
}

export const createSteadyPlantRun = async (options: { readonly idleRuntimeCloseTimer?: IdleRuntimeCloseTimer } = {}): Promise<SteadyPlantRun> => {
  const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-steady-plant-'))
  const authoring = testScenarioAuthoring()
  const registry = createSimulationRunRegistry({
    dataDir, workspaceId: newWorkspaceId(), ...authoring, preparedScenes: [...authoring.preparedScenes, steady],
    runtimeAdapters: createTestPackRuntimeAdapters(), scenarioRuntimeResolver: createTestScenarioRuntimeResolver(),
    ...(options.idleRuntimeCloseTimer === undefined ? {} : { idleRuntimeCloseTimer: options.idleRuntimeCloseTimer, idleRuntimeCloseDelayMs: 30_000 }),
  })
  // The fixture borrows the runtime for runTo, unit and invoke, not just one
  // maximum-pace job. Own that lifetime through the same registry API lease as
  // a real request; an unleased runtime may correctly idle-close after 30 s.
  let releaseLease: (() => void) | undefined
  let down = false
  const shutdown = async (): Promise<void> => {
    if (down) return
    down = true
    try { await registry.shutdown() }
    finally { releaseLease?.() } // Setup can fail before any lease is acquired.
  }
  try {
    const run = await registry.create({ scenarioId: steady.arranged.id })
    releaseLease = registry.acquireLease(run.id, 'api')
    await run.setClock({ paused: true })
    const plantId = run.snapshot().objects.find(object => object.packId === 'process-plant')!.id
    // Times count from the Scenario's start, so a reach is exact however long construction took.
    const start = Date.parse(steady.arranged.conditions.date!)
    return {
      run,
      plantId,
      dataDir,
      runTo: offsetMs => run.runMaximumPace(new Date(start + offsetMs).toISOString() as IsoTimestamp, { shouldStop: () => false }),
      unit: () => run.snapshot().objects.find(object => object.id === plantId)!,
      invoke: async (actor, capabilityId, input) => (await run.invokeCapability(actor, { capabilityId, input: { plantId, ...input } })).result,
      shutdown,
      remove: async () => {
        try { await shutdown() }
        finally { await rm(dataDir, { recursive: true, force: true }) }
      },
    }
  } catch (error) {
    const failures = [error]
    try { await shutdown() } catch (cleanupError) { failures.push(cleanupError) }
    try { await rm(dataDir, { recursive: true, force: true }) } catch (cleanupError) { failures.push(cleanupError) }
    if (failures.length > 1) throw new AggregateError(failures, 'Steady Plant fixture setup and cleanup failed')
    throw error
  }
}
