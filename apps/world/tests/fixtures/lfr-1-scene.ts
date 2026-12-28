import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newWorkspaceId } from '@leitbild/contracts'
import { createWorldApplicationAssembly, worldPlugins } from '../../src/app-assembly.ts'
import type { ActorId, CommandEnvelope, CommandId, IsoTimestamp, OperationalObject, SceneId } from '../../src/core/model/index.ts'
import { createSimulationClock } from '../../src/core/model/time.ts'
import { compileScene } from '../../src/core/scenes/compile.ts'
import { createSceneRegistry } from '../../src/core/scenes/registry.ts'
import { createSceneRuntimeResolver } from '../../src/core/scenes/runtime-resolver.ts'
import { lfrProjectionOf } from '../../src/engines/lead-plant/laws/model.ts'
import { createLfrRuntimeAdapter } from '../../src/plugins/lfr-1/sim/adapter.ts'
import { lfrStateSchema } from '../../src/engines/lead-plant/laws/sim/saves.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { discoverScenes } from '../../src/scenes/definitions.ts'
import type { PluginRuntimeStateStore } from '../../src/simulation/protocol.ts'
import { createManualIdleTimer } from '../helpers.ts'

const lfrScenes = discoverScenes(join(import.meta.dir, '../../src/scenes/lfr-1'))

/** The scene connected to its runtime; it plays, and its time moves only as the test advances it. */
export const runScene = async (id: 'lfr-01' | 'lfr-01-third-day' | 'lfr-01-steam-in-the-gas' | 'lfr-01-which-reading-is-right' | 'lfr-01-start-up-again' = 'lfr-01') => {
  const stored = lfrScenes.find(scene => scene.arranged.id === id)!
  const scene = await compileScene(stored, worldPlugins, { routing: createDirectRoutingAdapter() })
  const sceneId = 'run:lfr-1' as SceneId
  const clock = createSimulationClock({ currentTime: scene.world.startsAt, updatedAt: scene.world.startsAt, paused: false }, { wallMs: () => 0, monotonicMs: () => 0 })
  let saved: unknown = null
  const runtimeStateStore: PluginRuntimeStateStore = { load: async () => saved, save: async state => { saved = structuredClone(state) } }
  const samples: Array<{ readonly path: string; readonly at: string; readonly value: unknown }> = []
  const connect = async (initialObjects: ReadonlyArray<OperationalObject>) => {
    const made = await createLfrRuntimeAdapter().connect({
      sceneId, sceneClock: clock, runtimeStateStore, recording: { pluginId: 'lfr-1', profileId: 'operations' },
      scene: { preparedId: id, runtimeIds: ['lfr-1.local'], connections: [], world: scene.world, initialObjects, runtimeConfig: {} },
    })
    const pathOf = new Map<string, string>()
    made.subscribe(({ recording }) => {
      for (const { id: series, signalId } of recording?.descriptors ?? []) pathOf.set(String(series), String(signalId))
      for (const { simulationTime, seriesId, value } of recording?.samples ?? []) samples.push({ path: pathOf.get(String(seriesId))!, at: simulationTime!, value })
    })
    return made
  }
  let connection = await connect(scene.initialObjects)
  const recordedAt = new Set<string>()
  const seriesOf = new Map<string, string>(), latest = new Map<string, unknown>()
  connection.subscribe(({ recording }) => {
    for (const { id, signalId } of recording?.descriptors ?? []) seriesOf.set(String(signalId), String(id))
    for (const { simulationTime, seriesId, value } of recording?.samples ?? []) { if (simulationTime !== undefined) recordedAt.add(simulationTime); latest.set(String(seriesId), value) }
  })
  const plantId = String(scene.initialObjects[0]!.id)
  const unit = async () => (await connection.getSnapshot()).objects[0]!
  return {
    plantId, unit,
    /** The scene's times for which its first connection has given a record. */
    recordedAt,
    /** Every sample every connection has given to the record, in the order it came. */
    samples,
    /** The latest value its first connection has recorded of a reading. */
    recorded: (path: string) => latest.get(seriesOf.get(path)!),
    /** What the scene's own events tell the unit, and when. */
    cues: scene.timeline?.cues ?? [],
    projection: async () => lfrProjectionOf(await unit())!,
    advance: async (ms: number, on = connection) => {
      const next = { ...clock.read(), currentTime: new Date(Date.parse(clock.read().currentTime) + ms).toISOString() as IsoTimestamp }
      await on.advanceTo!(next)
      clock.set(next)
    },
    now: () => clock.read().currentTime,
    send: async (kind: string, payload: Record<string, unknown>) => await connection.sendCommand({
      id: `command:${kind}` as CommandId, sceneId, actorId: 'actor:human:op' as ActorId, kind, targetObjectIds: [], issuedAt: scene.world.startsAt, payload: { plantId, ...payload },
    } satisfies CommandEnvelope, { origin: 'person' }),
    ask: async (capabilityId: string, input: Record<string, unknown> = {}): Promise<any> => await connection.invokeQuery({ capabilityId, input: capabilityId.includes('.observation.') ? input : { plantId, ...input } } as never),
    /** Everything the unit remembers, as it is saved. */
    save: async () => { await connection.checkpoint!(); return lfrStateSchema.parse(structuredClone(saved)) },
    spoil: (change: (state: any) => void) => { change(saved) },
    reopen: async () => {
      await connection.checkpoint!()
      const { objects } = await connection.getSnapshot()
      await connection.close()
      connection = await connect(objects)
    },
    connect: async () => await connect((await connection.getSnapshot()).objects),
    close: async () => { await connection.close() },
  }
}

/** One unit without power for so many seconds, twice: in one advance, and ticked as a wall clock does, never to the millisecond. Gives what each has saved, and for how many of its seconds the one advance left a record. */
export const onceAndTicking = async (seconds: number): Promise<{ readonly once: unknown; readonly ticking: unknown; readonly recorded: number }> => {
  const [once, ticking] = [await runScene('lfr-01-third-day'), await runScene('lfr-01-third-day')]
  try {
    for (const scene of [once, ticking]) await scene.send('world.lfr-1.event.cause', { event: 'all-power-lost' })
    await once.advance(seconds * 1_000)
    for (let tick = 0; tick < seconds; tick++) await ticking.advance(tick % 2 === 0 ? 1_017 : 983)
    return { once: await once.save(), ticking: await ticking.save(), recorded: once.recordedAt.size }
  } finally {
    await once.close()
    await ticking.close()
  }
}

/** A scene begun and played as World does it, with all its plugins, for so many seconds: the unit and what the scene's events did. */
export const playInWorld = async (preparedId: string, seconds: number) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'lfr-1-scene-')), routing = createDirectRoutingAdapter(), assembly = createWorldApplicationAssembly({ routing })
  const registry = createSceneRegistry({
    dataDir, workspaceId: newWorkspaceId(), idleRuntimeCloseTimer: createManualIdleTimer().arm, preparedScenes: lfrScenes, runtimeAdapters: assembly.runtimeAdapters,
    compileScene: stored => compileScene(stored, assembly.plugins, { routing }), sceneRuntimeResolver: createSceneRuntimeResolver({ plugins: assembly.plugins }),
  })
  try {
    const scene = await registry.create({ preparedId })
    await scene.setClock({ paused: true })
    await scene.runMaximumPace(new Date(Date.parse(scene.snapshot().clock!.currentTime) + seconds * 1_000).toISOString() as IsoTimestamp, { shouldStop: () => false })
    const { objects, scene: shown } = scene.snapshot()
    return { unit: objects.map(lfrProjectionOf).find(projection => projection !== undefined)!, alerts: objects.flatMap(({ alerts }) => alerts.map(({ message }) => message)), events: (shown?.timeline?.executions ?? []).map(({ status }) => status) }
  } finally { await registry.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
}
