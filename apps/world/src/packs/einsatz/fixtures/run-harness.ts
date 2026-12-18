import type { Scene, Settings, Thing } from '@shared/components'
import type { CommandResult, CompiledScenario, IsoTimestamp, OperationalObject, ScenarioRole, SimulationRunEvent, SimulationRunId } from '../../../core/model/index.ts'
import { nowIso, roleClassForRoleSet, runRolesOf } from '../../../core/model/index.ts'
import { createSimulationClock } from '../../../core/model/time.ts'
import { compileScene } from '../../../core/scenes/compile.ts'
import { worldName } from '../../../core/scenes/form.ts'
import type { StoredScene } from '../../../core/scenes/stored.ts'
import type { Actor } from '../../../core/simulation-runs/actors.ts'
import type { EventLog } from '../../../core/simulation-runs/event-log.ts'
import { createSimulationRunRuntime, type SimulationRunRuntime } from '../../../core/simulation-runs/runtime.ts'
import { createSimulationRunStateStore, type SimulationRunStateSnapshot } from '../../../core/simulation-runs/state-store.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import type { RoutingAdapter } from '../../../routing/protocol.ts'
import { worldCoreCapabilities } from '../../../simulation/core-capabilities.ts'
import type { PackRuntimeConnection } from '../../../simulation/protocol.ts'
import { createRuntimeHub } from '../../../simulation/runtime-hub.ts'
import { weatherPack } from '../../weather/pack.ts'
import { createLocalWeatherPackRuntimeAdapter } from '../../weather/sim/adapter.ts'
import { einsatzDataSchema, type TaskData, type TaskRecord, type UnitData, type UnitRecord } from '../engine/model.ts'
import { einsatzPackId, einsatzRuntimeId } from '../ids.ts'
import { einsatzPack } from '../pack.ts'
import { refusalCode, type EinsatzRefusalCode } from '../refusal.ts'
import { createEinsatzPackRuntimeAdapter } from '../runtime/adapter.ts'
import { dispatchPacks, engineScene } from './engine-harness.ts'

/**
 * Test-only harness for Einsatz on a real Simulation Run: a scene with
 * dispatch things is compiled, its runtime runs behind the Runtime Hub, and
 * calls go through the Run's Capability path. Only persistence is in memory,
 * and the Run clock reads a monotonic source the test moves, so a running
 * clock is deterministic. A scene with roles makes a role Run, and its calls
 * are made by screens holding roles. Production code never imports this
 * file.
 */

export const lonLat = (east: number, north = 0): [number, number] => [11 + east, 59 + north]

/** The name a scene (the engine scene unless named) keeps one of the engine's kinds by: its own, or the scene's own where
 *  a library component has that name (worldName). A kind the scene does not keep is named as it is. */
export const keptName = (name: string, scene: StoredScene = engineScene): string => Object.keys(scene.arranged.types ?? {}).find(kept => worldName(kept) === name) ?? name
const placed = (position: readonly [number, number]) => ({ lon: position[0], lat: position[1] })
/** A unit of a scene, by its name: of the unit type the engine calls `unitType`, at `position`, with these settings in the
 *  scene's words (its side, the group it answers to as `{ to }`, its values, its base). */
export const unitItem = (id: string, unitType: string, position: readonly [number, number], set: Settings = {}): Record<string, Thing> =>
  ({ [id]: { is: keptName(unitType), label: id.toUpperCase(), at: placed(position), ...(Object.keys(set).length > 0 && { set }) } })
/** A call of a scene, by its name: of the template the engine calls `template`, at `position`, with its loads and settings. */
export const taskItem = (id: string, template: string, position: readonly [number, number], loads?: Readonly<Record<string, number>>, set: Settings = {}): Record<string, Thing> => {
  const words = { ...(loads === undefined ? {} : { loads }), ...set }
  return { [id]: { is: keptName(template), label: id.toUpperCase(), at: placed(position), ...(Object.keys(words).length > 0 && { set: words }) } }
}

/** The engine scene with these things, and whatever else the scene says: its roles, sides, events. Not read again, as
 *  sceneWith's: a test may give it words compile refuses. */
export const engineSceneWith = (parts: Readonly<Record<string, Thing>>, arranged: Partial<Scene> = {}): StoredScene =>
  ({ arranged: { ...engineScene.arranged, parts: { ...parts }, ...arranged }, told: engineScene.told })

/** A scene compiled as a dispatch test plays it: with the dispatch plugin and the weather beside it, on the direct router. */
export const compiledScene = (scene: StoredScene): Promise<CompiledScenario> => compileScene(scene, dispatchPacks, { routing: createDirectRoutingAdapter() })

/** A dispatch unit or call a compiled scene made, as the engine records it, and where it stands as the scene starts. */
export type MadeThing = (UnitRecord | TaskRecord) & { readonly position: readonly [number, number] }
/** The dispatch units and calls a compiled scene made, each where it stands as the scene starts: a call at its point. */
export const thingsMade = (scene: CompiledScenario): ReadonlyArray<MadeThing> => scene.initialObjects.flatMap(object => {
  if (object.packId !== einsatzPackId) return []
  const data = einsatzDataSchema.parse(object.packData)
  const position = (data.type === 'task' ? data.point : object.spatial.position!.point).coordinates as readonly [number, number]
  return [{ ...data, id: String(object.id), label: object.label, position }]
})

export const operator: Actor = { id: 'actor:operator' as Actor['id'], label: 'actor:operator', role: 'operator' }

/** A screen of a scene's role Run holding these roles, as core resolves its connection: a controller when it holds one of
 *  the scene's controller roles. */
export const screenOf = (scene: StoredScene, ...roleIds: ReadonlyArray<string>): Actor => ({
  id: `actor:screen-${roleIds.join('-')}` as Actor['id'],
  label: `Screen ${roleIds.join(', ')}`,
  role: roleClassForRoleSet({ roles: Object.entries(scene.arranged.roles ?? {}).map(([id, role]) => ({ id, ...role }) as ScenarioRole), presets: [] }, roleIds),
  roleIds,
})

const memoryEventLog = (events: SimulationRunEvent[]): EventLog => ({
  appendMany: async batch => { events.push(...batch) },
  readAll: async () => events,
  readAfter: async seq => events.filter(event => event.seq > seq),
  readLast: async () => events.at(-1) ?? null,
  readLastSeq: async () => events.at(-1)?.seq ?? 0,
  sizeBytes: async () => JSON.stringify(events).length,
})

export interface RestorePoint {
  readonly snapshot: SimulationRunStateSnapshot
  readonly runtimeState: unknown
}

export interface OpenRun {
  /** The scene as it compiled. */
  readonly compiled: CompiledScenario
  readonly run: SimulationRunRuntime
  readonly connection: PackRuntimeConnection
  readonly journal: ReadonlyArray<SimulationRunEvent>
  /** Moves the running Run clock forward by this many simulated milliseconds. */
  readonly forward: (ms: number) => void
  /** Brings the runtime to the Run clock and waits until the Run has published what changed. */
  readonly settle: () => Promise<void>
  readonly invoke: (capabilityId: string, input: unknown, actor?: Actor) => Promise<CommandResult>
  readonly refusal: (capabilityId: string, input: unknown, actor?: Actor) => Promise<{ readonly code: EinsatzRefusalCode; readonly reason: string }>
  readonly query: <T>(capabilityId: string, input: unknown, actor?: Actor) => Promise<T>
  readonly object: (id: string) => OperationalObject | undefined
  readonly unit: (id: string) => UnitData
  readonly task: (id: string) => TaskData
  readonly nowMs: () => number
  readonly runtimeState: () => unknown
  readonly close: () => Promise<void>
}

/**
 * A Run of a scene: running unless `paused`, or restored from a checkpoint.
 * `others` are objects of other Packs the Run holds beside, with no runtime
 * of their own (a Drone Pack observer). The Run has the Einsatz interaction
 * handlers, as a Run of a scene with dispatch things does.
 */
export const openRun = async (options: {
  readonly scene: StoredScene
  readonly paused?: boolean
  readonly routing?: RoutingAdapter
  readonly restore?: RestorePoint
  readonly others?: ReadonlyArray<OperationalObject>
}): Promise<OpenRun> => {
  const direct = createDirectRoutingAdapter()
  const compiled = await compileScene(options.scene, dispatchPacks, { routing: direct })
  const runRoles = runRolesOf(compiled)
  const adapter = createEinsatzPackRuntimeAdapter({ routing: options.routing ?? direct })
  const weather = compiled.packConfigs.weather === undefined ? null : createLocalWeatherPackRuntimeAdapter()
  const adapters = weather === null ? [adapter] : [weather, adapter]
  let monotonicMs = 0
  const runClock = createSimulationClock(
    options.restore?.snapshot.clock ?? { currentTime: compiled.world.startsAt, updatedAt: nowIso(), paused: false },
    { wallMs: () => Date.now(), monotonicMs: () => monotonicMs },
  )
  let saved: unknown = options.restore === undefined ? null : structuredClone(options.restore.runtimeState)
  const stateStore = createSimulationRunStateStore()
  const initialObjects = [...compiled.initialObjects, ...options.others ?? []]
  stateStore.hydrate(options.restore?.snapshot ?? { objects: initialObjects, seq: 0 })
  const simulationRunId = 'run-einsatz-open' as SimulationRunId
  const connection = await createRuntimeHub(adapters).connect({
    simulationRunId,
    runClock,
    objectById: stateStore.getObject,
    scenario: {
      scenarioId: compiled.id,
      runtimeIds: adapters.map(runtime => runtime.id),
      world: compiled.world,
      initialObjects,
      connections: [],
      runtimeConfigByRuntimeId: {
        [einsatzRuntimeId]: compiled.packConfigs[einsatzPackId],
        ...(weather === null ? {} : { [weather.id]: compiled.packConfigs.weather }),
      },
      runtimeConfig: {},
      ...(compiled.roles === undefined ? {} : { roles: compiled.roles }),
      ...(compiled.sides === undefined ? {} : { sides: compiled.sides }),
    },
    runtimeStateStores: { [einsatzRuntimeId]: { load: async () => saved, save: async value => { saved = structuredClone(value) } } },
    ...(options.restore === undefined ? {} : { initialObjects: options.restore.snapshot.objects }),
  })
  const journal: SimulationRunEvent[] = []
  let snapshot: SimulationRunStateSnapshot | null = null
  const run = await createSimulationRunRuntime({
    id: simulationRunId,
    runtimeConnection: connection,
    stateStore,
    runClock,
    eventLog: memoryEventLog(journal),
    snapshotStore: { load: async () => snapshot, save: async next => { snapshot = next }, quarantine: async () => undefined },
    scenario: {
      id: compiled.id,
      startsAt: compiled.world.startsAt,
      ...(runRoles === null ? {} : { roles: runRoles }),
      ...(compiled.timeline === undefined ? {} : { timeline: compiled.timeline }),
    },
    roleAwarePackIds: [einsatzPackId],
    interactionHandlers: einsatzPack.interactions?.handlers ?? [],
    runtimeCapabilities: [
      ...adapter.capabilities.map(capability => ({ packId: einsatzPackId, runtimeId: einsatzRuntimeId, capability })),
      ...(weather === null ? [] : weather.capabilities.map(capability => ({ packId: weatherPack.descriptor.id, runtimeId: weather.id, capability }))),
      ...worldCoreCapabilities.map(capability => ({ packId: 'world', runtimeId: 'world.core', capability })),
    ],
    runtimeStateLoaders: { [einsatzRuntimeId]: async () => saved },
    ...(options.restore === undefined ? {} : { restoredSnapshot: options.restore.snapshot }),
  })
  // A new Run starts with its clock running; a paused test Run stops it at the start.
  if (options.paused === true && options.restore === undefined) await run.setClock({ paused: true })
  const object = (id: string) => run.snapshot().objects.find(entry => entry.id === id)
  const dataOf = (id: string) => {
    const found = object(id)
    if (found === undefined) throw new Error(`${id} is not in the Run`)
    return einsatzDataSchema.parse(found.packData)
  }
  const invoke = async (capabilityId: string, input: unknown, actor: Actor = operator): Promise<CommandResult> => {
    const outcome = await run.invokeCapability(actor, { capabilityId, input })
    if (outcome.kind !== 'command') throw new Error(`${capabilityId} is not a command`)
    return outcome.result
  }
  return {
    compiled,
    run,
    connection,
    journal,
    forward: ms => { monotonicMs += ms },
    settle: async () => { await run.setClock({}) },
    invoke,
    refusal: async (capabilityId, input, actor) => {
      const result = await invoke(capabilityId, input, actor)
      if (result.ok) throw new Error(`Expected ${capabilityId} to be refused`)
      return { code: refusalCode(result.reason), reason: result.reason }
    },
    query: async <T>(capabilityId: string, input: unknown, actor: Actor = operator): Promise<T> => {
      const outcome = await run.invokeCapability(actor, { capabilityId, input })
      if (outcome.kind !== 'query') throw new Error(`${capabilityId} is not a query`)
      return outcome.result as T
    },
    object,
    unit: id => {
      const data = dataOf(id)
      if (data.type !== 'unit') throw new Error(`${id} is not a unit`)
      return data
    },
    task: id => {
      const data = dataOf(id)
      if (data.type !== 'task') throw new Error(`${id} is not a task`)
      return data
    },
    nowMs: () => Date.parse(runClock.read().currentTime),
    runtimeState: () => saved,
    close: async () => { await run.close() },
  }
}

export const isoAt = (ms: number): IsoTimestamp => new Date(ms).toISOString() as IsoTimestamp
