import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { newWorkspaceId, type WorkspaceId } from '@leitbild/contracts'
import type { ActorId } from '../src/core/model/index.ts'
import type { Actor } from '../src/core/simulation-runs/actors.ts'
import { createSimulationRunRegistry, type SimulationRunRegistry } from '../src/core/simulation-runs/registry.ts'
import { createWorldApplicationAssembly } from '../src/app-assembly.ts'
import { scenarioAuthoringCatalogFor } from '../src/core/scenarios/authoring.ts'
import { compileScenarioDefinition } from '../src/core/scenarios/compiler.ts'
import { createScenarioRuntimeResolver } from '../src/core/scenarios/runtime-resolver.ts'
import { builtinScenarioDefinitions } from '../src/scenarios/definitions.ts'
import { createDirectRoutingAdapter } from '../src/routing/direct-adapter.ts'
import { processPlantRuntimeStateSchema } from '../src/packs/process-plant/sim/runtime-state.ts'
import { guardPlantTests, PLANT_HANG_GUARD_MS } from './plant-hang-guard.ts'
import { worldWorkspacePaths } from '../src/core/workspaces/paths.ts'

guardPlantTests()

// T03: a scene's now is stored and restored through the real registry: a current four-unit PWR loss is made,
// persisted and loaded again unchanged.

const routing = createDirectRoutingAdapter()
const assembly = createWorldApplicationAssembly({ routing })
const viewer: Actor = { id: 'actor:human:restore-viewer' as ActorId, label: 'Restore viewer', role: 'operator' }
const cleanups: Array<() => Promise<void>> = []
afterAll(async () => { for (const cleanup of cleanups.splice(0).reverse()) await cleanup() })

const registryFor = (dataDir: string, workspaceId: WorkspaceId): SimulationRunRegistry => createSimulationRunRegistry({ idleRuntimeCloseDelayMs: -1,
    dataDir,
    workspaceId,
    scenarioDefinitions: builtinScenarioDefinitions,
    compileScenarioDefinition: source => compileScenarioDefinition(source, assembly.packs, { routing }),
    scenarioAuthoringCatalog: scenarioAuthoringCatalogFor(assembly.packs),
    runtimeAdapters: assembly.runtimeAdapters,
    scenarioRuntimeResolver: createScenarioRuntimeResolver({ packs: assembly.packs }),
  })

// Each object's identity, lifecycle and status as the Run shows it: what a restored Run must give back unchanged.
const states = (objects: ReadonlyArray<any>) => objects.map(object => `${object.id} ${object.lifecycle} ${object.operational?.status ?? '-'}`).sort()

const query = async (run: Awaited<ReturnType<SimulationRunRegistry['load']>>, capabilityId: string, input: Record<string, unknown>): Promise<any> => {
  const outcome = await run.invokeCapability(viewer, { capabilityId, input })
  if (outcome.kind !== 'query') throw new Error(`${capabilityId} is not a query`)
  return outcome.result
}

describe('T03: saved Runs restore', () => {
  test('a fresh four-unit Halden loss restores its actual saved clock, journal, objects and controller selections', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-restore-current-pwr-'))
    const workspaceId = newWorkspaceId()
    let registry = registryFor(dataDir, workspaceId)
    let release = (): void => {}
    cleanups.push(async () => { release(); await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) })
    const fresh = await registry.create({ scenarioId: 'halden-offsite-power-restoration' })
    // The direct test client holds the same API lease as an active product request, so idle-close cannot interrupt it.
    release = registry.acquireLease(fresh.id, 'api')
    await registry.setExecution(fresh.id, { playback: 'paused' })
    const selections = [
      { plantId: 'plant:halden-2', tagId: 'TURB-BYP-AUTO', value: false },
      { plantId: 'plant:halden-2', tagId: 'TURB-BYP-SP', value: 7.4 },
      { plantId: 'plant:halden-3', tagId: 'MFW-A-CTRL-AUTO', value: false },
      { plantId: 'plant:halden-3', tagId: 'MFW-A-CTRL-SP', value: 60 },
    ]
    const commands: string[] = []
    for (const input of selections) {
      const result = await fresh.invokeCapability(viewer, { capabilityId: 'world.process-plant.control.write', input })
      if (result.kind !== 'command' || !result.result.ok) throw new Error(`Current controller selection refused: ${JSON.stringify(result)}`)
      commands.push(result.result.commandId)
    }
    await registry.advanceExecution(fresh.id, { minutes: 3, onComplete: 'pause' })
    while ((await registry.executionStatus(fresh.id)).acceleration?.status === 'running') await new Promise<void>(resolve => setImmediate(resolve))
    expect(await registry.setExecution(fresh.id, { playback: 'paused' })).toMatchObject({ playback: 'paused', acceleration: { status: 'completed' } })
    const runId = fresh.id
    const runDir = join(worldWorkspacePaths(dataDir, workspaceId).scenes, runId, 'now')
    const before = { objects: structuredClone(fresh.snapshot().objects), events: structuredClone(fresh.events()) }
    release()
    await registry.shutdown()
    const saved = {
      snapshot: await Bun.file(join(runDir, 'snapshot.json')).json(),
      execution: await Bun.file(join(runDir, 'execution.json')).json(),
      events: (await Bun.file(join(runDir, 'events.jsonl')).text()).split('\n').filter(line => line.trim()).map(line => JSON.parse(line)),
    }
    const stored = await Bun.file(join(runDir, 'runtimes', 'process-plant.local.json')).json()
    expect(stored).toMatchObject({ schemaVersion: 1, runtimeId: 'process-plant.local' })
    const persisted = processPlantRuntimeStateSchema.parse(stored.state)
    expect(persisted.plants.map(plant => plant.plantId)).toEqual(['plant:halden-1', 'plant:halden-2', 'plant:halden-3', 'plant:halden-4'])
    expect(saved.snapshot.snapshot.objects).toEqual(before.objects)
    for (const commandId of commands) expect(saved.events.some(event => event.type === 'command.result' && event.result.commandId === commandId && event.result.ok)).toBe(true)
    registry = registryFor(dataDir, workspaceId)
    const run = await registry.load(runId)
    release = registry.acquireLease(runId, 'api')
    const snapshot = run.snapshot()
    expect(states(snapshot.objects)).toEqual(states(saved.snapshot.snapshot.objects))
    expect(snapshot.objects.filter(object => object.packId === 'process-plant')).toHaveLength(4)
    expect(snapshot.clock!.currentTime).toBe(saved.execution.execution.currentSimulationTime)
    expect(run.events().length).toBeGreaterThanOrEqual(saved.events.length)
    expect(snapshot.objects).toEqual(before.objects)
    const priorEventIds = new Set(before.events.map(event => event.id))
    expect(run.events().filter(event => priorEventIds.has(event.id))).toEqual([...before.events])
    for (const { plantId, tagId, value } of selections) {
      const read = await query(run, 'world.process-plant.signals.read', { plantId, signals: [{ tagId }] })
      expect(read.signals[0].variable.value).toBe(value)
    }
    // The restored Plants still read the loss: every unit off its grid, its diesels running.
    for (const plantId of ['plant:halden-1', 'plant:halden-2', 'plant:halden-3', 'plant:halden-4']) {
      const read = await query(run, 'world.process-plant.signals.read', { plantId, signals: [{ tagId: 'GRID-AVAIL' }, { tagId: 'EDG-A-RUN' }] })
      expect(read.signals.map((entry: { variable: { value: unknown } }) => entry.variable.value)).toEqual([false, true])
    }
    // And they run on: a restored Run plays.
    const at = Date.parse(snapshot.clock!.currentTime)
    await registry.advanceExecution(runId, { minutes: 2 / 60, onComplete: 'pause' })
    while ((await registry.executionStatus(runId)).acceleration?.status === 'running') await new Promise<void>(resolve => setImmediate(resolve))
    expect(await registry.setExecution(runId, { playback: 'paused' })).toMatchObject({ playback: 'paused', acceleration: { status: 'completed' } })
    expect(Date.parse(run.snapshot().clock!.currentTime)).toBeGreaterThanOrEqual(at + 2_000)
  }, PLANT_HANG_GUARD_MS)
})
