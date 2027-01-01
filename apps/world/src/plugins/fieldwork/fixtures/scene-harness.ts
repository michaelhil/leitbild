import type { Scene, Settings, Thing } from '@shared/components'
import type { CommandResult, CompiledScene, IsoTimestamp, OperationalObject, SceneRole, SceneEvent, SceneId } from '../../../core/model/index.ts'
import { nowIso, roleClassForRoleSet, sceneRolesOf } from '../../../core/model/index.ts'
import { createSimulationClock } from '../../../core/model/time.ts'
import { compileScene } from '../../../core/scenes/compile.ts'
import type { StoredScene } from '../../../core/scenes/stored.ts'
import type { Actor } from '../../../core/scenes/actors.ts'
import type { EventLog } from '../../../core/scenes/event-log.ts'
import { createSceneRuntime, type SceneRuntime } from '../../../core/scenes/runtime.ts'
import { createSceneStateStore, type SceneStateSnapshot } from '../../../core/scenes/state-store.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import type { RoutingAdapter } from '../../../routing/protocol.ts'
import { worldCoreCapabilities } from '../../../simulation/core-capabilities.ts'
import type { PluginRuntimeConnection } from '../../../simulation/protocol.ts'
import { createRuntimeHub } from '../../../simulation/runtime-hub.ts'
import { weatherPlugin } from '../../weather/plugin.ts'
import { createLocalWeatherPluginRuntimeAdapter } from '../../weather/sim/adapter.ts'
import { fieldworkDataSchema, type TaskData, type TaskRecord, type UnitData, type UnitRecord } from '../../../engines/dispatch/laws/engine/model.ts'
import { fieldworkPluginId, fieldworkRuntimeId } from '../../../engines/dispatch/laws/ids.ts'
import { refusalCode, type FieldworkRefusalCode } from '../../../engines/dispatch/laws/refusal.ts'
import { createFieldworkPluginRuntimeAdapter } from '../runtime/adapter.ts'
import { dispatchPlugins, engineScene } from './engine-harness.ts'

/**
 * Test-only harness for Fieldwork on a real scene: a scene with
 * dispatch things is compiled, its runtime runs behind the Runtime Hub, and
 * calls go through the scene's Capability path. Only persistence is in memory,
 * and the scene clock reads a monotonic source the test moves, so a running
 * clock is deterministic. A scene with roles makes a role scene, and its calls
 * are made by screens holding roles. Production code never imports this
 * file.
 */

export const lonLat = (east: number, north = 0): [number, number] => [11 + east, 59 + north]

const placed = (position: readonly [number, number]) => ({ lon: position[0], lat: position[1] })
/** A unit of a scene, by its name: of this unit type, at `position`, with these settings in the scene's words (its side,
 *  the group it answers to as `{ to }`, its values, its base). */
export const unitItem = (id: string, unitType: string, position: readonly [number, number], set: Settings = {}): Record<string, Thing> =>
  ({ [id]: { is: unitType, label: id.toUpperCase(), at: placed(position), ...(Object.keys(set).length > 0 && { set }) } })
/** A call of a scene, by its name: of this template, at `position`, with its loads and settings. */
export const taskItem = (id: string, template: string, position: readonly [number, number], loads?: Readonly<Record<string, number>>, set: Settings = {}): Record<string, Thing> => {
  const words = { ...(loads === undefined ? {} : { loads }), ...set }
  return { [id]: { is: template, label: id.toUpperCase(), at: placed(position), ...(Object.keys(words).length > 0 && { set: words }) } }
}

/** The engine scene with these things, and whatever else the scene says: its roles, sides, events. Not read again, as
 *  sceneWith's: a test may give it words compile refuses. */
export const engineSceneWith = (parts: Readonly<Record<string, Thing>>, arranged: Partial<Scene> = {}): StoredScene =>
  ({ arranged: { ...engineScene.arranged, parts: { ...parts }, ...arranged }, told: engineScene.told })

/** A scene compiled as a dispatch test plays it: with the dispatch plugin and the weather beside it, on the direct router. */
export const compiledScene = (scene: StoredScene): Promise<CompiledScene> => compileScene(scene, dispatchPlugins, { routing: createDirectRoutingAdapter() })

/** A dispatch unit or call a compiled scene made, as the engine records it, and where it stands as the scene starts. */
export type MadeThing = (UnitRecord | TaskRecord) & { readonly position: readonly [number, number] }
/** The dispatch units and calls a compiled scene made, each where it stands as the scene starts: a call at its point. */
export const thingsMade = (scene: CompiledScene): ReadonlyArray<MadeThing> => scene.initialObjects.flatMap(object => {
  if (object.pluginId !== fieldworkPluginId) return []
  const data = fieldworkDataSchema.parse(object.pluginData)
  const position = (data.type === 'task' ? data.point : object.spatial.position!.point).coordinates as readonly [number, number]
  return [{ ...data, id: String(object.id), label: object.label, position }]
})

export const operator: Actor = { id: 'actor:operator' as Actor['id'], label: 'actor:operator', role: 'operator' }

/** A screen of a scene's role scene holding these roles, as core resolves its connection: a controller when it holds one of
 *  the scene's controller roles. */
export const screenOf = (scene: StoredScene, ...roleIds: ReadonlyArray<string>): Actor => ({
  id: `actor:screen-${roleIds.join('-')}` as Actor['id'],
  label: `Screen ${roleIds.join(', ')}`,
  role: roleClassForRoleSet({ roles: Object.entries(scene.arranged.roles ?? {}).map(([id, role]) => ({ id, ...role }) as SceneRole), presets: [] }, roleIds),
  roleIds,
})

const memoryEventLog = (events: SceneEvent[]): EventLog => ({
  appendMany: async batch => { events.push(...batch) },
  readAll: async () => events,
  readAfter: async seq => events.filter(event => event.seq > seq),
  readLast: async () => events.at(-1) ?? null,
  readLastSeq: async () => events.at(-1)?.seq ?? 0,
  sizeBytes: async () => JSON.stringify(events).length,
})

export interface RestorePoint {
  readonly snapshot: SceneStateSnapshot
  readonly runtimeState: unknown
}

export interface OpenScene {
  /** The scene as it compiled. */
  readonly compiled: CompiledScene
  readonly scene: SceneRuntime
  readonly connection: PluginRuntimeConnection
  readonly journal: ReadonlyArray<SceneEvent>
  /** Moves the running scene clock forward by this many simulated milliseconds. */
  readonly forward: (ms: number) => void
  /** Brings the runtime to the scene clock and waits until the scene has published what changed. */
  readonly settle: () => Promise<void>
  readonly invoke: (capabilityId: string, input: unknown, actor?: Actor) => Promise<CommandResult>
  readonly refusal: (capabilityId: string, input: unknown, actor?: Actor) => Promise<{ readonly code: FieldworkRefusalCode; readonly reason: string }>
  readonly query: <T>(capabilityId: string, input: unknown, actor?: Actor) => Promise<T>
  readonly object: (id: string) => OperationalObject | undefined
  readonly unit: (id: string) => UnitData
  readonly task: (id: string) => TaskData
  readonly nowMs: () => number
  readonly runtimeState: () => unknown
  readonly close: () => Promise<void>
}

/**
 * A scene made from a prepared scene: running unless `paused`, or restored from a checkpoint.
 * The scene has the Fieldwork interaction handlers, as a scene with
 * dispatch things does.
 */
export const openScene = async (options: {
  readonly scene: StoredScene
  readonly paused?: boolean
  readonly routing?: RoutingAdapter
  readonly restore?: RestorePoint
  readonly handSilenceMs?: number
}): Promise<OpenScene> => {
  const direct = createDirectRoutingAdapter()
  const compiled = await compileScene(options.scene, dispatchPlugins, { routing: direct })
  const sceneRoles = sceneRolesOf(compiled)
  const adapter = createFieldworkPluginRuntimeAdapter({ routing: options.routing ?? direct, ...(options.handSilenceMs === undefined ? {} : { handSilenceMs: options.handSilenceMs }) })
  const weather = compiled.pluginConfigs.weather === undefined ? null : createLocalWeatherPluginRuntimeAdapter()
  const adapters = weather === null ? [adapter] : [weather, adapter]
  let monotonicMs = 0
  const sceneClock = createSimulationClock(
    options.restore?.snapshot.clock ?? { currentTime: compiled.world.startsAt, updatedAt: nowIso(), paused: false },
    { wallMs: () => Date.now(), monotonicMs: () => monotonicMs },
  )
  let saved: unknown = options.restore === undefined ? null : structuredClone(options.restore.runtimeState)
  const stateStore = createSceneStateStore()
  stateStore.hydrate(options.restore?.snapshot ?? { objects: compiled.initialObjects, seq: 0 })
  const sceneId = 'scene-fieldwork-open' as SceneId
  const connection = await createRuntimeHub(adapters).connect({
    sceneId,
    sceneClock,
    objectById: stateStore.getObject,
    scene: {
      preparedId: compiled.id,
      runtimeIds: adapters.map(runtime => runtime.id),
      world: compiled.world,
      initialObjects: compiled.initialObjects,
      connections: [],
      runtimeConfigByRuntimeId: {
        [fieldworkRuntimeId]: compiled.pluginConfigs[fieldworkPluginId],
        ...(weather === null ? {} : { [weather.id]: compiled.pluginConfigs.weather }),
      },
      runtimeConfig: {},
      ...(compiled.roles === undefined ? {} : { roles: compiled.roles }),
      ...(compiled.sides === undefined ? {} : { sides: compiled.sides }),
    },
    runtimeStateStores: { [fieldworkRuntimeId]: { load: async () => saved, save: async value => { saved = structuredClone(value) } } },
    ...(options.restore === undefined ? {} : { initialObjects: options.restore.snapshot.objects }),
  })
  const journal: SceneEvent[] = []
  let snapshot: SceneStateSnapshot | null = null
  const scene = await createSceneRuntime({
    id: sceneId,
    runtimeConnection: connection,
    stateStore,
    sceneClock,
    eventLog: memoryEventLog(journal),
    snapshotStore: { load: async () => snapshot, save: async next => { snapshot = next }, quarantine: async () => undefined },
    scene: {
      id: compiled.id,
      startsAt: compiled.world.startsAt,
      ...(sceneRoles === null ? {} : { roles: sceneRoles }),
      ...(compiled.timeline === undefined ? {} : { timeline: compiled.timeline }),
    },
    roleAwarePluginIds: [fieldworkPluginId],
    runtimeCapabilities: [
      ...adapter.capabilities.map(capability => ({ pluginId: fieldworkPluginId, runtimeId: fieldworkRuntimeId, capability })),
      ...(weather === null ? [] : weather.capabilities.map(capability => ({ pluginId: weatherPlugin.descriptor.id, runtimeId: weather.id, capability }))),
      ...worldCoreCapabilities.map(capability => ({ pluginId: 'world', runtimeId: 'world.core', capability })),
    ],
    runtimeStateLoaders: { [fieldworkRuntimeId]: async () => saved },
    ...(options.restore === undefined ? {} : { restoredSnapshot: options.restore.snapshot }),
  })
  // A new scene starts with its clock running; a paused test scene stops it at the start.
  if (options.paused === true && options.restore === undefined) await scene.setClock({ paused: true })
  const object = (id: string) => scene.snapshot().objects.find(entry => entry.id === id)
  const dataOf = (id: string) => {
    const found = object(id)
    if (found === undefined) throw new Error(`${id} is not in the scene`)
    return fieldworkDataSchema.parse(found.pluginData)
  }
  const invoke = async (capabilityId: string, input: unknown, actor: Actor = operator): Promise<CommandResult> => {
    const outcome = await scene.invokeCapability(actor, { capabilityId, input })
    if (outcome.kind !== 'command') throw new Error(`${capabilityId} is not a command`)
    return outcome.result
  }
  return {
    compiled,
    scene,
    connection,
    journal,
    forward: ms => { monotonicMs += ms },
    settle: async () => { await scene.setClock({}) },
    invoke,
    refusal: async (capabilityId, input, actor) => {
      const result = await invoke(capabilityId, input, actor)
      if (result.ok) throw new Error(`Expected ${capabilityId} to be refused`)
      return { code: refusalCode(result.reason), reason: result.reason }
    },
    query: async <T>(capabilityId: string, input: unknown, actor: Actor = operator): Promise<T> => {
      const outcome = await scene.invokeCapability(actor, { capabilityId, input })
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
    nowMs: () => Date.parse(sceneClock.read().currentTime),
    runtimeState: () => saved,
    close: async () => { await scene.close() },
  }
}

export const isoAt = (ms: number): IsoTimestamp => new Date(ms).toISOString() as IsoTimestamp
